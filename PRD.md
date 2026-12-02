# Product Requirements Document (PRD): BillGuard
**Version:** 1.1  
**Target Platform:** Web Application (Desktop & Mobile Responsive)  
**Hackathon Alignment:** PromptWars x UDTech India — Unstructured Inputs to Verified, Life/Finance-Saving Actions  

---

## 1. Problem Statement
During hospitalization in India, patients face two critical financial traps at discharge:
1. **Unbundled & Inflated Hospital Bills:** Hospitals routinely bill separately for items that IRDAI standardization rules mandate as subsumed inside Room Rent, OT/Surgery, or Overhead tariffs (e.g., admission kits, cotton, swabs, MRD fees, bio-medical waste).
2. **Preventable Insurance Deductions & Rejections:** Claims suffer 20–40% deductions due to missing clinical justification in the discharge summary or unflagged Room Rent proportionate deduction cascades. Patients only discover these at the billing counter hours before discharge.

## 2. Product Vision & Target Users
**BillGuard** is an evidence-backed pre-discharge audit engine that converts messy medical bills, discharge summaries, and insurance policies into a verified, line-by-line financial defense packet in under 15 seconds.

* **Primary User (B2C):** Family caregivers at the hospital billing desk prior to final settlement.
* **Secondary User (B2B SaaS):** Mid-sized hospital TPA/insurance desks auditing claims before submission to cut query rates and accelerate cash flow.

## 3. Core Functional Requirements (MVP)

### FR-1: Multimodal Messy Input Ingestion
* Accept unstructured uploads:
  * Itemized Hospital Bill (PDF or JPG/PNG photo).
  * Discharge Summary / Doctor Notes (PDF, image, or pasted text).
  * Health Insurance Policy Wording (PDF or quick-preset selector for standard Indian policies).
  * Optional Context Note (e.g., *"Patient stayed in a private room for 3 days; cashless claim partially deducted"*).
* **Zero-Friction Demo Mode:** Include a prominent **"Load Sample Emergency Case"** button that loads a realistic 22-line hospital bill, discharge summary, and ₹5L policy preset in one click.

### FR-2: Deterministic Audit Engine (Zero-Hallucination Rule Verification)
* Extract every line item (`item_name`, `category`, `quantity`, `unit_price`, `total_amount`) via Gemini structured outputs.
* Run **3 Deterministic Verification Passes** in pure TypeScript:
  1. **IRDAI Unbundling & Non-Payable Audit:** Match line items against a structured JSON ruleset of IRDAI Annexure-I (List I: Optional/Non-Payable, List II: Subsumed in Room Charges, List III: Subsumed in Procedure/OT, List IV: Subsumed in Hospital Overheads). Flag illegal unbundling when Room/OT fees are already billed.
  2. **Room-Rent Proportionate Deduction Calculator:** Detect if `billed_room_rent_per_day > policy_room_cap_per_day`. If breached (and not an ICU stay), compute the exact proportionate deduction percentage across associated medical/surgeon fees.
  3. **Clinical Necessity Cross-Check:** Verify high-cost diagnostics (MRI, CT, HRCT) and high-end antibiotics/implants against explicit clinical indications in the Discharge Summary. Flag missing justification notes before TPA submission.

### FR-3: Actionable Output & Defense Packet
* **Executive Audit Summary Cards:** Total Billed, Verified Payable, **Contestable Hospital Overcharges (₹)**, and **At-Risk Insurance Deductions (₹)**.
* **Interactive Line-Item Audit Table:** Filterable by `All`, `Hospital Overcharge`, `Missing Doctor Note`, and `Approved`. Each flagged item displays the **exact IRDAI rule citation** or **policy clause**.
* **1-Click Billing Desk Dispute Letter:** Auto-generates a polite, formal itemized challenge letter citing IRDAI guidelines ready to print/copy for the billing counter.
* **Doctor Discharge Amendment Checklist:** Generates exact 1–2 sentence clinical notes the family should request the treating doctor to add before discharge.

## 4. Non-Functional & Hackathon Constraints
* **Repository Size:** Strictly **< 10 MB** (target < 2 MB; zero heavy binary sample assets or local ML weights).
* **Git Architecture:** Single `main` branch, clean modular codebase.
* **Resilience:** Environment-configured Gemini model (`GEMINI_MODEL`) with automatic fallback chain so API extraction never fails on model version differences.