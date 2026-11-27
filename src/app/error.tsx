"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { RotateCcw, Home, Copy, Check, ShieldCheck } from "lucide-react";
import { mapErrorToCxvCode } from "@/lib/errors/codes";

export default function RouteErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [locale, setLocale] = useState<"en" | "fil">("en");

  const mapped = mapErrorToCxvCode(error, "CXV-UI-402");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("cxvre_locale");
      if (saved === "fil") setLocale("fil");
    } catch {
      // Safe fallback to English
    }
    console.warn(`[CXVRE_ERROR_BOUNDARY] [${mapped.code}]`, error?.message || "Route interruption");
  }, [error, mapped.code]);

  const referenceLabel = error?.digest ? `${mapped.code}-${error.digest.slice(0, 6).toUpperCase()}` : mapped.code;

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(referenceLabel);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback unavailable
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF] px-6 py-12 text-center">
      <div className="max-w-md w-full space-y-6 bento-card-static p-8 sm:p-10 shadow-xl">
        {/* Brand Wordmark */}
        <div className="pt-1">
          <Link
            href="/"
            className="inline-flex items-center justify-center font-display text-lg font-extrabold tracking-[0.22em] text-stone-900 dark:text-white hover:opacity-80 transition"
          >
            CXVRE
          </Link>
        </div>

        {/* Calm Headline & Message */}
        <div className="space-y-2.5">
          <h1 className="text-2xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
            {locale === "fil" ? mapped.titleFil : mapped.titleEn}
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            {locale === "fil" ? mapped.messageFil : mapped.messageEn}
          </p>
        </div>

        {/* Copyable Reference Error Code Pill */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleCopyRef}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-stone-100 dark:bg-white/[0.05] border border-stone-200 dark:border-white/10 text-xs font-mono text-stone-700 dark:text-stone-300 hover:border-stone-300 dark:hover:border-white/20 transition cursor-pointer"
            title="Copy reference code"
          >
            <span>Reference Code: {referenceLabel}</span>
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-stone-400" />
            )}
          </button>
        </div>

        {/* Recovery Actions */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="flex-1 py-3 px-4 rounded-full btn-alabaster text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{locale === "fil" ? "Subukan Ulit" : "Try Again"}</span>
          </button>

          <Link
            href="/"
            className="flex-1 py-3 px-4 rounded-full border border-stone-300 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5 text-stone-700 dark:text-stone-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <Home className="w-3.5 h-3.5" />
            <span>{locale === "fil" ? "Bumalik sa Home" : "Return to Home"}</span>
          </Link>
        </div>

        <div className="pt-4 border-t border-stone-200 dark:border-white/10 flex items-center justify-center gap-1.5 text-[11px] text-[#5B8266]">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Protected under RA 10173 • No account tracking</span>
        </div>
      </div>
    </div>
  );
}
