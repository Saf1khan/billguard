# Technical Design Document (TDR): BillGuard

## 1. Architecture Overview
BillGuard uses a **Hybrid Multimodal Extraction + Deterministic Rule Engine** pattern:
* **Frontend + API Layer:** Next.js 15 (App Router, TypeScript, Tailwind CSS, Lucide Icons) — unified single-repo architecture keeping repository footprint under **1.5 MB**.
* **AI Extraction Layer:** Google Gemini SDK (`@google/genai`) configured via `process.env.GEMINI_MODEL` (defaulting to `gemini-flash-latest` with automatic fallback across active Flash models) using **Structured Outputs (`responseSchema`)** to parse messy bills/images/PDFs into strict JSON.
* **Deterministic Verification Layer:** Pure TypeScript rule engine (`src/lib/audit-engine.ts`) executing exact math and deterministic lookups against `src/data/irdai-rules.json` (~35 KB) so financial calculations and IRDAI citations are 100% reproducible and immune to LLM arithmetic errors.

## 2. Environment Configuration (`.env.local` / `.env.example`)
```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-flash-latest

billguard/
├── PRD.md
├── TDR.md
├── package.json
├── next.config.ts
├── tsconfig.json
├── .env.example
└── src/
    ├── app/
    │   ├── layout.tsx
    │   ├── page.tsx                  # Main workspace + 1-click Sample Demo
    │   └── api/
    │       └── audit/
    │           └── route.ts          # Multimodal extraction + deterministic audit endpoint
    ├── components/
    │   ├── UploadZone.tsx            # Multi-file dropzone + policy preset + sample loader
    │   ├── AuditSummary.tsx          # Savings KPI cards, active model badge & room-cap alert
    │   ├── LineItemTable.tsx         # Filterable ledger with IRDAI citations & status badges
    │   └── ActionPacketModal.tsx     # Printable Dispute Letter + Doctor Note Checklist
    ├── data/
    │   ├── irdai-rules.json          # Curated IRDAI Annexure-I Lists I-IV ruleset (~35 KB)
    │   └── sample-case.ts            # Lightweight TypeScript mock bill + discharge summary
    ├── lib/
    │   ├── gemini-extractor.ts       # Env-driven multimodal extractor with fallback chain
    │   ├── audit-engine.ts           # Deterministic unbundling, room-cap math & clinical check
    │   └── packet-generator.ts       # Generates formal dispute letter & doctor checklist
    └── types/
        └── audit.ts                  # Strict TypeScript interfaces for bills, rules & verdicts