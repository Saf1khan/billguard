import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  extractBillWithGemini,
  parseBillTextLocally,
} from "../src/lib/gemini-extractor";
import { POST } from "../src/app/api/audit/route";

describe("Local Text Extractor & Gemini Fallback", () => {
  it("parses structured and semi-structured Indian hospital bill lines", () => {
    const billText = [
      "Hospital: City Care Hospital",
      "Patient: Meera Kulkarni",
      "Private Room Rent (3 Days) | 3 | 7000 | 21000",
      "1. Admission & Registration Fee - Rs. 1,500",
      "2. Cotton & Gauze Swabs   1 x 850 = 850",
    ].join("\n");

    const parsed = parseBillTextLocally(billText, "Acute Gastroenteritis");
    assert.equal(parsed.hospital_name, "City Care Hospital");
    assert.equal(parsed.patient_name, "Meera Kulkarni");
    assert.equal(parsed.line_items.length, 3);
    assert.equal(parsed.line_items[0].category, "ROOM_RENT");
    assert.equal(parsed.line_items[0].total_amount, 21000);
    assert.equal(parsed.line_items[1].total_amount, 1500);
    assert.equal(parsed.line_items[2].total_amount, 850);
  });

  it("falls back cleanly to local-fallback when GEMINI_API_KEY is missing", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const res = await extractBillWithGemini({
        documents: [],
        pastedBillText: "Admission Fee - Rs. 1200",
        pastedDischargeText: "",
      });
      assert.equal(res.source, "local-fallback");
      assert.equal(res.data.line_items.length, 1);
      assert.equal(res.data.line_items[0].total_amount, 1200);
    } finally {
      if (prevKey !== undefined) {
        process.env.GEMINI_API_KEY = prevKey;
      }
    }
  });
});

describe("POST /api/audit Integration & Input Validation", () => {
  it("returns 200 and full audit report for sample mode", async () => {
    const req = new NextRequest("http://localhost:3000/api/audit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "sample", policyId: "preset-5l-1pct" }),
    });

    const res = await POST(req);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.totals.total_billed, 142800);
    assert.equal(json.totals.contestable_overcharges, 16450);
    assert.equal(json.line_items.length, 22);
  });

  it("returns 400 on malformed JSON body instead of 500", async () => {
    const req = new NextRequest("http://localhost:3000/api/audit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad-json",
    });

    const res = await POST(req);
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.ok(json.error);
  });

  it("returns 400 when pastedBillText is empty in text mode", async () => {
    const req = new NextRequest("http://localhost:3000/api/audit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "text", pastedBillText: "   " }),
    });

    const res = await POST(req);
    assert.equal(res.status, 400);
  });

  it("returns 400 when multipart FormData has no files and no text", async () => {
    const form = new FormData();
    form.append("mode", "upload");

    const req = new NextRequest("http://localhost:3000/api/audit", {
      method: "POST",
      body: form,
    });

    const res = await POST(req);
    assert.equal(res.status, 400);
  });
});
