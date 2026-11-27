"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, ArrowLeft, Lock, FileText, CheckCircle2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";

export default function PrivacyPolicyPage() {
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
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-[#5B8266]/10 text-[#5B8266] dark:text-[#6B9377] border border-[#5B8266]/20 mb-3 ml-2">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Republic Act No. 10173 • Statutory Compliance</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
              Privacy Policy & Data Protection
            </h1>
            <p className="text-xs text-stone-500 mt-1">
              Last Updated: November 2026 • Compliant with RA 10173 & NPC Circulars
            </p>
          </div>

          <Link
            href="/legal?tab=dpa"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full btn-alabaster text-xs font-semibold shrink-0"
          >
            <span>Open Statutory Hub</span>
            <span>→</span>
          </Link>
        </div>

        <div className="bento-card-static p-8 space-y-6 leading-relaxed text-sm text-stone-700 dark:text-stone-300">
          <section className="space-y-3">
            <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#C26D53]" />
              <span>1. Zero-Plaintext Architecture & Statutory Privacy Shield</span>
            </h2>
            <p>
              In accordance with the <strong>Philippine Data Privacy Act of 2012 (Republic Act No. 10173)</strong> and its Implementing Rules and Regulations (IRR), <strong>CXVRE</strong> operates under a strict <em>Zero-Plaintext Architecture</em>.
            </p>
            <p>
              When a consumer submits a reservation or visit request, all personal information (such as full name, contact telephone number, preferred time, and party details) is encrypted <strong>directly within the consumer&apos;s client web browser</strong> using the Web Cryptography API (asymmetric RSA-OAEP 2048-bit with symmetric AES-256-GCM envelope hybrid encryption).
            </p>
            <div className="p-4 rounded-2xl bg-stone-100 dark:bg-white/[0.04] border border-stone-200 dark:border-white/10 text-xs text-stone-600 dark:text-stone-300 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-stone-900 dark:text-white">
                <CheckCircle2 className="w-4 h-4 text-[#5B8266]" />
                <span>Zero Server-Side Plaintext Storage</span>
              </div>
              <p>
                Our servers and database store only encrypted reservation data and a timestamped SHA-256 proof-of-consent record. No employee, operator, or third party can view or decrypt consumer contact details. Only the destination merchant holding their private key can unlock the reservation.
              </p>
            </div>
          </section>

          <section className="space-y-3 pt-4 border-t border-stone-200 dark:border-white/10">
            <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#5B8266]" />
              <span>2. Rights of the Data Subject under RA 10173</span>
            </h2>
            <p>
              As a data subject in the Philippines, you are entitled to statutory rights under Section 16 of RA 10173:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-stone-600 dark:text-stone-400">
              <li><strong>Right to be Informed:</strong> You have the right to know how your data is collected and processed.</li>
              <li><strong>Right to Access:</strong> Ephemeral reservation ciphertext is transmitted directly to your selected venue and expires from memory.</li>
              <li><strong>Right to Erasure or Blocking:</strong> Ephemeral reservation records are automatically scrubbed upon host acknowledgment or after expiration.</li>
              <li><strong>Right to Damages:</strong> In the event of statutory violation, subject to National Privacy Commission (NPC) adjudication.</li>
            </ul>
          </section>

          <section className="space-y-3 pt-4 border-t border-stone-200 dark:border-white/10">
            <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white">
              3. Data Protection Officer & National Privacy Commission (NPC)
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              For inquiries regarding data privacy compliance or exercising statutory data subject rights, contact our Data Protection Compliance Desk at <span className="text-stone-900 dark:text-white font-medium">dpo@cxvre.com</span> or write to the National Privacy Commission, 5th Floor Delegation Building, PICC Complex, Roxas Boulevard, Pasay City, Metro Manila 1307.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}

