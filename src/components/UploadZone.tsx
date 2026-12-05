"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  FileText,
  Upload,
  X,
  AlertCircle,
  Loader2,
  ClipboardList,
  Camera,
} from "lucide-react";
import { POLICY_PRESETS } from "@/data/sample-case";

interface UploadZoneProps {
  isAuditing: boolean;
  onRunSample: (policyId: string, customRoomCap: string, consumablesRider?: boolean) => void;
  onRunUploadAudit: (payload: {
    files: File[];
    policyId: string;
    customRoomCap: string;
    consumablesRider: boolean;
    pastedBillText: string;
    pastedDischargeText: string;
    contextNote: string;
  }) => void;
  errorMessage: string | null;
}

const AUDIT_STEPS = [
  "Extracting itemized charges & discharge notes",
  "Running IRDAI Annexure-I Lists I–IV check",
  "Computing room-cap & clinical necessity risks",
];

/**
 * Renders sample, upload, camera, policy, and pasted-text audit controls.
 *
 * @param props Audit state, error text, and callbacks for sample or uploaded-bill audits.
 * @returns The upload form; custom submission is disabled until a file or non-empty bill text exists.
 * @remarks Camera access may fall back to the browser's native file/camera picker.
 */
export default function UploadZone({
  isAuditing,
  onRunSample,
  onRunUploadAudit,
  errorMessage,
}: UploadZoneProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [policyId, setPolicyId] = useState<string>(POLICY_PRESETS[0].id);
  const [customRoomCap, setCustomRoomCap] = useState<string>("");
  const [consumablesRider, setConsumablesRider] = useState<boolean>(false);
  const [pastedBillText, setPastedBillText] = useState("");
  const [pastedDischargeText, setPastedDischargeText] = useState("");
  const [contextNote, setContextNote] = useState("");
  const [showTextInputs, setShowTextInputs] = useState(false);
  const [auditStepIndex, setAuditStepIndex] = useState(0);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuditing) {
      return;
    }
    const timer = setInterval(() => {
      setAuditStepIndex((prev) => (prev < AUDIT_STEPS.length - 1 ? prev + 1 : prev));
    }, 1100);
    return () => clearInterval(timer);
  }, [isAuditing]);

  const selectedPolicy =
    POLICY_PRESETS.find((p) => p.id === policyId) ?? POLICY_PRESETS[0];

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopCameraStream();
  }, []);

  const handleOpenCamera = async () => {
    setCameraError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      cameraFallbackInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 40);
    } catch {
      // Fallback to native mobile camera / file picker if webcam permission denied or unavailable
      setCameraError("Camera access unavailable; opening file camera picker.");
      cameraFallbackInputRef.current?.click();
    }
  };

  const handleCloseCamera = () => {
    stopCameraStream();
    setCameraOpen(false);
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File(
          [blob],
          `bill-camera-${Date.now()}.jpg`,
          { type: "image/jpeg" }
        );
        setFiles((prev) => [...prev, capturedFile]);
        handleCloseCamera();
      },
      "image/jpeg",
      0.92
    );
  };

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
    setAuditStepIndex(0);
    onRunUploadAudit({
      files,
      policyId,
      customRoomCap,
      consumablesRider,
      pastedBillText,
      pastedDischargeText,
      contextNote,
    });
  };

  const canSubmitCustom = files.length > 0 || pastedBillText.trim().length > 0;

  return (
    <section className="card-surface p-[18px]">
      {/* Sample Case Row */}
      <div className="mb-4 flex flex-col justify-between gap-3 rounded-[20px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-[16px] font-medium tracking-[-0.02em] text-[#141414]">
            Sample Emergency Case — ₹1,42,800
          </h2>
          <p className="mt-0.5 text-[13px] text-[#525252]">
            22 line items · ₹16,450 unbundled · Private room cap breach · Missing HRCT note
          </p>
        </div>

        <button
          type="button"
          disabled={isAuditing}
          onClick={() => {
            setAuditStepIndex(0);
            onRunSample(policyId, customRoomCap, consumablesRider);
          }}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#2A2A2A] to-[#141414] px-5 text-[14.5px] font-medium text-white shadow-[0_2px_8px_rgba(20,20,20,0.2)] transition-all hover:-translate-y-[0.5px] hover:from-[#363636] hover:to-[#141414] hover:shadow-[0_4px_12px_rgba(20,20,20,0.28)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isAuditing && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
          Load Sample Emergency Case
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Dropzone + Camera Capture */}
          <div className="rounded-[20px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-3.5 lg:col-span-7">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="bill-files-input"
                className="text-[13.5px] font-medium text-[#141414]"
              >
                Bill &amp; Discharge Documents
              </label>
              <button
                type="button"
                onClick={handleOpenCamera}
                aria-label="Take photo of hospital bill with camera"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#EAEAEA] bg-white px-3 text-[12.5px] font-medium text-[#141414] shadow-sm transition-all hover:border-[#141414]/30 hover:bg-[#F5F5F5]"
              >
                <Camera aria-hidden="true" className="h-3.5 w-3.5 text-[#E0461A]" />
                Take Photo
              </button>
            </div>

            <input
              ref={cameraFallbackInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              aria-label="Capture hospital bill image"
              className="hidden"
              onChange={(e) => handleFilesAdded(e.target.files)}
            />

            <div
              role="button"
              tabIndex={0}
              aria-label="Upload itemized hospital bills, discharge notes, or photos"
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
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-[14px] border border-dashed px-4 py-8 text-center transition-all ${
                isDragging
                  ? "border-[#141414] bg-white"
                  : "border-[#D4D4D4] bg-white hover:border-[#141414]/50"
              }`}
            >
              <input
                id="bill-files-input"
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv"
                aria-label="Select hospital bill and discharge files"
                className="hidden"
                onChange={(e) => handleFilesAdded(e.target.files)}
              />
              <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F5F5] text-[#141414]">
                <Upload aria-hidden="true" className="h-4 w-4" />
              </div>
              <p className="text-[14px] font-medium text-[#141414]">
                Drop itemized bills, discharge notes, or click to browse
              </p>
              <p className="mt-1 text-[12.5px] text-[#525252]">
                PDF, JPG, PNG, WEBP, TXT, CSV
              </p>
            </div>

            {cameraError && (
              <p className="mt-2 text-[12px] text-[#525252]">{cameraError}</p>
            )}

            {files.length > 0 && (
              <ul className="mt-2.5 space-y-1.5">
                {files.map((file, idx) => (
                  <li
                    key={`${file.name}-${file.size}-${idx}`}
                    className="flex items-center justify-between rounded-[14px] border border-[#EAEAEA] bg-white px-3 py-2 text-[13px]"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <FileText aria-hidden="true" className="h-4 w-4 shrink-0 text-[#141414]" />
                      <span className="truncate font-medium text-[#141414]">
                        {file.name}
                      </span>
                      <span className="shrink-0 text-[12px] text-[#525252]">
                        {(file.size / 1024).toFixed(1)} KB
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      className="rounded-lg p-1 text-[#525252] hover:bg-[#F5F5F5] hover:text-[#141414]"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Policy Config */}
          <div className="space-y-3 rounded-[20px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-3.5 lg:col-span-5">
            <div>
              <label
                htmlFor="policy-preset"
                className="mb-1.5 block text-[13.5px] font-medium text-[#141414]"
              >
                Insurance Policy
              </label>
              <select
                id="policy-preset"
                value={policyId}
                onChange={(e) => setPolicyId(e.target.value)}
                className="h-11 w-full rounded-[14px] border border-[#EAEAEA] bg-white px-3 text-[13.5px] font-medium text-[#141414] focus:border-[#141414] focus:outline-none"
              >
                {POLICY_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="custom-room-cap"
                className="mb-1.5 block text-[13.5px] font-medium text-[#141414]"
              >
                Room Cap Override (₹/day)
              </label>
              <input
                id="custom-room-cap"
                type="number"
                min={0}
                step={500}
                placeholder={`Default ₹${selectedPolicy.room_rent_cap_per_day.toLocaleString("en-IN")}/day`}
                value={customRoomCap}
                onChange={(e) => setCustomRoomCap(e.target.value)}
                className="h-11 w-full rounded-[14px] border border-[#EAEAEA] bg-white px-3 text-[13.5px] text-[#141414] placeholder:text-[#707070] focus:border-[#141414] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="context-note"
                className="mb-1.5 block text-[13.5px] font-medium text-[#141414]"
              >
                Caregiver Note
              </label>
              <input
                id="context-note"
                type="text"
                placeholder="e.g., 3 days private room, TPA queried HRCT"
                value={contextNote}
                onChange={(e) => setContextNote(e.target.value)}
                className="h-11 w-full rounded-[14px] border border-[#EAEAEA] bg-white px-3 text-[13.5px] text-[#141414] placeholder:text-[#707070] focus:border-[#141414] focus:outline-none"
              />
            </div>

            <label
              htmlFor="consumables-rider-checkbox"
              className="flex cursor-pointer items-center gap-2.5 rounded-[14px] border border-[#EAEAEA] bg-white px-3 py-2.5 text-[13px] font-medium text-[#141414]"
            >
              <input
                id="consumables-rider-checkbox"
                type="checkbox"
                checked={consumablesRider}
                onChange={(e) => setConsumablesRider(e.target.checked)}
                className="h-4 w-4 accent-[#141414]"
              />
              <span>Consumables Rider (covers IRDAI List I)</span>
            </label>
          </div>
        </div>

        {/* Raw Text Paste */}
        {showTextInputs && (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-[20px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-3.5">
              <label
                htmlFor="pasted-bill-textarea"
                className="mb-1.5 block text-[13px] font-medium text-[#141414]"
              >
                Itemized Bill Text
              </label>
              <textarea
                id="pasted-bill-textarea"
                rows={5}
                value={pastedBillText}
                onChange={(e) => setPastedBillText(e.target.value)}
                placeholder={"Private Room Rent (3 Days) - Rs. 22500\nCotton & Gauze Swabs - Rs. 1850\nAdmission Fee - Rs. 1500\nHRCT Chest - Rs. 6500"}
                className="w-full rounded-[14px] border border-[#EAEAEA] bg-white p-3 font-mono text-[12.5px] text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>
            <div className="rounded-[20px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-3.5">
              <label
                htmlFor="pasted-discharge-textarea"
                className="mb-1.5 block text-[13px] font-medium text-[#141414]"
              >
                Discharge Summary / Notes
              </label>
              <textarea
                id="pasted-discharge-textarea"
                rows={5}
                value={pastedDischargeText}
                onChange={(e) => setPastedDischargeText(e.target.value)}
                placeholder="Paste clinical history, vitals, culture reports, and surgical notes..."
                className="w-full rounded-[14px] border border-[#EAEAEA] bg-white p-3 text-[13px] text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>
          </div>
        )}

        {isAuditing && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-3 rounded-[14px] border border-[#EAEAEA] bg-[#F5F5F5]/70 px-4 py-3 text-[13px] text-[#141414]"
          >
            <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin text-[#E0461A]" />
            <span>
              Step {auditStepIndex + 1} of {AUDIT_STEPS.length}: {AUDIT_STEPS[auditStepIndex]}...
            </span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            aria-live="assertive"
            className="flex items-start gap-2 rounded-[14px] border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700"
          >
            <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => setShowTextInputs((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#525252] hover:text-[#141414]"
          >
            <ClipboardList aria-hidden="true" className="h-4 w-4" />
            {showTextInputs ? "Hide text fields" : "Paste bill & discharge text"}
          </button>

          <button
            type="submit"
            disabled={isAuditing || !canSubmitCustom}
            className="inline-flex h-11 items-center gap-2 rounded-2xl bg-[#141414] px-5 text-[14.5px] font-medium text-white transition-all hover:bg-black/90 disabled:cursor-not-allowed disabled:bg-[#EAEAEA] disabled:text-[#707070]"
          >
            {isAuditing && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
            Run Uploaded Audit
          </button>
        </div>
      </form>

      {/* Live Camera Capture Modal */}
      {cameraOpen && (
        <div
          onClick={handleCloseCamera}
          role="dialog"
          aria-modal="true"
          aria-labelledby="camera-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-[24px] border border-[#EAEAEA] bg-white p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 id="camera-modal-title" className="text-[16px] font-medium text-[#141414]">
                Capture Hospital Bill Photo
              </h3>
              <button
                type="button"
                onClick={handleCloseCamera}
                className="rounded-xl p-1.5 text-[#525252] hover:bg-[#F5F5F5] hover:text-[#141414]"
                aria-label="Close camera"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-hidden rounded-[16px] bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                className="aspect-[4/3] w-full object-cover"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCloseCamera}
                className="h-11 rounded-2xl bg-[#F5F5F5] px-4 text-[14px] font-medium text-[#141414] hover:bg-[#EAEAEA]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCapturePhoto}
                className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-b from-[#2A2A2A] to-[#141414] px-5 text-[14px] font-medium text-white shadow-sm hover:from-[#363636] hover:to-[#141414]"
              >
                <Camera aria-hidden="true" className="h-4 w-4" />
                Capture Photo
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
