"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Compass,
  Building2,
  ChevronDown,
  PlusCircle,
  Volume2,
  VolumeX,
  Settings,
  LogOut,
  ExternalLink,
  Code2,
  UserCog,
} from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";
import { StoreListing } from "@/lib/schemas/store";

interface MerchantHeaderProps {
  currentStore: StoreListing;
  branches?: Array<{
    id: string;
    name: string;
    category: string;
    city?: string;
    province?: string;
    liveSeatingStatus?: string;
    verificationStatus?: string;
  }>;
  isLiveRelayActive?: boolean;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onStoreSwitched?: (newStore: StoreListing) => void;
}

export function MerchantHeader({
  currentStore,
  branches = [],
  isLiveRelayActive = true,
  soundEnabled = true,
  onToggleSound,
  onStoreSwitched,
}: MerchantHeaderProps) {
  const router = useRouter();
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  // Close switcher on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        switcherRef.current &&
        !switcherRef.current.contains(e.target as Node)
      ) {
        setIsSwitcherOpen(false);
      }
    }
    if (isSwitcherOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isSwitcherOpen]);

  const handleSwitchBranch = async (targetStoreId: string) => {
    if (targetStoreId === currentStore.id) {
      setIsSwitcherOpen(false);
      return;
    }

    try {
      setSwitchingId(targetStoreId);
      const res = await fetch("/api/merchant/switch-store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId: targetStoreId, targetStoreId }),
      });

      const data = await res.json();
      if (data.success && data.store) {
        if (typeof window !== "undefined") {
          sessionStorage.setItem("cxvre_last_store_id", data.store.id);
          // Carry over active unwrapped private key across sibling branches owned by the same merchant account
          const existingPk =
            sessionStorage.getItem(`cxvre_unwrapped_key_${currentStore.id}`) ||
            sessionStorage.getItem(`cxvre_pk_${currentStore.id}`) ||
            sessionStorage.getItem("cxvre_active_merchant_pk");
          if (existingPk) {
            sessionStorage.setItem(`cxvre_unwrapped_key_${data.store.id}`, existingPk);
            sessionStorage.setItem(`cxvre_pk_${data.store.id}`, existingPk);
            sessionStorage.setItem("cxvre_active_merchant_pk", existingPk);
          }
        }
        if (onStoreSwitched) {
          onStoreSwitched(data.store);
        } else {
          window.location.reload();
        }
      } else {
        alert(data.error || "Failed to switch establishment branch");
      }
    } catch (err) {
      console.error("Error switching store branch:", err);
      alert("Error switching establishment branch");
    } finally {
      setSwitchingId(null);
      setIsSwitcherOpen(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch("/api/merchant/logout", { method: "POST" });
    } catch {
      // ignore
    }
    if (typeof window !== "undefined") {
      localStorage.removeItem("cxvre_merchant_session");
      document.cookie =
        "cxvre_merchant_session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT;";
    }
    router.push("/merchant/login");
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b backdrop-blur-xl transition-colors duration-200 bg-[#FAF8F5]/90 border-stone-200/80 text-stone-900 dark:bg-[#0C0C0B]/90 dark:border-white/[0.07] dark:text-[#F5F3EF]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand + Active Store Switcher */}
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 group shrink-0" title="Go to CXVRE public discovery">
            <div className="w-8 h-8 rounded-full flex items-center justify-center transition-transform group-hover:scale-105 bg-stone-900 text-white dark:bg-[#F5F3EF] dark:text-[#0F0F0E]">
              <Compass className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-base tracking-tight hidden sm:inline">
              CXVRE
            </span>
          </Link>

          <span className="text-stone-300 dark:text-stone-700 hidden sm:inline">•</span>

          {/* Store Switcher Dropdown */}
          <div ref={switcherRef} className="relative">
            <button
              type="button"
              onClick={() => setIsSwitcherOpen(!isSwitcherOpen)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-stone-200 dark:border-white/10 hover:border-stone-400 bg-white dark:bg-white/[0.04] text-xs font-semibold text-stone-800 dark:text-stone-200 transition cursor-pointer shadow-xs max-w-[200px] sm:max-w-xs"
            >
              <Building2 className="w-3.5 h-3.5 text-[#C26D53] shrink-0" />
              <span className="truncate">{currentStore.name}</span>
              <ChevronDown className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            </button>

            {isSwitcherOpen && (
              <div className="absolute left-0 top-full mt-2 w-72 bg-white dark:bg-[#181716] rounded-2xl border border-stone-200 dark:border-white/10 shadow-2xl p-2 space-y-1 animate-in zoom-in-95 duration-150 z-50 text-left">
                <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                  Your Branches ({branches.length > 0 ? branches.length : 1})
                </div>

                <div className="max-h-60 overflow-y-auto enterprise-scroll space-y-1">
                  {branches.length > 0 ? (
                    branches.map((branch) => {
                      const isActive = branch.id === currentStore.id;
                      const isBusy = switchingId === branch.id;
                      return (
                        <button
                          key={branch.id}
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSwitchBranch(branch.id)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs transition cursor-pointer ${
                            isActive
                              ? "bg-stone-900 text-white dark:bg-white dark:text-black font-semibold"
                              : "hover:bg-stone-100 dark:hover:bg-white/5 text-stone-700 dark:text-stone-300"
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <p className="truncate">{branch.name}</p>
                            <p className="text-[10px] opacity-75 truncate">
                              {branch.city || "Branch"} • {branch.liveSeatingStatus || "Available"}
                            </p>
                          </div>
                          {isActive && <span className="text-[10px] uppercase font-bold shrink-0">Active</span>}
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-3 py-2 text-xs text-stone-600 dark:text-stone-400">
                      {currentStore.name} (Primary Branch)
                    </div>
                  )}
                </div>

                <div className="border-t border-stone-100 dark:border-white/10 pt-1 mt-1">
                  <Link
                    href="/merchant/register?addBranch=1"
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#C26D53] hover:bg-stone-50 dark:hover:bg-white/5 transition"
                    onClick={() => setIsSwitcherOpen(false)}
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>+ Add Another Store / Branch</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Desk status, Chime toggle, Settings, Sign Out, Theme */}
        <div className="flex items-center gap-2 sm:gap-3 text-xs">
          {/* Live Desk Status Pill */}
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 font-semibold text-[11px]">
            <span className="relative flex h-2 w-2">
              {isLiveRelayActive && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span className={`relative inline-flex rounded-full h-2 w-2 ${isLiveRelayActive ? "bg-emerald-500" : "bg-stone-400"}`} />
            </span>
            <span>Live Desk</span>
          </div>

          {/* Sound Chime Toggle */}
          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              className="p-2 rounded-full border border-stone-200 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5 text-stone-600 dark:text-stone-300 transition cursor-pointer"
              title={soundEnabled ? "Mute notification chime" : "Enable notification chime"}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#5B8266]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-stone-400" />
              )}
            </button>
          )}

          {/* Account Shortcut */}
          <Link
            href="/merchant/account"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-stone-200 dark:border-white/10 hover:border-stone-400 bg-white dark:bg-white/[0.04] text-stone-700 dark:text-stone-300 transition font-medium"
            title="Organization Account, Passphrase & Security"
          >
            <UserCog className="w-3.5 h-3.5 text-[#5B8266]" />
            <span className="hidden lg:inline">Account</span>
          </Link>

          {/* Store Settings Shortcut */}
          <Link
            href="/merchant/settings"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-stone-200 dark:border-white/10 hover:border-stone-400 bg-white dark:bg-white/[0.04] text-stone-700 dark:text-stone-300 transition font-medium"
            title="Store Settings & Menu Engine"
          >
            <Settings className="w-3.5 h-3.5 text-stone-500" />
            <span className="hidden sm:inline">Store Settings</span>
          </Link>

          {/* API Guardrails Docs */}
          <Link
            href="/merchant/developers"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-stone-200 dark:border-white/10 hover:border-stone-400 bg-white dark:bg-white/[0.04] text-stone-700 dark:text-stone-300 transition font-medium"
            title="Developer API Guardrails & Integration Docs"
          >
            <Code2 className="w-3.5 h-3.5 text-[#C26D53]" />
            <span className="hidden xl:inline">API Guardrails</span>
          </Link>

          {/* Public Profile Preview */}
          <Link
            href={`/store/${currentStore.id}`}
            target="_blank"
            className="p-2 rounded-full border border-stone-200 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5 text-stone-600 dark:text-stone-300 transition"
            title="View public establishment profile"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          {/* Sign Out */}
          <button
            type="button"
            onClick={handleSignOut}
            className="p-2 rounded-full border border-stone-200 dark:border-white/10 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-stone-500 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
            title="Lock and sign out of node"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

