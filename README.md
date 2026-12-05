# BillGuard

**Pre-Discharge Hospital Bill & IRDAI Annexure-I Audit Engine**

> **Challenge Vertical:** **Societal Benefit** — Healthcare Billing Transparency & Patient Financial Protection

---

## 1. Problem Statement & Approach

During inpatient hospitalization in India, families and hospital TPA desks face two costly financial traps hours before discharge:

1. **Illegal Unbundled Hospital Overcharges:** Consumables, nursing/RMO fees, and administrative overheads mandated by **IRDAI Master Circular Annexure-I (Lists I–IV)** as subsumed inside Room Rent, Surgery/OT, or Hospital Tariffs are billed separately.
2. **Preventable Insurance Deductions:** Claims suffer 20–40% deductions from **Room-Rent Proportionate Deduction** cascades or missing clinical justification in the Discharge Summary for high-cost diagnostics (e.g., HRCT Chest, MRI) and reserve antibiotics.

**BillGuard** eliminates guesswork by combining **structured multimodal extraction** with a **100% deterministic TypeScript audit engine**:
- **Pass 1 — IRDAI Annexure-I Unbundling Audit:** Matches itemized charges against 56 structured Indian hospital billing rules across Lists I–IV ([`src/data/irdai-rules.json`](src/data/irdai-rules.json)), respecting optional **Consumables Rider** coverage (which waives List I optional items while keeping Lists II–IV illegal unbundling flagged).
- **Pass 2 — Room-Rent Proportionate Deduction Calculator:** Evaluates non-ICU room rent against policy caps, exempting ICU-only stays, and computes exact proportionate deduction exposure across Doctor, Surgery/OT, and Diagnostic fees.
- **Pass 3 — Clinical Necessity Cross-Check:** Audits high-cost scans and reserve medications against documented clinical indications in the Discharge Summary, generating copy-ready 1–2 sentence doctor amendment notes.

---

## 2. System Architecture & How It Works

```text
Hospital Bill (PDF / Camera Photo / Text) + Discharge Summary + Policy Preset
        │
        ▼
[src/lib/gemini-extractor.ts]
  • @google/genai with strict responseSchema JSON extraction
  • Reads GEMINI_MODEL (default: gemini-flash-latest)
  • Automatic Flash fallback chain → local deterministic parser fallback
        │
        ▼
[src/lib/audit-engine.ts]  (Pure TypeScript — Zero LLM Math)
  • IRDAI Annexure-I Lists I–IV rule matching + Consumables Rider logic
  • Room-rent cap & proportionate deduction calculation (ICU-exempt)
  • Clinical necessity cross-check against discharge notes
        │
        ▼
[src/lib/packet-generator.ts]
  • Printable Billing Desk Dispute Letter + Doctor Note Checklist + TPA Summary
```

---

## 3. Key Assumptions Made

- **Regulatory Baseline:** Rules follow IRDAI Master Circular on Standardization in Health Insurance (Annexure-I Lists I–IV). List II/III/IV items are flagged only when their required parent tariff (Room/ICU, OT/Surgery, etc.) is billed or when marked always non-payable.
- **Proportionate Deduction Scope:** Standard Indian retail health policies apply proportionate deductions on associated medical fees (`DOCTOR_FEES`, `SURGERY_OT`, `DIAGNOSTICS`) when non-ICU room rent exceeds the daily cap, while ICU-only stays are exempt from general room-cap proportionate cuts.
- **Deterministic Financial Invariant:** Every audited bill enforces `total_billed === verified_payable + contestable_overcharges + at_risk_deductions` with zero double-counting across passes.
- **Offline & API-Key Resilience:** If `GEMINI_API_KEY` is unset or all Gemini Flash models are unavailable, the extractor falls back gracefully to `parseBillTextLocally` for pasted/text bills, and the 1-click **Load Sample Emergency Case** runs 100% locally.

---

## 4. How to Run Locally & Run Tests

### Install & Start Development Server

```bash
npm install
cp .env.example .env.local
```

Optionally configure `.env.local` for live PDF/image OCR:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-flash-latest
```

Start the app:

```bash
npm run dev
```

Open `http://localhost:3000` and click **Load Sample Emergency Case** (₹1,42,800 · 22 line items) for an instant 1-click walkthrough, or upload/capture a bill via the **Upload & Camera** tab.

### Run Automated Tests, Linter & Production Build

```bash
npm test       # Runs Node built-in test runner (node --test) across unit & API integration tests
npm run lint   # Runs Next.js ESLint checks
npm run build  # Verifies TypeScript types & Next.js production bundle
```
