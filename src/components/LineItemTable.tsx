"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { AuditedLineItem, AuditFlagStatus } from "@/types/audit";

export type FilterTab = "ALL" | "AT_RISK" | AuditFlagStatus;

interface LineItemTableProps {
  items: AuditedLineItem[];
  activeTab?: FilterTab;
  onTabChange?: (tab: FilterTab) => void;
}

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

function getShortVerdictLabel(item: AuditedLineItem): string {
  if (item.status === "HOSPITAL_OVERCHARGE") {
    return item.matched_irdai_list
      ? `IRDAI ${item.matched_irdai_list.replace("_", " ")}`
      : "Overcharge";
  }
  if (item.status === "MISSING_DOCTOR_NOTE") {
    return "Missing Note";
  }
  if (item.status === "ROOM_CAP_RISK") {
    const pctMatch = item.verdict_label.match(/([\d.]+)%/);
    return pctMatch ? `Prop. Risk ${pctMatch[1]}%` : "Room Cap Risk";
  }
  return "Verified";
}

function StatusBadge({ item }: { item: AuditedLineItem }) {
  const shortLabel = getShortVerdictLabel(item);

  switch (item.status) {
    case "HOSPITAL_OVERCHARGE":
      return (
        <span className="inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-medium text-rose-700">
          <span className="size-2 shrink-0 rounded-full bg-rose-500" />
          {shortLabel}
        </span>
      );
    case "MISSING_DOCTOR_NOTE":
      return (
        <span className="inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-medium text-sky-800">
          <span className="size-2 shrink-0 rounded-full bg-sky-500" />
          {shortLabel}
        </span>
      );
    case "ROOM_CAP_RISK":
      return (
        <span className="inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-medium text-amber-800">
          <span className="size-2 shrink-0 rounded-full bg-amber-500" />
          {shortLabel}
        </span>
      );
    case "APPROVED":
    default:
      return (
        <span className="inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-medium text-green-700">
          <span className="size-2 shrink-0 rounded-full bg-green-500" />
          {shortLabel}
        </span>
      );
  }
}

/**
 * Renders audited line items with search, status filters, and expandable details.
 *
 * @param props Audited items and optional controlled filter state/change callback.
 * @returns A filterable ledger; an empty list or unmatched filter renders a no-results row.
 * @remarks An omitted activeTab uses component-local filter state.
 */
