"use client";

import React, { useMemo } from "react";
import { Info } from "lucide-react";
import type { AuditFlagStatus, AuditReport, IrdaiListType } from "@/types/audit";

interface AuditSummaryProps {
  report: AuditReport;
  onOpenPacketModal: (defaultTab?: "letter" | "checklist" | "tpa") => void;
  onFilterLedger?: (filter: "ALL" | "AT_RISK" | AuditFlagStatus) => void;
}

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

/**
 * Summarizes audited totals, room-cap status, IRDAI findings, and clinical gaps.
 *
 * @param props Audit report and callbacks to open packet tabs or filter the ledger.
 * @returns An audit summary section; empty findings render zero-state labels.
 * @remarks Extraction warnings are included only when present on the report.
 */
const AuditSummary = React.memo(function AuditSummary({
  report,
  onOpenPacketModal,
  onFilterLedger,
}: AuditSummaryProps) {
  const { totals, room_rent_analysis: room } = report;

  const savingsPct =
    totals.total_billed > 0
      ? ((totals.total_potential_savings / totals.total_billed) * 100).toFixed(1)
      : "0.0";

  const { list1, list2, list3, list4 } = useMemo(() => {
    const calc = (listType: IrdaiListType) => {
      const matched = report.line_items.filter(
        (i) => i.status === "HOSPITAL_OVERCHARGE" && i.matched_irdai_list === listType
      );
      return {
        count: matched.length,
        amount: matched.reduce((acc, i) => acc + i.contestable_amount, 0),
      };
    };
    return {
      list1: calc("LIST_I"),
      list2: calc("LIST_II"),
      list3: calc("LIST_III"),
      list4: calc("LIST_IV"),
    };
  }, [report.line_items]);

  return (
    <section aria-label="Audit summary" aria-live="polite" className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* CARD 1: Financial Defense Overview */}
        <section className="card-surface flex flex-col p-[18px]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[14px] font-medium text-[#525252]">Total Provisional Bill</div>
              <div className="mt-1.5 text-[28px] font-medium leading-none tracking-[-0.02em] text-[#141414] tabular-nums">
                {formatINR(totals.total_billed)}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12.5px] text-[#525252]">
                <span className="inline-flex h-6 items-center whitespace-nowrap rounded-full bg-green-100 px-2.5 text-[12px] font-semibold text-green-700 tabular-nums">
                  ↓ {savingsPct}% ({formatINR(totals.total_potential_savings)})
                </span>
                <span>potential savings</span>
              </div>
            </div>
            <span className="font-mono text-[12px] font-medium text-[#707070]">
              {report.audit_id}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onOpenPacketModal("letter")}
              className="h-11 rounded-2xl bg-gradient-to-b from-[#2A2A2A] to-[#141414] px-4 text-[14.5px] font-medium text-white shadow-[0_2px_8px_rgba(20,20,20,0.2)] transition-all hover:-translate-y-[0.5px] hover:from-[#363636] hover:to-[#141414] hover:shadow-[0_4px_12px_rgba(20,20,20,0.28)]"
            >
              Dispute Letter
            </button>
            <button
              type="button"
              onClick={() => onOpenPacketModal("checklist")}
              className="h-11 rounded-2xl border border-[#EAEAEA] bg-[#F5F5F5] px-4 text-[14.5px] font-medium text-[#141414] transition-all hover:border-[#D4D4D4] hover:bg-[#EAEAEA]/80"
            >
              Doctor Notes
            </button>
          </div>

          <div className="mt-4 flex-1 rounded-[20px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-2.5">
            <div className="mb-2.5 flex items-center justify-between px-1">
              <span className="text-[13px] font-medium text-[#141414]">Audit Breakdown</span>
              <span className="text-[12px] font-medium text-[#525252]">
                {report.line_items.length} items
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onFilterLedger?.("APPROVED")}
                aria-label={`Filter ledger by Verified Payable items (${formatINR(totals.verified_payable)})`}
                className="rounded-[14px] border border-[#EAEAEA] bg-white p-2.5 text-left transition-all hover:-translate-y-[1px] hover:border-[#D4D4D4] hover:shadow-sm"
              >
                <div className="text-[12.5px] font-medium text-[#525252]">Payable</div>
                <div className="mt-2 text-[14px] font-semibold text-[#141414] tabular-nums">
                  {formatINR(totals.verified_payable)}
                </div>
                <div className="mt-1.5 text-[11.5px] font-medium text-green-600">Verified →</div>
              </button>

              <button
                type="button"
                onClick={() => onFilterLedger?.("HOSPITAL_OVERCHARGE")}
                aria-label={`Filter ledger by IRDAI Overcharges (${formatINR(totals.contestable_overcharges)})`}
                className="rounded-[14px] border border-[#EAEAEA] bg-white p-2.5 text-left transition-all hover:-translate-y-[1px] hover:border-[#D4D4D4] hover:shadow-sm"
              >
                <div className="text-[12.5px] font-medium text-[#525252]">Overcharge</div>
                <div className="mt-2 text-[14px] font-semibold text-[#141414] tabular-nums">
                  {formatINR(totals.contestable_overcharges)}
                </div>
                <div className="mt-1.5 text-[11.5px] font-medium text-rose-600">IRDAI Lists →</div>
              </button>

              <button
                type="button"
                onClick={() => onFilterLedger?.("AT_RISK")}
                aria-label={`Filter ledger by At Risk Deductions (${formatINR(totals.at_risk_deductions)})`}
                className="rounded-[14px] border border-[#EAEAEA] bg-white p-2.5 text-left transition-all hover:-translate-y-[1px] hover:border-[#D4D4D4] hover:shadow-sm"
              >
                <div className="text-[12.5px] font-medium text-[#525252]">At Risk</div>
                <div className="mt-2 text-[14px] font-semibold text-[#141414] tabular-nums">
                  {formatINR(totals.at_risk_deductions)}
                </div>
                <div className="mt-1.5 text-[11.5px] font-medium text-amber-600">Cap &amp; Notes →</div>
              </button>
            </div>
          </div>
        </section>

        {/* CARD 2: Room-Rent Cap & IRDAI Unbundling */}
        <section className="card-surface flex flex-col p-[18px]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[14px] font-medium text-[#525252]">Room Tariff vs Cap</div>
              <div className="mt-1.5 text-[28px] font-medium leading-none tracking-[-0.02em] text-[#141414] tabular-nums">
                {room.room_days_billed > 0
                  ? `${formatINR(room.billed_room_rent_per_day)}/day`
                  : room.is_icu_stay
                    ? "ICU Only"
                    : "N/A"}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12.5px] text-[#525252]">
                {room.cap_breached ? (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-[#C23B12] tabular-nums">
                    <span className="size-2 rounded-full bg-[#E0461A]" />
                    {room.proportionate_deduction_pct}% prop. risk
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-green-700">
                    <span className="size-2 rounded-full bg-green-500" />
                    Within Cap
                  </span>
                )}
                <span className="text-[#B0B0B0]">·</span>
                <span>
                  {room.policy_room_cap_per_day > 0
                    ? `cap ${formatINR(room.policy_room_cap_per_day)}/day`
                    : "no fixed cap"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenPacketModal("tpa")}
              className="inline-flex h-8 items-center whitespace-nowrap rounded-xl border border-[#EAEAEA] bg-[#F5F5F5] px-3 text-[12.5px] font-medium text-[#141414] transition-colors hover:bg-[#EAEAEA]"
            >
              TPA Summary
            </button>
          </div>

          <div className="mt-4 flex-1 rounded-[20px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-2.5">
            <div className="mb-2.5 flex items-center justify-between px-1">
              <span className="text-[13px] font-medium text-[#141414]">
                IRDAI Annexure-I Unbundling
              </span>
              <span className="text-[12px] font-medium text-[#525252]">Lists I–IV</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-[14px] border border-[#EAEAEA] bg-white p-2.5">
                <div className="text-[12.5px] font-medium text-[#525252]">List I · Optional</div>
                <div className="mt-1.5 text-[14px] font-semibold text-[#141414] tabular-nums">
                  {formatINR(list1.amount)}
                </div>
                <div className="mt-1 text-[11.5px] text-[#525252]">{list1.count} item(s)</div>
              </div>

              <div className="rounded-[14px] border border-[#EAEAEA] bg-white p-2.5">
                <div className="text-[12.5px] font-medium text-[#525252]">List II · Room</div>
                <div className="mt-1.5 text-[14px] font-semibold text-[#141414] tabular-nums">
                  {formatINR(list2.amount)}
                </div>
                <div className="mt-1 text-[11.5px] text-[#525252]">{list2.count} item(s)</div>
              </div>

              <div className="rounded-[14px] border border-[#EAEAEA] bg-white p-2.5">
                <div className="text-[12.5px] font-medium text-[#525252]">List III · OT</div>
                <div className="mt-1.5 text-[14px] font-semibold text-[#141414] tabular-nums">
                  {formatINR(list3.amount)}
                </div>
                <div className="mt-1 text-[11.5px] text-[#525252]">{list3.count} item(s)</div>
              </div>

              <div className="rounded-[14px] border border-[#EAEAEA] bg-white p-2.5">
                <div className="text-[12.5px] font-medium text-[#525252]">List IV · Admin</div>
                <div className="mt-1.5 text-[14px] font-semibold text-[#141414] tabular-nums">
                  {formatINR(list4.amount)}
                </div>
                <div className="mt-1 text-[11.5px] text-[#525252]">{list4.count} item(s)</div>
              </div>
            </div>
          </div>
        </section>

        {/* CARD 3: Clinical Justification & Claim Readiness */}
        <section className="card-surface flex flex-col p-[18px] md:col-span-2 xl:col-span-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[14px] font-medium text-[#525252]">
                Clinical Justification
              </div>
              <div className="mt-1.5 text-[28px] font-medium leading-none tracking-[-0.02em] text-[#141414] tabular-nums">
                {report.doctor_checklist.length === 0
                  ? "All Verified"
                  : `${report.doctor_checklist.length} Note Needed`}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12.5px] text-[#525252]">
                {report.doctor_checklist.length === 0 ? (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-green-700">
                    <span className="size-2 rounded-full bg-green-500" />
                    Ready for TPA
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-[#C23B12] tabular-nums">
                    <span className="size-2 rounded-full bg-[#E0461A]" />
                    {formatINR(
                      report.doctor_checklist.reduce((s, d) => s + d.amount, 0)
                    )}{" "}
                    protected
                  </span>
                )}
                <span className="text-[#B0B0B0]">·</span>
                <span>pre-discharge addendum</span>
              </div>
            </div>

            {report.doctor_checklist.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenPacketModal("checklist")}
                className="inline-flex h-8 items-center whitespace-nowrap rounded-xl bg-gradient-to-b from-[#2A2A2A] to-[#141414] px-3 text-[12.5px] font-medium text-white shadow-sm transition-all hover:from-[#363636] hover:to-[#141414]"
              >
                Add Note
              </button>
            )}
          </div>

          <div className="mt-4 flex-1 rounded-[20px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-2.5">
            <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
              <span className="whitespace-nowrap text-[13px] font-medium text-[#141414]">
                Discharge Summary Gaps
              </span>
              <span className="whitespace-nowrap text-[12px] font-medium text-[#525252]">
                {report.doctor_checklist.length} flagged
              </span>
            </div>

            {report.doctor_checklist.length === 0 ? (
              <div className="rounded-[14px] border border-[#EAEAEA] bg-white p-3 text-[13px]">
                <div className="font-medium text-[#141414]">No clinical gaps flagged</div>
                <div className="mt-1 text-[12px] text-green-600">
                  All diagnostics &amp; reserve antibiotics are documented
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {report.doctor_checklist.slice(0, 2).map((entry) => (
                  <div
                    key={entry.item_id}
                    onClick={() => onOpenPacketModal("checklist")}
                    className="cursor-pointer rounded-[14px] border border-[#EAEAEA] bg-white p-3 transition-colors hover:border-[#141414]/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-medium text-[#141414]">
                        {entry.item_name}
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-[#141414] tabular-nums">
                        {formatINR(entry.amount)}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[12px] text-[#525252]">
                      Missing clinical indication in Discharge Summary
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {report.extraction_warnings.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[20px] border border-[#EAEAEA] bg-white px-4 py-3 text-[12.5px] text-[#525252] shadow-soft"
        >
          <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#525252]" />
          <div className="space-y-0.5">
            {report.extraction_warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        </div>
      )}
    </section>
  );
});

export default AuditSummary;
