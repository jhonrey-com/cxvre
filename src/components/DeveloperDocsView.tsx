"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Shield,
  Terminal,
  Webhook,
  Radio,
  BadgeCheck,
  Lock,
  Copy,
  Check,
  ArrowLeft,
  Sliders,
} from "lucide-react";

interface DeveloperDocsViewProps {
  isMerchantPortal?: boolean;
}

type CodeLang = "curl" | "node" | "python";

interface IntegrationMode {
  id: string;
  title: string;
  icon: typeof Terminal;
  summary: string;
  endpoints: string[];
  snippets: Record<CodeLang, string>;
}

const INTEGRATION_MODES: IntegrationMode[] = [
  {
    id: "rest",
    title: "Mode 1 · REST JSON Polling & Availability Updates",
    icon: Terminal,
    summary:
      "Read encrypted booking envelopes, query structured menus/catalogs, and update live 4-state availability (AVAILABLE, LIMITED, BUSY, FULL) with Bearer API keys.",
    endpoints: [
      "GET /api/v1/merchant/bookings?page=1&limit=50 (bookings:read)",
      "GET /api/v1/merchant/reservations?status=PENDING (bookings:read)",
      "GET /api/v1/merchant/catalog (catalog:read)",
      "PATCH /api/v1/merchant/availability (availability:write)",
    ],
    snippets: {
      curl: `# 1. Read incoming encrypted bookings
curl -X GET "https://cxvre.com/api/v1/merchant/bookings?page=1&limit=25" \\
  -H "Authorization: Bearer cxvre_prod_YOUR_API_KEY" \\
  -H "Accept: application/json"

# 2. Update live availability (AVAILABLE | LIMITED | BUSY | FULL)
curl -X PATCH "https://cxvre.com/api/v1/merchant/availability" \\
  -H "Authorization: Bearer cxvre_prod_YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"liveSeatingStatus":"LIMITED","customSeatingNote":"2 tables left"}'`,
      node: `const headers = {
  Authorization: "Bearer cxvre_prod_YOUR_API_KEY",
  "Content-Type": "application/json",
};

// 1. Poll paginated bookings (returns { success, store, pagination, bookings })
const bookingsRes = await fetch("https://cxvre.com/api/v1/merchant/bookings?page=1&limit=25", { headers });
const { bookings, pagination } = await bookingsRes.json();

// 2. Update live availability (returns { success, store })
const patchRes = await fetch("https://cxvre.com/api/v1/merchant/availability", {
  method: "PATCH",
  headers,
  body: JSON.stringify({
    liveSeatingStatus: "LIMITED",
    customSeatingNote: "2 tables left",
  }),
});
const updated = await patchRes.json();`,
      python: `import requests

headers = {
    "Authorization": "Bearer cxvre_prod_YOUR_API_KEY",
    "Content-Type": "application/json",
}

# 1. Poll paginated bookings
bookings = requests.get(
    "https://cxvre.com/api/v1/merchant/bookings",
    params={"page": 1, "limit": 25},
    headers=headers,
    timeout=10,
).json()

# 2. Update live availability (AVAILABLE, LIMITED, BUSY, FULL)
updated = requests.patch(
    "https://cxvre.com/api/v1/merchant/availability",
    json={"liveSeatingStatus": "LIMITED", "customSeatingNote": "2 tables left"},
    headers=headers,
    timeout=10,
).json()`,
    },
  },
  {
    id: "webhooks",
    title: "Mode 2 · Signed HMAC-SHA256 Webhooks",
    icon: Webhook,
    summary:
      "Receive push deliveries whenever a booking arrives or status changes. Verify authenticity using X-CXVRE-Signature (HMAC-SHA256 hex digest of the raw JSON body).",
    endpoints: [
      "POST https://your-pos.example.com/webhooks/cxvre",
      "Headers: X-CXVRE-Event, X-CXVRE-Timestamp, X-CXVRE-Signature",
      "Body: { id, event, storeId, createdAt, data }",
      "Configured in Store Settings -> API & Domain",
    ],
    snippets: {
      curl: `# Example incoming webhook delivery from CXVRE-Webhook-Relay/1.0
# Headers:
#   Content-Type: application/json
#   X-CXVRE-Event: appointment.created
#   X-CXVRE-Timestamp: 1763000000000
#   X-CXVRE-Signature: <hex(HMAC-SHA256(secretKey, rawBody))>`,
      node: `import crypto from "node:crypto";

export function verifyWebhookSignature(rawBody: string, signatureHex: string, secret: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signatureHex)) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const expectedBuf = Buffer.from(expected, "hex");
  const actualBuf = Buffer.from(signatureHex, "hex");
  return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
}`,
      python: `import hmac
import hashlib

def verify_webhook_signature(raw_body: bytes, signature_hex: str, secret: str) -> bool:
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_hex.lower())`,
    },
  },
  {
    id: "sse",
    title: "Mode 3 · Real-Time SSE Stream",
    icon: Radio,
    summary:
      "Maintain a lightweight Server-Sent Events feed for counter tablets and kitchen displays. Accepts either an active merchant session cookie or a Bearer API key with bookings:read.",
    endpoints: [
      "GET /api/appointments/stream?storeId=YOUR_STORE_ID",
      "Events: connected, appointment, ack (plus : ping every 25s)",
      "Auth: Merchant session cookie OR Authorization: Bearer <key>",
      "Requires bookings:read scope when using Bearer token",
    ],
    snippets: {
      curl: `curl -N "https://cxvre.com/api/appointments/stream?storeId=YOUR_STORE_ID" \\
  -H "Authorization: Bearer cxvre_prod_YOUR_API_KEY" \\
  -H "Accept: text/event-stream"`,
      node: `// Browser (uses active merchant session cookie)
const source = new EventSource("/api/appointments/stream?storeId=YOUR_STORE_ID");
source.addEventListener("connected", (e) => console.log("Connected:", JSON.parse(e.data)));
source.addEventListener("appointment", (e) => {
  const envelope = JSON.parse(e.data);
  console.log("Encrypted booking:", envelope.id, envelope.status);
});`,
      python: `import requests

with requests.get(
    "https://cxvre.com/api/appointments/stream",
    params={"storeId": "YOUR_STORE_ID"},
    headers={"Authorization": "Bearer cxvre_prod_YOUR_API_KEY"},
    stream=True,
    timeout=60,
) as resp:
    for line in resp.iter_lines(decode_unicode=True):
        if line and line.startswith("data: "):
            print("Event payload:", line[6:])`,
    },
  },
  {
    id: "badge",
    title: "Mode 4 · Embeddable Availability Badge",
    icon: BadgeCheck,
    summary:
      "Display live CXVRE table or slot readiness directly on your own website using our cached JSON or inline SVG badge without an API key.",
    endpoints: [
      "GET /api/v1/merchant/badge?storeId=YOUR_STORE_ID&format=svg",
      "GET /api/v1/merchant/badge?storeId=YOUR_STORE_ID&format=json",
      "Cache-Control: public, max-age=30, s-maxage=30",
      "Returns AVAILABLE, LIMITED, BUSY, or FULL state",
    ],
    snippets: {
      curl: `curl -X GET "https://cxvre.com/api/v1/merchant/badge?storeId=YOUR_STORE_ID&format=json"`,
      node: `// Embed SVG badge on any HTML page
const badgeHtml = \`<img
  src="https://cxvre.com/api/v1/merchant/badge?storeId=YOUR_STORE_ID&format=svg"
  alt="Live CXVRE Availability Badge"
  loading="lazy"
/>\`;

// Or fetch JSON status
const res = await fetch("https://cxvre.com/api/v1/merchant/badge?storeId=YOUR_STORE_ID&format=json");
const badge = await res.json(); // { storeId, name, status, label, reservationUnitLabel, updatedAt }`,
      python: `import requests

badge = requests.get(
    "https://cxvre.com/api/v1/merchant/badge",
    params={"storeId": "YOUR_STORE_ID", "format": "json"},
    timeout=10,
).json()
print(badge["status"], badge["label"])`,
    },
  },
];

