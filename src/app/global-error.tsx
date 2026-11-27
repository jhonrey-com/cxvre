"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw, Home, Copy, Check, ShieldCheck } from "lucide-react";
import { mapErrorToCxvCode } from "@/lib/errors/codes";

export default function GlobalRootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [isDark, setIsDark] = useState(false);

  const mapped = mapErrorToCxvCode(error, "CXV-SYS-500");
  const referenceLabel = error?.digest
    ? `${mapped.code}-${error.digest.slice(0, 6).toUpperCase()}`
    : mapped.code;

  useEffect(() => {
    try {
      setIsDark(localStorage.getItem("cxvre_theme") === "dark");
    } catch {
      setIsDark(false);
    }
    console.warn(`[CXVRE_GLOBAL_ERROR] [${mapped.code}]`, error?.message || "Global interruption");
  }, [error, mapped.code]);

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(referenceLabel);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback unavailable
    }
  };

  return (
    <html lang="en" className={isDark ? "dark" : ""}>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          backgroundColor: isDark ? "#0F0F0E" : "#FAF8F5",
          color: isDark ? "#F5F3EF" : "#1C1917",
          fontFamily:
            '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: "420px",
            width: "100%",
            backgroundColor: isDark ? "#171615" : "#FFFFFF",
            border: isDark
              ? "1px solid rgba(255,255,255,0.08)"
              : "1px solid #E6E4DD",
            borderRadius: "24px",
            padding: "36px 28px",
            textAlign: "center",
            boxShadow: isDark
              ? "0 20px 40px -12px rgba(0,0,0,0.6)"
              : "0 20px 40px -12px rgba(28,25,23,0.08)",
          }}
        >
          <a
            href="/"
            style={{
              display: "inline-block",
              fontWeight: 800,
              fontSize: "18px",
              letterSpacing: "0.22em",
              color: isDark ? "#FFFFFF" : "#1C1917",
              textDecoration: "none",
              marginBottom: "20px",
            }}
          >
            CXVRE
          </a>

          <h1
            style={{
              margin: "0 0 10px 0",
              fontSize: "22px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: isDark ? "#FFFFFF" : "#1C1917",
            }}
          >
            Something interrupted this page
          </h1>

          <p
            style={{
              margin: "0 0 22px 0",
              fontSize: "13px",
              lineHeight: 1.6,
              color: isDark ? "#A8A29E" : "#57534E",
            }}
          >
            {mapped.messageEn}
          </p>

          <button
            type="button"
            onClick={handleCopyRef}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px 14px",
              borderRadius: "9999px",
              backgroundColor: isDark ? "rgba(255,255,255,0.06)" : "#F5F5F4",
              border: isDark
                ? "1px solid rgba(255,255,255,0.12)"
                : "1px solid #E7E5E4",
              color: isDark ? "#D6D3D1" : "#44403C",
              fontSize: "12px",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              cursor: "pointer",
              marginBottom: "24px",
            }}
          >
            <span>Reference Code: {referenceLabel}</span>
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>

          <div
            style={{
              display: "flex",
              gap: "10px",
              flexWrap: "wrap",
              justifyContent: "center",
            }}
          >
            <button
              type="button"
              onClick={() => reset()}
              style={{
                flex: "1 1 140px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "12px 18px",
                borderRadius: "9999px",
                border: "none",
                backgroundColor: isDark ? "#F5F3EF" : "#1C1917",
                color: isDark ? "#0F0F0E" : "#FAF8F5",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <RotateCcw size={14} />
              <span>Try Again</span>
            </button>

            <a
              href="/"
              style={{
                flex: "1 1 140px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "12px 18px",
                borderRadius: "9999px",
                border: isDark
                  ? "1px solid rgba(255,255,255,0.14)"
                  : "1px solid #D6D3D1",
                backgroundColor: "transparent",
                color: isDark ? "#E7E5E4" : "#292524",
                fontSize: "12px",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              <Home size={14} />
              <span>Return to Home</span>
            </a>
          </div>

          <div
            style={{
              marginTop: "24px",
              paddingTop: "16px",
              borderTop: isDark
                ? "1px solid rgba(255,255,255,0.08)"
                : "1px solid #E7E5E4",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              fontSize: "11px",
              color: "#5B8266",
            }}
          >
            <ShieldCheck size={14} />
            <span>Protected under RA 10173 • No account tracking</span>
          </div>
        </div>
      </body>
    </html>
  );
}

