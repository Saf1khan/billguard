import { GoogleGenAI, Type, type Schema } from "@google/genai";
import type { BillCategory, ExtractedBillData, ExtractionResult, LineItem } from "@/types/audit";

/**
 * Uploaded source document represented as text or base64-encoded binary data.
 *
 * @remarks Text documents may omit base64Data; binary documents need a MIME type and base64Data.
 */
export interface InputDocument {
  name: string;
  mimeType: string;
  base64Data?: string;
  textContent?: string;
}

const VALID_CATEGORIES: BillCategory[] = [
  "ROOM_RENT",
  "ICU",
  "SURGERY_OT",
  "DOCTOR_FEES",
  "DIAGNOSTICS",
  "PHARMACY",
  "CONSUMABLES",
  "IMPLANT",
  "OVERHEADS",
  "OTHER",
];

const BILL_EXTRACTION_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    hospital_name: { type: Type.STRING, description: "Name of the hospital" },
    patient_name: { type: Type.STRING, description: "Patient full name or anonymized label" },
    admission_date: { type: Type.STRING, description: "Admission date (YYYY-MM-DD or DD/MM/YYYY)" },
    discharge_date: { type: Type.STRING, description: "Discharge date (YYYY-MM-DD or DD/MM/YYYY)" },
    stay_days: { type: Type.NUMBER, description: "Total length of inpatient stay in days" },
    diagnosis: { type: Type.STRING, description: "Primary diagnosis from bill or discharge summary" },
    discharge_summary_text: {
      type: Type.STRING,
      description: "Full extracted text or clinical summary from the discharge summary / doctor notes",
    },
    clinical_indications: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Explicit clinical symptoms, vitals, and indications documented in discharge notes",
    },
    stated_bill_total: {
      type: Type.NUMBER,
      description: "Grand total printed on the hospital bill if visible",
    },
    line_items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          item_name: { type: Type.STRING, description: "Exact line item description from the bill" },
          category: {
            type: Type.STRING,
            enum: VALID_CATEGORIES,
            description: "Normalized billing category",
          },
          quantity: { type: Type.NUMBER, description: "Quantity or number of days/units" },
          unit_price: { type: Type.NUMBER, description: "Per-unit price in INR" },
          total_amount: { type: Type.NUMBER, description: "Line total amount in INR" },
          date: { type: Type.STRING, description: "Service date if specified" },
        },
        required: ["item_name", "category", "quantity", "unit_price", "total_amount"],
      },
    },
  },
  required: [
    "hospital_name",
    "patient_name",
    "admission_date",
    "discharge_date",
    "stay_days",
    "diagnosis",
    "discharge_summary_text",
    "clinical_indications",
    "line_items",
  ],
};

function sanitizeCategory(cat: string | undefined): BillCategory {
  if (cat && (VALID_CATEGORIES as string[]).includes(cat)) {
    return cat as BillCategory;
  }
  return "OTHER";
}

/**
 * Validates and normalizes an untrusted extraction payload into bill data.
 *
 * @param rawInput Untrusted JSON-like value returned by an extraction model.
 * @returns Normalized bill metadata and line items with safe scalar defaults.
 * @throws Error when the payload is not an object, line_items is not an array, or an item is malformed.
 * @remarks Non-positive quantities become one; negative or invalid totals become zero, and unknown
 * categories become `OTHER`.
 */