const LANG_LABELS: Array<{ id: CodeLang; label: string }> = [
  { id: "curl", label: "cURL" },
  { id: "node", label: "Node.js / TS" },
  { id: "python", label: "Python" },
];

export function DeveloperDocsView({ isMerchantPortal = false }: DeveloperDocsViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedLang, setSelectedLang] = useState<CodeLang>("curl");

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-10 sm:py-14 space-y-10">
      {/* Header */}
      <div className="space-y-4">
        <Link
          href={isMerchantPortal ? "/merchant/settings" : "/"}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-900 dark:hover:text-white transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isMerchantPortal ? "Back to Store Settings" : "Back to CXVRE Discovery"}</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 dark:border-white/10 pb-6">
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
              CXVRE Merchant &amp; POS Developer Docs
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400 max-w-2xl leading-relaxed">
              Integrate POS terminals, external websites, and live availability boards while keeping customer PII zero-knowledge encrypted end-to-end.
            </p>
          </div>
          {isMerchantPortal ? (
            <Link
              href="/merchant/settings"
              className="px-4 py-2 rounded-full bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Manage API Keys</span>
            </Link>
          ) : (
            <Link
              href="/merchant/login"
              className="px-4 py-2 rounded-full bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Merchant Sign In</span>
            </Link>
          )}
        </div>
      </div>

      {/* Security & Rate-Limiting Guardrails Summary */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bento-card-static p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-stone-900 dark:text-white">
            <Shield className="w-4 h-4 text-[#C26D53]" />
            <span>Hardened Rate &amp; Quota Caps</span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            Per-key RPM is strictly capped at <code className="font-mono">30 req/min</code>, combined with configurable UTC daily quotas, max <code className="font-mono">2</code> concurrent requests, and standard <code className="font-mono">X-RateLimit-*</code> + <code className="font-mono">Retry-After</code> headers.
          </p>
        </div>

        <div className="bento-card-static p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-stone-900 dark:text-white">
            <Lock className="w-4 h-4 text-[#5B8266]" />
            <span>Least-Privilege Scopes &amp; IP Rules</span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            Restrict every token to explicit scopes (<code className="font-mono">bookings:read</code>, <code className="font-mono">availability:write</code>, <code className="font-mono">catalog:read</code>), optional IP allowlists, and auto-expiring key lifetimes (<code className="font-mono">7d</code>, <code className="font-mono">30d</code>, <code className="font-mono">90d</code>).
          </p>
        </div>

        <div className="bento-card-static p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-stone-900 dark:text-white">
            <Terminal className="w-4 h-4 text-amber-600" />
            <span>403 / 429 Error Contract</span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            Keys missing a required scope or outside an allowlisted IP receive <code className="font-mono">403 Forbidden</code>. Exhausted RPM or daily quotas return <code className="font-mono">429 Too Many Requests</code> with backoff guidance.
          </p>
        </div>
      </section>

      {/* 4 Integration Modes */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-xl font-display font-bold text-stone-900 dark:text-white">
            Supported Integration Modes
          </h2>
          <div
            role="tablist"
            aria-label="Code example language"
            className="inline-flex items-center p-1 rounded-full bg-stone-100 dark:bg-white/[0.06] border border-stone-200 dark:border-white/10 self-start"
          >
            {LANG_LABELS.map((lang) => (
              <button
                key={lang.id}
                type="button"
                role="tab"
                aria-selected={selectedLang === lang.id}
                onClick={() => setSelectedLang(lang.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                  selectedLang === lang.id
                    ? "bg-stone-900 text-white dark:bg-white dark:text-stone-900"
                    : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6">
          {INTEGRATION_MODES.map((mode) => {
            const Icon = mode.icon;
            const snippet = mode.snippets[selectedLang];
            const copyKey = `${mode.id}-${selectedLang}`;
            const isCopied = copiedId === copyKey;
            return (
              <div key={mode.id} className="bento-card-static p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-[#C26D53]" />
                      <h3 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                        {mode.title}
                      </h3>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed max-w-2xl">
                      {mode.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy(copyKey, snippet)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:border-[#C26D53] transition self-start cursor-pointer"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#5B8266]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Example</span>
                      </>
                    )}
                  </button>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] font-mono text-stone-600 dark:text-stone-300">
                  {mode.endpoints.map((ep) => (
                    <li
                      key={ep}
                      className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-white/[0.04] border border-stone-200/70 dark:border-white/10"
                    >
                      {ep}
                    </li>
                  ))}
                </ul>

                <pre className="p-4 rounded-2xl bg-stone-950 text-stone-100 text-xs font-mono overflow-x-auto leading-relaxed">
                  <code>{snippet}</code>
                </pre>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
