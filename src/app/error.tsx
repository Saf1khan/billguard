"use client";

import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";

/**
 * Displays the application-level rendering error and a recovery action.
 *
 * @param props The render error and reset callback provided by Next.js.
 * @returns A user-facing error page with a button to retry rendering.
 * @remarks If the error message is empty, a generic fallback message is shown.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl items-center justify-center p-6">
      <div className="card-surface w-full p-6 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-700">
          <AlertCircle aria-hidden="true" className="h-5 w-5" />
        </div>
        <h2 className="text-[20px] font-medium tracking-[-0.02em] text-[#141414]">
          Something went wrong
        </h2>
        <p className="mt-1.5 text-[13.5px] text-[#525252]">
          {error.message || "An unexpected error occurred while rendering the audit dashboard."}
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-2xl bg-[#141414] px-5 text-[14px] font-medium text-white transition-colors hover:bg-black/90"
        >
          <RotateCcw aria-hidden="true" className="h-4 w-4" />
          Reload Audit Workspace
        </button>
      </div>
    </div>
  );
}