export function validateAndNormalizeExtractedData(rawInput: unknown): ExtractedBillData {
  if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
    throw new Error("Invalid extraction payload: expected JSON object.");
  }

  const raw = rawInput as Record<string, unknown>;
  if (!Array.isArray(raw.line_items)) {
    throw new Error("Invalid extraction payload: line_items must be an array.");
  }

  const items: LineItem[] = raw.line_items.map((entry, idx) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`Invalid line item at index ${idx}: expected object.`);
    }
    const item = entry as Record<string, unknown>;
    if (typeof item.item_name !== "string" || item.item_name.trim() === "") {
      throw new Error(`Invalid line item at index ${idx}: item_name is required.`);
    }
    const rawQty = Number(item.quantity);
    const qty = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1;

    const rawTotal = Number(item.total_amount);
    const total = Number.isFinite(rawTotal) && rawTotal >= 0 ? rawTotal : 0;

    const rawUnit = Number(item.unit_price);
    const unit =
      Number.isFinite(rawUnit) && rawUnit > 0
        ? rawUnit
        : qty > 0
          ? Math.round((total / qty) * 100) / 100
          : 0;

    return {
      id: typeof item.id === "string" && item.id ? item.id : `ITEM-${String(idx + 1).padStart(3, "0")}`,
      item_name: item.item_name.trim(),
      category: sanitizeCategory(typeof item.category === "string" ? item.category : undefined),
      quantity: qty,
      unit_price: unit,
      total_amount: total > 0 ? total : Math.round(qty * unit),
      date: typeof item.date === "string" ? item.date : undefined,
      raw_text: typeof item.raw_text === "string" ? item.raw_text : undefined,
    };
  });

  const strOrDefault = (val: unknown, fallback: string) =>
    typeof val === "string" && val.trim() ? val.trim() : fallback;

  const stayDaysRaw = Number(raw.stay_days);
  const statedTotalRaw = Number(raw.stated_bill_total);

  return {
    hospital_name: strOrDefault(raw.hospital_name, "Hospital (Unspecified)"),
    patient_name: strOrDefault(raw.patient_name, "Patient"),
    admission_date: strOrDefault(raw.admission_date, "Not specified"),
    discharge_date: strOrDefault(raw.discharge_date, "Not specified"),
    stay_days: Number.isFinite(stayDaysRaw) && stayDaysRaw > 0 ? stayDaysRaw : 1,
    diagnosis: strOrDefault(raw.diagnosis, "Inpatient Hospitalization"),
    discharge_summary_text: strOrDefault(raw.discharge_summary_text, ""),
    clinical_indications: Array.isArray(raw.clinical_indications)
      ? raw.clinical_indications.filter((x): x is string => typeof x === "string")
      : [],
    line_items: items,
    stated_bill_total:
      Number.isFinite(statedTotalRaw) && statedTotalRaw > 0 ? statedTotalRaw : undefined,
  };
}

function inferCategoryFromText(name: string): BillCategory {
  const s = name.toLowerCase();
  if (/\bicu\b|intensive care|nic[u]|picu|ccu|hdu/.test(s)) return "ICU";
  if (/room rent|bed charge|private room|deluxe room|twin sharing|ward charge|suite/.test(s)) return "ROOM_RENT";
  if (/surgery|surgeon|ot charge|operation theatre|anesthesia|anaesthesia|laparoscop|procedure/.test(s)) {
    if (/surgeon|anesthetist|anaesthetist|consultant|doctor|physician|visit/.test(s)) return "DOCTOR_FEES";
    return "SURGERY_OT";
  }
  if (/consult|doctor|visit|surgeon fee|specialist/.test(s)) return "DOCTOR_FEES";
  if (/ct |hrct|mri|x-ray|xray|ultrasound|usg|echo|ecg|cbc|lft|kft|blood|culture|pathology|radiology|lab|scan/.test(s)) {
    return "DIAGNOSTICS";
  }
  if (/stent|implant|prosthesis|mesh|valve|pacemaker|plate|screw/.test(s)) return "IMPLANT";
  if (/inj\.|injection|tab\.|tablet|cap\.|capsule|iv fluid|saline|meropenem|ceftriaxone|pantoprazole|paracetamol|pharmacy|medicine|drug/.test(s)) {
    return "PHARMACY";
  }
  if (/mrd|admission|registration|bio.?medical|bmw|admin|service charge|documentation|file charge|tpa|nursing|rmo|duty doctor|housekeeping/.test(s)) {
    return "OVERHEADS";
  }
  if (/glove|cotton|gauze|swab|syringe|needle|cannula|venflon|mask|gown|apron|tape|micropore|kit|diaper|sanitizer|blade|drape|cautery|electrode|consumable/.test(s)) {
    return "CONSUMABLES";
  }
  return "OTHER";
}

