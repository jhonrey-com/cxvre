"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  KeyRound,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  Upload,
  Lock,
} from "lucide-react";
import {
  deriveAuthKey,
  unwrapPrivateKeyWithPassphrase,
  MerchantRecoveryKit,
} from "@/lib/crypto/e2ee";
import { Navbar } from "@/components/Navbar";
import { useI18n } from "@/lib/i18n";

export default function MerchantLoginPage() {
  const router = useRouter();
  const { t } = useI18n();

  const [identifier, setIdentifier] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [recoveryKitData, setRecoveryKitData] = useState<MerchantRecoveryKit | null>(null);

  // Handle Offline Recovery Kit Upload Fallback
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text) as MerchantRecoveryKit;
        if (parsed.format !== "CXVRE_MERCHANT_RECOVERY_KIT_V1" || !parsed.wrappedPrivateKey) {
          throw new Error("Invalid CXVRE recovery file format.");
        }
        setRecoveryKitData(parsed);
        setErrorMessage("");
      } catch {
        setErrorMessage("Invalid recovery kit JSON file. Please check your downloaded key kit.");
      }
    };
    reader.readAsText(file);
  };

  const executeLogin = async (rawIdentifier: string, rawPassphrase: string) => {
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const cleanPassphrase = rawPassphrase.trim();
      const cleanIdentifier = rawIdentifier.trim();

      if (!cleanIdentifier || !cleanPassphrase) {
        throw new Error("Please enter your registered phone/email and master passphrase.");
      }

      // 1. Client-Side Split-Key Zero-Knowledge Derivation (works on HTTPS & LAN HTTP)
      const authKey = await deriveAuthKey(cleanIdentifier, cleanPassphrase);

      // 2. Submit authKey to /api/merchant/login
      const res = await fetch("/api/merchant/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: cleanIdentifier,
          authKey,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.remainingAttempts !== undefined) {
          setRemainingAttempts(data.remainingAttempts);
        }
        throw new Error(data.error || "Authentication failed.");
      }

      // 3. Client-Side Private Key Unwrapping in Memory
      const vault = data.vault;
      let decryptedKey: string;

      try {
        decryptedKey = await unwrapPrivateKeyWithPassphrase(
          {
            encryptedPrivateKeyBlob: vault.encryptedPrivateKey,
            salt: vault.keySalt,
            iv: vault.keyIv,
          },
          cleanPassphrase
        );
      } catch {
        if (recoveryKitData) {
          decryptedKey = await unwrapPrivateKeyWithPassphrase(
            {
              encryptedPrivateKeyBlob:
                recoveryKitData.wrappedPrivateKey.encryptedPrivateKeyBlob,
              salt: recoveryKitData.wrappedPrivateKey.salt,
              iv: recoveryKitData.wrappedPrivateKey.iv,
            },
            cleanPassphrase
          );
        } else {
          throw new Error(
            "Passphrase unwrap failed on client. Check your passphrase or upload your recovery kit."
          );
        }
      }

      sessionStorage.setItem(`cxvre_unwrapped_key_${data.store.id}`, decryptedKey);
      sessionStorage.setItem("cxvre_last_store_id", data.store.id);
      router.push(`/merchant/dashboard?id=${data.store.id}`);
    } catch (err) {
      console.error(err);
      setErrorMessage(err instanceof Error ? err.message : "Failed to sign in.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeLogin(identifier, passphrase);
  };

  const handleDemoLogin = async (demoIdentifier: string) => {
    const demoPassphrase = "correct-horse-battery-staple-2026!";
    setIdentifier(demoIdentifier);
    setPassphrase(demoPassphrase);
    await executeLogin(demoIdentifier, demoPassphrase);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      <Navbar />

      <main className="max-w-md mx-auto w-full px-6 py-12 sm:py-20 space-y-6 flex-1">
        {/* Editorial Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-stone-100 dark:bg-[#1C1B19] border border-stone-200 dark:border-white/10 flex items-center justify-center text-stone-700 dark:text-stone-300">
            <KeyRound className="w-5 h-5 text-[#C26D53]" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-stone-900 dark:text-white">
            {t("footerMerchantLogin")}
          </h1>
          <p className="text-xs text-stone-500 max-w-xs mx-auto">
            Private passphrase login. Your master passphrase stays in your browser and never leaves your device.
          </p>
        </div>

        {/* Main Login Bento Card */}
        <div className="bento-card-static p-8 rounded-3xl space-y-6 shadow-sm">
          {/* Quick Demo Test Store Selector */}
          <div className="p-4 rounded-2xl bg-stone-100 dark:bg-white/[0.04] border border-stone-200 dark:border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                1-Tap Demo Stores
              </span>
              <span className="text-[10px] text-stone-500 font-mono">
                Passphrase: correct-horse-battery-staple-2026!
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { email: "banilad@abacagroup.ph", label: "☕ Abaca Cafe", city: "Cebu City" },
                { email: "hola@mayacantina.ph", label: "🌮 Maya Cantina", city: "Cebu IT Park" },
                { email: "concierge@amihanwellness.ph", label: "🌿 Amihan Hilot", city: "Makati City" },
                { email: "bgc@wildflour.com.ph", label: "🥐 Wildflour BGC", city: "Taguig City" },
              ].map((demo) => (
                <button
                  key={demo.email}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleDemoLogin(demo.email)}
                  className="text-left p-2 rounded-xl bg-white dark:bg-[#1A1918] border border-stone-200 dark:border-white/10 hover:border-[#C26D53] disabled:opacity-60 text-[11px] font-medium text-stone-800 dark:text-stone-200 transition"
                >
                  <div className="font-semibold text-stone-900 dark:text-white truncate">
                    {demo.label}
                  </div>
                  <div className="text-[10px] text-stone-500 truncate">{demo.city}</div>
                </button>
              ))}
            </div>
          </div>

          {errorMessage && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">{errorMessage}</p>
                {remainingAttempts !== null && remainingAttempts > 0 && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    {remainingAttempts} attempt(s) remaining before temporary lockout.
                  </p>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                Phone Number or Email
              </label>
              <input
                type="text"
                required
                placeholder="+639171234567 or barista@cafe.ph"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full pill-input px-4 py-2.5 text-xs font-mono"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Master Passphrase
                </label>
              </div>
              <input
                type="password"
                required
                placeholder="Enter your store passphrase"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                className="w-full pill-input px-4 py-2.5 text-xs"
              />
            </div>

            {/* Offline Recovery Kit JSON Fallback Upload */}
            <div className="pt-2">
              <label className="block text-[11px] text-stone-500 mb-1">
                Offline Recovery Kit Fallback (Optional)
              </label>
              <label className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-dashed border-stone-300 dark:border-white/10 hover:border-stone-400 dark:hover:border-white/20 cursor-pointer text-xs text-stone-500 transition">
                <Upload className="w-3.5 h-3.5 text-stone-400" />
                <span>
                  {recoveryKitData ? "Recovery Kit Loaded" : "Upload .json Recovery Kit"}
                </span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 rounded-full btn-alabaster text-xs font-semibold tracking-wide disabled:opacity-50 flex items-center justify-center gap-2 pt-2"
            >
              {isSubmitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-stone-400 border-t-white rounded-full animate-spin" />
                  <span>Verifying split-keys...</span>
                </>
              ) : (
                <>
                  <span>Sign In to Live Desk</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-stone-200 dark:border-white/[0.06] text-center space-y-2">
            <p className="text-xs text-stone-500">
              Need to register a new store?{" "}
              <Link
                href="/merchant/register"
                className="text-stone-900 dark:text-white font-semibold hover:underline"
              >
                List your business here
              </Link>
            </p>
            <p className="text-xs text-stone-500">
              New to CXVRE?{" "}
              <Link
                href="/guide?role=merchant"
                className="text-[#C26D53] font-semibold hover:underline"
              >
                Read the Merchant Guide
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
