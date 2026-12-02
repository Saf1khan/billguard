import { NextRequest, NextResponse } from "next/server";
import { POLICY_PRESETS, SAMPLE_CONTEXT_NOTE, SAMPLE_EMERGENCY_CASE } from "@/data/sample-case";
import { runDeterministicAudit } from "@/lib/audit-engine";
import { extractBillWithGemini, type InputDocument } from "@/lib/gemini-extractor";
import type { PolicyConfig } from "@/types/audit";

export const runtime = "nodejs";

function resolvePolicy(policyId?: string | null, customCapStr?: string | null): PolicyConfig {
  const base =
    POLICY_PRESETS.find((p) => p.id === policyId) ?? POLICY_PRESETS[0];

  if (customCapStr !== undefined && customCapStr !== null && customCapStr !== "") {
    const customCap = Number(customCapStr);
    if (!Number.isNaN(customCap) && customCap >= 0) {
      return {
        ...base,
        room_rent_cap_per_day: customCap,
        proportionate_deduction_applies: customCap > 0,
        name:
          customCap === 0
            ? `${base.name} (No Room Cap Override)`
            : `${base.name} (Custom Cap: ₹${customCap.toLocaleString("en-IN")}/day)`,
      };
    }
  }
  return base;
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";

    // Mode 1: JSON body (e.g. Sample Emergency Case or structured text audit)
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as {
        mode?: "sample" | "text";
        policyId?: string;
        customRoomCap?: number | null;
        pastedBillText?: string;
        pastedDischargeText?: string;
        contextNote?: string;
      };

      const policy = resolvePolicy(
        body.policyId,
        body.customRoomCap !== undefined && body.customRoomCap !== null
          ? String(body.customRoomCap)
          : null
      );

      if (body.mode === "sample") {
        const report = runDeterministicAudit({
          extracted: SAMPLE_EMERGENCY_CASE,
          policy,
          modelUsed: "sample-case-deterministic",
          extractionSource: "sample-case",
          contextNote: body.contextNote || SAMPLE_CONTEXT_NOTE,
        });
        return NextResponse.json(report);
      }

      const extraction = await extractBillWithGemini({
        documents: [],
        pastedBillText: body.pastedBillText || "",
        pastedDischargeText: body.pastedDischargeText || "",
        contextNote: body.contextNote || "",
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
    const formData = await request.formData();
    const mode = formData.get("mode")?.toString();
    const policyId = formData.get("policyId")?.toString();
    const customCap = formData.get("customRoomCap")?.toString();
    const pastedBillText = formData.get("pastedBillText")?.toString() || "";
    const pastedDischargeText = formData.get("pastedDischargeText")?.toString() || "";
    const contextNote = formData.get("contextNote")?.toString() || "";

    const policy = resolvePolicy(policyId, customCap);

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

    const uploadedFiles = formData.getAll("files");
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