/**
 * Parses recognizable bill lines without calling an external extraction model.
 *
 * @param billText Pipe/tab-delimited or recognizable currency-formatted bill text.
 * @param dischargeText Discharge-summary text used to collect clinical indications.
 * @param contextNote Optional caregiver context included in extracted indications.
 * @returns Normalized bill data; unrecognized lines are omitted from line_items.
 * @remarks If there are no parsed room or ICU days, stay_days defaults to one; empty/unrecognized bill
 * text produces an empty line_items array.
 */
export function parseBillTextLocally(
  billText: string,
  dischargeText: string,
  contextNote?: string
): ExtractedBillData {
  const combinedText = [billText, dischargeText, contextNote].filter(Boolean).join("\n");
  const lines = billText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let hospitalName = "Uploaded Hospital Bill";
  let patientName = "Inpatient";
  let admissionDate = "Not specified";
  let dischargeDate = "Not specified";
  let diagnosis = "Hospitalization (Text Parsed)";
  let stayDays = 0;

  for (const line of lines.slice(0, 20)) {
    const hospMatch = line.match(/hospital\s*[:\-]\s*(.+)/i);
    if (hospMatch) hospitalName = hospMatch[1].trim();
    const patMatch = line.match(/patient(?:\s*name)?\s*[:\-]\s*(.+)/i);
    if (patMatch) patientName = patMatch[1].trim();
    const admMatch = line.match(/admission(?:\s*date)?\s*[:\-]\s*(.+)/i);
    if (admMatch) admissionDate = admMatch[1].trim();
    const disMatch = line.match(/discharge(?:\s*date)?\s*[:\-]\s*(.+)/i);
    if (disMatch) dischargeDate = disMatch[1].trim();
    const diagMatch = line.match(/diagnosis\s*[:\-]\s*(.+)/i);
    if (diagMatch) diagnosis = diagMatch[1].trim();
  }

  const parsedItems: LineItem[] = [];
  const skipHeaderPattern = /^(total|grand total|sub ?total|net payable|amount paid|balance|bill no|invoice|gstin|sl\.?\s*no|sr\.?\s*no|particulars|description|hospital\s*:|patient(?:\s*name)?\s*:|admission(?:\s*date)?\s*:|discharge(?:\s*date)?\s*:|diagnosis\s*:)/i;

  for (const line of lines) {
    if (skipHeaderPattern.test(line)) continue;

    // Match lines ending with currency / number, optionally with qty x rate
    // Examples:
    // "Private Room Rent (3 Days) | 3 | 7500 | 22500"
    // "1. Cotton & Gauze Swabs - Rs. 1,850"
    // "HRCT Chest Scan   1 x 6500 = 6500"
    let itemName = "";
    let qty = 1;
    let unitPrice = 0;
    let totalAmount = 0;

    if (line.includes("|") || line.includes("\t")) {
      const parts = line
        .split(/[|\t]/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length >= 2) {
        const nums = parts
          .slice(1)
          .map((p) => Number(p.replace(/[₹,rs.\s]/gi, "")))
          .filter((n) => !Number.isNaN(n) && n > 0);
        if (nums.length >= 1) {
          itemName = parts[0].replace(/^\d+[\).\s-]+/, "").trim();
          totalAmount = nums[nums.length - 1];
          if (nums.length >= 3) {
            qty = nums[0];
            unitPrice = nums[1];
          } else if (nums.length === 2) {
            qty = nums[0] < 100 ? nums[0] : 1;
            unitPrice = qty > 1 ? Math.round((totalAmount / qty) * 100) / 100 : totalAmount;
          } else {
            unitPrice = totalAmount;
          }
        }
      }
    } else {
      const qtyRateMatch = line.match(
        /^(.+?)\s+(\d+)\s*[xX*]\s*(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)\s*[=:\-]\s*(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)$/
      );
      if (qtyRateMatch) {
        itemName = qtyRateMatch[1].replace(/^\d+[\).\s-]+/, "").trim();
        qty = Number(qtyRateMatch[2]) || 1;
        unitPrice = Number(qtyRateMatch[3].replace(/,/g, "")) || 0;
        totalAmount = Number(qtyRateMatch[4].replace(/,/g, "")) || qty * unitPrice;
      } else {
        const simpleMatch = line.match(
          /^(.+?)[\s:\-]+(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)\s*$/i
        );
        const trailingNumMatch = line.match(/^(.+?)\s{2,}([\d,]+(?:\.\d{1,2})?)\s*$/);
        const match = simpleMatch || trailingNumMatch;
        if (match) {
          itemName = match[1].replace(/^\d+[\).\s-]+/, "").replace(/[\s=:\-]+$/, "").trim();
          totalAmount = Number(match[2].replace(/,/g, "")) || 0;
          const daysMatch = itemName.match(/(\d+)\s*(?:days?|nights?)/i);
          qty = daysMatch ? Number(daysMatch[1]) || 1 : 1;
          unitPrice = qty > 1 ? Math.round((totalAmount / qty) * 100) / 100 : totalAmount;
        }
      }
    }

    if (itemName && totalAmount > 0) {
      const category = inferCategoryFromText(itemName);
      if (category === "ROOM_RENT" || category === "ICU") {
        stayDays += qty;
      }
      parsedItems.push({
        id: `ITEM-${String(parsedItems.length + 1).padStart(3, "0")}`,
        item_name: itemName,
        category,
        quantity: qty,
        unit_price: unitPrice,
        total_amount: totalAmount,
        raw_text: line,
      });
    }
  }

  const indications = (dischargeText || combinedText)
    .split(/[\n.;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 6)
    .slice(0, 15);

  return {
    hospital_name: hospitalName,
    patient_name: patientName,
    admission_date: admissionDate,
    discharge_date: dischargeDate,
    stay_days: stayDays > 0 ? stayDays : 1,
    diagnosis,
    discharge_summary_text: dischargeText.trim() || contextNote?.trim() || "",
    clinical_indications: indications,
    line_items: parsedItems,
  };
}

