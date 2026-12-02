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

export default function ActionPacketModal({
  isOpen,
  initialTab = "letter",
  report,
  onClose,
}: ActionPacketModalProps) {
  const [activeTab, setActiveTab] = useState<"letter" | "checklist" | "tpa">(initialTab);
  const [copied, setCopied] = useState(false);

  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Pre-Discharge Financial Defense Packet
            </h3>
            <p className="text-xs text-slate-500">
              Ready for Hospital Billing Counter & Treating Doctor Sign-Off ({report.audit_id})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("letter")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === "letter"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Billing Desk Dispute Letter
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("checklist")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === "checklist"
                  ? "bg-sky-700 text-white shadow-sm"
                  : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
              }`}
            >
              <Stethoscope className="h-3.5 w-3.5" />
              Doctor Note Checklist ({report.doctor_checklist.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("tpa")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === "tpa"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              TPA Reconciliation Summary
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Text
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="print-target flex-1 overflow-y-auto bg-white p-6">
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800">
            {activeText}
          </pre>
        </div>
      </div>
    </div>
  );
}