export default function LineItemTable({
  items,
  activeTab: controlledTab,
  onTabChange,
}: LineItemTableProps) {
  const [internalTab, setInternalTab] = useState<FilterTab>("ALL");
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: FilterTab) => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const counts = useMemo(() => {
    return {
      ALL: items.length,
      HOSPITAL_OVERCHARGE: items.filter((i) => i.status === "HOSPITAL_OVERCHARGE").length,
      MISSING_DOCTOR_NOTE: items.filter((i) => i.status === "MISSING_DOCTOR_NOTE").length,
      ROOM_CAP_RISK: items.filter((i) => i.status === "ROOM_CAP_RISK").length,
      AT_RISK: items.filter(
        (i) => i.status === "ROOM_CAP_RISK" || i.status === "MISSING_DOCTOR_NOTE"
      ).length,
      APPROVED: items.filter((i) => i.status === "APPROVED").length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (activeTab === "AT_RISK") {
        if (item.status !== "ROOM_CAP_RISK" && item.status !== "MISSING_DOCTOR_NOTE") {
          return false;
        }
      } else if (activeTab !== "ALL" && item.status !== activeTab) {
        return false;
      }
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
    { id: "HOSPITAL_OVERCHARGE", label: "Overcharge", count: counts.HOSPITAL_OVERCHARGE },
    { id: "AT_RISK", label: "At Risk", count: counts.AT_RISK },
    { id: "MISSING_DOCTOR_NOTE", label: "Missing Note", count: counts.MISSING_DOCTOR_NOTE },
    { id: "ROOM_CAP_RISK", label: "Room Cap Risk", count: counts.ROOM_CAP_RISK },
    { id: "APPROVED", label: "Approved", count: counts.APPROVED },
  ];

  return (
    <section
      id="itemized-audit-ledger"
      className="card-surface scroll-mt-6 p-[18px]"
    >
      {/* Header & Search */}
      <div className="mb-4 flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#141414]">
          Itemized Audit Ledger
        </h2>

        <div className="relative w-full lg:w-72">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#525252]"
          />
          <input
            id="ledger-search-input"
            type="text"
            aria-label="Search line items or IRDAI rules"
            placeholder="Search items or IRDAI rules..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-[14px] border border-[#EAEAEA] bg-[#F5F5F5]/60 py-2 pl-9 pr-3 text-[13px] text-[#141414] placeholder:text-[#707070] focus:border-[#141414] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Segmented Filter Control */}
      <div className="mb-4 overflow-x-auto">
        <div
          role="tablist"
          aria-label="Filter audited line items"
          className="inline-flex items-center gap-1 rounded-[14px] border border-[#EAEAEA] bg-[#F5F5F5] p-1"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-[13px] font-medium transition-all ${
                  isActive
                    ? "bg-white text-[#141414] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                    : "text-[#525252] hover:text-[#141414]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[11.5px] tabular-nums ${
                    isActive ? "font-semibold text-[#141414]" : "text-[#707070]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Table Wrapper */}
      <div className="overflow-x-auto rounded-[20px] border border-[#EAEAEA] bg-[#F5F5F5]/50 p-1.5">
        <table className="w-full border-collapse text-left text-[13.5px]">
          <caption className="sr-only">Itemized audit ledger</caption>
          <thead>
            <tr className="text-[12px] font-medium text-[#525252]">
              <th scope="col" className="px-4 py-2.5">Line Item</th>
              <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right">Qty × Rate</th>
              <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right">Billed</th>
              <th scope="col" className="whitespace-nowrap px-3 py-2.5">Verdict</th>
              <th scope="col" className="px-3 py-2.5">Rule / Policy Citation</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 text-right">Impact</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA] bg-white">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-[13px] text-[#525252]">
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
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setExpandedId(isExpanded ? null : item.id);
                        }
                      }}
                      className="cursor-pointer transition-colors hover:bg-[#F5F5F5]/60"
                    >
                      <td className="px-4 py-3 align-middle">
                        <div className="flex items-start gap-2">
                          <span aria-hidden="true" className="mt-0.5 text-[#525252]">
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </span>
                          <div>
                            <p className="font-medium text-[#141414]">{item.item_name}</p>
                            <p className="mt-0.5 text-[12px] text-[#525252]">
                              {CATEGORY_LABELS[item.category] ?? item.category}
                              {item.date ? ` · ${item.date}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 text-right align-middle text-[12.5px] text-[#525252] tabular-nums">
                        {item.quantity} × {formatINR(item.unit_price)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 text-right align-middle font-semibold text-[#141414] tabular-nums">
                        {formatINR(item.total_amount)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 align-middle">
                        <StatusBadge item={item} />
                      </td>

                      <td className="max-w-xs px-3 py-3 align-middle text-[12.5px] text-[#404040]">
                        <p className="line-clamp-2">{item.citation}</p>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-right align-middle tabular-nums">
                        {item.contestable_amount > 0 ? (
                          <span className="font-semibold text-rose-600">
                            -{formatINR(item.contestable_amount)}
                          </span>
                        ) : item.at_risk_deduction > 0 ? (
                          <span className="font-semibold text-amber-600">
                            -{formatINR(item.at_risk_deduction)}
                          </span>
                        ) : (
                          <span className="text-[12.5px] font-medium text-green-600">
                            {formatINR(item.verified_payable)}
                          </span>
                        )}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-[#F5F5F5]/60">
                        <td colSpan={6} className="px-4 py-3">
                          <div className="space-y-2 rounded-[14px] border border-[#EAEAEA] bg-white p-3.5 text-[13px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium text-[#141414]">
                                {item.citation}
                              </span>
                              <span className="font-mono text-[12px] text-[#525252]">
                                Payable: {formatINR(item.verified_payable)} · Flagged:{" "}
                                {formatINR(flaggedValue)}
                              </span>
                            </div>
                            <p className="text-[#404040]">{item.explanation}</p>
                            {item.doctor_note_suggestion && (
                              <div className="rounded-[14px] border border-sky-200 bg-sky-50/70 p-3 text-sky-950">
                                <p className="font-medium">
                                  Suggested Discharge Summary Note:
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