/**
 * Injectable interface for requesting structured JSON from an extraction model.
 *
 * @param params Model identifier, prompt, binary document parts, and response schema.
 * @returns Response text when generated, or `undefined` when the model returns no text.
 * @remarks The extractor treats an empty result as a model failure and attempts its fallback chain.
 */
export interface GeminiModelRunner {
  /**
   * Generates one model response in JSON format.
   *
   * @param params Inputs for one model generation attempt.
   * @returns The generated response text, if available.
   */
  generateJson(params: {
    model: string;
    prompt: string;
    binaryParts: Array<{ inlineData: { data: string; mimeType: string } }>;
    schema: Schema;
  }): Promise<string | undefined>;
}

/**
 * Extracts bill data with Gemini and falls back to local parsing when model extraction is unavailable.
 *
 * @param params Documents, optional pasted text and context, and an optional injected model runner.
 * @returns Normalized data, extraction provenance, and warnings from non-fatal model failures.
 * @remarks Without a configured API key, only text inputs can be parsed locally; binary-only input
 * yields no line items if model extraction is unavailable.
 */
export async function extractBillWithGemini(params: {
  documents: InputDocument[];
  pastedBillText?: string;
  pastedDischargeText?: string;
  contextNote?: string;
  modelRunner?: GeminiModelRunner;
}): Promise<ExtractionResult> {
  const {
    documents,
    pastedBillText = "",
    pastedDischargeText = "",
    contextNote = "",
    modelRunner,
  } = params;
  const warnings: string[] = [];

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const primaryModel = process.env.GEMINI_MODEL || "gemini-flash-latest";
  const modelChain = Array.from(
    new Set([
      primaryModel,
      "gemini-flash-latest",
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
      "gemini-2.5-flash",
      "gemini-2.0-flash",
    ])
  );

  // Collect inline text from text-based uploaded documents as well
  const uploadedTextParts: string[] = [];
  const binaryParts: Array<{ inlineData: { data: string; mimeType: string } }> = [];

  for (const doc of documents) {
    if (doc.textContent) {
      uploadedTextParts.push(`--- FILE: ${doc.name} ---\n${doc.textContent}`);
    } else if (doc.base64Data && doc.mimeType) {
      binaryParts.push({
        inlineData: {
          data: doc.base64Data,
          mimeType: doc.mimeType,
        },
      });
    }
  }

  const combinedTextPrompt = [
    "You are a precision Indian medical billing data extraction system.",
    "Extract EVERY itemized hospital bill line item, metadata, and discharge summary clinical indications from the provided documents and text.",
    "CRITICAL RULES:",
    "1. Preserve exact line item descriptions as printed on the hospital bill (do not merge consumables or overheads).",
    "2. Ensure total_amount is a pure number in INR without currency symbols or commas.",
    "3. Classify each item into the closest BillCategory enum: ROOM_RENT, ICU, SURGERY_OT, DOCTOR_FEES, DIAGNOSTICS, PHARMACY, CONSUMABLES, IMPLANT, OVERHEADS, OTHER.",
    "4. Extract the full clinical text and explicit indications/symptoms/vitals from the Discharge Summary.",
    "5. Do NOT perform insurance math or flag items—strictly extract factual bill & clinical data.",
    pastedBillText ? `\n[PASTED HOSPITAL BILL TEXT]\n${pastedBillText}` : "",
    pastedDischargeText ? `\n[PASTED DISCHARGE SUMMARY / DOCTOR NOTES]\n${pastedDischargeText}` : "",
    uploadedTextParts.length > 0 ? `\n[UPLOADED TEXT DOCUMENTS]\n${uploadedTextParts.join("\n\n")}` : "",
    contextNote ? `\n[PATIENT / CAREGIVER CONTEXT NOTE]\n${contextNote}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  if (!modelRunner && (!apiKey || apiKey === "your_gemini_api_key_here")) {
    warnings.push(
      "GEMINI_API_KEY is not configured; used local deterministic parser. Set GEMINI_API_KEY in .env.local for multimodal PDF/photo extraction."
    );
    const fallbackText = [pastedBillText, ...uploadedTextParts].filter(Boolean).join("\n");
    const parsed = parseBillTextLocally(fallbackText, pastedDischargeText, contextNote);
    if (parsed.line_items.length === 0 && binaryParts.length > 0) {
      warnings.push(
        "Image/PDF binary uploads require a valid GEMINI_API_KEY for OCR extraction, or paste bill text / load the Sample Emergency Case."
      );
    }
    return {
      data: parsed,
      modelUsed: "local-deterministic-parser",
      source: "local-fallback",
      warnings,
    };
  }

  const runner: GeminiModelRunner =
    modelRunner ??
    (() => {
      const ai = new GoogleGenAI({ apiKey: apiKey! });
      return {
        async generateJson({ model, prompt, binaryParts: parts, schema }) {
          const response = await ai.models.generateContent({
            model,
            contents: [{ role: "user", parts: [{ text: prompt }, ...parts] }],
            config: {
              responseMimeType: "application/json",
              responseSchema: schema,
              temperature: 0.1,
            },
          });
          return response.text?.trim();
        },
      };
    })();

  for (const model of modelChain) {
    try {
      const jsonText = await runner.generateJson({
        model,
        prompt: combinedTextPrompt,
        binaryParts,
        schema: BILL_EXTRACTION_SCHEMA,
      });

      if (!jsonText) {
        throw new Error(`Empty JSON response from ${model}`);
      }

      const rawParsed: unknown = JSON.parse(jsonText);
      const normalized = validateAndNormalizeExtractedData(rawParsed);

      if (normalized.line_items.length === 0) {
        throw new Error(`Model ${model} extracted zero line items`);
      }

      return {
        data: normalized,
        modelUsed: model,
        source: "gemini",
        warnings,
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      warnings.push(`Model ${model} failed: ${errMsg}`);
    }
  }

  // Final deterministic fallback if all Gemini models failed
  warnings.push("All configured Gemini models failed; fell back to local deterministic text parser.");
  const fallbackText = [pastedBillText, ...uploadedTextParts].filter(Boolean).join("\n");
  const parsed = parseBillTextLocally(fallbackText, pastedDischargeText, contextNote);

  return {
    data: parsed,
    modelUsed: "local-deterministic-parser (fallback)",
    source: "local-fallback",
    warnings,
  };
}
