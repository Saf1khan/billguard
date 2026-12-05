"use client";

import React, { useState } from "react";
import { Check, Copy, FileText, Printer, Stethoscope, X, ShieldCheck } from "lucide-react";
import type { AuditReport } from "@/types/audit";

interface ActionPacketModalProps {
  isOpen: boolean;
  initialTab?: "letter" | "checklist" | "tpa";
  report: AuditReport;
  onClose: () => void;
}

/**
 * Presents an audit's dispute documents in a copyable and printable dialog.
 *
 * @param props Dialog visibility, initial tab, report content, and dismissal callback.
 * @returns The selected packet dialog, or `null` when closed.
 * @remarks Clipboard access can be denied; the modal remains usable for manual selection and printing.
 */
export default function ActionPacketModal({
  isOpen,
  initialTab = "letter",
  report,
  onClose,
}: ActionPacketModalProps) {
  const [tabOverride, setTabOverride] = useState<{
    sessionKey: string;
    tab: "letter" | "checklist" | "tpa";
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const sessionKey = `${isOpen}-${initialTab}`;
  const activeTab =
    tabOverride?.sessionKey === sessionKey ? tabOverride.tab : initialTab;
  const setActiveTab = (tab: "letter" | "checklist" | "tpa") => {
    setTabOverride({ sessionKey, tab });
  };

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeText =
    activeTab === "letter"
      ? report.dispute_packet.dispute_letter
      : activeTab === "checklist"
        ? report.dispute_packet.doctor_checklist_text
        : report.dispute_packet.tpa_cover_note;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API fallback ignored if denied
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="packet-modal-title"
      className="print-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="print-modal-shell flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[24px] border border-[#EAEAEA] bg-white shadow-[0_24px_60px_-12px_rgba(20,20,20,0.28)]"
      >
        {/* Modal Header */}
        <div className="no-print flex items-center justify-between border-b border-[#EAEAEA] px-6 py-4">
          <div>
            <h3
              id="packet-modal-title"
              className="text-[18px] font-medium tracking-[-0.02em] text-[#141414]"
            >
              Defense Packet · {report.audit_id}
            </h3>
            <p className="text-[13px] text-[#525252]">
              {report.hospital_name} · {report.patient_name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-[#525252] transition-colors hover:bg-[#F5F5F5] hover:text-[#141414]"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs & Actions */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/60 px-6 py-3">
          <div role="tablist" aria-label="Defense packet sections" className="flex flex-wrap gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "letter"}
              onClick={() => setActiveTab("letter")}
              className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-[13px] font-medium transition-all ${
                activeTab === "letter"
                  ? "bg-[#141414] text-white"
                  : "bg-white text-[#141414] border border-gray-200 hover:bg-gray-100"
              }`}
            >
              <FileText aria-hidden="true" className="h-3.5 w-3.5" />
              Dispute Letter
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "checklist"}
              onClick={() => setActiveTab("checklist")}
              className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-[13px] font-medium transition-all ${
                activeTab === "checklist"
                  ? "bg-[#141414] text-white"
                  : "bg-white text-[#141414] border border-gray-200 hover:bg-gray-100"
              }`}
            >
              <Stethoscope aria-hidden="true" className="h-3.5 w-3.5" />
              Doctor Checklist ({report.doctor_checklist.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "tpa"}
              onClick={() => setActiveTab("tpa")}
              className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-[13px] font-medium transition-all ${
                activeTab === "tpa"
                  ? "bg-[#141414] text-white"
                  : "bg-white text-[#141414] border border-gray-200 hover:bg-gray-100"
              }`}
            >
              <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
              TPA Summary
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gray-100 px-4 text-[13px] font-medium text-[#141414] transition-all hover:bg-gray-200"
            >
              {copied ? (
                <>
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-green-600" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                  Copy Text
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-[#141414] px-4 text-[13px] font-medium text-white transition-all hover:bg-black/90"
            >
              <Printer aria-hidden="true" className="h-3.5 w-3.5" />
              Print / PDF
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="print-target flex-1 overflow-y-auto bg-[#F5F5F5]/60 p-5 sm:p-6">
          <div className="mx-auto rounded-[18px] border border-[#EAEAEA] bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:p-8">
            <pre className="whitespace-pre-wrap font-sans text-[14px] leading-[1.7] tracking-[-0.005em] text-[#141414]">
              {activeText}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
