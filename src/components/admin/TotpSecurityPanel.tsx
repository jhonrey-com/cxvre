"use client";

import React, { useCallback, useEffect, useState } from "react";
import { QrCodeSvg } from "./QrCodeSvg";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from "lucide-react";

interface TotpStatusState {
  enabled: boolean;
  backupCodesRemaining: number;
  actorName: string;
  actorRole: string;
}

export function TotpSecurityPanel() {
  const [status, setStatus] = useState<TotpStatusState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Enrollment draft state
  const [pendingSecret, setPendingSecret] = useState<string | null>(null);
  const [otpauthUri, setOtpauthUri] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/totp", { cache: "no-store" });
      if (!res.ok) throw new Error("Unable to inspect 2FA enrollment state.");
      const data = (await res.json()) as {
        enabled: boolean;
        backupCodesRemaining: number;
        actor: { actorName: string; actorRole: string };
      };
      setStatus({
        enabled: data.enabled,
        backupCodesRemaining: data.backupCodesRemaining,
        actorName: data.actor.actorName,
        actorRole: data.actor.actorRole,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load 2FA settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleStartEnroll = async () => {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/totp", { method: "POST" });
      const data = (await res.json()) as {
        success: boolean;
        secret?: string;
        otpauthUri?: string;
        error?: string;
      };
      if (!res.ok || !data.success || !data.secret || !data.otpauthUri) {
        throw new Error(data.error || "Could not initialize 2FA secret.");
      }
      setPendingSecret(data.secret);
      setOtpauthUri(data.otpauthUri);
      setBackupCodes(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enrollment failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingSecret || verifyCode.trim().length < 6) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/totp", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret: pendingSecret,
          totpCode: verifyCode.trim(),
        }),
      });
      const data = (await res.json()) as {
        success: boolean;
        backupCodes?: string[];
        error?: string;
      };
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Invalid authenticator code.");
      }
      setBackupCodes(data.backupCodes || []);
      setPendingSecret(null);
      setOtpauthUri(null);
      setVerifyCode("");
      setNotice("RFC 6238 TOTP 2FA enabled. Save your 8 single-use backup codes below.");
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Confirmation failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const clean = disableCode.trim();
      const isBackup = clean.includes("-") || clean.length >= 8;
      const res = await fetch("/api/admin/totp", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isBackup ? { backupCode: clean } : { totpCode: clean }
        ),
      });
      const data = (await res.json()) as { success: boolean; error?: string };
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Verification code rejected.");
      }
      setDisableCode("");
      setBackupCodes(null);
      setNotice("2FA disabled for your account.");
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Disable request failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 1800);
    } catch {
      // Clipboard blocked in non-secure context; manual copy input remains selectable
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 dark:border-stone-800 pb-5">
          <div>
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              RFC 6238 Authenticator &amp; Backup Codes
            </h2>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
              Require a 6-digit TOTP code from Google Authenticator, Authy, or 1Password every time you unlock this workstation.
            </p>
          </div>
          {status && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                status.enabled
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
              }`}
            >
              {status.enabled ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" /> 2FA Active
                </>
              ) : (
                <>
                  <ShieldAlert className="w-3.5 h-3.5" /> 2FA Not Enrolled
                </>
              )}
            </span>
          )}
        </div>

        {loading && (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-stone-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading 2FA policy...
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {notice && (
          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        )}

        {!loading && status && !status.enabled && !pendingSecret && (
          <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 p-5">
            <div className="space-y-1">
              <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                Operator: {status.actorName} ({status.actorRole})
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Enrollment generates a dedicated 160-bit Base32 secret plus 8 SHA-256 hashed single-use recovery codes.
              </p>
            </div>
            <button
              type="button"
              onClick={handleStartEnroll}
              disabled={submitting}
              className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 px-4 py-2.5 text-xs font-bold hover:opacity-90 transition disabled:opacity-50"
            >
              <Smartphone className="w-4 h-4" />
              {submitting ? "Generating..." : "Begin 2FA Setup"}
            </button>
          </div>
        )}

        {pendingSecret && otpauthUri && (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/50 p-6">
            <div className="flex flex-col items-center justify-center space-y-3">
              <QrCodeSvg value={otpauthUri} size={196} />
              <span className="text-[11px] font-medium text-stone-500">
                Scan with Google Authenticator, Authy, or Apple Passwords
              </span>
            </div>
            <form onSubmit={handleConfirmEnroll} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1">
                  Manual Base32 Secret Key
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={pendingSecret}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs font-mono text-stone-800 dark:text-stone-200"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy(pendingSecret)}
                    className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedSecret ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1">
                  Verify 6-Digit Code from App
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3.5 py-2.5 text-sm font-mono tracking-widest text-stone-900 dark:text-stone-100"
                  required
                />
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={submitting || verifyCode.length < 6}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 text-xs font-bold transition disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Confirm &amp; Activate 2FA
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingSecret(null);
                    setOtpauthUri(null);
                  }}
                  className="rounded-xl px-3 py-2 text-xs font-semibold text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {backupCodes && backupCodes.length > 0 && (
          <div className="mt-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <KeyRound className="w-4 h-4" /> Save These 8 Single-Use Backup Codes (Shown Once)
              </h3>
              <button
                type="button"
                onClick={() => void handleCopy(backupCodes.join("\n"))}
                className="rounded-lg bg-amber-600/20 hover:bg-amber-600/30 px-3 py-1 text-xs font-bold text-amber-900 dark:text-amber-200"
              >
                Copy All
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {backupCodes.map((code) => (
                <div
                  key={code}
                  className="rounded-lg bg-white dark:bg-stone-900 border border-amber-500/30 px-3 py-2 text-center font-mono text-xs font-bold text-stone-900 dark:text-stone-100"
                >
                  {code}
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && status?.enabled && (
          <form
            onSubmit={handleDisable2FA}
            className="mt-6 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/40 p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                Active Protection • {status.backupCodesRemaining} unused backup codes remaining
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                placeholder="Enter 6-digit TOTP or backup code to disable 2FA"
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
                className="flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3.5 py-2 text-xs font-mono text-stone-900 dark:text-stone-100"
                required
              />
              <button
                type="submit"
                disabled={submitting || !disableCode.trim()}
                className="rounded-xl bg-rose-600 hover:bg-rose-500 text-white px-4 py-2 text-xs font-bold transition disabled:opacity-50"
              >
                Disable 2FA
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

