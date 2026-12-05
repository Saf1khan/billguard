import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeRoomRentAnalysis,
  runDeterministicAudit,
} from "../src/lib/audit-engine";
import { POLICY_PRESETS, SAMPLE_EMERGENCY_CASE } from "../src/data/sample-case";
import type { ExtractedBillData, LineItem } from "../src/types/audit";

describe("Deterministic Audit Engine — IRDAI Lists I–IV, Rider & Room-Cap", () => {
  it("audits Sample Emergency Case with exact expected totals and invariant", () => {
    const report = runDeterministicAudit({
      extracted: SAMPLE_EMERGENCY_CASE,
      policy: POLICY_PRESETS[0],
      modelUsed: "sample-case-deterministic",
      extractionSource: "sample-case",
    });

    assert.equal(report.totals.total_billed, 142800);
    assert.equal(report.totals.contestable_overcharges, 16450);
    assert.equal(report.totals.at_risk_deductions, 35217);
    assert.equal(report.totals.verified_payable, 91133);
    assert.equal(
      report.totals.total_billed,
      report.totals.verified_payable +
        report.totals.contestable_overcharges +
        report.totals.at_risk_deductions
    );
    assert.equal(report.room_rent_analysis.cap_breached, true);
    assert.equal(report.room_rent_analysis.proportionate_deduction_pct, 33.33);
  });

  it("flags at least one item in each IRDAI List I, II, III, IV and keeps control items approved", () => {
    const report = runDeterministicAudit({
      extracted: SAMPLE_EMERGENCY_CASE,
      policy: POLICY_PRESETS[2], // No room cap so control items stay APPROVED
      modelUsed: "test-lists",
      extractionSource: "sample-case",
    });

    const list1 = report.line_items.filter(
      (i) => i.status === "HOSPITAL_OVERCHARGE" && i.matched_irdai_list === "LIST_I"
    );
    const list2 = report.line_items.filter(
      (i) => i.status === "HOSPITAL_OVERCHARGE" && i.matched_irdai_list === "LIST_II"
    );
    const list3 = report.line_items.filter(
      (i) => i.status === "HOSPITAL_OVERCHARGE" && i.matched_irdai_list === "LIST_III"
    );
    const list4 = report.line_items.filter(
      (i) => i.status === "HOSPITAL_OVERCHARGE" && i.matched_irdai_list === "LIST_IV"
    );

    assert.ok(list1.length >= 1, "Expected >= 1 List I flagged item");
    assert.ok(list2.length >= 1, "Expected >= 1 List II flagged item");
    assert.ok(list3.length >= 1, "Expected >= 1 List III flagged item");
    assert.ok(list4.length >= 1, "Expected >= 1 List IV flagged item");

    const meropenem = report.line_items.find((i) => i.id === "ITEM-010");
    const stent = report.line_items.find((i) => i.id === "ITEM-012");
    assert.equal(meropenem?.status, "APPROVED");
    assert.equal(stent?.status, "APPROVED");
  });

  it("shifts LIST_I items to APPROVED when consumablesRider is true while keeping Lists II-IV flagged", () => {
    const offReport = runDeterministicAudit({
      extracted: SAMPLE_EMERGENCY_CASE,
      policy: { ...POLICY_PRESETS[0], consumablesRider: false },
      modelUsed: "test-rider-off",
      extractionSource: "sample-case",
    });
    const onReport = runDeterministicAudit({
      extracted: SAMPLE_EMERGENCY_CASE,
      policy: { ...POLICY_PRESETS[0], consumablesRider: true },
      modelUsed: "test-rider-on",
      extractionSource: "sample-case",
    });

    assert.equal(offReport.totals.contestable_overcharges, 16450);
    assert.equal(onReport.totals.contestable_overcharges, 15200);

    const welcomeKit = onReport.line_items.find((i) => i.id === "ITEM-014");
    const mrd = onReport.line_items.find((i) => i.id === "ITEM-015");
    const cotton = onReport.line_items.find((i) => i.id === "ITEM-017");
    const admission = onReport.line_items.find((i) => i.id === "ITEM-013");

    assert.equal(welcomeKit?.status, "APPROVED");
    assert.equal(mrd?.status, "HOSPITAL_OVERCHARGE");
    assert.equal(cotton?.status, "HOSPITAL_OVERCHARGE");
    assert.equal(admission?.status, "HOSPITAL_OVERCHARGE");
  });

  it("computes room-rent deductions for exceeding, exact-cap, below-cap, rounding, and ICU-only cases", () => {
    // Below cap (4,000 vs 5,000)
    const below = computeRoomRentAnalysis(
      [{ id: "R1", item_name: "Ward", category: "ROOM_RENT", quantity: 2, unit_price: 4000, total_amount: 8000 }],
      POLICY_PRESETS[0]
    );
    assert.equal(below.analysis.cap_breached, false);
    assert.equal(below.proportionateRatio, 0);

    // Exact boundary (5,000 vs 5,000)
    const exact = computeRoomRentAnalysis(
      [{ id: "R2", item_name: "Twin", category: "ROOM_RENT", quantity: 2, unit_price: 5000, total_amount: 10000 }],
      POLICY_PRESETS[0]
    );
    assert.equal(exact.analysis.cap_breached, false);
    assert.equal(exact.proportionateRatio, 0);

    // Rounding check (6,000 vs 5,000 -> 16.67%)
    const rounded = runDeterministicAudit({
      extracted: {
        ...SAMPLE_EMERGENCY_CASE,
        line_items: [
          { id: "R3", item_name: "Private", category: "ROOM_RENT", quantity: 1, unit_price: 6000, total_amount: 6000 },
          { id: "D3", item_name: "Surgeon", category: "DOCTOR_FEES", quantity: 1, unit_price: 10000, total_amount: 10000 },
        ],
      },
      policy: POLICY_PRESETS[0],
      modelUsed: "test-round",
      extractionSource: "sample-case",
    });
    assert.equal(rounded.room_rent_analysis.proportionate_deduction_pct, 16.67);
    assert.equal(
      rounded.totals.total_billed,
      rounded.totals.verified_payable +
        rounded.totals.contestable_overcharges +
        rounded.totals.at_risk_deductions
    );

    // ICU-only exempt
    const icuReport = runDeterministicAudit({
      extracted: {
        ...SAMPLE_EMERGENCY_CASE,
        line_items: [
          { id: "ICU-1", item_name: "ICU Bed", category: "ICU", quantity: 3, unit_price: 14000, total_amount: 42000 },
          { id: "DOC-1", item_name: "Intensivist", category: "DOCTOR_FEES", quantity: 3, unit_price: 2000, total_amount: 6000 },
        ],
      },
      policy: POLICY_PRESETS[0],
      modelUsed: "test-icu",
      extractionSource: "sample-case",
    });
    assert.equal(icuReport.room_rent_analysis.is_icu_stay, true);
    assert.equal(icuReport.room_rent_analysis.cap_breached, false);
    assert.equal(icuReport.totals.at_risk_deductions, 0);
  });

  it("detects missing vs documented clinical indication for HRCT Chest", () => {
    const hrctItem: LineItem = {
      id: "HRCT-1",
      item_name: "HRCT Chest Scan",
      category: "DIAGNOSTICS",
      quantity: 1,
      unit_price: 6500,
      total_amount: 6500,
    };

    const missingNote = runDeterministicAudit({
      extracted: {
        ...SAMPLE_EMERGENCY_CASE,
        diagnosis: "Acute Gastritis",
        discharge_summary_text: "Abdominal pain and vomiting.",
        clinical_indications: [],
        line_items: [hrctItem],
      },
      policy: POLICY_PRESETS[2],
      modelUsed: "test-clin-miss",
      extractionSource: "sample-case",
    });
    assert.equal(missingNote.line_items[0].status, "MISSING_DOCTOR_NOTE");
    assert.equal(missingNote.doctor_checklist.length, 1);

    const documented = runDeterministicAudit({
      extracted: {
        ...SAMPLE_EMERGENCY_CASE,
        diagnosis: "Community Acquired Pneumonia",
        discharge_summary_text: "SpO2 desaturation to 87% on room air with bilateral crepitations.",
        clinical_indications: ["Hypoxia SpO2 87%"],
        line_items: [hrctItem],
      },
      policy: POLICY_PRESETS[2],
      modelUsed: "test-clin-ok",
      extractionSource: "sample-case",
    });
    assert.equal(documented.line_items[0].status, "APPROVED");
    assert.equal(documented.doctor_checklist.length, 0);
  });

  it("enforces financial invariant across generated cases and handles empty/negative inputs safely", () => {
    const cases: ExtractedBillData[] = [
      { ...SAMPLE_EMERGENCY_CASE, line_items: [] },
      {
        ...SAMPLE_EMERGENCY_CASE,
        line_items: [
          { id: "N1", item_name: "Credit", category: "OTHER", quantity: 0, unit_price: -500, total_amount: -500 },
        ],
      },
      {
        ...SAMPLE_EMERGENCY_CASE,
        line_items: [
          { id: "R", item_name: "Deluxe Room", category: "ROOM_RENT", quantity: 4, unit_price: 9000, total_amount: 36000 },
          { id: "O", item_name: "OT Charges", category: "SURGERY_OT", quantity: 1, unit_price: 33333, total_amount: 33333 },
          { id: "M", item_name: "MRD Charges", category: "OVERHEADS", quantity: 1, unit_price: 1500, total_amount: 1500 },
        ],
      },
    ];

    for (const c of cases) {
      const r = runDeterministicAudit({
        extracted: c,
        policy: POLICY_PRESETS[0],
        modelUsed: "test-inv",
        extractionSource: "sample-case",
      });
      assert.equal(
        r.totals.total_billed,
        r.totals.verified_payable + r.totals.contestable_overcharges + r.totals.at_risk_deductions
      );
    }
  });
});
