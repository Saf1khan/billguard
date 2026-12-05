import { NextRequest, NextResponse } from "next/server";
import { POLICY_PRESETS, SAMPLE_CONTEXT_NOTE, SAMPLE_EMERGENCY_CASE } from "@/data/sample-case";
import { resolvePolicy, runDeterministicAudit } from "@/lib/audit-engine";
import { extractBillWithGemini, type InputDocument } from "@/lib/gemini-extractor";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_TEXT_LENGTH = 50_000;
const MAX_UPLOAD_FILES = 10;
const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB (under Vercel 4.5 MB limit)

const ALLOWED_BINARY_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const ALLOWED_TEXT_MIMES = new Set(["text/plain", "text/csv", "application/csv"]);

function sanitizeTextInput(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, MAX_TEXT_LENGTH);
}

/**
 * Verifies magic-byte signatures for PDF, PNG, JPEG, and WEBP uploads so spoofed
 * extensions or executables (.exe MZ header) are rejected before extraction.
 */
function hasValidMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 4) return false;
  if (mimeType === "application/pdf") {
    return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46; // %PDF
  }
  if (mimeType === "image/png") {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === "image/webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

/**
 * Rejects non-POST requests with 405 Method Not Allowed.
 */
export async function GET() {
  return NextResponse.json(
    { error: "Method not allowed. Use POST /api/audit." },
    { status: 405 }
  );
}

/**
 * Handles hospital bill extraction (sample, pasted text, or multipart file upload)
 * followed by deterministic IRDAI Annexure-I & room-cap auditing.
 */
export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      let body: {
        mode?: "sample" | "text";
        policyId?: string;
        customRoomCap?: number | null;
        consumablesRider?: boolean;
        pastedBillText?: string;
        pastedDischargeText?: string;
        contextNote?: string;
      };
      try {
        body = await request.json();
      } catch {
        return NextResponse.json(
          { error: "Invalid JSON request body." },
          { status: 400 }
        );
      }

      const policy = resolvePolicy(
        POLICY_PRESETS,
        body.policyId,
        body.customRoomCap !== undefined && body.customRoomCap !== null
          ? String(body.customRoomCap)
          : null,
        body.consumablesRider
      );

      const pastedBillText = sanitizeTextInput(body.pastedBillText);
      const pastedDischargeText = sanitizeTextInput(body.pastedDischargeText);
      const contextNote = sanitizeTextInput(body.contextNote);

      if (body.mode === "sample") {
        const report = runDeterministicAudit({
          extracted: SAMPLE_EMERGENCY_CASE,
          policy,
          modelUsed: "sample-case-deterministic",
          extractionSource: "sample-case",
          contextNote: contextNote || SAMPLE_CONTEXT_NOTE,
        });
        return NextResponse.json(report);
      }

      if (!pastedBillText) {
        return NextResponse.json(
          { error: "Please provide itemized bill text or upload bill files." },
          { status: 400 }
        );
      }

      const extraction = await extractBillWithGemini({
        documents: [],
        pastedBillText,
        pastedDischargeText,
        contextNote,
      });

      if (extraction.data.line_items.length === 0) {
        return NextResponse.json(
          {
            error:
              "Could not extract any bill line items from the provided text. Please paste itemized charges with ₹ amounts or upload bill files.",
            warnings: extraction.warnings,
          },
          { status: 422 }
        );
      }

      const report = runDeterministicAudit({
        extracted: extraction.data,
        policy,
        modelUsed: extraction.modelUsed,
        extractionSource: extraction.source,
        extractionWarnings: extraction.warnings,
        contextNote,
      });

      return NextResponse.json(report);
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart form data. Please upload valid files or paste text." },
        { status: 400 }
      );
    }

    const mode = formData.get("mode")?.toString();
    const policyId = formData.get("policyId")?.toString();
    const customCap = formData.get("customRoomCap")?.toString();
    const consumablesRider = formData.get("consumablesRider")?.toString() === "true";
    const pastedBillText = sanitizeTextInput(formData.get("pastedBillText")?.toString());
    const pastedDischargeText = sanitizeTextInput(
      formData.get("pastedDischargeText")?.toString()
    );
    const contextNote = sanitizeTextInput(formData.get("contextNote")?.toString());

    const policy = resolvePolicy(POLICY_PRESETS, policyId, customCap, consumablesRider);

    if (mode === "sample") {
      const report = runDeterministicAudit({
        extracted: SAMPLE_EMERGENCY_CASE,
        policy,
        modelUsed: "sample-case-deterministic",
        extractionSource: "sample-case",
        contextNote: contextNote || SAMPLE_CONTEXT_NOTE,
      });
      return NextResponse.json(report);
    }

    const uploadedFiles = formData.getAll("files").slice(0, MAX_UPLOAD_FILES);
    const documents: InputDocument[] = [];

    for (const entry of uploadedFiles) {
      if (!(entry instanceof File) || entry.size === 0) continue;

      if (entry.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { error: `File "${entry.name}" exceeds the 4 MB upload limit.` },
          { status: 413 }
        );
      }

      const mimeType = (entry.type || "").toLowerCase();
      const isTextExt = /\.(txt|csv)$/i.test(entry.name);
      const isTextLike = ALLOWED_TEXT_MIMES.has(mimeType) || (mimeType === "" && isTextExt);

      if (isTextLike) {
        const textContent = (await entry.text()).slice(0, MAX_TEXT_LENGTH);
        documents.push({
          name: entry.name,
          mimeType: "text/plain",
          textContent,
        });
        continue;
      }

      if (!ALLOWED_BINARY_MIMES.has(mimeType)) {
        return NextResponse.json(
          {
            error: `Unsupported file type for "${entry.name}". Allowed: PDF, PNG, JPEG, WEBP, TXT, CSV.`,
          },
          { status: 415 }
        );
      }

      const buf = Buffer.from(await entry.arrayBuffer());
      if (!hasValidMagicBytes(buf, mimeType)) {
        return NextResponse.json(
          {
            error: `File "${entry.name}" failed signature verification and does not match ${mimeType}.`,
          },
          { status: 400 }
        );
      }

      documents.push({
        name: entry.name,
        mimeType,
        base64Data: buf.toString("base64"),
      });
    }

    if (documents.length === 0 && !pastedBillText) {
      return NextResponse.json(
        { error: "Please upload at least one bill/discharge file or paste bill text." },
        { status: 400 }
      );
    }

    const extraction = await extractBillWithGemini({
      documents,
      pastedBillText,
      pastedDischargeText,
      contextNote,
    });

    if (extraction.data.line_items.length === 0) {
      return NextResponse.json(
        {
          error:
            "No bill line items could be extracted. Ensure GEMINI_API_KEY is configured for PDF/image OCR, or paste itemized bill text.",
          warnings: extraction.warnings,
        },
        { status: 422 }
      );
    }

    const report = runDeterministicAudit({
      extracted: extraction.data,
      policy,
      modelUsed: extraction.modelUsed,
      extractionSource: extraction.source,
      extractionWarnings: extraction.warnings,
      contextNote,
    });

    return NextResponse.json(report);
  } catch (error) {
    console.error("[/api/audit] Unhandled error:", error);
    return NextResponse.json(
      { error: "Unable to process the audit request. Please verify your inputs and try again." },
      { status: 500 }
    );
  }
}
