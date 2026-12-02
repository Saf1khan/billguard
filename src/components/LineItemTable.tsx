"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  CheckCircle2,
  ShieldAlert,
  Stethoscope,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { AuditedLineItem, AuditFlagStatus } from "@/types/audit";

interface LineItemTableProps {
  items: AuditedLineItem[];
}

type FilterTab = "ALL" | AuditFlagStatus;

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

const CATEGORY_LABELS: Record<string, string> = {
  ROOM_RENT: "Room Rent",
  ICU: "ICU",
  SURGERY_OT: "Surgery / OT",
  DOCTOR_FEES: "Doctor Fees",
  DIAGNOSTICS: "Diagnostics",
  PHARMACY: "Pharmacy",
  CONSUMABLES: "Consumables",
  IMPLANT: "Implant",
  OVERHEADS: "Overheads",
  OTHER: "Other",
};

function StatusBadge({ status, label }: { status: AuditFlagStatus; label: string }) {
  switch (status) {
    case "HOSPITAL_OVERCHARGE":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
          <ShieldAlert className="h-3 w-3" />
          {label}
        </span>
      );
    case "MISSING_DOCTOR_NOTE":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700">
          <Stethoscope className="h-3 w-3" />
          {label}
        </span>
      );
    case "ROOM_CAP_RISK":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
          <AlertTriangle className="h-3 w-3" />
          {label}
        </span>
      );
    case "APPROVED":
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
          <CheckCircle2 className="h-3 w-3" />
          {label}
        </span>
      );
  }
}

export default function LineItemTable({ items }: LineItemTableProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const counts = useMemo(() => {
    return {
      ALL: items.length,
      HOSPITAL_OVERCHARGE: items.filter((i) => i.status === "HOSPITAL_OVERCHARGE").length,
      MISSING_DOCTOR_NOTE: items.filter((i) => i.status === "MISSING_DOCTOR_NOTE").length,
      ROOM_CAP_RISK: items.filter((i) => i.status === "ROOM_CAP_RISK").length,
      APPROVED: items.filter((i) => i.status === "APPROVED").length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (activeTab !== "ALL" && item.status !== activeTab) return false;
      if (!q) return true;
      return (
        item.item_name.toLowerCase().includes(q) ||
        item.citation.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, activeTab, searchQuery]);

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: "ALL", label: "All Items", count: counts.ALL },
    { id: "HOSPITAL_OVERCHARGE", label: "Hospital Overcharge", count: counts.HOSPITAL_OVERCHARGE },
    { id: "MISSING_DOCTOR_NOTE", label: "Missing Doctor Note", count: counts.MISSING_DOCTOR_NOTE },
    { id: "ROOM_CAP_RISK", label: "Room Cap Risk", count: counts.ROOM_CAP_RISK },
    { id: "APPROVED", label: "Approved", count: counts.APPROVED },
  ];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header & Filters */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-5 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    isActive ? "bg-white/20 text-white" : "bg-white text-slate-600"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Filter items or IRDAI citations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-5 py-3">Line Item & Category</th>
              <th className="px-4 py-3 text-right">Qty × Rate</th>
              <th className="px-4 py-3 text-right">Billed</th>
              <th className="px-4 py-3">Audit Verdict</th>
              <th className="px-4 py-3">IRDAI / Policy Citation</th>
              <th className="px-5 py-3 text-right">Flagged Impact</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-500">
                  No line items match the selected filter.
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => {
                const isExpanded = expandedId === item.id;
                const flaggedValue = item.contestable_amount + item.at_risk_deduction;

                return (
                  <React.Fragment key={item.id}>
                    <tr
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      className={`cursor-pointer transition hover:bg-slate-50/90 ${
                        item.status === "HOSPITAL_OVERCHARGE"
                          ? "bg-rose-50/20"
                          : item.status === "MISSING_DOCTOR_NOTE"
                            ? "bg-sky-50/20"
                            : item.status === "ROOM_CAP_RISK"
                              ? "bg-amber-50/20"
                              : ""
                      }`}
                    >
                      <td className="px-5 py-3.5 align-top">
                        <div className="flex items-start gap-2">
                          <span className="mt-0.5 text-slate-400">
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </span>
                          <div>
                            <p className="font-semibold text-slate-900">{item.item_name}</p>
                            <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                              {CATEGORY_LABELS[item.category] ?? item.category}
                              {item.date ? ` • ${item.date}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right align-top text-xs text-slate-600 tabular-nums">
                        {item.quantity} × {formatINR(item.unit_price)}
                      </td>

                      <td className="px-4 py-3.5 text-right align-top font-semibold text-slate-900 tabular-nums">
                        {formatINR(item.total_amount)}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <StatusBadge status={item.status} label={item.verdict_label} />
                      </td>

                      <td className="max-w-xs px-4 py-3.5 align-top text-xs text-slate-600">
                        <p className="line-clamp-2 font-medium text-slate-700">{item.citation}</p>
                      </td>

                      <td className="px-5 py-3.5 text-right align-top tabular-nums">
                        {item.contestable_amount > 0 ? (
                          <span className="font-bold text-rose-700">
                            -{formatINR(item.contestable_amount)}
                          </span>
                        ) : item.at_risk_deduction > 0 ? (
                          <span className="font-bold text-amber-700">
                            -{formatINR(item.at_risk_deduction)}
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-emerald-700">
                            Payable ({formatINR(item.verified_payable)})
                          </span>
                        )}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-slate-50/80">
                        <td colSpan={6} className="px-5 py-3.5">
                          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900">
                                Audit Rule Explanation ({item.citation})
                              </span>
                              <span className="font-mono text-[11px] text-slate-500">
                                Verified Payable: {formatINR(item.verified_payable)} | Flagged:{" "}
                                {formatINR(flaggedValue)}
                              </span>
                            </div>
                            <p className="text-slate-700">{item.explanation}</p>
                            {item.doctor_note_suggestion && (
                              <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sky-950">
                                <p className="font-semibold">
                                  Suggested Discharge Summary Addendum:
                                </p>
                                <p className="mt-1 italic">&ldquo;{item.doctor_note_suggestion}&rdquo;</p>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
