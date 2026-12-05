"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Camera,
  Check,
  ChevronDown,
  Menu,
  Search,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  X,
} from "lucide-react";
import UploadZone from "@/components/UploadZone";
import AuditSummary from "@/components/AuditSummary";
import LineItemTable from "@/components/LineItemTable";
import ActionPacketModal from "@/components/ActionPacketModal";
import { POLICY_PRESETS, SAMPLE_CONTEXT_NOTE, SAMPLE_EMERGENCY_CASE } from "@/data/sample-case";
import { runDeterministicAudit } from "@/lib/audit-engine";
import type { AuditFlagStatus, AuditReport } from "@/types/audit";

type NavSection = "overview" | "upload" | "packet";
/** Page-level ledger filters, including the combined at-risk category. */
export type LedgerFilterTab = "ALL" | "AT_RISK" | AuditFlagStatus;

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

const REQUEST_TIMEOUT_MS = 60_000;

/**
 * Renders the BillGuard audit workspace and initializes the deterministic sample report.
 *
 * @returns The interactive audit dashboard with sample data available on initial render.
 * @remarks Network audit failures are displayed in the workspace; the bundled sample renders without an API key.
 */
export default function HomePage() {
  const [report, setReport] = useState<AuditReport | null>(() =>
    runDeterministicAudit({
      extracted: SAMPLE_EMERGENCY_CASE,
      policy: POLICY_PRESETS[0],
      modelUsed: "sample-case-deterministic",
      extractionSource: "sample-case",
      contextNote: SAMPLE_CONTEXT_NOTE,
      auditId: "BG-SAMPLE-001",
      generatedAt: "2026-12-05T07:30:00.000Z",
    })
  );
  const [isAuditing, setIsAuditing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<"letter" | "checklist" | "tpa">("letter");
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilterTab>("ALL");

  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const navRightRef = useRef<HTMLDivElement | null>(null);

  const handleRunSample = useCallback(
    async (
      policyId: string,
      customRoomCap: string,
      consumablesRider = false
    ) => {
      setIsAuditing(true);
      setErrorMessage(null);
      try {
        const res = await fetch("/api/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "sample",
            policyId,
            customRoomCap: customRoomCap === "" ? null : Number(customRoomCap),
            consumablesRider,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to run sample audit");
        }
        setReport(data as AuditReport);
        setShowUploadPanel(false);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Failed to run sample audit");
      } finally {
        setIsAuditing(false);
      }
    },
    []
  );

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (navRightRef.current && !navRightRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
        setProfileMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAlertsOpen(false);
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const handleRunUploadAudit = useCallback(async (payload: {
    files: File[];
    policyId: string;
    customRoomCap: string;
    consumablesRider: boolean;
    pastedBillText: string;
    pastedDischargeText: string;
    contextNote: string;
  }) => {
    setIsAuditing(true);
    setErrorMessage(null);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const formData = new FormData();
      formData.append("mode", "upload");
      formData.append("policyId", payload.policyId);
      formData.append("consumablesRider", String(payload.consumablesRider));
      if (payload.customRoomCap !== "") {
        formData.append("customRoomCap", payload.customRoomCap);
      }
      formData.append("pastedBillText", payload.pastedBillText);
      formData.append("pastedDischargeText", payload.pastedDischargeText);
      formData.append("contextNote", payload.contextNote);

      for (const file of payload.files) {
        formData.append("files", file);
      }

      const res = await fetch("/api/audit", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Audit failed");
      }
      setReport(data as AuditReport);
      setShowUploadPanel(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setErrorMessage(
          "Audit timed out after 60 seconds. Please upload a smaller file or paste itemized bill text."
        );
      } else {
        setErrorMessage(err instanceof Error ? err.message : "Audit failed");
      }
    } finally {
      clearTimeout(timeoutId);
      setIsAuditing(false);
    }
  }, []);

  const openModal = (tab: "letter" | "checklist" | "tpa" = "letter") => {
    setAlertsOpen(false);
    setProfileMenuOpen(false);
    setModalTab(tab);
    setModalOpen(true);
  };

  const activeNav: NavSection = modalOpen
    ? "packet"
    : showUploadPanel
      ? "upload"
      : "overview";

  const handleFilterFromCard = (filter: LedgerFilterTab) => {
    setLedgerFilter(filter);
    const el = document.getElementById("itemized-audit-ledger");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const scrollToLedgerSearch = () => {
    setAlertsOpen(false);
    setProfileMenuOpen(false);
    setShowUploadPanel(false);
    setTimeout(() => {
      const el = document.getElementById("ledger-search-input");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus();
      }
    }, 60);
  };

  const patientInitials = report
    ? report.patient_name
        .split(/\s+/)
        .filter((w) => /^[A-Za-z]/.test(w))
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("") || "BG"
    : "BG";

  return (
    <div className="mx-auto max-w-7xl p-6">
      {/* Main Floating Pill Navbar */}
      <nav
        aria-label="Primary navigation"
        className="relative z-30 mb-4 flex items-center justify-between gap-3 xl:mb-5"
      >
        {/* Left Side: Mobile Toggle & Brand Pill */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex size-12 items-center justify-center rounded-full bg-white text-[#141414] shadow-soft transition-colors hover:bg-[#F5F5F5] lg:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowUploadPanel(false);
              setModalOpen(false);
              setAlertsOpen(false);
              setProfileMenuOpen(false);
            }}
            className="flex h-[52px] items-center rounded-full bg-white pl-2 pr-4 shadow-soft transition-colors hover:bg-[#F5F5F5]/80"
          >
            <span className="inline-flex items-center gap-2.5">
              <span className="flex size-[34px] items-center justify-center rounded-full bg-gradient-to-br from-[#FF7B45] to-[#E0461A] text-white">
                <ShieldCheck aria-hidden="true" className="h-4 w-4" />
              </span>
              <span className="text-[15px] font-semibold text-[#141414]">BillGuard</span>
            </span>
          </button>
        </div>

        {/* Center: Desktop Pill Navigation */}
        <div className="hidden items-center gap-1 rounded-full bg-white p-1.5 shadow-soft lg:flex">
          <button
            type="button"
            onClick={() => setShowUploadPanel(false)}
            className={`relative rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
              activeNav === "overview"
                ? "bg-[#141414] text-white"
                : "text-[#707070] hover:text-[#141414]"
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => setShowUploadPanel((v) => !v)}
            className={`relative rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
              activeNav === "upload"
                ? "bg-[#141414] text-white"
                : "text-[#707070] hover:text-[#141414]"
            }`}
          >
            Upload &amp; Camera
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={() => openModal("letter")}
            className={`relative rounded-full px-4 py-2 text-[14px] font-medium transition-colors disabled:opacity-40 ${
              activeNav === "packet"
                ? "bg-[#141414] text-white"
                : "text-[#707070] hover:text-[#141414]"
            }`}
          >
            Defense Packet
          </button>
        </div>

        {/* Right Side: Search, Alerts Popover & Policy/Profile Dropdown */}
        <div ref={navRightRef} className="relative flex items-center gap-3">
          <div className="flex h-[52px] items-center gap-1 rounded-full bg-white px-2 shadow-soft">
            <button
              type="button"
              disabled={!report}
              onClick={scrollToLedgerSearch}
              className="flex size-9 items-center justify-center rounded-full text-[#141414] transition-colors hover:bg-[#F5F5F5] disabled:opacity-40"
              aria-label="Search audit ledger"
              title="Search itemized ledger"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!report}
              aria-haspopup="true"
              aria-expanded={alertsOpen}
              onClick={() => {
                setProfileMenuOpen(false);
                setAlertsOpen((v) => !v);
              }}
              className="relative flex size-9 items-center justify-center rounded-full text-[#141414] transition-colors hover:bg-[#F5F5F5] disabled:opacity-40"
              aria-label="View audit alerts"
              title="Audit Alerts"
            >
              <Bell aria-hidden="true" className="h-4 w-4" />
              {report && report.totals.flagged_count > 0 && (
                <span className="absolute right-2 top-2 size-2 rounded-full bg-orange-500 ring-2 ring-white" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setAlertsOpen(false);
              setProfileMenuOpen((v) => !v);
            }}
            className="flex h-[52px] items-center gap-2.5 rounded-full border border-transparent bg-white py-1.5 pl-1.5 pr-3.5 shadow-soft transition-colors hover:border-[#EAEAEA]"
            aria-haspopup="true"
            aria-expanded={profileMenuOpen}
            aria-label="Switch insurance policy or upload new bill"
            title="Switch policy or upload bill"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F7A072] to-[#F05A28] text-[13px] font-semibold text-white">
              {patientInitials}
            </span>
            <span className="hidden text-left xl:block">
              <span className="block max-w-[140px] truncate text-[13.5px] font-medium text-[#141414]">
                {report ? report.patient_name.split("(")[0].trim() : "Caregiver Desk"}
              </span>
              <span className="block max-w-[140px] truncate text-[11.5px] text-[#707070]">
                {report ? report.policy.insurer.split("/")[0].trim() : "Pre-Discharge Audit"}
              </span>
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`h-4 w-4 text-[#707070] transition-transform ${
                profileMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {/* Alerts Popover */}
          {alertsOpen && report && (
            <div className="absolute right-0 top-[60px] z-40 w-80 rounded-[20px] border border-[#EAEAEA] bg-white p-3 shadow-[0_16px_40px_-8px_rgba(20,20,20,0.18)]">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-[13px] font-semibold text-[#141414]">
                  Active Audit Alerts
                </span>
                <span className="text-[12px] text-[#525252]">
                  {report.totals.flagged_count} flagged
                </span>
              </div>
              <div className="space-y-1.5">
                {report.totals.contestable_overcharges > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAlertsOpen(false);
                      handleFilterFromCard("HOSPITAL_OVERCHARGE");
                    }}
                    className="flex w-full items-start gap-2.5 rounded-[14px] p-2.5 text-left transition-colors hover:bg-[#F5F5F5]"
                  >
                    <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <div>
                      <p className="text-[13px] font-medium text-[#141414]">
                        {formatINR(report.totals.contestable_overcharges)} IRDAI Overcharges
                      </p>
                      <p className="text-[12px] text-[#525252]">
                        View unbundled items in ledger
                      </p>
                    </div>
                  </button>
                )}

                {report.room_rent_analysis.cap_breached && (
                  <button
                    type="button"
                    onClick={() => {
                      setAlertsOpen(false);
                      handleFilterFromCard("ROOM_CAP_RISK");
                    }}
                    className="flex w-full items-start gap-2.5 rounded-[14px] p-2.5 text-left transition-colors hover:bg-[#F5F5F5]"
                  >
                    <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <p className="text-[13px] font-medium text-[#141414]">
                        Room Cap Breached ({report.room_rent_analysis.proportionate_deduction_pct}%)
                      </p>
                      <p className="text-[12px] text-[#525252]">
                        {formatINR(report.room_rent_analysis.proportionate_deduction_amount)} proportionate risk
                      </p>
                    </div>
                  </button>
                )}

                {report.doctor_checklist.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openModal("checklist")}
                    className="flex w-full items-start gap-2.5 rounded-[14px] p-2.5 text-left transition-colors hover:bg-[#F5F5F5]"
                  >
                    <Stethoscope aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                    <div>
                      <p className="text-[13px] font-medium text-[#141414]">
                        {report.doctor_checklist.length} Missing Clinical Note
                      </p>
                      <p className="text-[12px] text-[#525252]">
                        Open Doctor Discharge Checklist
                      </p>
                    </div>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Profile & Quick Policy Switcher Dropdown */}
          {profileMenuOpen && (
            <div className="absolute right-0 top-[60px] z-40 w-72 rounded-[20px] border border-[#EAEAEA] bg-white p-2.5 shadow-[0_16px_40px_-8px_rgba(20,20,20,0.18)]">
              <div className="mb-2 px-2 pt-1">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[#707070]">
                  Switch Policy Preset
                </p>
              </div>
              <div className="space-y-1">
                {POLICY_PRESETS.map((preset) => {
                  const isCurrent = report?.policy.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void handleRunSample(preset.id, "");
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-[12px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[#141414] transition-colors hover:bg-[#F5F5F5]"
                    >
                      <span className="truncate">{preset.name}</span>
                      {isCurrent && <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-green-600" />}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 border-t border-[#EAEAEA] pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setShowUploadPanel(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-[12px] bg-[#141414] px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-black/90"
                >
                  <Camera aria-hidden="true" className="h-4 w-4" />
                  Upload or Scan New Bill
                </button>
              </div>
            </div>
          )}
        </div>
      </nav>

      {/* Mobile Dropdown Pill Nav */}
      {mobileMenuOpen && (
        <div className="mb-4 flex flex-wrap gap-2 rounded-[20px] border border-[#EAEAEA] bg-white p-2 shadow-soft lg:hidden">
          <button
            type="button"
            onClick={() => {
              setShowUploadPanel(false);
              setMobileMenuOpen(false);
            }}
            className={`rounded-full px-4 py-2 text-[13.5px] font-medium ${
              activeNav === "overview" ? "bg-[#141414] text-white" : "text-[#707070]"
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => {
              setShowUploadPanel(true);
              setMobileMenuOpen(false);
            }}
            className={`rounded-full px-4 py-2 text-[13.5px] font-medium ${
              activeNav === "upload" ? "bg-[#141414] text-white" : "text-[#707070]"
            }`}
          >
            Upload &amp; Camera
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={() => {
              openModal("letter");
              setMobileMenuOpen(false);
            }}
            className="rounded-full px-4 py-2 text-[13.5px] font-medium text-[#707070] disabled:opacity-40"
          >
            Defense Packet
          </button>
        </div>
      )}

      {/* Header Section */}
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4 xl:mb-6">
        <div>
          <h1 className="text-[28px] font-medium leading-[1.1] tracking-[-0.02em] text-[#141414] sm:text-[34px]">
            {report ? "Pre-Discharge Audit" : "Hospital Bill Defense"}
          </h1>
          <p className="mt-1.5 text-[14.5px] font-normal text-[#525252]">
            {report
              ? `${report.hospital_name} · ${report.patient_name}`
              : "Itemized IRDAI Annexure-I verification & room-cap defense."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {report && (
            <div className="hidden items-center gap-2 text-[13px] text-[#525252] sm:flex">
              <span className="font-medium text-[#141414]">
                {report.stay_days} Days · {report.policy.name.split("(")[0].trim()}
              </span>
              <span className="text-[#B0B0B0]">/</span>
              <span className="font-mono text-[12.5px] text-[#525252]">
                {report.modelUsed}
              </span>
            </div>
          )}
          <button
            type="button"
            disabled={isAuditing}
            onClick={() => void handleRunSample("preset-5l-1pct", "", false)}
            className="inline-flex h-10 items-center gap-2 rounded-2xl bg-gradient-to-b from-[#2A2A2A] to-[#141414] px-4 text-[13.5px] font-medium text-white shadow-[0_2px_8px_rgba(20,20,20,0.18)] transition-all hover:-translate-y-[0.5px] hover:from-[#363636] hover:to-[#141414] disabled:opacity-60"
          >
            {isAuditing ? "Loading Sample..." : "Load Sample Emergency Case"}
          </button>
        </div>
      </header>

      <main id="main" className="space-y-4">
        {showUploadPanel && (
          <UploadZone
            isAuditing={isAuditing}
            onRunSample={handleRunSample}
            onRunUploadAudit={handleRunUploadAudit}
            errorMessage={errorMessage}
          />
        )}

        {report && (
          <div className="space-y-4">
            <AuditSummary
              report={report}
              onOpenPacketModal={openModal}
              onFilterLedger={handleFilterFromCard}
            />
            <LineItemTable
              items={report.line_items}
              activeTab={ledgerFilter}
              onTabChange={setLedgerFilter}
            />
          </div>
        )}
      </main>

      {report && (
        <ActionPacketModal
          isOpen={modalOpen}
          initialTab={modalTab}
          report={report}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
