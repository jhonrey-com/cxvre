"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  Store,
  KeyRound,
  ShieldCheck,
  Share2,
  Check,
  Heart,
  Sliders,
  LogOut,
  MapPin,
  ArrowUpRight,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { LanguageToggle, ThemeToggle } from "./ThemeToggle";

interface EnterpriseSystemBarProps {
  label?: string;
  sublabel?: string;
}

function EnterpriseSystemBar({
  label = "CXVRE Merchant Workspace",
  sublabel = "End-to-End Encrypted Node",
}: EnterpriseSystemBarProps) {
  return (
    <footer className="border-t border-stone-200 dark:border-white/[0.06] bg-[#FAF8F5] dark:bg-[#0C0C0B] text-stone-500 dark:text-stone-400 py-3.5 px-4 sm:px-6 transition-colors duration-200 text-xs">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="font-mono text-[11px] font-semibold text-stone-800 dark:text-stone-200">
            {label}
          </span>
          <span className="text-stone-300 dark:text-stone-700">•</span>
          <span className="text-[11px] text-stone-500 dark:text-stone-400">
            {sublabel}
          </span>
        </div>
        <div className="flex items-center gap-4 text-[11px]">
          <Link href="/legal/privacy" className="hover:text-stone-900 dark:hover:text-white transition">
            Privacy Policy
          </Link>
          <Link href="/legal/terms" className="hover:text-stone-900 dark:hover:text-white transition">
            Terms of Use
          </Link>
          <a href="mailto:hi@cxvre.com" className="hover:text-stone-900 dark:hover:text-white transition">
            Desk Support
          </a>
        </div>
      </div>
    </footer>
  );
}

