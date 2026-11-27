"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { useI18n } from "@/lib/i18n";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarCheck,
  Code2,
  Compass,
  Info,
  KeyRound,
  LayoutDashboard,
  MessageSquare,
  QrCode,
  Receipt,
  Settings,
  Store,
  UserCheck,
  Wrench,
} from "lucide-react";

type GuideRole = "user" | "merchant";

interface GuideStep {
  stepNumber: string;
  title: string;
  summary: string;
  bullets: string[];
  actionLabel?: string;
  actionHref?: string;
  icon: React.ComponentType<{ className?: string }>;
}

function GuideStepList({ steps }: { steps: GuideStep[] }) {
  return (
    <div className="space-y-4">
      {steps.map((step) => {
        const Icon = step.icon;
        return (
          <div
            key={step.stepNumber}
            className="bento-card-static p-5 sm:p-7 rounded-3xl flex flex-col sm:flex-row gap-4 sm:gap-5 items-start"
          >
            <div className="flex items-center gap-3 shrink-0">
              <div className="w-11 h-11 rounded-2xl bg-[#C26D53]/10 text-[#C26D53] flex items-center justify-center font-mono text-sm font-bold">
                {step.stepNumber}
              </div>
              <div className="w-10 h-10 rounded-2xl bg-stone-100 dark:bg-white/[0.05] text-stone-700 dark:text-stone-300 flex items-center justify-center sm:hidden">
                <Icon className="w-5 h-5" />
              </div>
            </div>

            <div className="flex-1 space-y-3 min-w-0">
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-display font-bold text-stone-900 dark:text-white flex items-center gap-2">
                  <Icon className="w-4 h-4 text-[#C26D53] hidden sm:inline shrink-0" />
                  <span>{step.title}</span>
                </h2>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  {step.summary}
                </p>
              </div>

              <ul className="space-y-1.5 text-xs text-stone-700 dark:text-stone-300">
                {step.bullets.map((bullet) => (
                  <li key={bullet} className="flex items-start gap-2 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C26D53] mt-1.5 shrink-0" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>

              {step.actionLabel && step.actionHref && (
                <div className="pt-1">
                  <Link
                    href={step.actionHref}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C26D53] hover:underline"
                  >
                    <span>{step.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function GuideContent() {
  const { locale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRole: GuideRole =
    searchParams?.get("role") === "merchant" ? "merchant" : "user";
  const [role, setRole] = useState<GuideRole>(initialRole);

  useEffect(() => {
    const paramRole = searchParams?.get("role");
    if (paramRole === "merchant" || paramRole === "user") {
      setRole(paramRole);
    }
  }, [searchParams]);

  const handleSelectRole = (nextRole: GuideRole) => {
    setRole(nextRole);
    router.replace(`/guide?role=${nextRole}`, { scroll: false });
  };

  const isFil = locale === "fil";

  const userSteps: GuideStep[] = isFil
    ? [
        {
          stepNumber: "01",
          title: "Hanapin ang Tamang Lugar",
          summary:
            "Mag-browse ng mga lokal na restaurant, cafe, gaming cafe, salon, clinic, laundry, hotel, o coworking space nang hindi gumagawa ng account.",
          bullets: [
            "Piliin ang kategorya o i-type ang pangalan ng lugar, siyudad, o barangay sa search bar.",
            "Pindutin ang Near Me para makita ang pinakamalapit na bukas na lugar sa paligid mo.",
            "Gamitin ang bookmark button para ma-save ang paborito mong mga lugar sa Saved Places drawer ng iyong browser.",
          ],
          actionLabel: "Maghanap sa Discovery",
          actionHref: "/",
          icon: Compass,
        },
        {
          stepNumber: "02",
          title: "Tingnan ang Live Availability at Detalye ng Tindahan",
          summary:
            "Bago pumunta, alamin ang kasalukuyang slot status at praktikal na impormasyon ng establisyimento.",
          bullets: [
            "Basahin ang 4-state live status: Available, Limited, Busy, o Full, pati ang operating hours at maikling note ng staff.",
            "Tingnan ang tinatanggap na bayad (Cash, GCash, Maya, QRPh, o Cards), malapit na landmark, at impormasyon sa parking.",
            "Silipin ang service catalog, menu, at optional YouTube o Vimeo highlight video bago ka magpa-reserve.",
          ],
          icon: Info,
        },
        {
          stepNumber: "03",
          title: "Magpa-reserve Nang Walang Account (at Optional QR Fee)",
          summary:
            "Direkta sa tindahan ang reservation—walang sign-up o platform charge.",
          bullets: [
            "Pindutin ang Book Reservation sa store page o i-scan ang Booking QR Code ng tindahan sa counter para bumukas agad ang booking form.",
            "Kung nag-set ang tindahan ng reservation fee, i-scan o i-save ang static GCash, Maya, Bank, o QRPh QR code nila, magbayad direkta sa app mo, at i-upload ang payment screenshot (kusang nabubura ang screenshot pagkatapos ng visit, cancellation, o expiration).",
            "Pagka-submit, i-save o i-screenshot ang 16-character Reservation Code (hal. CXV-XXXX-XXXX-XXXX) na lalabas sa confirmation ticket.",
          ],
          icon: CalendarCheck,
        },
        {
          stepNumber: "04",
          title: "Buksan ang Reception Desk Gamit ang Reservation Code",
          summary:
            "Gamitin ang iyong 16-character Reservation Code para tingnan ang status, mag-reschedule, makipag-usap sa staff, o mag-cancel.",
          bullets: [
            "Pindutin ang Reception Desk button sa itaas na navigation bar at ilagay ang iyong 16-character Reservation Code.",
            "Tingnan kung anong step na ang booking mo (Arrived, Verified, Seated, o Done) at magpadala ng private encrypted message sa tindahan.",
            "Kung kailangan baguhin o kanselahin ang plano mo, pwede mong i-update ang oras o i-cancel doon mismo para mabakante ang slot.",
          ],
          icon: MessageSquare,
        },
      ]
    : [
        {
          stepNumber: "01",
          title: "Find the Right Place",
          summary:
            "Browse local restaurants, cafes, gaming hubs, salons, clinics, laundry shops, studios, and coworking spaces with no account needed.",
          bullets: [
            "Filter by business category or search by venue name, city, or barangay in the main search bar.",
            "Tap Near Me to sort nearby listings based on your current location.",
            "Use the bookmark button to keep favorite venues inside the Saved Places drawer in your browser.",
          ],
          actionLabel: "Browse Discovery",
          actionHref: "/",
          icon: Compass,
        },
        {
          stepNumber: "02",
          title: "Check 4-State Live Availability & Store Details",
          summary:
            "Check live capacity and practical visit details before you head out.",
          bullets: [
            "Check live slot indicators: Available (green), Limited (amber), Busy (orange), or Full (red), along with operating hours and any staff status note.",
            "Review accepted payment methods (Cash, GCash, Maya, QRPh, Cards), nearby landmarks, and parking details.",
            "Browse custom catalogs, menus, tags, and click-to-load video highlights before sending a request.",
          ],
          icon: Info,
        },
        {
          stepNumber: "03",
          title: "Reserve Without an Account (Including Optional Store QR Fees)",
          summary:
            "Send your reservation straight to the store with zero passwords or CXVRE platform fees.",
          bullets: [
            "Open the booking drawer on any store page, or scan the store's counter Booking QR Code (?book=1) to open the booking form immediately.",
            "If the store enables a reservation fee, scan or Save QR to pay their static GCash, Maya, Bank, or QRPh account directly in your wallet app, then attach your payment screenshot before submitting. Screenshots are deleted automatically when the visit finishes, cancels, or expires.",
            "Copy or screenshot your 16-character Reservation Code (format CXV-XXXX-XXXX-XXXX) on the confirmation ticket right after submitting.",
          ],
          icon: CalendarCheck,
        },
        {
          stepNumber: "04",
          title: "Track Your Booking in Reception Desk",
          summary:
            "Use your 16-character Reservation Code anytime to check progress, message staff privately, or cancel.",
          bullets: [
            "Click Reception Desk in the top navigation bar and paste your 16-character Reservation Code.",
            "Check your desk status step, payment verification status, and exchange private messages encrypted for that reservation code.",
            "Reschedule date/time, edit party notes, or cancel directly from Reception Desk so the slot opens back up.",
          ],
          icon: MessageSquare,
        },
      ];

  const merchantSteps: GuideStep[] = isFil
    ? [
        {
          stepNumber: "01",
          title: "Iparehistro ang Iyong Tindahan",
          summary:
            "Isang beses na registration para mailista ang negosyo mo at makatanggap ng encrypted bookings.",
          bullets: [
            "Punan ang business profile, category, address, schedule, at itakda ang exact map pin sa OpenStreetMap map picker.",
            "Gumawa ng malakas na Master Passphrase sa browser (hindi ito nakikita ng server) at i-download ang iyong offline Recovery Kit JSON file.",
            "Pagka-register, dadaan ang bagong listing sa provisional status (Pending Review) bago makatanggap ng Verified badge mula sa moderation team.",
          ],
          actionLabel: "Magparehistro Ngayon",
          actionHref: "/merchant/register",
          icon: Store,
        },
        {
          stepNumber: "02",
          title: "Patakbuhin ang Reception Desk at Counter QR",
          summary:
            "I-update ang live status at i-verify ang incoming bookings at payment screenshots sa iisang dashboard.",
          bullets: [
            "I-click ang tamang slot status (Available, Limited, Busy, o Full) at maglagay ng maikling custom note kung puno na o may queue.",
            "I-unlock ang incoming bookings gamit ang Master Passphrase para makita ang guest details, i-click ang View Receipt at Mark Paid kung may QR downpayment, at i-advance ang desk steps (Arrived → Verified → Seated → Done).",
            "Gamitin ang Booking QR Code tool sa Dashboard o Store Settings para maipakita o ma-print ang walk-in standee PNG.",
          ],
          actionLabel: "Buksan ang Dashboard",
          actionHref: "/merchant/dashboard",
          icon: LayoutDashboard,
        },
        {
          stepNumber: "03",
          title: "I-setup ang Catalog, Tags, at Optional Reservation Fee QR",
          summary:
            "Ipakita ang presyo, payment QR, at tamang impormasyon sa public page ng tindahan mo.",
          bullets: [
            "Mag-upload ng up to 2 highlight photos, YouTube/Vimeo video link, at menu o service catalog na may category-appropriate tags (at pwede ring magdagdag ng custom tag).",
            "Sa Payments section, i-toggle ang Optional Reservation Fee / Downpayment, ilagay ang halaga sa PHP, pangalan ng account, at i-upload ang static GCash/Maya/Bank/QRPh QR image (max 2MB). Direkta sa account mo papasok ang bayad ng customer.",
            "Ilagay ang landmarks, parking notes, at promo codes o announcement banner kapag may special offer.",
          ],
          actionLabel: "Buksan ang Store Settings",
          actionHref: "/merchant/settings",
          icon: Settings,
        },
        {
          stepNumber: "04",
          title: "Pamahalaan ang Maraming Branch at Store Status",
          summary:
            "Kontrolin ang branches, security passphrase, at store lifecycle under one owner login.",
          bullets: [
            "Magdagdag ng karagdagang branch under your umbrella account at mag-switch gamit ang Merchant Header switcher.",
            "Magpalit ng Master Passphrase o mag-sign out ng lahat ng active sessions anumang oras.",
            "Gamitin ang Store Lifecycle controls para mag-Pause ng listing, mag-set ng For Sale / Ownership Transfer, mag-set ng Permanent Closure, o mag-Delete ng store.",
          ],
          actionLabel: "Buksan ang Account",
          actionHref: "/merchant/account",
          icon: Building2,
        },
        {
          stepNumber: "05",
          title: "Ikonekta ang POS o External Website (Opsyonal)",
          summary:
            "Para sa mga store na may sariling POS system at gustong mag-sync ng bookings at availability.",
          bullets: [
            "Gumawa ng scoped API keys (`bookings:read`, `availability:write`, `catalog:read`) na may IP allowlist at custom quotas.",
            "Gamitin ang signed webhooks o embeddable live badge endpoint para ma-sync ang availability status sa website mo.",
          ],
          actionLabel: "Buksan ang Developer Settings",
          actionHref: "/merchant/developers",
          icon: Code2,
        },
      ]
    : [
        {
          stepNumber: "01",
          title: "Register Your Store & Export Your Recovery Kit",
          summary:
            "Set up your public store listing, map coordinates, and client-side key vault.",
          bullets: [
            "Fill in your business profile, category, address, schedule, and pin your exact coordinates on the OpenStreetMap map picker.",
            "Create your Master Passphrase in the browser (it is never sent in plaintext to the server) and save the offline Recovery Kit JSON file safely.",
            "New stores enter Pending Review while listed locally and receive Verified status once reviewed by platform moderation.",
          ],
          actionLabel: "Register Your Store",
          actionHref: "/merchant/register",
          icon: Store,
        },
        {
          stepNumber: "02",
          title: "Run Daily Operations & Verify QR Payment Screenshots",
          summary:
            "Update your 4-state availability, confirm guest arrivals, and verify direct QR receipts in your dashboard.",
          bullets: [
            "Switch between Available, Limited, Busy, and Full in one click and add a brief seating/queue note whenever needed.",
            "Unlock bookings with your passphrase, click View Receipt + Verify Payment / Mark Paid for reservations carrying a payment screenshot, and move guests through Arrived → Verified → Seated → Done.",
            "Click Booking QR Code in your Dashboard or Store Settings to show a counter QR on a tablet or download a printable PNG standee for walk-in guests.",
          ],
          actionLabel: "Open Dashboard",
          actionHref: "/merchant/dashboard",
          icon: LayoutDashboard,
        },
        {
          stepNumber: "03",
          title: "Configure Industry Catalog Tags & Direct QR Reservation Fee",
          summary:
            "Customize your store page with category-specific pricing tags, photos, and optional reservation downpayments.",
          bullets: [
            "Build your menu or service catalog with industry-specific preset tags (food, PC/gaming rates, laundry packages, salon services, clinics) plus custom plain tags.",
            "Optionally enable Reservation Fee / Downpayment in Store Settings: enter a PHP amount, your channel/account label, refund note, and upload a static PNG/JPG/WEBP QR image (max 2MB). Guests pay your account directly—CXVRE does not hold funds.",
            "Add nearby landmarks, parking notes, social links, promo codes, and a short store announcement.",
          ],
          actionLabel: "Open Store Settings",
          actionHref: "/merchant/settings",
          icon: Settings,
        },
        {
          stepNumber: "04",
          title: "Manage Branches, Passphrase Rotation & Store Lifecycle",
          summary:
            "Control multiple branches, security credentials, and storefront status from your owner account.",
          bullets: [
            "Add branch locations under one owner login and jump between them using the Merchant Header switcher.",
            "Rotate your Master Passphrase or revoke active sessions across devices whenever staff changes happen.",
            "Set your listing to Active, Paused, Open to Transfer (For Sale), Permanently Closed, or permanently delete your store record.",
          ],
          actionLabel: "Open Account",
          actionHref: "/merchant/account",
          icon: Building2,
        },
        {
          stepNumber: "05",
          title: "Connect Your POS or Website (Optional)",
          summary:
            "Sync live 4-state availability and encrypted bookings with your existing POS system or website.",
          bullets: [
            "Generate scoped API keys (bookings:read, availability:write, catalog:read) with IP allowlists, expiration dates, and custom quotas.",
            "Subscribe to signed HMAC webhooks or embed the public availability badge SVG/JSON directly on your site.",
          ],
          actionLabel: "Open Developer Settings",
          actionHref: "/merchant/developers",
          icon: Code2,
        },
      ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF] overflow-x-hidden">
      <Navbar />

      <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-14 space-y-8 flex-1">
        {/* Header */}
        <div className="space-y-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-900 dark:hover:text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isFil ? "Bumalik sa Discovery" : "Back to Discovery"}</span>
          </Link>

          <h1 className="text-2xl sm:text-4xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
            {isFil
              ? "Paano Gamitin ang CXVRE"
              : "How CXVRE Works — Step-by-Step Guide"}
          </h1>
          <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 max-w-2xl leading-relaxed">
            {isFil
              ? "Malinaw na gabay para sa mga bisitang gustong mag-book nang walang account, at para sa mga may-ari ng negosyong gustong magpalista."
              : "A straightforward walkthrough for visitors booking a local spot with no account, and for business owners managing bookings on CXVRE."}
          </p>
        </div>

        {/* Sliding Role Switcher Pill */}
        <div className="w-full max-w-md">
          <div
            className="relative grid grid-cols-2 p-1 rounded-full bg-stone-200/80 dark:bg-white/[0.06] border border-stone-200 dark:border-white/10"
            role="tablist"
            aria-label="Guide audience"
          >
            <span
              aria-hidden="true"
              className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-stone-900 dark:bg-[#F5F3EF] shadow-xs transition-transform duration-300 ease-out ${
                role === "merchant" ? "translate-x-full" : "translate-x-0"
              }`}
            />

            <button
              type="button"
              role="tab"
              aria-selected={role === "user"}
              onClick={() => handleSelectRole("user")}
              className={`relative z-10 px-3 sm:px-4 py-2.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-200 cursor-pointer truncate ${
                role === "user"
                  ? "text-white dark:text-[#0F0F0E]"
                  : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {isFil ? "Mga Bisita" : "For Customers"}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={role === "merchant"}
              onClick={() => handleSelectRole("merchant")}
              className={`relative z-10 px-3 sm:px-4 py-2.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-200 cursor-pointer truncate ${
                role === "merchant"
                  ? "text-white dark:text-[#0F0F0E]"
                  : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
              }`}
            >
              <Store className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {isFil ? "Mga Tindahan" : "For Merchants"}
              </span>
            </button>
          </div>
        </div>

        {/* Smooth Horizontal Glide Panel Viewport */}
        <div className="overflow-hidden w-full">
          <div
            className={`flex w-[200%] items-start transition-transform duration-300 ease-out ${
              role === "merchant" ? "-translate-x-1/2" : "translate-x-0"
            }`}
          >
            {/* Panel 1: Customers */}
            <div
              className={`w-1/2 shrink-0 pr-0.5 space-y-6 transition-opacity duration-300 ${
                role === "user" ? "opacity-100" : "opacity-0 pointer-events-none h-0 overflow-hidden"
              }`}
              aria-hidden={role !== "user"}
            >
              <GuideStepList steps={userSteps} />

              <section className="p-5 sm:p-6 rounded-3xl bg-stone-100/80 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Receipt className="w-5 h-5 text-[#C26D53] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-display font-bold text-stone-900 dark:text-white">
                      {isFil
                        ? "Direktang Store QR at Auto-Delete Screenshots"
                        : "Direct Store QR Payments & Auto-Deleted Receipts"}
                    </h3>
                    <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                      {isFil
                        ? "Kapag humihingi ng downpayment ang tindahan gamit ang static QR nila, diretso sa account ng tindahan ang bayad mo. Awtomatikong binubura ang in-upload mong screenshot kapag natapos, nakansela, o nag-expire ang booking."
                        : "When a store requests a reservation fee via static QR, transfers go straight to that store's own account. Uploaded screenshots are deleted automatically as soon as your booking completes, cancels, or expires."}
                    </p>
                  </div>
                </div>
                <Link
                  href="/"
                  className="px-4 py-2 rounded-full bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold shrink-0 text-center"
                >
                  {isFil ? "Maghanap ng Lugar" : "Explore Places"}
                </Link>
              </section>
            </div>

            {/* Panel 2: Merchants */}
            <div
              className={`w-1/2 shrink-0 pl-0.5 space-y-6 transition-opacity duration-300 ${
                role === "merchant" ? "opacity-100" : "opacity-0 pointer-events-none h-0 overflow-hidden"
              }`}
              aria-hidden={role !== "merchant"}
            >
              {/* Honest Merchant Summary Cards */}
              <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bento-card-static p-5 rounded-2xl space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#C26D53]">
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span>{isFil ? "Registration at Recovery Kit" : "Store Registration & Vault"}</span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    {isFil
                      ? "Ilagay ang detalye ng tindahan, itakda ang map coordinates, i-save ang offline Recovery Kit JSON, at hintayin ang admin approval."
                      : "Enter store details, set map pin coordinates, download your offline Recovery Kit JSON, and complete admin review."}
                  </p>
                </div>

                <div className="bento-card-static p-5 rounded-2xl space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    <LayoutDashboard className="w-4 h-4 shrink-0" />
                    <span>{isFil ? "Live Desk at Payment Proof" : "Daily Desk & Receipt Check"}</span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    {isFil
                      ? "I-update ang Available / Limited / Busy / Full status, tingnan ang booking screenshots, at i-verify ang bayad."
                      : "Switch Available, Limited, Busy, or Full status, check uploaded payment screenshots, and advance guest check-in steps."}
                  </p>
                </div>

                <div className="bento-card-static p-5 rounded-2xl space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200">
                    <Wrench className="w-4 h-4 text-[#C26D53] shrink-0" />
                    <span>{isFil ? "Mga Counter at POS Tools" : "Counter QR & Optional Tools"}</span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    {isFil
                      ? "Printable counter Booking QR Code, static downpayment QR, industry catalog tags, at POS API keys."
                      : "Printable counter Booking QR standee, static payment QR fee, industry catalog tags, and optional POS API keys."}
                  </p>
                </div>
              </section>

              <GuideStepList steps={merchantSteps} />

              <section className="p-5 sm:p-6 rounded-3xl bg-stone-100/80 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <QrCode className="w-5 h-5 text-[#C26D53] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-display font-bold text-stone-900 dark:text-white">
                      {isFil
                        ? "Booking QR Code sa Counter + Direct Fee QR"
                        : "Counter Booking QR Standee + Static Fee QR"}
                    </h3>
                    <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                      {isFil
                        ? "I-download bilang PNG ang Counter Booking QR mula sa Dashboard o Store Settings para sa walk-in guests, at maglagay ng sariling payment QR sa Settings kung kailangan ng downpayment."
                        : "Download a printable PNG Counter Booking QR from Dashboard or Store Settings for walk-ins, and optionally upload your own payment QR in Settings to collect reservation downpayments directly."}
                    </p>
                  </div>
                </div>
                <Link
                  href="/merchant/dashboard"
                  className="px-4 py-2 rounded-full bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold shrink-0 text-center"
                >
                  {isFil ? "Buksan ang Dashboard" : "Go to Dashboard"}
                </Link>
              </section>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function GuidePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5] dark:bg-[#0F0F0E]">
          <div className="w-7 h-7 border-2 border-stone-400 border-t-[#C26D53] rounded-full animate-spin" />
        </div>
      }
    >
      <GuideContent />
    </Suspense>
  );
}
