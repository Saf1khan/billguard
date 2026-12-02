"use client";

import React, { useRef, useState } from "react";
import {
  FileText,
  Upload,
  X,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Loader2,
  ClipboardList,
} from "lucide-react";
import { POLICY_PRESETS } from "@/data/sample-case";

interface UploadZoneProps {
  isAuditing: boolean;
  onRunSample: (policyId: string, customRoomCap: string) => void;
  onRunUploadAudit: (payload: {
    files: File[];
    policyId: string;
    customRoomCap: string;
    pastedBillText: string;
    pastedDischargeText: string;
    contextNote: string;
  }) => void;
  errorMessage: string | null;
}

export default function UploadZone({
  isAuditing,
  onRunSample,
  onRunUploadAudit,
  errorMessage,
}: UploadZoneProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [policyId, setPolicyId] = useState<string>(POLICY_PRESETS[0].id);
  const [customRoomCap, setCustomRoomCap] = useState<string>("");
  const [pastedBillText, setPastedBillText] = useState("");
  const [pastedDischargeText, setPastedDischargeText] = useState("");
  const [contextNote, setContextNote] = useState("");
  const [showTextInputs, setShowTextInputs] = useState(false);

  const selectedPolicy =
    POLICY_PRESETS.find((p) => p.id === policyId) ?? POLICY_PRESETS[0];

  const handleFilesAdded = (incoming: FileList | null) => {
    if (!incoming) return;
    const next = Array.from(incoming).filter((file) => file.size > 0);
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}-${f.size}`));
      const unique = next.filter((f) => !seen.has(`${f.name}-${f.size}`));
      return [...prev, ...unique];
    });
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRunUploadAudit({
      files,
      policyId,
      customRoomCap,
      pastedBillText,
      pastedDischargeText,
      contextNote,
    });
  };

  const canSubmitCustom = files.length > 0 || pastedBillText.trim().length > 0;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      {/* Top Banner: 1-Click Sample Emergency Case */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-blue-50 to-slate-50 p-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-700">
            <Sparkles className="h-3.5 w-3.5" />
            Instant Pre-Discharge Demo
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Test with a realistic 22-line Emergency Hospitalization Bill (₹1,42,800)
          </h2>
          <p className="text-xs text-slate-600">
            Includes ₹16,450 in illegal IRDAI unbundled consumables/overheads, a Private Room cap breach (₹7,500 vs ₹5,000/day), and an unjustified HRCT Chest scan.
          </p>
        </div>
        <button
          type="button"
          disabled={isAuditing}
          onClick={() => onRunSample(policyId, customRoomCap)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isAuditing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          Load Sample Emergency Case
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left 7 Cols: Multi-file Dropzone */}
          <div className="lg:col-span-7">
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              1. Upload Hospital Bill, Discharge Summary & Policy (PDF / Photo / Text)
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFilesAdded(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition ${
                isDragging
                  ? "border-indigo-500 bg-indigo-50/70"
                  : "border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-slate-50"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv"
                className="hidden"
                onChange={(e) => handleFilesAdded(e.target.files)}
              />
              <div className="mb-2.5 rounded-full bg-white p-2.5 shadow-sm ring-1 ring-slate-200">
                <Upload className="h-5 w-5 text-indigo-600" />
              </div>
              <p className="text-sm font-medium text-slate-800">
                Drop itemized bills, discharge notes, or photos here
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Supports multi-file PDF, JPG, PNG, WEBP, TXT, CSV (Click to browse)
              </p>
            </div>

            {files.length > 0 && (
              <ul className="mt-3 space-y-2">
                {files.map((file, idx) => (
                  <li
                    key={`${file.name}-${file.size}`}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                      <span className="truncate font-medium text-slate-800">
                        {file.name}
                      </span>
                      <span className="shrink-0 text-slate-500">
                        ({(file.size / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Right 5 Cols: Insurance Policy Preset & Room Cap */}
          <div className="space-y-4 lg:col-span-5">
            <div>
              <label
                htmlFor="policy-preset"
                className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                2. Insurance Policy Preset
              </label>
              <select
                id="policy-preset"
                value={policyId}
                onChange={(e) => setPolicyId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {POLICY_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-slate-500">{selectedPolicy.description}</p>
            </div>

            <div>
              <label
                htmlFor="custom-room-cap"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Optional Room Rent Cap Override (₹/day)
              </label>
              <input
                id="custom-room-cap"
                type="number"
                min={0}
                step={500}
                placeholder={`Default: ₹${selectedPolicy.room_rent_cap_per_day.toLocaleString("en-IN")}/day (0 = No Cap)`}
                value={customRoomCap}
                onChange={(e) => setCustomRoomCap(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="context-note"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Optional Caregiver Context Note
              </label>
              <input
                id="context-note"
                type="text"
                placeholder="e.g., Patient stayed in private room 3 days; TPA queried HRCT"
                value={contextNote}
                onChange={(e) => setContextNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>
        </div>

        {/* Toggle for Pasting Raw Bill / Discharge Text */}
        <div className="border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setShowTextInputs((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            {showTextInputs
              ? "Hide raw text paste fields"
              : "Or paste hospital bill & discharge summary text directly"}
          </button>

          {showTextInputs && (
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Itemized Hospital Bill Text
                </label>
                <textarea
                  rows={5}
                  value={pastedBillText}
                  onChange={(e) => setPastedBillText(e.target.value)}
                  placeholder={"Private Room Rent (3 Days) - Rs. 22500\nCotton & Gauze Swabs - Rs. 1850\nAdmission Fee - Rs. 1500\nHRCT Chest - Rs. 6500"}
                  className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Discharge Summary / Doctor Notes Text
                </label>
                <textarea
                  rows={5}
                  value={pastedDischargeText}
                  onChange={(e) => setPastedDischargeText(e.target.value)}
                  placeholder="Paste clinical history, vitals, lab/culture reports, and surgical notes..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>
          )}
        </div>

        {errorMessage && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            Financial math & IRDAI Annexure-I citations run 100% deterministically in TypeScript.
          </p>
          <button
            type="submit"
            disabled={isAuditing || !canSubmitCustom}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {isAuditing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Auditing Bill...
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                Run Uploaded Bill Audit
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