export function Footer() {
  const pathname = usePathname();
  const { t } = useI18n();
  const [isMerchantLoggedIn, setIsMerchantLoggedIn] = useState(false);
  const [inviteBusinessName, setInviteBusinessName] = useState("");
  const [inviteCopied, setInviteCopied] = useState(false);
  const [toastFeedback, setToastFeedback] = useState("");
  const [exploreCities, setExploreCities] = useState<string[]>([
    "Tagbilaran City",
    "Cebu City",
    "Panglao",
    "Makati",
    "Taguig",
    "Dumaguete City",
  ]);

  useEffect(() => {
    const hasSession =
      typeof window !== "undefined" &&
      (Boolean(localStorage.getItem("cxvre_merchant_session")) ||
        document.cookie.includes("cxvre_merchant_session="));
    setIsMerchantLoggedIn(hasSession);
  }, []);

  const isAdminRoute = Boolean(pathname && /^\/[a-f0-9]{64}(\/.*)?$/i.test(pathname));

  useEffect(() => {
    if (isAdminRoute || pathname?.startsWith("/merchant")) return;
    fetch("/api/cities/top")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.cities) && data.cities.length > 0) {
          setExploreCities(
            data.cities.map((c: { cityName: string }) => c.cityName).filter(Boolean)
          );
        }
      })
      .catch(() => {});
  }, [isAdminRoute, pathname]);

  if (isAdminRoute) {
    return null;
  }

  if (pathname?.startsWith("/merchant")) {
    return (
      <EnterpriseSystemBar
        label="CXVRE Merchant Workspace"
        sublabel="End-to-End Encrypted Node"
      />
    );
  }

  const handleCopyInvite = async () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const nameParam = inviteBusinessName.trim()
      ? `&name=${encodeURIComponent(inviteBusinessName.trim())}`
      : "";
    const inviteUrl = `${origin}/merchant/register?ref=invite${nameParam}`;

    let copied = false;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(inviteUrl);
        copied = true;
      } catch {
        // Fallback below
      }
    }

    if (!copied && typeof document !== "undefined") {
      const textarea = document.createElement("textarea");
      textarea.value = inviteUrl;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
      } catch {
        // ignore
      }
      document.body.removeChild(textarea);
    }

    setInviteCopied(true);
    setToastFeedback(
      inviteBusinessName.trim()
        ? `Invite Link Copied for ${inviteBusinessName.trim()}`
        : "Invite Link Copied"
    );
    setTimeout(() => {
      setInviteCopied(false);
      setToastFeedback("");
    }, 2500);
  };

  const handleSignOut = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("cxvre_merchant_session");
      document.cookie =
        "cxvre_merchant_session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
      setIsMerchantLoggedIn(false);
      window.location.href = "/";
    }
  };

  return (
    <footer className="border-t transition-colors duration-200 bg-[#F3F0EA] border-stone-300 text-stone-700 dark:bg-[#0C0C0B] dark:border-stone-800/80 dark:text-stone-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
        {/* Balanced 5-Column Layout (4 + 2 + 2 + 2 + 2 = 12 cols) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 pb-12 border-b border-stone-300 dark:border-stone-800/80">
          {/* Column 1: Brand (Span 4) */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full flex items-center justify-center bg-stone-900 text-white dark:bg-[#F5F3EF] dark:text-[#0F0F0E]">
                <Compass className="w-4 h-4" />
              </div>
              <span className="font-display font-bold text-xl text-stone-900 dark:text-white tracking-tight">
                {t("brandName")}
              </span>
            </div>
            <p className="text-sm font-semibold text-stone-900 dark:text-stone-200">
              Find good spots. Reserve direct.
            </p>
            <p className="text-xs text-stone-600 dark:text-stone-400 max-w-sm leading-relaxed">
              Local discovery and direct venue booking across the Philippines—no consumer accounts, tracking cookies, or plain-text personal data stored.
            </p>
            <div className="pt-1 flex items-center gap-2 text-xs text-[#5B8266] dark:text-[#6B9377] font-semibold">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t("noPaymentNote")}</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-stone-500">
              <Heart className="w-3.5 h-3.5 text-[#C26D53] shrink-0" />
              <span>
                Contact:{" "}
                <a
                  href="mailto:hi@cxvre.com"
                  className="font-medium text-stone-700 dark:text-stone-300 hover:underline"
                >
                  hi@cxvre.com
                </a>
              </span>
            </div>
          </div>

          {/* Column 2: Explore Cities (Span 2) */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-stone-100">
              Explore Cities
            </h4>
            <ul className="space-y-2.5 text-sm">
              {exploreCities.map((cityName) => (
                <li key={cityName}>
                  <Link
                    href={`/?city=${encodeURIComponent(cityName)}`}
                    className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition group"
                  >
                    <MapPin className="w-3.5 h-3.5 text-stone-400 group-hover:text-[#C26D53] transition shrink-0" />
                    <span>{cityName}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Platform (Span 2) */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-stone-100">
              Platform
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/about"
                  className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition"
                >
                  About CXVRE
                </Link>
              </li>
              <li>
                <Link
                  href="/guide"
                  className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition"
                >
                  User &amp; Merchant Guide
                </Link>
              </li>
              <li>
                <Link
                  href="/developers"
                  className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition"
                >
                  Developer Docs
                </Link>
              </li>
              <li>
                <Link
                  href="/feedback"
                  className="font-semibold text-[#C26D53] hover:underline transition"
                >
                  Feedback &amp; Bug Report
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: For Businesses (Span 2) */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-stone-100">
              For Businesses
            </h4>
            {isMerchantLoggedIn ? (
              <div className="space-y-2.5 text-sm">
                <Link
                  href="/merchant/dashboard"
                  className="flex items-center gap-2 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white font-medium"
                >
                  <Store className="w-3.5 h-3.5 text-[#5B8266] shrink-0" />
                  <span>{t("merchantDeskTitle")}</span>
                </Link>
                <Link
                  href="/merchant/settings"
                  className="flex items-center gap-2 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#C26D53] shrink-0" />
                  <span>{t("storeSettingsTab")}</span>
                </Link>
                <a
                  href="mailto:hi@cxvre.com"
                  className="flex items-center gap-2 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white"
                >
                  <span>Merchant Support</span>
                  <ArrowUpRight className="w-3 h-3 text-stone-400 shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex items-center gap-1.5 pt-1 text-xs text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out of Desk</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 text-sm">
                <div>
                  <Link
                    href="/merchant/register"
                    className="flex items-center gap-2 font-medium text-stone-900 dark:text-white hover:text-[#C26D53] transition"
                  >
                    <Store className="w-3.5 h-3.5 text-[#5B8266] shrink-0" />
                    <span>List Your Store</span>
                  </Link>
                </div>
                <div>
                  <Link
                    href="/merchant/login"
                    className="flex items-center gap-2 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#C26D53] shrink-0" />
                    <span>Store Login</span>
                  </Link>
                </div>

                {/* Compact Stacked Invite Box (Zero Placeholder Truncation) */}
                <div className="pt-2 space-y-2">
                  <span className="text-xs font-semibold text-stone-700 dark:text-stone-300 block">
                    {t("inviteBusiness")}
                  </span>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleCopyInvite();
                    }}
                    className="flex flex-col gap-2 w-full"
                  >
                    <input
                      type="text"
                      value={inviteBusinessName}
                      onChange={(e) => setInviteBusinessName(e.target.value)}
                      placeholder="Store name..."
                      className="w-full text-xs py-2 px-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-[#C26D53]/40 transition shadow-inner"
                    />
                    <button
                      type="submit"
                      className={`w-full px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-xs active:scale-95 flex items-center justify-center gap-1.5 ${
                        inviteCopied
                          ? "bg-[#5B8266] text-white"
                          : "bg-[#C26D53] hover:bg-[#B05B42] text-white"
                      }`}
                    >
                      {inviteCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Invite Link Copied</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Copy Invite</span>
                        </>
                      )}
                    </button>
                  </form>
                  {toastFeedback && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium animate-in fade-in slide-in-from-top-1">
                      {toastFeedback}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Column 5: Legal & Safety (Span 2) */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-stone-100">
              Legal &amp; Safety
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/legal/privacy"
                  className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/terms"
                  className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition"
                >
                  Terms of Use
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/cookies"
                  className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition"
                >
                  Cookie Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/safety"
                  className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition"
                >
                  Safety Guidelines
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/takedown"
                  className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition"
                >
                  Report / Takedown
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Preference Strip */}
        <div className="pt-6 border-t border-stone-200/60 dark:border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-stone-500 dark:text-stone-400">
          <p>© 2026 CXVRE. All rights reserved.</p>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </div>
    </footer>
  );
}
