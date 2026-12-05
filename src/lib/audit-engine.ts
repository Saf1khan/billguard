import irdaiRulesJson from "@/data/irdai-rules.json";
import type {
  AuditedLineItem,
  AuditReport,
  BillCategory,
  DoctorChecklistItem,
  ExtractedBillData,
  IrdaiRule,
  LineItem,
  PolicyConfig,
  RoomRentAnalysis,
} from "@/types/audit";
import { buildDisputePacket } from "@/lib/packet-generator";

const IRDAI_RULES = irdaiRulesJson as IrdaiRule[];

interface ClinicalNecessityRule {
  id: string;
  label: string;
  itemPattern: RegExp;
  minAmount: number;
  categories: BillCategory[];
  justificationKeywords: RegExp;
  missingSummary: string;
  suggestedNote: string;
}

const CLINICAL_NECESSITY_RULES: ClinicalNecessityRule[] = [
  {
    id: "CLIN-HRCT-CHEST",
    label: "HRCT Chest / CT Thorax",
    itemPattern: /\b(hrct|ct\s*chest|ct\s*thorax|high\s*resolution\s*ct)\b/i,
    minAmount: 2500,
    categories: ["DIAGNOSTICS"],
    justificationKeywords:
      /\b(spo2|hypoxia|hypoxemia|desaturation|dyspnea|breathlessness|shortness of breath|tachypnea|crepitations|rhonchi|pneumonia|consolidation|pleural effusion|ards|pulmonary|infiltrate|ground.?glass|covid|respiratory distress|hrct|ct thorax|ct chest)\b/i,
    missingSummary:
      "HRCT Chest / CT Thorax billed without documented respiratory symptoms, hypoxia (SpO2 drop), abnormal chest auscultation, or chest X-ray abnormality in the Discharge Summary.",
    suggestedNote:
      "Patient had persistent tachypnea / SpO2 desaturation to __% on room air with bilateral basal crepitations; HRCT Chest was clinically indicated to rule out secondary bacterial pneumonia / acute lung injury.",
  },
  {
    id: "CLIN-MRI",
    label: "MRI Scan",
    itemPattern: /\b(mri\s*brain|mri\s*spine|mri\s*knee|mri\s*abdomen|mri\s*scan|\bmri\b)\b/i,
    minAmount: 3500,
    categories: ["DIAGNOSTICS"],
    justificationKeywords:
      /\b(neurolog|deficit|weakness|seizure|altered sensorium|gcs|papilledema|radiculopathy|disc|cord compression|stroke|infarct|hemorrhage|vertigo|meningitis|mri)\b/i,
    missingSummary:
      "High-cost MRI imaging billed without documented focal neurological deficit, red-flag clinical signs, or specialist indication in the Discharge Summary.",
    suggestedNote:
      "In view of acute neurological signs (persistent headache / focal weakness / sensory deficit), urgent MRI was ordered to exclude intracranial pathology or acute ischemia.",
  },
  {
    id: "CLIN-CT-ABD",
    label: "CT Abdomen / Pelvis / KUB",
    itemPattern: /\b(cect\s*abdomen|ct\s*abdomen|ct\s*kub|ct\s*pelvis|ct\s*whole\s*abdomen)\b/i,
    minAmount: 3000,
    categories: ["DIAGNOSTICS"],
    justificationKeywords:
      /\b(tenderness|guarding|rigidity|rebound|peritonitis|appendic|pancreatitis|cholecyst|obstruction|perforation|abscess|ascites|hematuria|hydronephrosis|usg inconclusive|cect|ct abdomen)\b/i,
    missingSummary:
      "CECT / CT Abdomen billed without documented peritoneal signs, localized abdominal tenderness, or inconclusive USG findings in the Discharge Summary.",
    suggestedNote:
      "Patient presented with severe right-quadrant tenderness and guarding with inconclusive bedside USG; CECT Abdomen was clinically necessary to rule out acute perforation / intra-abdominal collection.",
  },
  {
    id: "CLIN-ECHO-CARDIAC",
    label: "2D Echo / Cardiac Biomarker Panel",
    itemPattern: /\b(2d\s*echo|echocardiogram|troponin|nt.?probnp|cardiac\s*panel)\b/i,
    minAmount: 1800,
    categories: ["DIAGNOSTICS"],
    justificationKeywords:
      /\b(chest pain|angina|tachycardia|bradycardia|arrhythmia|st elevation|t wave|ecg change|murmur|cardiomegaly|hypotension|shock|myocarditis|echo|ejection fraction|lvef|troponin)\b/i,
    missingSummary:
      "Cardiac imaging/biomarker billed without documented chest pain, ECG abnormality, hemodynamic instability, or cardiac indication in the Discharge Summary.",
    suggestedNote:
      "Due to persistent tachycardia / transient hypotension and non-specific ST-T changes on ECG, 2D Echocardiography & cardiac biomarkers were performed to evaluate left ventricular function and rule out septic cardiomyopathy.",
  },
  {
    id: "CLIN-RESERVE-ABX",
    label: "Reserve / Higher-Generation Antibiotic or Antifungal",
    itemPattern:
      /\b(meropenem|colistin|polymyxin|tigecycline|teicoplanin|vancomycin|linezolid|piperacillin|tazobactam|caspofungin|micafungin|voriconazole)\b/i,
    minAmount: 2500,
    categories: ["PHARMACY"],
    justificationKeywords:
      /\b(culture|sensitivity|sepsis|septic shock|neutropenia|tlc|procalcitonin|pct|crp|fever spike|non.?responsive|escalat|esbl|mrsa|mdr|blood culture|urine culture|empirical)\b/i,
    missingSummary:
      "Reserve broad-spectrum antimicrobial billed without documented culture sensitivity report, rising inflammatory markers (CRP/Procalcitonin), or clinical non-response to first-line therapy.",
    suggestedNote:
      "Patient had persistent high-grade fever spikes (>102°F) with elevated CRP / Procalcitonin and leukocytosis despite initial empirical therapy; IV antibiotic escalation was clinically warranted pending blood/urine culture sensitivity.",
  },
  {
    id: "CLIN-ALBUMIN-BIOLOGIC",
    label: "Human Albumin / IVIG / Biologics",
    itemPattern: /\b(albumin|immunoglobulin|ivig|infliximab|tocilizumab|rituximab)\b/i,
    minAmount: 3000,
    categories: ["PHARMACY"],
    justificationKeywords:
      /\b(serum albumin|hypoalbuminemia|ascites|third spacing|anasarca|capillary leak|edema|albumin <)\b/i,
    missingSummary:
      "Human Albumin / specialized biologic billed without documented serum albumin level (<2.5 g/dL), third-spacing, or clinical indication in the Discharge Summary.",
    suggestedNote:
      "Lab investigations showed significant hypoalbuminemia (Serum Albumin __ g/dL) with capillary leak / pedal edema; IV Human Albumin infusion was administered for intravascular volume stabilization.",
  },
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchAlias(normalizedItem: string, alias: string): boolean {
  const normAlias = normalizeText(alias);
  if (!normAlias) return false;
  // Require word boundaries so short aliases don't match unrelated substrings
  const escaped = normAlias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`, "i");
  return regex.test(normalizedItem);
}

/**
 * Resolves a preset with optional room-cap and consumables-rider overrides.
 *
 * @param presets Available policy presets; the first is used when the ID is missing or unknown.
 * @param policyId Optional preset identifier.
 * @param customCapStr Optional non-negative numeric cap; `"0"` disables the room cap.
 * @param consumablesRider Whether List I items are covered by a rider.
 * @returns A policy copy with valid overrides applied.
 * @remarks Invalid, non-finite, or negative cap strings are ignored. `presets` must not be empty.
 */
export function resolvePolicy(
  presets: PolicyConfig[],
  policyId?: string | null,
  customCapStr?: string | null,
  consumablesRider?: boolean
): PolicyConfig {
  const base = presets.find((p) => p.id === policyId) ?? presets[0];

  let resolved: PolicyConfig = {
    ...base,
    consumablesRider: Boolean(consumablesRider),
  };

  if (customCapStr !== undefined && customCapStr !== null && customCapStr !== "") {
    const customCap = Number(customCapStr);
    if (!Number.isNaN(customCap) && Number.isFinite(customCap) && customCap >= 0) {
      resolved = {
        ...resolved,
        room_rent_cap_per_day: customCap,
        proportionate_deduction_applies: customCap > 0,
        name:
          customCap === 0
            ? `${base.name} (No Room Cap Override)`
            : `${base.name} (Custom Cap: ₹${customCap.toLocaleString("en-IN")}/day)`,
      };
    }
  }
  return resolved;
}

/**
 * Matches a bill line against applicable IRDAI Annexure-I rules.
 *
 * @param item Bill line to classify.
 * @param presentCategories Categories present on the bill, for parent-tariff rule conditions.
 * @returns The best match by longest matching alias, or `null` when no rule applies.
 * @remarks Room rent, ICU, implants, and genuine prescription medications are excluded from matching.
 */
export function findMatchingIrdaiRule(
  item: LineItem,
  presentCategories: Set<BillCategory>
): IrdaiRule | null {
  // Never flag primary clinical categories like ROOM_RENT, ICU, IMPLANT, DIAGNOSTICS (except gel/monitoring),
  // or actual prescription drugs (PHARMACY) unless it's explicitly a handling/dispensing fee or kit.
  if (item.category === "ROOM_RENT" || item.category === "ICU" || item.category === "IMPLANT") {
    return null;
  }

  const normalizedName = normalizeText(item.item_name);

  // Guard: genuine medicine injections/tablets shouldn't match "iv injection charges"
  const looksLikeActualMedication =
    item.category === "PHARMACY" &&
    /\b(inj|tab|cap|syp|ivf|amp|vial|mg|mcg|gm|ml)\b/i.test(item.item_name) &&
    !/\b(handling|dispensing|service|administration|kit|sanitizer|sterillium|betadine|spirit|glove|syringe|needle|cannula|diaper|cotton|gauze)\b/i.test(
      item.item_name
    );

  if (looksLikeActualMedication) {
    return null;
  }

  let bestRule: IrdaiRule | null = null;
  let bestScore = 0;

  for (const rule of IRDAI_RULES) {
    const parentSatisfied =
      rule.always_non_payable ||
      rule.requires_parent_category.length === 0 ||
      rule.requires_parent_category.some((cat) => presentCategories.has(cat));

    if (!parentSatisfied) continue;

    for (const alias of rule.aliases) {
      if (matchAlias(normalizedName, alias)) {
        const score = alias.length;
        if (score > bestScore) {
          bestScore = score;
          bestRule = rule;
        }
      }
    }
  }

  return bestRule;
}

function checkClinicalNecessity(
  item: LineItem,
  dischargeText: string
): ClinicalNecessityRule | null {
  for (const rule of CLINICAL_NECESSITY_RULES) {
    if (!rule.categories.includes(item.category)) continue;
    if (item.total_amount < rule.minAmount) continue;
    if (!rule.itemPattern.test(item.item_name)) continue;

    if (!rule.justificationKeywords.test(dischargeText)) {
      return rule;
    }
  }
  return null;
}

/**
 * Computes room-cap analysis and the proportionate-deduction ratio for associated fees.
 *
 * @param lineItems Bill lines; non-positive room quantities count as one day.
 * @param policy Room cap and proportionate-deduction policy settings.
 * @returns Analysis details and a ratio, which is zero when no applicable breach exists.
 * @remarks Empty room data, uncapped policies, and ICU-only stays do not trigger a proportionate deduction.
 */
export function computeRoomRentAnalysis(
  lineItems: LineItem[],
  policy: PolicyConfig
): {
  analysis: RoomRentAnalysis;
  proportionateRatio: number;
} {
  const roomItems = lineItems.filter((i) => i.category === "ROOM_RENT");
  const icuItems = lineItems.filter((i) => i.category === "ICU");

  const roomDaysBilled = roomItems.reduce((acc, i) => acc + (i.quantity > 0 ? i.quantity : 1), 0);
  const totalRoomBilled = roomItems.reduce(
    (acc, i) => acc + Math.max(0, Number(i.total_amount) || 0),
    0
  );

  const isPureIcuStay = roomItems.length === 0 && icuItems.length > 0;
  const billedPerDay =
    roomDaysBilled > 0 ? Math.round((totalRoomBilled / roomDaysBilled) * 100) / 100 : 0;

  const affectedCategories: BillCategory[] = ["DOCTOR_FEES", "SURGERY_OT", "DIAGNOSTICS"];

  const capBreached =
    !isPureIcuStay &&
    policy.proportionate_deduction_applies &&
    policy.room_rent_cap_per_day > 0 &&
    roomDaysBilled > 0 &&
    billedPerDay > policy.room_rent_cap_per_day;

  if (!capBreached) {
    return {
      proportionateRatio: 0,
      analysis: {
        room_days_billed: roomDaysBilled,
        billed_room_rent_per_day: billedPerDay,
        policy_room_cap_per_day: policy.room_rent_cap_per_day,
        is_icu_stay: isPureIcuStay,
        cap_breached: false,
        excess_room_rent_total: 0,
        proportionate_deduction_pct: 0,
        proportionate_deduction_amount: 0,
        affected_categories: [],
        clause_citation: policy.clause_ref,
        explanation: isPureIcuStay
          ? "ICU-only hospitalization: standard non-ICU room rent proportionate deduction does not apply."
          : policy.room_rent_cap_per_day === 0
            ? "Policy has no fixed room-rent cap; proportionate deduction does not apply."
            : `Billed room rent (₹${billedPerDay.toLocaleString("en-IN")}/day) is within policy cap (₹${policy.room_rent_cap_per_day.toLocaleString("en-IN")}/day).`,
      },
    };
  }

  const ratio =
    billedPerDay > 0 ? (billedPerDay - policy.room_rent_cap_per_day) / billedPerDay : 0;
  const pct = Number((ratio * 100).toFixed(2));
  const excessRoomTotal = Math.round((billedPerDay - policy.room_rent_cap_per_day) * roomDaysBilled);

  return {
    proportionateRatio: ratio,
    analysis: {
      room_days_billed: roomDaysBilled,
      billed_room_rent_per_day: billedPerDay,
      policy_room_cap_per_day: policy.room_rent_cap_per_day,
      is_icu_stay: false,
      cap_breached: true,
      excess_room_rent_total: excessRoomTotal,
      proportionate_deduction_pct: pct,
      proportionate_deduction_amount: 0, // Populated deterministically from audited items
      affected_categories: affectedCategories,
      clause_citation: policy.clause_ref,
      explanation: `Room rent billed at ₹${billedPerDay.toLocaleString("en-IN")}/day exceeds policy cap of ₹${policy.room_rent_cap_per_day.toLocaleString("en-IN")}/day. Under standard Indian policy proportionate deduction clauses, the insurer can deduct ${pct}% across associated medical/doctor/diagnostic charges unless upgraded via room downgrade or waiver.`,
    },
  };
}

/**
 * Audits extracted bill data with deterministic IRDAI, room-cap, and clinical-necessity checks.
 *
 * @param params Extracted data, policy, extraction provenance, and optional report metadata.
 * @returns Audit report with reconciled financial totals and one audited result per input line.
 * @remarks Empty bills produce zero financial totals; invalid/non-positive quantities are normalized
 * before auditing. A line's billed amount is partitioned across payable, overcharge, and at-risk values.
 *
 * Verification passes (each line receives at most one primary disposition):
 *  1. IRDAI Annexure-I Unbundling & Non-Payable Audit
 *  2. Room-Rent Proportionate Deduction Calculator
 *  3. Clinical Necessity Cross-Check against Discharge Summary
 */
export function runDeterministicAudit(params: {
  extracted: ExtractedBillData;
  policy: PolicyConfig;
  modelUsed: string;
  extractionSource: "gemini" | "local-fallback" | "sample-case";
  extractionWarnings?: string[];
  contextNote?: string;
  auditId?: string;
  generatedAt?: string;
}): AuditReport {
  const {
    extracted,
    policy,
    modelUsed,
    extractionSource,
    extractionWarnings = [],
    contextNote,
    auditId: customAuditId,
    generatedAt: customGeneratedAt,
  } = params;

  const sanitizedItems: LineItem[] = (extracted.line_items ?? []).map((rawItem, idx) => {
    const qty = Number(rawItem.quantity) > 0 ? Number(rawItem.quantity) : 1;
    const total = Math.max(0, Number(rawItem.total_amount) || 0);
    const unit =
      Number(rawItem.unit_price) > 0
        ? Number(rawItem.unit_price)
        : Math.round((total / qty) * 100) / 100;
    return {
      ...rawItem,
      id: rawItem.id || `ITEM-${String(idx + 1).padStart(3, "0")}`,
      item_name: String(rawItem.item_name || "Unnamed Line Item").trim(),
      quantity: qty,
      unit_price: unit,
      total_amount: total,
    };
  });

  const presentCategories = new Set<BillCategory>(sanitizedItems.map((i) => i.category));
  const combinedClinicalText = [
    extracted.diagnosis,
    extracted.discharge_summary_text,
    ...(extracted.clinical_indications ?? []),
  ]
    .filter(Boolean)
    .join(" | ");

  const { analysis: roomAnalysis, proportionateRatio } = computeRoomRentAnalysis(
    sanitizedItems,
    policy
  );

  const auditedItems: AuditedLineItem[] = [];
  const doctorChecklist: DoctorChecklistItem[] = [];
  let totalProportionateRisk = 0;

  for (const item of sanitizedItems) {
    // PASS 1: IRDAI Annexure-I Lookup
    const irdaiRule = findMatchingIrdaiRule(item, presentCategories);
    if (irdaiRule) {
      // List I (Optional/Non-Payable) becomes payable when Consumables Rider is active;
      // Lists II, III, IV remain illegal unbundling overcharges regardless of rider.
      if (policy.consumablesRider && irdaiRule.list === "LIST_I") {
        auditedItems.push({
          ...item,
          status: "APPROVED",
          verdict_label: "Covered (Consumables Rider)",
          contestable_amount: 0,
          at_risk_deduction: 0,
          verified_payable: item.total_amount,
          citation: `${irdaiRule.citation} — Waived by Consumables Rider`,
          explanation: `Normally non-payable under IRDAI List I, but covered under your policy's Consumables Rider.`,
          matched_rule_id: irdaiRule.id,
          matched_irdai_list: irdaiRule.list,
        });
        continue;
      }

      auditedItems.push({
        ...item,
        status: "HOSPITAL_OVERCHARGE",
        verdict_label: `Unbundled (${irdaiRule.list.replace("_", " ")})`,
        contestable_amount: item.total_amount,
        at_risk_deduction: 0,
        verified_payable: 0,
        citation: irdaiRule.citation,
        explanation: `${irdaiRule.explanation} Action: ${irdaiRule.dispute_action}`,
        matched_rule_id: irdaiRule.id,
        matched_irdai_list: irdaiRule.list,
      });
      continue;
    }

    // PASS 3 (prioritized over partial proportionate deduction on the same item so missing justification is actionable)
    const clinicalIssue = checkClinicalNecessity(item, combinedClinicalText);
    if (clinicalIssue) {
      const atRisk = item.total_amount;
      auditedItems.push({
        ...item,
        status: "MISSING_DOCTOR_NOTE",
        verdict_label: "Missing Clinical Justification",
        contestable_amount: 0,
        at_risk_deduction: atRisk,
        verified_payable: 0,
        citation: `TPA Medical Necessity Audit — ${clinicalIssue.label}`,
        explanation: clinicalIssue.missingSummary,
        doctor_note_suggestion: clinicalIssue.suggestedNote,
      });
      doctorChecklist.push({
        item_id: item.id,
        item_name: item.item_name,
        amount: item.total_amount,
        missing_justification: clinicalIssue.missingSummary,
        suggested_note: clinicalIssue.suggestedNote,
      });
      continue;
    }

    // PASS 2: Room-Rent Cap & Proportionate Deduction
    if (roomAnalysis.cap_breached) {
      if (item.category === "ROOM_RENT") {
        const qty = item.quantity > 0 ? item.quantity : 1;
        const allowedRoomTotal = Math.round(policy.room_rent_cap_per_day * qty);
        const excess = Math.max(0, item.total_amount - allowedRoomTotal);
        if (excess > 0) {
          totalProportionateRisk += excess;
          auditedItems.push({
            ...item,
            status: "ROOM_CAP_RISK",
            verdict_label: "Room Cap Exceeded",
            contestable_amount: 0,
            at_risk_deduction: excess,
            verified_payable: Math.max(0, item.total_amount - excess),
            citation: `${policy.clause_ref} (Cap: ₹${policy.room_rent_cap_per_day.toLocaleString("en-IN")}/day)`,
            explanation: `Billed at ₹${Math.round(item.total_amount / qty).toLocaleString("en-IN")}/day vs policy cap of ₹${policy.room_rent_cap_per_day.toLocaleString("en-IN")}/day. Excess ₹${excess.toLocaleString("en-IN")} is out-of-pocket unless room tariff is matched to policy entitlement.`,
          });
          continue;
        }
      }

      if (roomAnalysis.affected_categories.includes(item.category) && proportionateRatio > 0) {
        const propDeduction = Math.round(item.total_amount * proportionateRatio);
        if (propDeduction > 0) {
          totalProportionateRisk += propDeduction;
          auditedItems.push({
            ...item,
            status: "ROOM_CAP_RISK",
            verdict_label: `Proportionate Risk (${roomAnalysis.proportionate_deduction_pct}%)`,
            contestable_amount: 0,
            at_risk_deduction: propDeduction,
            verified_payable: Math.max(0, item.total_amount - propDeduction),
            citation: `${policy.clause_ref} — ${roomAnalysis.proportionate_deduction_pct}% Proportionate Deduction`,
            explanation: `Because room rent exceeded the ₹${policy.room_rent_cap_per_day.toLocaleString("en-IN")}/day cap, the TPA can apply a ${roomAnalysis.proportionate_deduction_pct}% proportionate deduction (₹${propDeduction.toLocaleString("en-IN")}) on this associated fee.`,
          });
          continue;
        }
      }
    }

    // Approved item
    auditedItems.push({
      ...item,
      status: "APPROVED",
      verdict_label: "Verified Payable",
      contestable_amount: 0,
      at_risk_deduction: 0,
      verified_payable: item.total_amount,
      citation: "IRDAI Standardized Tariff Compliant",
      explanation: "Valid clinical/medical charge compliant with IRDAI guidelines and documented clinical course.",
    });
  }

  roomAnalysis.proportionate_deduction_amount = totalProportionateRisk;

  const total_billed = auditedItems.reduce((s, i) => s + i.total_amount, 0);
  const contestable_overcharges = auditedItems.reduce((s, i) => s + i.contestable_amount, 0);
  const at_risk_deductions = auditedItems.reduce((s, i) => s + i.at_risk_deduction, 0);
  const verified_payable = auditedItems.reduce((s, i) => s + i.verified_payable, 0);
  const flagged_count = auditedItems.filter((i) => i.status !== "APPROVED").length;
  const approved_count = auditedItems.length - flagged_count;

  const auditId = customAuditId || `BG-${Date.now().toString(36).toUpperCase()}`;
  const generatedAt = customGeneratedAt || new Date().toISOString();

  const partialReport: Omit<AuditReport, "dispute_packet"> = {
    audit_id: auditId,
    generated_at: generatedAt,
    modelUsed,
    extraction_source: extractionSource,
    extraction_warnings: extractionWarnings,
    hospital_name: extracted.hospital_name,
    patient_name: extracted.patient_name,
    admission_date: extracted.admission_date,
    discharge_date: extracted.discharge_date,
    stay_days: extracted.stay_days,
    diagnosis: extracted.diagnosis,
    discharge_summary_text: extracted.discharge_summary_text,
    context_note: contextNote,
    policy,
    totals: {
      total_billed,
      verified_payable,
      contestable_overcharges,
      at_risk_deductions,
      total_potential_savings: contestable_overcharges + at_risk_deductions,
      flagged_count,
      approved_count,
    },
    room_rent_analysis: roomAnalysis,
    line_items: auditedItems,
    doctor_checklist: doctorChecklist,
  };

  return {
    ...partialReport,
    dispute_packet: buildDisputePacket(partialReport),
  };
}
