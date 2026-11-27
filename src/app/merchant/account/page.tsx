"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  ShieldCheck,
  KeyRound,
  Download,
  LogOut,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Sliders,
} from "lucide-react";
import { MerchantHeader } from "@/components/MerchantHeader";
import { StoreListing } from "@/lib/schemas/store";
import {
  deriveAuthKey,
  unwrapPrivateKeyWithPassphrase,
  wrapPrivateKeyWithPassphrase,
  generateMerchantRecoveryKit,
} from "@/lib/crypto/e2ee";

interface AccountResponse {
  activeStore: StoreListing;
  account: {
    id: string;
    accountName: string;
    accountType: "SINGLE" | "UMBRELLA";
    ownerEmail: string;
    phone?: string;
  };
  branches: Array<{
    id: string;
    name: string;
    category: string;
    city?: string;
    province?: string;
    verificationStatus?: string;
    lifecycleStatus?: string;
    liveSeatingStatus?: string;
  }>;
  activeSessionCount: number;
  vault: {
    encryptedPrivateKey: string;
    keySalt: string;
    keyIv: string;
    publicKeySpki: string;
  } | null;
}

export default function MerchantAccountPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AccountResponse | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Org Profile form
  const [accountName, setAccountName] = useState("");
  const [accountType, setAccountType] = useState<"SINGLE" | "UMBRELLA">("SINGLE");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Passphrase rotation form
  const [currentPassphrase, setCurrentPassphrase] = useState("");
  const [newPassphrase, setNewPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [rotatingPassphrase, setRotatingPassphrase] = useState(false);

  const loadAccount = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/merchant/account");
      if (res.status === 401) {
        router.push("/merchant/login");
        return;
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Unable to load merchant account.");
      }
      setData(json as AccountResponse);
      setAccountName(json.account?.accountName || json.activeStore?.name || "");
      setAccountType(json.account?.accountType === "UMBRELLA" ? "UMBRELLA" : "SINGLE");
      setOwnerEmail(json.account?.ownerEmail || json.activeStore?.ownerEmail || "");
      setPhone(json.account?.phone || json.activeStore?.phone || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load account.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setNotice("");
    setError("");
    try {
      const res = await fetch("/api/merchant/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_PROFILE",
          accountName,
          accountType,
          ownerEmail,
          phone,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed saving account profile.");
      }
      setNotice("Organization account profile saved.");
      await loadAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRotatePassphrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.vault) return;
    if (newPassphrase.trim().length < 10) {
      setError("New master passphrase must be at least 10 characters.");
      return;
    }
    if (newPassphrase !== confirmPassphrase) {
      setError("New passphrase confirmation does not match.");
      return;
    }

    setRotatingPassphrase(true);
    setError("");
    setNotice("");

    try {
      const unwrappedPrivateKey = await unwrapPrivateKeyWithPassphrase(
        {
          encryptedPrivateKeyBlob: data.vault.encryptedPrivateKey,
          salt: data.vault.keySalt,
          iv: data.vault.keyIv,
        },
        currentPassphrase.trim()
      );

      const identifier = data.activeStore.ownerEmail || data.activeStore.email;
      const [currentAuthKey, newAuthKey, rewrapped] = await Promise.all([
        deriveAuthKey(identifier, currentPassphrase.trim()),
        deriveAuthKey(identifier, newPassphrase.trim()),
        wrapPrivateKeyWithPassphrase(unwrappedPrivateKey, newPassphrase.trim()),
      ]);

      const res = await fetch("/api/merchant/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ROTATE_PASSPHRASE",
          currentAuthKey,
          newAuthKey,
          wrappedPrivateKey: rewrapped,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Passphrase rotation failed.");
      }

      sessionStorage.setItem(
        `cxvre_unwrapped_key_${data.activeStore.id}`,
        unwrappedPrivateKey
      );
      setCurrentPassphrase("");
      setNewPassphrase("");
      setConfirmPassphrase("");
      setNotice("Master passphrase rotated and encrypted key vault re-sealed.");
      await loadAccount();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Current passphrase could not unwrap your local key."
      );
    } finally {
      setRotatingPassphrase(false);
    }
  };

  const handleDownloadRecoveryKit = () => {
    if (!data?.vault) return;
    const jsonString = generateMerchantRecoveryKit(
      data.activeStore.id,
      data.activeStore.name,
      data.vault.publicKeySpki,
      {
        encryptedPrivateKeyBlob: data.vault.encryptedPrivateKey,
        salt: data.vault.keySalt,
        iv: data.vault.keyIv,
        iterations: 100000,
      }
    );
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `cxvre-recovery-kit-${data.activeStore.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSignOutAll = async () => {
    try {
      const res = await fetch("/api/merchant/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SIGN_OUT_ALL" }),
      });
      if (res.ok) {
        router.push("/merchant/login");
      }
    } catch {
      setError("Failed revoking sessions.");
    }
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5] dark:bg-[#0F0F0E] text-xs text-stone-500">
        Loading merchant organization account...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      <MerchantHeader currentStore={data.activeStore} branches={data.branches} />

      <main className="max-w-5xl mx-auto w-full px-4 sm:px-8 py-8 sm:py-10 space-y-6 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <Link
              href="/merchant/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-900 dark:hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Reception Desk</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-stone-900 dark:text-white">
              Merchant Organization &amp; Vault Security
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Global account identity, owned branches portfolio, passphrase vault rotation, and recovery backup.
            </p>
          </div>

          <Link
            href="/merchant/settings"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-stone-200 dark:border-white/10 bg-white dark:bg-[#1A1918] text-xs font-semibold hover:border-[#C26D53] transition"
          >
            <Sliders className="w-3.5 h-3.5 text-[#C26D53]" />
            <span>Storefront Settings &amp; Menus</span>
          </Link>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Umbrella Profile & Security Vault */}
          <div className="lg:col-span-7 space-y-6">
            <form onSubmit={handleSaveProfile} className="bento-card-static p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-3">
                <Building2 className="w-4 h-4 text-[#C26D53]" />
                <h2 className="text-sm font-display font-semibold text-stone-900 dark:text-white">
                  Umbrella / Parent Organization
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    Organization / Owner Name
                  </label>
                  <input
                    type="text"
                    required
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className="w-full px-3 py-2 pill-input"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    Account Structure
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) =>
                      setAccountType(e.target.value === "UMBRELLA" ? "UMBRELLA" : "SINGLE")
                    }
                    className="w-full px-3 py-2 pill-input bg-white dark:bg-[#1A1918]"
                  >
                    <option value="SINGLE">Single Establishment</option>
                    <option value="UMBRELLA">Umbrella Group / Multi-Branch</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    Master Contact Email
                  </label>
                  <input
                    type="email"
                    required
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    className="w-full px-3 py-2 pill-input"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    Master Phone / Hotline
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 pill-input"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2 rounded-full btn-alabaster text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingProfile ? "Saving..." : "Save Organization Profile"}
                </button>
              </div>
            </form>

            {/* Master Passphrase Rotation & Offline Recovery Kit */}
            <form onSubmit={handleRotatePassphrase} className="bento-card-static p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#5B8266]" />
                  <h2 className="text-sm font-display font-semibold text-stone-900 dark:text-white">
                    Master Passphrase &amp; Offline Recovery Kit
                  </h2>
                </div>
                {data.vault && (
                  <button
                    type="button"
                    onClick={handleDownloadRecoveryKit}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-stone-200 dark:border-white/10 text-[11px] font-semibold hover:border-[#C26D53] transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Recovery Kit</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    Current Passphrase
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassphrase}
                    onChange={(e) => setCurrentPassphrase(e.target.value)}
                    className="w-full px-3 py-2 pill-input"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    New Passphrase
                  </label>
                  <input
                    type="password"
                    required
                    minLength={10}
                    value={newPassphrase}
                    onChange={(e) => setNewPassphrase(e.target.value)}
                    className="w-full px-3 py-2 pill-input"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    Confirm Passphrase
                  </label>
                  <input
                    type="password"
                    required
                    minLength={10}
                    value={confirmPassphrase}
                    onChange={(e) => setConfirmPassphrase(e.target.value)}
                    className="w-full px-3 py-2 pill-input"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={rotatingPassphrase}
                  className="px-5 py-2 rounded-full bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {rotatingPassphrase ? "Re-sealing Vault..." : "Rotate Master Passphrase"}
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Owned Branch Portfolio & Global Sessions */}
          <div className="lg:col-span-5 space-y-6">
            <section className="bento-card-static p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-white/10 pb-3">
                <h2 className="text-sm font-display font-semibold text-stone-900 dark:text-white">
                  Owned Branches Portfolio ({data.branches.length})
                </h2>
                <Link
                  href="/merchant/register?addBranch=1"
                  className="text-xs font-semibold text-[#C26D53] hover:underline"
                >
                  + Add Branch
                </Link>
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto enterprise-scroll pr-1">
                {data.branches.map((branch) => (
                  <div
                    key={branch.id}
                    className="p-3 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200/80 dark:border-white/10 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 dark:text-white truncate">
                        {branch.name}
                      </p>
                      <p className="text-[11px] text-stone-500 truncate">
                        {branch.category} · {branch.city || "PH"} · Status:{" "}
                        {branch.lifecycleStatus || "ACTIVE"}
                      </p>
                    </div>
                    <Link
                      href={`/store/${branch.id}`}
                      target="_blank"
                      className="p-2 rounded-full hover:bg-stone-200/70 dark:hover:bg-white/10 text-stone-500 shrink-0"
                      title="Open storefront"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            </section>

            <section className="bento-card-static p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-3">
                <ShieldCheck className="w-4 h-4 text-[#C26D53]" />
                <h2 className="text-sm font-display font-semibold text-stone-900 dark:text-white">
                  Global Active Sessions
                </h2>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-600 dark:text-stone-400">
                  Signed-in devices across your stores
                </span>
                <span className="font-mono font-bold text-stone-900 dark:text-white px-2.5 py-0.5 rounded-full bg-stone-100 dark:bg-white/10">
                  {data.activeSessionCount} active
                </span>
              </div>

              <button
                type="button"
                onClick={handleSignOutAll}
                className="w-full py-2.5 rounded-full border border-rose-300 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out All Active Devices</span>
              </button>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

