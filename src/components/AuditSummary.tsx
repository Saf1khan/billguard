"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileSpreadsheet,
  IndianRupee,
  ShieldAlert,
  Stethoscope,
  Building2,
  Info,
} from "lucide-react";
import type { AuditReport } from "@/types/audit";

interface AuditSummaryProps {
  report: AuditReport;
  onOpenPacketModal: (defaultTab?: "letter" | "checklist" | "tpa") => void;
}

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

export default function AuditSummary({
  report,
  onOpenPacketModal,
}: AuditSummaryProps) {
  const { totals, room_rent_analysis: room, policy } = report;

  return (
    <section className="space-y-4">
      {/* Metadata & Active Model Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm lg:flex-row lg:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Building2 className="h-4 w-4 text-indigo-600" />
              {report.hospital_name}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
              {report.audit_id}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            <span className="font-semibold text-slate-800">{report.patient_name}</span>
            {" • "}
            {report.admission_date} to {report.discharge_date} ({report.stay_days} days)
            {" • "}
            <span className="font-medium text-slate-700">{report.diagnosis}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800"
            title="Active extraction engine used for this audit"
          >
            <Cpu className="h-3.5 w-3.5" />
            Model: {report.modelUsed}
          </span>
          <button
            type="button"
            onClick={() => onOpenPacketModal("letter")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Generate Dispute Letter & Checklist
          </button>
        </div>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Total Billed</span>
            <IndianRupee className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {formatINR(totals.total_billed)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {report.line_items.length} itemized charges audited
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-emerald-700">
            <span>Verified Payable</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-emerald-800 tabular-nums">
            {formatINR(totals.verified_payable)}
          </p>
          <p className="mt-1 text-xs text-emerald-700">
            {totals.approved_count} clean items + eligible room share
          </p>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-rose-700">
            <span>Contestable Overcharges</span>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-rose-700 tabular-nums">
            {formatINR(totals.contestable_overcharges)}
          </p>
          <p className="mt-1 text-xs text-rose-700">
            Illegal IRDAI Annexure-I unbundled items
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-amber-800">
            <span>At-Risk Deductions</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-amber-800 tabular-nums">
            {formatINR(totals.at_risk_deductions)}
          </p>
          <p className="mt-1 text-xs text-amber-800">
            Room-cap penalty + {report.doctor_checklist.length} missing doctor note(s)
          </p>
        </div>
      </div>

      {/* Room Rent Cap Breach Alert */}
      {room.cap_breached && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-1 text-xs">
              <p className="text-sm font-bold text-amber-950">
                Room-Rent Proportionate Deduction Triggered ({room.proportionate_deduction_pct}%)
              </p>
              <p className="text-amber-900">
                Hospital billed{" "}
                <strong className="tabular-nums">
                  {formatINR(room.billed_room_rent_per_day)}/day
                </strong>{" "}
                for {room.room_days_billed} day(s) vs policy cap of{" "}
                <strong className="tabular-nums">
                  {formatINR(room.policy_room_cap_per_day)}/day
                </strong>{" "}
                ({policy.name}). Total room-cap & proportionate exposure:{" "}
                <strong className="tabular-nums">
                  {formatINR(room.proportionate_deduction_amount)}
                </strong>
                .
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenPacketModal("tpa")}
            className="shrink-0 rounded-xl border border-amber-400 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            View TPA Impact
          </button>
        </div>
      )}

      {/* Missing Doctor Note Quick Callout */}
      {report.doctor_checklist.length > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Stethoscope className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" />
            <div className="space-y-0.5 text-xs">
              <p className="text-sm font-bold text-sky-950">
                Pre-Discharge Action: {report.doctor_checklist.length} Clinical Note Amendment(s) Needed
              </p>
              <p className="text-sky-900">
                {report.doctor_checklist.map((d) => d.item_name).join(", ")} lacks explicit clinical justification in the Discharge Summary. Add the treating doctor&apos;s note before TPA submission to protect{" "}
                <strong className="tabular-nums">
                  {formatINR(report.doctor_checklist.reduce((s, d) => s + d.amount, 0))}
                </strong>
                .
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenPacketModal("checklist")}
            className="shrink-0 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800"
          >
            Open Doctor Checklist
          </button>
        </div>
      )}

      {/* Extraction Warnings (if fallback or Gemini notice) */}
      {report.extraction_warnings.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-xs text-slate-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <div className="space-y-0.5">
            {report.extraction_warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
