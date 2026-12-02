"use client";

import React, { useState } from "react";
import { ShieldCheck, FileCheck2, Calculator, Stethoscope } from "lucide-react";
import UploadZone from "@/components/UploadZone";
import AuditSummary from "@/components/AuditSummary";
import LineItemTable from "@/components/LineItemTable";
import ActionPacketModal from "@/components/ActionPacketModal";
import type { AuditReport } from "@/types/audit";

export default function HomePage() {
  const [report, setReport] = useState<AuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<"letter" | "checklist" | "tpa">("letter");

  const handleRunSample = async (policyId: string, customRoomCap: string) => {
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
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to run sample audit");
      }
      setReport(data as AuditReport);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to run sample audit");
    } finally {
      setIsAuditing(false);
    }
  };

  const handleRunUploadAudit = async (payload: {
    files: File[];
    policyId: string;
    customRoomCap: string;
    pastedBillText: string;
    pastedDischargeText: string;
    contextNote: string;
  }) => {
    setIsAuditing(true);
    setErrorMessage(null);
    try {
      const formData = new FormData();
      formData.append("mode", "upload");
      formData.append("policyId", payload.policyId);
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
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Audit failed");
      }
      setReport(data as AuditReport);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Audit failed");
    } finally {
      setIsAuditing(false);
    }
  };

  const openModal = (tab: "letter" | "checklist" | "tpa" = "letter") => {
    setModalTab(tab);
    setModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                BillGuard
              </h1>
              <p className="text-xs text-slate-500">
                Pre-Discharge Hospital Bill & IRDAI Annexure-I Audit Engine
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-5 text-xs font-medium text-slate-600 md:flex">
            <span className="inline-flex items-center gap-1.5">
              <FileCheck2 className="h-4 w-4 text-rose-600" />
              IRDAI Lists I–IV Unbundling
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calculator className="h-4 w-4 text-amber-600" />
              Room-Cap Proportionate Math
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Stethoscope className="h-4 w-4 text-sky-600" />
              Clinical Justification Check
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <UploadZone
          isAuditing={isAuditing}
          onRunSample={handleRunSample}
          onRunUploadAudit={handleRunUploadAudit}
          errorMessage={errorMessage}
        />

        {report && (
          <div className="space-y-6">
            <AuditSummary report={report} onOpenPacketModal={openModal} />
            <LineItemTable items={report.line_items} />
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
