import type { AuditReport, DisputePacket } from "@/types/audit";

function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

/**
 * Generates copy-ready dispute, clinical-note, and insurer-summary documents from an audit.
 *
 * @param report Audit data without a previously generated dispute packet.
 * @returns The formatted dispute letter, doctor checklist, and TPA cover note.
 * @remarks Empty overcharge or checklist arrays produce explanatory no-findings text.
 */
export function buildDisputePacket(report: Omit<AuditReport, "dispute_packet">): DisputePacket {
  const today = new Date(report.generated_at).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

  const overchargeItems = report.line_items.filter((i) => i.status === "HOSPITAL_OVERCHARGE");
  const roomRiskItems = report.line_items.filter((i) => i.status === "ROOM_CAP_RISK");

  const overchargeLines =
    overchargeItems.length > 0
      ? overchargeItems
          .map(
            (item, idx) =>
              `${idx + 1}. ${item.item_name} — Billed: ${formatINR(item.total_amount)}\n   Citation: ${item.citation}\n   Reason: ${item.explanation}`
          )
          .join("\n\n")
      : "No unbundled IRDAI Annexure-I overcharges detected.";

  const roomClauseSection = report.room_rent_analysis.cap_breached
    ? `\n3. ROOM RENT TARIFF RECONCILIATION:\nOur policy (${report.policy.name}) carries a room rent cap of ${formatINR(report.policy.room_rent_cap_per_day)}/day. The provisional bill reflects ${formatINR(report.room_rent_analysis.billed_room_rent_per_day)}/day, triggering a ${report.room_rent_analysis.proportionate_deduction_pct}% proportionate deduction risk (${formatINR(report.room_rent_analysis.proportionate_deduction_amount)} total exposure). We kindly request a hospital tariff adjustment/discount to align room rent with our eligible category or issue a clear breakup excluding non-medical overheads.`
    : "";

  const dispute_letter = `Date: ${today}
Audit Reference: ${report.audit_id}

To,
The Medical Superintendent / Head of Billing & TPA Desk
${report.hospital_name}

Subject: Pre-Discharge Itemized Bill Review & Request for Removal of Non-Payable / Unbundled Charges (IRDAI Annexure-I)
Patient Name: ${report.patient_name} | Admission: ${report.admission_date} to ${report.discharge_date} | Diagnosis: ${report.diagnosis}

Dear Sir/Madam,

We are grateful for the medical care provided during this hospitalization. Prior to final billing settlement and TPA claim submission, we conducted a line-by-line review of the provisional bill totaling ${formatINR(report.totals.total_billed)} against IRDAI Guidelines on Standardization in Health Insurance (Annexure-I: Lists I–IV).

We respectfully request revision and removal of the following unbundled consumables, room/OT-subsumed items, and hospital administrative overheads totaling ${formatINR(report.totals.contestable_overcharges)}:

${overchargeLines}
${roomClauseSection}

Summary of Requested Bill Revision:
• Original Provisional Bill Total: ${formatINR(report.totals.total_billed)}
• Less: IRDAI Non-Payable / Unbundled Charges: ${formatINR(report.totals.contestable_overcharges)}
• Revised Gross Medical Bill (Pre-TPA): ${formatINR(report.totals.total_billed - report.totals.contestable_overcharges)}

Kindly issue a revised itemized bill prior to final discharge settlement so that both the patient family and TPA can process the claim smoothly without avoidable post-discharge queries.

Thank you for your prompt cooperation.

Sincerely,
Caregiver / Authorized Representative for ${report.patient_name}`;

  const doctor_checklist_text =
    report.doctor_checklist.length > 0
      ? `PRE-DISCHARGE DOCTOR AMENDMENT CHECKLIST
Patient: ${report.patient_name} | Hospital: ${report.hospital_name}
Total Claim Value Protected by Notes: ${formatINR(
          report.doctor_checklist.reduce((s, d) => s + d.amount, 0)
        )}

Please request the treating consultant / resident to add the following clinical indications into the Final Discharge Summary BEFORE signing off for TPA submission:

${report.doctor_checklist
  .map(
    (entry, idx) =>
      `[ ] ${idx + 1}. ${entry.item_name} (${formatINR(entry.amount)})\n    Gap Detected: ${entry.missing_justification}\n    Suggested 1-2 Sentence Note to Add:\n    "${entry.suggested_note}"`
  )
  .join("\n\n")}`
      : `PRE-DISCHARGE DOCTOR AMENDMENT CHECKLIST
No missing clinical justification flags were detected for high-cost diagnostics or reserve medications in the Discharge Summary.`;

  const tpa_cover_note = `TPA / INSURER PRE-SUBMISSION SUMMARY (${report.audit_id})
Policy: ${report.policy.name} (${report.policy.insurer})
Sum Insured: ${formatINR(report.policy.sum_insured)} | Room Cap: ${
    report.policy.room_rent_cap_per_day > 0
      ? `${formatINR(report.policy.room_rent_cap_per_day)}/day`
      : "No Fixed Cap"
  }
Total Billed: ${formatINR(report.totals.total_billed)}
Contestable Hospital Overcharges Removed: ${formatINR(report.totals.contestable_overcharges)}
Proportionate / Documentation Risk Exposure: ${formatINR(report.totals.at_risk_deductions)} (${roomRiskItems.length} room-cap items, ${report.doctor_checklist.length} clinical note items)
Verified Net Payable Baseline: ${formatINR(report.totals.verified_payable)}`;

  return {
    dispute_letter,
    doctor_checklist_text,
    tpa_cover_note,
  };
}
