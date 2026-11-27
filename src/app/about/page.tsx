"use client";

import React from "react";
import Link from "next/link";
import {
  Compass,
  ShieldCheck,
  Lock,
  Store,
  Building2,
  FileText,
  HeartHandshake,
  CheckCircle2,
  Globe,
  Users,
  Shield,
  Layers,
  Award,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { useI18n } from "@/lib/i18n";

export default function AboutPage() {
  const { t, locale } = useI18n();

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-12 sm:py-16 space-y-16">
        {/* 1. Executive Manifesto Header */}
        <section className="space-y-5 text-center max-w-3xl mx-auto">
          <h1 className="text-3xl sm:text-5xl font-display font-bold tracking-tight text-stone-900 dark:text-white leading-[1.15]">
            {locale === "fil"
              ? "Direktang Pagtuklas at Pribadong Reserbasyon sa Pilipinas."
              : "Direct Local Discovery & Private Encrypted Reservations."}
          </h1>

          <p className="text-base sm:text-lg text-stone-600 dark:text-stone-300 leading-relaxed">
            {locale === "fil"
              ? "Binuo para sa mga independiyenteng kapehan, restawran, at negosyo sa buong Pilipinas. Walang komisyon sa reserbasyon, walang nagmamanipulang algorithm, at walang pangongolekta o pagbebenta ng personal na impormasyon."
              : "Built for independent coffee shops, neighborhood bistros, and authentic specialty businesses across the Philippine archipelago. Free direct reservations, zero extractive commission take-rates, and zero consumer data profiling."}
          </p>
        </section>

        {/* 2. Four Architectural Bento Pillars */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Pillar 1: Direct Connectivity */}
          <div className="bento-card p-6 sm:p-8 rounded-3xl space-y-4 shadow-sm border border-stone-200 dark:border-white/10">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 flex items-center justify-center">
              <Compass className="w-6 h-6 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-display font-bold text-stone-900 dark:text-white">
                {locale === "fil" ? "1. Direktang Koneksyon sa Negosyo" : "1. Direct Business Connectivity"}
              </h2>
              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                {locale === "fil"
                  ? "Walang 20-30% platform take-rate. Ang bawat kapehan, panaderya, at restawran mula Maynila, Cebu, hanggang Siargao at Davao ay direktang nakikipag-ugnayan sa kanilang mga bisita nang walang humaharang na gatekeeper."
                  : "Eliminating the predatory 20-30% platform tax. Neighborhood cafes, bakeries, and dining venues from Manila to Cebu and Siargao engage directly with their patrons without an extractive intermediary."}
              </p>
            </div>
          </div>

          {/* Pillar 2: Client-Side Cryptographic Privacy */}
          <div className="bento-card p-6 sm:p-8 rounded-3xl space-y-4 shadow-sm border border-stone-200 dark:border-white/10">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 flex items-center justify-center">
              <Lock className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-display font-bold text-stone-900 dark:text-white">
                {locale === "fil" ? "2. Pribadong Encryption sa Browser" : "2. Browser-Level Reservation Privacy"}
              </h2>
              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                {locale === "fil"
                  ? "Ang mga detalye ng iyong reserbasyon ay pino-protektahan sa iyong browser bago pa man umalis sa device. Tanging ang live desk lamang ng tindahan ang makakabasa nito."
                  : "Guest phone numbers and reservation requests are protected inside your browser before leaving your device. CXVRE servers never inspect or read your message."}
              </p>
            </div>
          </div>

          {/* Pillar 3: Statutory Compliance */}
          <div className="bento-card p-6 sm:p-8 rounded-3xl space-y-4 shadow-sm border border-stone-200 dark:border-white/10">
            <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-display font-bold text-stone-900 dark:text-white">
                {locale === "fil" ? "3. Pambansang Pagsunod sa Batas" : "3. Philippine Statutory Compliance"}
              </h2>
              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                {locale === "fil"
                  ? "Binuo alinsunod sa Data Privacy Act (RA 10173), E-Commerce Act (RA 8792), at Internet Transactions Act (RA 11967). Ligtas at protektado ang parehong konsyumer at negosyo sa ilalim ng batas."
                  : "Designed to fulfill requirements under Republic Act 10173 (Data Privacy Act of 2012), RA 8792 (E-Commerce Act of 2000), and RA 11967 (Internet Transactions Act of 2023) for safe and transparent digital trade."}
              </p>
            </div>
          </div>

          {/* Pillar 4: Open Community Directory */}
          <div className="bento-card p-6 sm:p-8 rounded-3xl space-y-4 shadow-sm border border-stone-200 dark:border-white/10">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 flex items-center justify-center">
              <Globe className="w-6 h-6 text-[#C26D53]" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-display font-bold text-stone-900 dark:text-white">
                {locale === "fil" ? "4. Libreng Direktoryo ng Komunidad" : "4. Open Community Directory"}
              </h2>
              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                {locale === "fil"
                  ? "Walang bayad para sa paglilista at pag-access ng mapa. Tinitiyak ng aming geographic indexing na ang mga lokal na hiyas ay madaling mahanap ng mga residente at manlalakbay saanmang sulok ng bansa."
                  : "No paywalls or ad auction pay-to-play schemes. Geographic coordinates and authentic venue identities are accessible to residents and travelers alike across all 17 regions of the Philippines."}
              </p>
            </div>
          </div>
        </section>

        {/* 3. Founder & Stewardship Statement */}
        <section className="bento-card-static p-8 sm:p-12 rounded-3xl space-y-6 shadow-sm border border-stone-200 dark:border-white/10">
          <div className="flex items-center gap-2.5 text-xs font-semibold tracking-wider uppercase text-stone-500 dark:text-stone-400">
            <Award className="w-4 h-4 text-[#C26D53]" />
            <span>Operating Principles &amp; Stewardship</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-display font-bold text-stone-900 dark:text-white">
            {locale === "fil" ? "Pahayag ng Pamamahala at Pundasyon" : "Stewardship Philosophy & Ethical Charter"}
          </h2>

          <div className="space-y-4 text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed">
            <p>
              CXVRE was conceived with a clear principle: modern local discovery should enrich community commerce rather than tax it. For years, digital platforms have inserted themselves between neighborhood shops and their patrons, levying heavy fees on reservations and monetizing personal customer habits.
            </p>
            <p>
              We operate under a strict privacy-first policy. CXVRE never keeps customer phone directories, sells behavioral profiles, or runs tracking advertising. Our platform serves as a private direct reservation relay connecting guests straight to the business desk.
            </p>
            <p className="font-medium text-stone-900 dark:text-stone-100">
              Our commitment is straightforward: we preserve direct access, uphold national statutory protections, provide transparent takedown remedies, and ensure every verified local establishment retains full control over its business profile.
            </p>
          </div>

          <div className="pt-4 border-t border-stone-200 dark:border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-500">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Governed under Philippine Jurisprudence • Manila, Philippines</span>
            </div>
            <Link
              href="/legal"
              className="text-[#C26D53] hover:underline font-semibold flex items-center gap-1"
            >
              <span>Explore Statutory Compliance Hub</span>
              <span>→</span>
            </Link>
          </div>
        </section>

        {/* 4. Action Deck */}
        <section className="p-8 sm:p-10 rounded-3xl bg-stone-900 text-white dark:bg-[#141413] border border-stone-800 dark:border-white/10 text-center space-y-6">
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="text-2xl font-display font-bold tracking-tight">
              {locale === "fil" ? "Makiisa sa Komunidad" : "Experience Direct Local Discovery"}
            </h2>
            <p className="text-xs sm:text-sm text-stone-400 leading-relaxed">
              {locale === "fil"
                ? "Tuklasin ang pinakamagagandang lugar sa Pilipinas o ilista ang iyong sariling tindahan ngayon nang libre."
                : "Find your next favorite neighborhood cafe or list your Philippine establishment in 60 seconds."}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="px-6 py-3 rounded-full bg-white text-stone-950 font-semibold text-xs hover:bg-stone-100 transition shadow-sm flex items-center gap-2"
            >
              <Compass className="w-4 h-4 text-stone-900" />
              <span>{locale === "fil" ? "Maghanap ng Lugar" : "Discover Places"}</span>
            </Link>

            <Link
              href="/merchant/register"
              className="px-6 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition border border-white/10 flex items-center gap-2"
            >
              <Store className="w-4 h-4 text-[#5B8266]" />
              <span>{locale === "fil" ? "Ilista ang Tindahan" : "List Your Store"}</span>
            </Link>

            <Link
              href="/legal"
              className="px-6 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition border border-white/10 flex items-center gap-2"
            >
              <Shield className="w-4 h-4 text-amber-400" />
              <span>Legal Compliance Hub</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
