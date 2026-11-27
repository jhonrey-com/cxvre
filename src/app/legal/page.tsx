"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  FileText,
  Lock,
  Scale,
  Building,
  CheckCircle2,
  ExternalLink,
  Printer,
  Compass,
  ArrowRight,
  AlertTriangle,
  Mail,
  Shield,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { useI18n } from "@/lib/i18n";

type LegalTab = "dpa" | "ecommerce" | "ita" | "shield";

function LegalHubContent() {
  const searchParams = useSearchParams();
  const { t, locale } = useI18n();

  const tabParam = searchParams.get("tab") as LegalTab | null;
  const [activeTab, setActiveTab] = useState<LegalTab>("dpa");

  useEffect(() => {
    if (tabParam && ["dpa", "ecommerce", "ita", "shield"].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-12 sm:py-16 space-y-12">
        {/* Compliance Header */}
        <section className="space-y-4 max-w-3xl">
          <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
            Enterprise Legal, Privacy & Safe Harbor Hub
          </h1>

          <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 leading-relaxed">
            CXVRE operates in strict conformance with the governing statutory frameworks of the Republic of the Philippines. Review our compliance architecture, consumer safeguards, and statutory intermediary exemptions below.
          </p>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-stone-200 dark:border-white/10 bg-white dark:bg-stone-900 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-white/5 transition cursor-pointer text-stone-700 dark:text-stone-300"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Statutory Brief</span>
            </button>
            <span className="text-xs text-stone-400 font-mono">
              Effective Date: November 2026 • Version 3.4
            </span>
          </div>
        </section>

        {/* Sticky Compliance Tab Navigation */}
        <div className="sticky top-16 z-30 bg-[#FAF8F5]/90 dark:bg-[#0F0F0E]/90 backdrop-blur-xl border-b border-stone-200 dark:border-white/10 -mx-4 px-4 sm:mx-0 sm:px-0 py-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth">
            <button
              type="button"
              onClick={() => setActiveTab("dpa")}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                activeTab === "dpa"
                  ? "bg-stone-900 text-white dark:bg-white dark:text-black shadow-sm"
                  : "bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white"
              }`}
            >
              RA 10173 • Data Privacy Act
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("ecommerce")}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                activeTab === "ecommerce"
                  ? "bg-stone-900 text-white dark:bg-white dark:text-black shadow-sm"
                  : "bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white"
              }`}
            >
              RA 8792 • E-Commerce Safe Harbor
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("ita")}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                activeTab === "ita"
                  ? "bg-stone-900 text-white dark:bg-white dark:text-black shadow-sm"
                  : "bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white"
              }`}
            >
              RA 11967 • Internet Transactions Act
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("shield")}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                activeTab === "shield"
                  ? "bg-stone-900 text-white dark:bg-white dark:text-black shadow-sm"
                  : "bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white"
              }`}
            >
              Platform, Founder & Community Shield
            </button>
          </div>
        </div>

        {/* TAB 1: RA 10173 (Data Privacy Act of 2012) */}
        {activeTab === "dpa" && (
          <section className="space-y-8 animate-in fade-in duration-200">
            <div className="bento-card-static p-8 sm:p-10 rounded-3xl space-y-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#5B8266] uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4" />
                <span>National Privacy Commission (NPC) Compliance</span>
              </div>

              <h2 className="text-2xl font-display font-bold text-stone-900 dark:text-white">
                Republic Act No. 10173 — Data Privacy Act of 2012
              </h2>

              <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                CXVRE is engineered around the principle of strict <strong>Data Minimization</strong>. Under Section 11 of RA 10173, personal data must be collected only for specified and legitimate purposes, and retained only as long as necessary.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="p-5 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-white flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Zero Persistent PII Storage</span>
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    Customer phone numbers, guest names, and reservation notes are encrypted client-side in the browser using the merchant’s 2048-bit RSA public key. CXVRE servers cannot decrypt or read guest details.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-white flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Temporary Encrypted Delivery</span>
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    Encrypted reservation payloads remain only until retrieved by the merchant&apos;s live desk, and are purged automatically within 30 days.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-white flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>User Rights Guarantee</span>
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    Users maintain the Right to be Informed, Right of Access, and Right to Erasure under NPC Circulars. Since we do not maintain accounts, booking requests can be cancelled directly via the Reception Desk.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-white flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>No Third-Party Ad Pixels</span>
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    CXVRE does not embed Google Analytics, Meta Pixel, or behavioral ad scripts. We do not engage in surveillance profiling or cross-site fingerprinting.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: RA 8792 (Electronic Commerce Act of 2000) */}
        {activeTab === "ecommerce" && (
          <section className="space-y-8 animate-in fade-in duration-200">
            <div className="bento-card-static p-8 sm:p-10 rounded-3xl space-y-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                <Scale className="w-4 h-4" />
                <span>Intermediary Safe Harbor & Electronic Data Messages</span>
              </div>

              <h2 className="text-2xl font-display font-bold text-stone-900 dark:text-white">
                Republic Act No. 8792 — Electronic Commerce Act of 2000
              </h2>

              <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                CXVRE operates strictly as an <strong>intermediary network service provider</strong> within the definitions of Section 30 of Republic Act 8792.
              </p>

              <div className="space-y-4 divide-y divide-stone-200 dark:divide-white/10 text-xs text-stone-600 dark:text-stone-400">
                <div className="pt-4 first:pt-0 space-y-1.5">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-white">
                    Section 30: Limitation of Intermediary Liability
                  </h3>
                  <p className="leading-relaxed">
                    CXVRE does not initiate transmissions, does not select the receivers of transmissions, does not intermediate guest payments, and does not select or modify information contained in reservations between patron and establishment.
                  </p>
                </div>

                <div className="pt-4 space-y-1.5">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-white">
                    Legal Recognition of Electronic Data Messages
                  </h3>
                  <p className="leading-relaxed">
                    Under Sections 6 through 10 of RA 8792, booking requests, table reservations, and merchant confirmation notices transmitted through CXVRE have the full legal effect, validity, and enforceability of written instruments.
                  </p>
                </div>

                <div className="pt-4 space-y-1.5">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-white">
                    Autonomous Merchant-Patron Relationship
                  </h3>
                  <p className="leading-relaxed">
                    Dining menus, seating arrangements, cancellation rules, and commercial pricing are determined independently by each establishment. CXVRE is not a party to the bilateral transaction between patron and merchant.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: RA 11967 (Internet Transactions Act of 2023) */}
        {activeTab === "ita" && (
          <section className="space-y-8 animate-in fade-in duration-200">
            <div className="bento-card-static p-8 sm:p-10 rounded-3xl space-y-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                <Building className="w-4 h-4" />
                <span>Department of Trade and Industry (DTI) Oversight</span>
              </div>

              <h2 className="text-2xl font-display font-bold text-stone-900 dark:text-white">
                Republic Act No. 11967 — Internet Transactions Act of 2023
              </h2>

              <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                CXVRE embraces the consumer welfare, business identity verification, and anti-fraud mandates set forth under RA 11967 and its implementing rules issued by the DTI E-Commerce Bureau.
              </p>

              <div className="space-y-4 text-xs text-stone-600 dark:text-stone-400">
                <div className="p-5 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-2">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-600" />
                    <span>Transparent Business Identity & Physical OSINT Verification</span>
                  </h3>
                  <p className="leading-relaxed">
                    To deter ghost listings and consumer deception, every establishment listed on CXVRE undergoes dual-tier verification: physical location cross-referencing (satellite GIS coordinates and Google Street View checks) and merchant ownership authentication. Unverified establishments are clearly tagged with &ldquo;Under Review&rdquo;.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 space-y-2">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-white">
                    Expedited Notice & Takedown Protocol
                  </h3>
                  <p className="leading-relaxed">
                    Establishment owners or authorized representatives may request immediate updates, corrections, or takedown of listings within 24 hours by emailing <a href="mailto:legal@cxvre.com" className="text-[#C26D53] underline font-semibold">legal@cxvre.com</a> or submitting the in-app Safe Harbor Notice.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 space-y-2">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-white">
                    Zero Customer Payment Intermediation
                  </h3>
                  <p className="leading-relaxed">
                    CXVRE does not collect upfront booking deposits, retain consumer credit card records, or hold funds in escrow. All commercial payments occur on-site directly between the guest and establishment.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: Platform, Founder & Community Shield */}
        {activeTab === "shield" && (
          <section className="space-y-8 animate-in fade-in duration-200">
            <div className="bento-card-static p-8 sm:p-10 rounded-3xl space-y-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#C26D53] uppercase tracking-wider">
                <Shield className="w-4 h-4" />
                <span>Operator, Founder, Donator & Community Indemnification</span>
              </div>

              <h2 className="text-2xl font-display font-bold text-stone-900 dark:text-white">
                Comprehensive Platform, Founder, Donator & Community Shield
              </h2>

              <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                This declaration defines the statutory boundaries, indemnification protections, and safe harbor immunities safeguarding CXVRE operators, contributors, infrastructure providers, and community supporters.
              </p>

              <div className="space-y-4 divide-y divide-stone-200 dark:divide-white/10 text-xs text-stone-600 dark:text-stone-400">
                <div className="pt-4 first:pt-0 space-y-2">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-white">
                    1. Operator & Founder Absolute Safe Harbor
                  </h3>
                  <p className="leading-relaxed">
                    The operators, developers, and founding individuals of CXVRE maintain no active editorial control over independent merchant menu pricing, physical hygiene standards, food quality, or customer-merchant disputes. Pursuant to Section 30 of RA 8792, operators shall not be liable for damages resulting from transmissions passing through the network.
                  </p>
                </div>

                <div className="pt-4 space-y-2">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-white">
                    2. Donator & Contributor Safe Harbor
                  </h3>
                  <p className="leading-relaxed">
                    Individuals or organizations providing voluntary donations, hosting grants, or open-source contributions to support CXVRE’s free directory operate strictly as non-beneficiary supporters. Donators possess no equity, managerial control, or vicarious legal liability for user actions or merchant conduct on the platform.
                  </p>
                </div>

                <div className="pt-4 space-y-2">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-white">
                    3. End-to-End Encrypted Intermediary Protection
                  </h3>
                  <p className="leading-relaxed">
                    Because reservation messages are encrypted end-to-end with the merchant’s public key, platform operators have neither the technical capability nor the keys required to inspect, edit, or reconstruct message contents.
                  </p>
                </div>

                <div className="pt-4 space-y-2">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-white">
                    4. Fast-Track Statutory Notice & Takedown
                  </h3>
                  <p className="leading-relaxed">
                    If an establishment is listed with incorrect details, closed permanently, or if trademark or copyright material is present without authorization, submit a notice containing: (a) Establishment name and URL, (b) Proof of ownership or authority, and (c) Specific modification or removal requested. Takedown requests are processed within 24 hours.
                  </p>
                  <div className="pt-2">
                    <Link
                      href="/legal/takedown"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#C26D53] text-white font-semibold text-xs hover:bg-[#B05B42] transition"
                    >
                      <span>Submit Official Notice & Takedown Request</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Global Legal Desk Contact */}
        <section className="p-8 rounded-3xl bg-stone-100 dark:bg-[#161514] border border-stone-200 dark:border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-stone-600 dark:text-stone-400">
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-stone-900 dark:text-white">
              Questions Regarding Philippine Compliance?
            </h4>
            <p>
              Direct all official legal inquiries and compliance communications to our designated data protection and safe harbor team.
            </p>
          </div>
          <a
            href="mailto:legal@cxvre.com"
            className="px-5 py-2.5 rounded-full btn-alabaster font-semibold text-xs shrink-0 flex items-center gap-2"
          >
            <Mail className="w-3.5 h-3.5 text-[#C26D53]" />
            <span>legal@cxvre.com</span>
          </a>
        </section>
      </main>
    </div>
  );
}

export default function LegalHubPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0F0F0E]" />}>
      <LegalHubContent />
    </Suspense>
  );
}
