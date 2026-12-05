import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  extractBillWithGemini,
  parseBillTextLocally,
  validateAndNormalizeExtractedData,
} from "../src/lib/gemini-extractor";
import { GET, POST } from "../src/app/api/audit/route";

describe("Schema Validation, Mocked Gemini & Local Fallback", () => {
  it("accepts valid extraction payload and sanitizes negative amounts and zero quantities", () => {
    const valid = validateAndNormalizeExtractedData({
      hospital_name: "City Care",
      patient_name: "R. Rao",
      admission_date: "2026-11-01",
      discharge_date: "2026-11-03",
      stay_days: 2,
      diagnosis: "Viral Fever",
      discharge_summary_text: "Stable",
      clinical_indications: ["Fever"],
      line_items: [
        { item_name: "Room Rent", category: "ROOM_RENT", quantity: 0, unit_price: 4000, total_amount: -200 },
      ],
    });
    assert.equal(valid.line_items[0].quantity, 1);
    assert.equal(valid.line_items[0].total_amount, 4000);
  });

  it("rejects malformed, missing-field, and wrong-type extraction payloads", () => {
    assert.throws(() => validateAndNormalizeExtractedData(null));
    assert.throws(() => validateAndNormalizeExtractedData({ hospital_name: "X" }));
    assert.throws(() =>
      validateAndNormalizeExtractedData({ line_items: [{ item_name: "", total_amount: 100 }] })
    );
    assert.throws(() => validateAndNormalizeExtractedData({ line_items: ["bad"] }));
  });

  it("extracts cleanly using mocked Gemini runner without network calls", async () => {
    const mockedPayload = JSON.stringify({
      hospital_name: "Mocked Memorial",
      patient_name: "A. Verma",
      admission_date: "2026-11-10",
      discharge_date: "2026-11-12",
      stay_days: 2,
      diagnosis: "Dengue",
      discharge_summary_text: "Recovered",
      clinical_indications: ["Thrombocytopenia"],
      line_items: [
        { item_name: "Admission Fee", category: "OVERHEADS", quantity: 1, unit_price: 1000, total_amount: 1000 },
      ],
    });

    const result = await extractBillWithGemini({
      documents: [],
      pastedBillText: "Admission Fee - Rs. 1000",
      modelRunner: {
        async generateJson() {
          return mockedPayload;
        },
      },
    });

    assert.equal(result.source, "gemini");
    assert.equal(result.data.hospital_name, "Mocked Memorial");
    assert.equal(result.data.line_items[0].total_amount, 1000);
  });

  it("parses structured bill lines and falls back to local-fallback when GEMINI_API_KEY is unset", async () => {
    const billText = [
      "Hospital: City Care Hospital",
      "Patient: Meera Kulkarni",
      "Private Room Rent (3 Days) | 3 | 7000 | 21000",
      "1. Admission & Registration Fee - Rs. 1,500",
    ].join("\n");

    const parsed = parseBillTextLocally(billText, "Acute Gastroenteritis");
    assert.equal(parsed.line_items.length, 2);

    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const res = await extractBillWithGemini({
        documents: [],
        pastedBillText: "Admission Fee - Rs. 1200",
      });
      assert.equal(res.source, "local-fallback");
      assert.equal(res.data.line_items[0].total_amount, 1200);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  });
});

describe("API Route /api/audit — Method, Size, MIME, Magic-Byte & Validation", () => {
  it("returns 405 on unsupported GET method", async () => {
    const res = await GET();
    assert.equal(res.status, 405);
  });

  it("returns 200 for sample mode and 400 for malformed JSON or empty inputs", async () => {
    const okRes = await POST(
      new NextRequest("http://localhost:3000/api/audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "sample", policyId: "preset-5l-1pct" }),
      })
    );
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.totals.total_billed, 142800);

    const badJsonRes = await POST(
      new NextRequest("http://localhost:3000/api/audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not-json",
      })
    );
    assert.equal(badJsonRes.status, 400);

    const emptyTextRes = await POST(
      new NextRequest("http://localhost:3000/api/audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "text", pastedBillText: "   " }),
      })
    );
    assert.equal(emptyTextRes.status, 400);
  });

  it("rejects oversized files (>4 MB), unsupported MIME types (.exe), and spoofed magic bytes with 4xx", async () => {
    // 1. Oversized file (> 4 MB)
    const bigForm = new FormData();
    bigForm.append("mode", "upload");
    const bigBuf = new Uint8Array(4 * 1024 * 1024 + 10);
    bigForm.append("files", new File([bigBuf], "huge.pdf", { type: "application/pdf" }));
    const bigRes = await POST(
      new NextRequest("http://localhost:3000/api/audit", { method: "POST", body: bigForm })
    );
    assert.equal(bigRes.status, 413);

    // 2. Unsupported MIME type (.exe)
    const exeForm = new FormData();
    exeForm.append("mode", "upload");
    exeForm.append(
      "files",
      new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00])], "malware.exe", {
        type: "application/x-msdownload",
      })
    );
    const exeRes = await POST(
      new NextRequest("http://localhost:3000/api/audit", { method: "POST", body: exeForm })
    );
    assert.equal(exeRes.status, 415);

    // 3. Spoofed MIME (MZ executable bytes labeled as application/pdf)
    const spoofForm = new FormData();
    spoofForm.append("mode", "upload");
    spoofForm.append(
      "files",
      new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00])], "fake.pdf", {
        type: "application/pdf",
      })
    );
    const spoofRes = await POST(
      new NextRequest("http://localhost:3000/api/audit", { method: "POST", body: spoofForm })
    );
    assert.equal(spoofRes.status, 400);
  });
});
