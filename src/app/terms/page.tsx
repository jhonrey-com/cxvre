"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Shield, CheckCircle2, Scale } from "lucide-react";
import { Navbar } from "@/components/Navbar";

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      <Navbar />

      <main className="max-w-4xl mx-auto w-full px-6 py-12 lg:px-8 space-y-8 flex-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-stone-900 dark:hover:text-white transition font-medium mb-3"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Discovery</span>
            </Link>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-[#C26D53]/10 text-[#C26D53] border border-[#C26D53]/20 mb-3 ml-2">
              <Scale className="w-3.5 h-3.5" />
              <span>Republic Act No. 8792 • Intermediary Safe Harbor</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
              Terms of Service & Intermediary Shield
            </h1>
            <p className="text-xs text-stone-500 mt-1">
              Last Updated: November 2026 • Compliant with RA 8792 & RA 11967
            </p>
          </div>

          <Link
            href="/legal?tab=ecommerce"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full btn-alabaster text-xs font-semibold shrink-0"
          >
            <span>Open Statutory Hub</span>
            <span>→</span>
          </Link>
        </div>

        <div className="bento-card-static p-8 space-y-6 leading-relaxed text-sm text-stone-700 dark:text-stone-300">
          <section className="space-y-3">
            <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#5B8266]" />
              <span>1. Electronic Commerce Act Intermediary Safe Harbor (RA 8792)</span>
            </h2>
            <p>
              Under <strong>Section 30 of Republic Act No. 8792 (Electronic Commerce Act of 2000)</strong>, <strong>CXVRE</strong> operates solely as an online electronic network and intermediary directory. CXVRE does not act as an employer, agent, partner, or joint venturer of any listed establishment.
            </p>
            <p>
              CXVRE provides a no-account local discovery directory and an end-to-end encrypted relay for booking requests between consumers and physical Philippine establishments.
            </p>
          </section>

          <section className="space-y-3 pt-4 border-t border-stone-200 dark:border-white/10">
            <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#C26D53]" />
              <span>2. No Payment Processing & No Financial Custody</span>
            </h2>
            <div className="p-4 rounded-2xl bg-stone-100 dark:bg-white/[0.04] border border-stone-200 dark:border-white/10 text-xs space-y-2">
              <p className="font-semibold text-stone-900 dark:text-white">
                Zero Money Transmission Policy:
              </p>
              <p>
                <strong>CXVRE never processes, collects, holds, or escrows any money, currency, or payments.</strong> All financial transactions, food and beverage purchases, entrance fees, or service billings occur strictly and directly between the consumer and the physical merchant at their commercial premises.
              </p>
            </div>
          </section>

          <section className="space-y-3 pt-4 border-t border-stone-200 dark:border-white/10">
            <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white">
              3. Merchant Physical Attestation &amp; Identity Verification
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Every merchant on CXVRE legally warrants and represents upon onboarding that they operate a genuine, verifiable physical commercial location in the Philippines. Submitting fraudulent listings, unauthorized brand impersonations, or misleading contact information violates Philippine law and results in immediate delisting and transmission to law enforcement authorities.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}

