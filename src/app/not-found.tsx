import React from "react";
import Link from "next/link";
import { Home, Search, ShieldCheck } from "lucide-react";

export default function NotFoundPage() {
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

        <div className="space-y-2.5">
          <h1 className="text-2xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
            We couldn&apos;t find that page
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            The listing or address you requested may have moved, expired, or been removed from the directory.
          </p>
        </div>

        <div className="flex justify-center">
          <span className="inline-flex items-center px-3.5 py-2 rounded-full bg-stone-100 dark:bg-white/[0.05] border border-stone-200 dark:border-white/10 text-xs font-mono text-stone-700 dark:text-stone-300">
            Reference Code: CXV-404
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <Link
            href="/"
            className="flex-1 py-3 px-4 rounded-full btn-alabaster text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Return to Home</span>
          </Link>

          <Link
            href="/?q="
            className="flex-1 py-3 px-4 rounded-full border border-stone-300 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5 text-stone-700 dark:text-stone-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Browse Directory</span>
          </Link>
        </div>

        <div className="pt-4 border-t border-stone-200 dark:border-white/10 flex items-center justify-center gap-1.5 text-[11px] text-[#5B8266]">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>CXVRE Local Discovery • Philippines</span>
        </div>
      </div>
    </div>
  );
}

