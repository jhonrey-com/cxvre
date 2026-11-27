"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Building2, Store, CheckCircle2, ArrowRight, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";

function PostRegisterSetupContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const urlStoreId = searchParams.get("storeId") || "";
  const urlStoreName = searchParams.get("name") || "";

  const [storeId, setStoreId] = useState(urlStoreId);
  const [storeName, setStoreName] = useState(urlStoreName || "Your Establishment");
  const [accountType, setAccountType] = useState<"SINGLE" | "UMBRELLA">("SINGLE");
  const [umbrellaName, setUmbrellaName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!urlStoreId || !urlStoreName) {
      fetch("/api/merchant/session")
        .then((res) => res.json())
        .then((data) => {
          if (data?.store) {
            if (!urlStoreId) setStoreId(data.store.id);
            if (!urlStoreName) setStoreName(data.store.name);
          }
        })
        .catch(() => {
          // ignore
        });
    }
  }, [urlStoreId, urlStoreName]);

  const handleCompleteSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const finalAccountName =
      accountType === "SINGLE" ? storeName : umbrellaName.trim();

    if (accountType === "UMBRELLA" && finalAccountName.length < 2) {
      setError("Please enter your Parent / Umbrella Company or Hospitality Group name.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/merchant/onboarding-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId,
          accountType,
          accountName: finalAccountName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not complete organization setup");
      }

      if (typeof window !== "undefined" && storeId) {
        sessionStorage.setItem("cxvre_last_store_id", storeId);
      }
      router.push("/merchant/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save organization structure");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0C0C0B] text-stone-900 dark:text-[#F5F3EF]">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-2xl bg-white dark:bg-[#161514] rounded-3xl border border-stone-200 dark:border-white/10 shadow-xl p-6 sm:p-10 space-y-8">
          {/* Header */}
          <div className="space-y-3 text-center">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Step 2 of 2 — Provisional Store Live
            </p>
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight">
              Complete Your Merchant & Business Account Setup
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 max-w-lg mx-auto leading-relaxed">
              Choose how <strong>{storeName}</strong> is structured. You can link additional branches or transfer store ownership at any time from Store Settings.
            </p>
          </div>

          <form onSubmit={handleCompleteSetup} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Option A: Single Store Entity */}
              <button
                type="button"
                onClick={() => setAccountType("SINGLE")}
                className={`p-5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                  accountType === "SINGLE"
                    ? "border-[#C26D53] bg-[#C26D53]/[0.06] dark:bg-[#C26D53]/10 ring-2 ring-[#C26D53]/30"
                    : "border-stone-200 dark:border-white/10 hover:border-stone-300 dark:hover:border-white/20 bg-stone-50/60 dark:bg-white/[0.02]"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-[#C26D53]/15 text-[#C26D53] flex items-center justify-center">
                      <Store className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-stone-200 dark:bg-white/10 text-stone-700 dark:text-stone-300">
                      1-Click Default
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-stone-900 dark:text-white pt-1">
                    Option A — Single Store Entity
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                    Independent establishment operating under its own store identity. Auto-fills your merchant account with your exact store name.
                  </p>
                </div>
                <div className="pt-2 border-t border-stone-200/70 dark:border-white/10 text-[11px] font-mono text-stone-600 dark:text-stone-300 truncate">
                  Entity: <strong>{storeName}</strong>
                </div>
              </button>

              {/* Option B: Parent / Umbrella Company */}
              <button
                type="button"
                onClick={() => setAccountType("UMBRELLA")}
                className={`p-5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                  accountType === "UMBRELLA"
                    ? "border-[#5B8266] bg-[#5B8266]/[0.06] dark:bg-[#5B8266]/10 ring-2 ring-[#5B8266]/30"
                    : "border-stone-200 dark:border-white/10 hover:border-stone-300 dark:hover:border-white/20 bg-stone-50/60 dark:bg-white/[0.02]"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-[#5B8266]/15 text-[#5B8266] flex items-center justify-center">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#5B8266]/15 text-[#5B8266]">
                      Multi-Branch Ready
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-stone-900 dark:text-white pt-1">
                    Option B — Parent / Umbrella Group
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                    Hospitality group, restaurant collective, or parent company managing multiple store branches under one umbrella.
                  </p>
                </div>
                <div className="pt-2 border-t border-stone-200/70 dark:border-white/10 text-[11px] font-mono text-[#5B8266] truncate">
                  Unified Store Switcher Enabled
                </div>
              </button>
            </div>

            {/* Conditional Input for Option A or Option B */}
            {accountType === "SINGLE" ? (
              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                    Merchant Account Name (Auto-Filled)
                  </span>
                  <p className="text-sm font-semibold text-stone-900 dark:text-white">
                    {storeName}
                  </p>
                </div>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  Ready
                </span>
              </div>
            ) : (
              <div className="space-y-2 animate-in fade-in duration-200">
                <label className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300 block">
                  Parent / Umbrella Company or Hospitality Group Name
                </label>
                <input
                  type="text"
                  value={umbrellaName}
                  onChange={(e) => setUmbrellaName(e.target.value)}
                  placeholder="e.g., Bohol Heritage Hospitality Group or Abaca Group"
                  className="w-full px-4 py-3 rounded-2xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1C1B19] text-sm text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5B8266]/40"
                  autoFocus
                />
                <p className="text-[11px] text-stone-500">
                  All branches linked to this umbrella group will appear in your top header Store Switcher.
                </p>
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400 font-medium">
                {error}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-stone-200 dark:border-white/10">
              <div className="flex items-center gap-2 text-[11px] text-stone-500">
                <ShieldCheck className="w-4 h-4 text-[#5B8266] shrink-0" />
                <span>Private store encryption key active in browser memory</span>
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-stone-900 text-white dark:bg-[#F5F3EF] dark:text-[#0F0F0E] font-semibold text-xs tracking-wide hover:opacity-95 transition flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
              >
                <span>{isSaving ? "Configuring Workspace..." : "Confirm & Launch Live Desk"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

export default function PostRegisterCompletePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0C0C0B]" />}>
      <PostRegisterSetupContent />
    </Suspense>
  );
}

