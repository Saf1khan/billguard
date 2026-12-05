import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeRoomRentAnalysis,
  runDeterministicAudit,
} from "../src/lib/audit-engine";
import { POLICY_PRESETS, SAMPLE_EMERGENCY_CASE } from "../src/data/sample-case";
import type { ExtractedBillData, LineItem } from "../src/types/audit";

describe("Deterministic Audit Engine — IRDAI Annexure-I & Room-Cap Math", () => {
  it("audits Sample Emergency Case with exact financial invariant", () => {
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
    assert.equal(report.doctor_checklist.length, 1);
    assert.equal(report.doctor_checklist[0].item_name, "HRCT Chest / High-Resolution CT Thorax");
  });

  it("shifts LIST_I items to APPROVED when consumablesRider is true while keeping Lists II-IV flagged", () => {
    const report = runDeterministicAudit({
      extracted: SAMPLE_EMERGENCY_CASE,
      policy: { ...POLICY_PRESETS[0], consumablesRider: true },
      modelUsed: "test-rider",
      extractionSource: "sample-case",
    });

    const welcomeKit = report.line_items.find((i) => i.id === "ITEM-014");
    assert.ok(welcomeKit);
    assert.equal(welcomeKit.status, "APPROVED");
    assert.equal(welcomeKit.verified_payable, 1250);
    assert.equal(report.totals.contestable_overcharges, 15200);
  });

  it("exempts ICU-only stays from general non-ICU room-rent proportionate deductions", () => {
    const icuOnly: ExtractedBillData = {
      ...SAMPLE_EMERGENCY_CASE,
      line_items: [
        {
          id: "ICU-1",
          item_name: "ICU Bed & Monitoring",
          category: "ICU",
          quantity: 3,
          unit_price: 14000,
          total_amount: 42000,
        },
        {
          id: "DOC-1",
          item_name: "Intensivist Fee",
          category: "DOCTOR_FEES",
          quantity: 3,
          unit_price: 2000,
          total_amount: 6000,
        },
      ],
    };

    const report = runDeterministicAudit({
      extracted: icuOnly,
      policy: POLICY_PRESETS[0],
      modelUsed: "test-icu",
      extractionSource: "sample-case",
    });

    assert.equal(report.room_rent_analysis.is_icu_stay, true);
    assert.equal(report.room_rent_analysis.cap_breached, false);
    assert.equal(report.totals.at_risk_deductions, 0);
    assert.equal(report.totals.verified_payable, 48000);
  });

  it("handles room-rent boundary values and zero-day division safety", () => {
    const exactBoundary: LineItem[] = [
      {
        id: "R-1",
        item_name: "Semi-Private Room",
        category: "ROOM_RENT",
        quantity: 2,
        unit_price: 5000,
        total_amount: 10000,
      },
    ];
    const boundaryResult = computeRoomRentAnalysis(exactBoundary, POLICY_PRESETS[0]);
    assert.equal(boundaryResult.analysis.cap_breached, false);
    assert.equal(boundaryResult.proportionateRatio, 0);

    const emptyRoomResult = computeRoomRentAnalysis([], POLICY_PRESETS[0]);
    assert.equal(emptyRoomResult.analysis.billed_room_rent_per_day, 0);
    assert.equal(emptyRoomResult.analysis.cap_breached, false);
  });

  it("handles empty line items and clamps negative/zero values safely", () => {
    const edgeBill: ExtractedBillData = {
      ...SAMPLE_EMERGENCY_CASE,
      line_items: [
        {
          id: "NEG-1",
          item_name: "Adjustment Credit",
          category: "OTHER",
          quantity: 0,
          unit_price: -500,
          total_amount: -500,
        },
      ],
    };

    const edgeReport = runDeterministicAudit({
      extracted: edgeBill,
      policy: POLICY_PRESETS[0],
      modelUsed: "test-edge",
      extractionSource: "sample-case",
    });
    assert.equal(edgeReport.totals.total_billed, 0);
    assert.equal(edgeReport.totals.verified_payable, 0);

    const emptyReport = runDeterministicAudit({
      extracted: { ...SAMPLE_EMERGENCY_CASE, line_items: [] },
      policy: POLICY_PRESETS[0],
      modelUsed: "test-empty",
      extractionSource: "sample-case",
    });
    assert.equal(emptyReport.totals.total_billed, 0);
    assert.equal(emptyReport.line_items.length, 0);
  });
});
