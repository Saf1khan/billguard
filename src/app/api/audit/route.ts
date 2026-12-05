import { NextRequest, NextResponse } from "next/server";
import { POLICY_PRESETS, SAMPLE_CONTEXT_NOTE, SAMPLE_EMERGENCY_CASE } from "@/data/sample-case";
import { resolvePolicy, runDeterministicAudit } from "@/lib/audit-engine";
import { extractBillWithGemini, type InputDocument } from "@/lib/gemini-extractor";

export const runtime = "nodejs";

const MAX_TEXT_LENGTH = 50_000;
const MAX_UPLOAD_FILES = 10;

function sanitizeTextInput(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, MAX_TEXT_LENGTH);
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";

    // Mode 1: JSON body (e.g. Sample Emergency Case or structured text audit)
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
        contextNote: body.contextNote,
      });

      return NextResponse.json(report);
    }

    // Mode 2: Multipart FormData (Real multi-file upload + optional text/policy)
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
    const pastedDischargeText = sanitizeTextInput(formData.get("pastedDischargeText")?.toString());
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

      const mimeType = entry.type || "application/octet-stream";
      const isTextLike =
        mimeType.startsWith("text/") ||
        /\.(txt|csv|md|json)$/i.test(entry.name);

      if (isTextLike) {
        const textContent = await entry.text();
        documents.push({
          name: entry.name,
          mimeType: "text/plain",
          textContent,
        });
      } else {
        const arrayBuf = await entry.arrayBuffer();
        const base64Data = Buffer.from(arrayBuf).toString("base64");
        documents.push({
          name: entry.name,
          mimeType,
          base64Data,
        });
      }
    }

    if (documents.length === 0 && !pastedBillText.trim()) {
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
    const message = error instanceof Error ? error.message : "Unexpected audit error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
