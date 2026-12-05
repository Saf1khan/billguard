import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";

/** Default document metadata for the BillGuard application. */
export const metadata: Metadata = {
  title: "BillGuard — Pre-Discharge Hospital Bill & IRDAI Audit Engine",
  description:
    "Evidence-backed Indian hospital bill auditor that detects IRDAI Annexure-I unbundling, room-rent proportionate deductions, and missing clinical justifications before discharge.",
};

/**
 * Wraps every route in the document language, global styles, and shared font.
 *
 * @param props Route content rendered inside the document body.
 * @returns The root HTML document containing the supplied children.
 * @remarks The layout renders its children even when a route has no page-specific metadata.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-[rgb(234,234,234)] font-sans text-[#141414]">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-[#141414]"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
