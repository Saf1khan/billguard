import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: "BillGuard — Pre-Discharge Hospital Bill & IRDAI Audit Engine",
  description:
    "Evidence-backed Indian hospital bill auditor that detects IRDAI Annexure-I unbundling, room-rent proportionate deductions, and missing clinical justifications before discharge.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-[rgb(234,234,234)] font-sans text-[#141414]">
        {children}
      </body>
    </html>
  );
}
