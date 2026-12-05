/** Categories assigned to normalized hospital bill lines; unknown extracted values become `OTHER`. */
export type BillCategory =
  | "ROOM_RENT"
  | "ICU"
  | "SURGERY_OT"
  | "DOCTOR_FEES"
  | "DIAGNOSTICS"
  | "PHARMACY"
  | "CONSUMABLES"
  | "IMPLANT"
  | "OVERHEADS"
  | "OTHER";

/** Identifier for one of the four IRDAI Annexure-I lists. */
export type IrdaiListType = "LIST_I" | "LIST_II" | "LIST_III" | "LIST_IV";

/** Possible audit classifications; line allocations may be partial for room-cap risk. */
export type AuditFlagStatus =
  | "APPROVED"
  | "HOSPITAL_OVERCHARGE"
  | "MISSING_DOCTOR_NOTE"
  | "ROOM_CAP_RISK";

/**
 * Normalized line item from an invoice.
 * Date and raw source text are optional and may be absent from manual or local extraction.
 */
export interface LineItem {
  id: string;
  item_name: string;
  category: BillCategory;
  quantity: number;
  unit_price: number;
  total_amount: number;
  date?: string;
  raw_text?: string;
}

/**
 * Policy configuration used by the audit engine.
 * A zero room cap means uncapped; the optional consumables rider only affects List I.
 */
export interface PolicyConfig {
  id: string;
  name: string;
  insurer: string;
  sum_insured: number;
  room_rent_cap_per_day: number;
  icu_cap_per_day: number;
  copay_percent: number;
  proportionate_deduction_applies: boolean;
  consumablesRider?: boolean;
  clause_ref: string;
  description: string;
}

/** Curated IRDAI rule, including aliases and any parent tariff categories required for matching. */
export interface IrdaiRule {
  id: string;
  canonical_name: string;
  list: IrdaiListType;
  list_label: string;
  annexure_item_no: string;
  requires_parent_category: BillCategory[];
  always_non_payable: boolean;
  aliases: string[];
  citation: string;
  explanation: string;
  dispute_action: string;
}

/**
 * Audited bill line with its status, citations, explanation, and financial allocation.
 * A room-cap risk line can have both payable and at-risk amounts.
 */
export interface AuditedLineItem extends LineItem {
  status: AuditFlagStatus;
  verdict_label: string;
  contestable_amount: number;
  at_risk_deduction: number;
  verified_payable: number;
  citation: string;
  explanation: string;
  matched_rule_id?: string;
  matched_irdai_list?: IrdaiListType;
  doctor_note_suggestion?: string;
}

/**
 * Room-rent cap result and proportionate deduction details.
 * No cap breach is reported for empty room-rent data, uncapped policies, or ICU-only stays.
 */
export interface RoomRentAnalysis {
  room_days_billed: number;
  billed_room_rent_per_day: number;
  policy_room_cap_per_day: number;
  is_icu_stay: boolean;
  cap_breached: boolean;
  excess_room_rent_total: number;
  proportionate_deduction_pct: number;
  proportionate_deduction_amount: number;
  affected_categories: BillCategory[];
  clause_citation: string;
  explanation: string;
}

/** Suggested clinical documentation for a bill line missing justification. */
export interface DoctorChecklistItem {
  item_id: string;
  item_name: string;
  amount: number;
  missing_justification: string;
  suggested_note: string;
}

/**
 * Extracted and normalized bill metadata, clinical context, and line items.
 * stated_bill_total is optional and does not replace the sum of line-item amounts.
 */
export interface ExtractedBillData {
  hospital_name: string;
  patient_name: string;
  admission_date: string;
  discharge_date: string;
  stay_days: number;
  diagnosis: string;
  discharge_summary_text: string;
  clinical_indications: string[];
  line_items: LineItem[];
  stated_bill_total?: number;
}

/** Extraction output with provenance and warnings; local/sample paths may be used without Gemini. */
export interface ExtractionResult {
  data: ExtractedBillData;
  modelUsed: string;
  source: "gemini" | "local-fallback" | "sample-case";
  warnings: string[];
}

/**
 * Aggregate bill allocation totals and audit counts.
 * total_billed reconciles to verified_payable, contestable_overcharges, and at_risk_deductions.
 */
export interface AuditTotals {
  total_billed: number;
  verified_payable: number;
  contestable_overcharges: number;
  at_risk_deductions: number;
  total_potential_savings: number;
  flagged_count: number;
  approved_count: number;
}

/** Generated dispute letter, doctor checklist, and insurer cover note. */
export interface DisputePacket {
  dispute_letter: string;
  doctor_checklist_text: string;
  tpa_cover_note: string;
}

/**
 * Complete audit result with extracted data, financial allocation, and generated action packet.
 * Line-level allocations reconcile to billed amounts; extraction warnings may be empty.
 */
export interface AuditReport {
  audit_id: string;
  generated_at: string;
  modelUsed: string;
  extraction_source: "gemini" | "local-fallback" | "sample-case";
  extraction_warnings: string[];
  hospital_name: string;
  patient_name: string;
  admission_date: string;
  discharge_date: string;
  stay_days: number;
  diagnosis: string;
  discharge_summary_text: string;
  context_note?: string;
  policy: PolicyConfig;
  totals: AuditTotals;
  room_rent_analysis: RoomRentAnalysis;
  line_items: AuditedLineItem[];
  doctor_checklist: DoctorChecklistItem[];
  dispute_packet: DisputePacket;
}
