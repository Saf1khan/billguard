# BillGuard

**Pre-Discharge Hospital Bill & IRDAI Annexure-I Audit Engine**

BillGuard converts unstructured Indian hospital bills, discharge summaries, and health insurance policy terms into a verified, line-by-line financial defense packet prior to final billing settlement.

---

## Problem & Solution

During hospitalization in India, families and TPA desks frequently discover two avoidable financial leaks only at the final billing counter:

1. **Illegal Unbundled Hospital Overcharges:** Consumables, nursing/RMO fees, and administrative overheads mandated as subsumed inside Room Rent, Surgery/OT, or Hospital Tariffs under **IRDAI Annexure-I (Lists I–IV)** are billed separately.
2. **Preventable Insurance Deductions:** Claims suffer 20–40% cuts from **Room-Rent Proportionate Deduction** cascades or missing clinical justification in the Discharge Summary for high-cost diagnostics (e.g., HRCT Chest, MRI) and reserve antibiotics.

**BillGuard** executes three deterministic verification passes before discharge:
- **Pass 1 — IRDAI Annexure-I Unbundling Audit:** Matches itemized charges against 56 structured Indian billing rules across Lists I–IV ([`src/data/irdai-rules.json`](src/data/irdai-rules.json)) with exact regulatory citations.
- **Pass 2 — Room-Rent Proportionate Deduction Calculator:** Detects non-ICU room-cap breaches and computes exact proportionate deduction exposure across associated doctor, OT, and diagnostic fees.
- **Pass 3 — Clinical Necessity Cross-Check:** Audits high-cost scans and reserve medications against documented clinical indications in the Discharge Summary, generating 1–2 sentence doctor amendment notes for missing justifications.

Every flagged audit produces a printable **Billing Desk Dispute Letter**, **Doctor Discharge Amendment Checklist**, and **TPA Reconciliation Summary**.

---

## Hybrid Architecture

BillGuard pairs **multimodal LLM extraction** with **100% deterministic TypeScript financial math** so billing calculations and IRDAI citations are reproducible and immune to LLM arithmetic drift:

```text
Hospital Bill (PDF/Photo/Text) + Discharge Summary + Policy Preset
        │
        ▼
[src/lib/gemini-extractor.ts]
  • @google/genai with strict responseSchema JSON extraction
  • Reads GEMINI_MODEL (default: gemini-flash-latest)
  • Automatic fallback: gemini-flash-latest → gemini-2.5-flash → gemini-2.0-flash
  • Local deterministic text parser fallback when GEMINI_API_KEY is unset
        │
        ▼
[src/lib/audit-engine.ts]  (Pure TypeScript — Zero LLM Math)
  • IRDAI Annexure-I Lists I–IV matching
  • Room-rent cap & proportionate deduction calculation
  • Clinical necessity cross-check against discharge notes
        │
        ▼
[src/lib/packet-generator.ts]
  • Itemized Hospital Dispute Letter + Doctor Note Checklist + TPA Cover Note
```

### Project Structure

```text
src/
├── app/
│   ├── api/audit/route.ts       # Multimodal extraction + deterministic audit endpoint
│   ├── layout.tsx               # App shell & metadata
│   └── page.tsx                 # Main workspace + 1-click Sample Demo
├── components/
│   ├── UploadZone.tsx           # Multi-file dropzone, policy presets & sample loader
│   ├── AuditSummary.tsx         # KPI cards, active model badge & room-cap alert
│   ├── LineItemTable.tsx        # Filterable ledger with IRDAI citations & verdicts
│   └── ActionPacketModal.tsx    # Printable Dispute Letter + Doctor Note Checklist
├── data/
│   ├── irdai-rules.json         # 56 curated IRDAI Annexure-I Lists I–IV rules
│   └── sample-case.ts           # 22-line emergency case (₹1,42,800) & policy presets
├── lib/
│   ├── gemini-extractor.ts      # Env-driven multimodal extractor with Flash fallback
│   ├── audit-engine.ts          # Deterministic unbundling, room-cap & clinical engine
│   └── packet-generator.ts      # Dispute letter & doctor amendment checklist builder
└── types/
    └── audit.ts                 # Strict TypeScript interfaces
```

---

## Quick Start & 1-Click Demo

### 1. Install & Run Locally

```bash
npm install
cp .env.example .env.local
```

Configure `.env.local` (optional for demo mode; required for PDF/image OCR):

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-flash-latest
```

Start the development server:

```bash
npm run dev
```

Open `http://localhost:3000`.

### 2. Test in 1 Click (Zero API Key Required)

Click **Load Sample Emergency Case** at the top of the workspace to audit a realistic 22-line emergency hospitalization bill (`₹1,42,800` total) containing:
- `₹16,450` in illegal IRDAI Annexure-I unbundled consumables and overheads across 10 items
- A Private Single Room cap breach (`₹7,500/day` billed vs `₹5,000/day` ₹5L policy cap, triggering a `33.33%` proportionate deduction risk)
- An `HRCT Chest` scan (`₹6,500`) missing clinical justification in the Discharge Summary
