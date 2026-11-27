import React from "react";
import { LegalDocumentShell, LegalSection } from "@/components/LegalDocumentShell";

const SECTIONS: LegalSection[] = [
  {
    id: "scope-and-role",
    title: "Scope, Legal Basis & Directory Stewardship",
    content: (
      <>
        <p>
          <strong>1.1 Platform Identity:</strong> CXVRE (<strong>cxvre.com</strong>) operates as a private local discovery directory and direct zero-knowledge reservation relay connecting visitors across the Philippines with independent hospitality, dining, wellness, study, retail, and service establishments.
        </p>
        <p>
          <strong>1.2 Statutory Alignment:</strong> In compliance with the Philippine Data Privacy Act of 2012 (Republic Act No. 10173), its Implementing Rules and Regulations, and global privacy-by-design frameworks, CXVRE strictly minimizes personal data collection to the technical bare minimum required to relay reservations, enforce infrastructure security, and maintain accurate public directory listings.
        </p>
        <p>
          <strong>1.3 Attribution &amp; Stewardship:</strong> Operational stewardship, software development, and security administration of the directory are carried out by CXVRE, its Founder/Operator, and authorized Community Contributors, without third-party data broker monetization or behavioral ad-tech syndication.
        </p>
      </>
    ),
  },
  {
    id: "client-side-encryption",
    title: "End-to-End Encrypted Reservations & Hybrid Fallback",
    content: (
      <>
        <p>
          <strong>2.1 Client-Side Asymmetric Envelope:</strong> When you initiate a booking for a table, seat, lounge, studio, or appointment slot, your contact name, telephone number, email (if supplied), party size, and special notes are encrypted directly inside your device browser using the destination merchant&apos;s public key (<code>RSA-OAEP-SHA256</code> 2048-bit key wrapping an ephemeral <code>AES-256-GCM</code> content key) before any packet leaves your browser.
        </p>
        <p>
          <strong>2.2 Deterministic Local Area Network Compatibility:</strong> Where hardware Web Crypto contexts (<code>crypto.subtle</code>) are unavailable on local unencrypted network origins (such as local development or intranet testing), CXVRE executes an audited pure-TypeScript cryptographic implementation performing equivalent RFC-compliant <code>PBKDF2</code>, <code>HKDF</code>, <code>AES-256-GCM</code>, and <code>RSA-OAEP-SHA256</code> transforms locally without transmitting plaintext passphrases or unsealed reservation fields to CXVRE servers.
        </p>
        <p>
          <strong>2.3 Zero Server Plaintext Access:</strong> CXVRE servers act purely as blind store-and-forward relays for encrypted reservation envelopes and dual-party reservee envelopes unlocked locally using your secret reservation code. Encrypted envelopes are automatically purged upon merchant completion archiving (up to 30 days) or after the ephemeral reservation TTL expires.
        </p>
        <p>
          <strong>2.4 Payment QR Codes &amp; Auto-Purged Payment Screenshots:</strong> When a merchant enables an optional reservation fee, their uploaded static QR image (<code>PNG</code>, <code>JPG</code>, or <code>WEBP</code>, binary-validated) is shown directly inside the booking drawer. Customer payment proof screenshots uploaded during checkout are strictly protected so only that store&apos;s authenticated merchant session can inspect them—and are <strong>automatically purged</strong> from CXVRE storage as soon as the reservation is marked completed, cancelled, or expires past its 72-hour window.
        </p>
      </>
    ),
  },
  {
    id: "e2ee-reservation-chat",
    title: "Zero-Knowledge Reservee-Merchant Live Chat",
    content: (
      <>
        <p>
          <strong>3.1 HKDF Derived Conversation Keys:</strong> Optional direct messaging between a visitor holding a reservation reference code and the host establishment derives a symmetric <code>AES-256-GCM</code> key strictly in browser memory via <code>HKDF-SHA256</code> seeded with the reservation code.
        </p>
        <p>
          <strong>3.2 Consent &amp; Automatic Purge:</strong> Message ciphertexts and 12-byte initialization vectors stored ephemerally during active coordination cannot be read by CXVRE infrastructure operators and are purged once the reservation concludes or expires.
        </p>
      </>
    ),
  },
  {
    id: "merchant-vault-and-lifecycle",
    title: "Merchant Vault Credentials, Account Hierarchy & Store Deletion",
    content: (
      <>
        <p>
          <strong>4.1 Split-Key Authentication:</strong> Merchants register with a public storefront listing profile and a split-key cryptographic vault. Master passphrases never leave the merchant&apos;s browser; servers store only an <code>scrypt</code>-salted authentication verifier and a client-wrapped private key blob for portable recovery across sessions.
        </p>
        <p>
          <strong>4.2 Store Lifecycle &amp; Hard Erasure:</strong> Merchants who temporarily pause operations (<code>PAUSED</code>) are excluded from public directory search results. Merchants exercising permanent deletion via Settings—verified through exact store-name entry and cryptographic master-passphrase challenge—trigger atomic hard removal of store rows, API credentials, webhooks, promotions, and pending appointment records from CXVRE&apos;s operational database, retaining only legally mandated immutable security audit digests where required.
        </p>
      </>
    ),
  },
  {
    id: "internal-operations-security",
    title: "Administrative 2FA Secrets, Staff Shift Logs & Internal Comms Retention",
    content: (
      <>
        <p>
          <strong>5.1 Authenticator 2FA &amp; Backup Codes:</strong> Administrative and moderation personnel who enroll in Time-Based One-Time Password (TOTP RFC 6238) authentication have their shared Base32 TOTP secret and single-use cryptographic SHA-256 hashed backup codes stored exclusively for access verification during console sign-in. Raw backup codes are never retained in plaintext after generation.
        </p>
        <p>
          <strong>5.2 Workforce Shift &amp; Case Escalation Logs:</strong> Internal shift clock-in/clock-out timestamps (<code>staff_shifts</code>) and operational work-queue case records (<code>admin_cases</code>, covering merchant verification, ownership review, bug triage, and automated error escalations) are retained strictly for platform accountability, SLA auditability, and incident resolution.
        </p>
        <p>
          <strong>5.3 Auto-Purging Internal Team Chat:</strong> Communications inside the administrative workstation&apos;s channels, direct messages, and case threads follow an automated retention lifecycle defaulting to automatic deletion after <strong>24 hours</strong> (configurable by authorized Super Administrators to 7 days, 30 days, or disabled for active incident holds).
        </p>
      </>
    ),
  },
  {
    id: "feedback-portal-and-developers",
    title: "Public Feedback Submissions & Developer API Telemetry",
    content: (
      <>
        <p>
          <strong>6.1 Public Feedback Portal (/feedback):</strong> Visitors submitting feature requests, change recommendations, bug reports (including up to 3 optional screenshot images validated by binary file signature), or general appreciation via <code>/feedback</code> share details voluntarily without creating an account. Providing a contact email is strictly optional; when supplied, it is used exclusively so the CXVRE product or engineering team can ask clarifying questions or share resolution updates.
        </p>
        <p>
          <strong>6.2 Developer API Access Guardrails:</strong> Merchant POS integrations using Bearer keys enforce SHA-256 hash validation, optional IP allowlists, permission scopes (<code>bookings:read</code>, <code>availability:write</code>, <code>catalog:read</code>), sliding-window per-minute throttles (capped at 30 requests/minute), and UTC daily request quotas. Minimal caller IP and timestamp logs are inspected temporarily to block abuse and issue <code>403</code>/<code>429</code> enforcement signals.
        </p>
      </>
    ),
  },
  {
    id: "cookies-cache-and-telemetry",
    title: "Zero Behavioral Tracking & Production Cache Warming",
    content: (
      <>
        <p>
          <strong>7.1 Strictly Functional Cookies:</strong> CXVRE deploys zero advertising trackers, cross-site pixels, behavioral profiling cookies, or third-party data broker SDKs. Authenticated merchant and admin sessions rely on cryptographically signed <code>HttpOnly</code> session cookies whose <code>Secure</code> attribute dynamically respects HTTPS transport vs. local network development environments.
        </p>
        <p>
          <strong>7.2 Production Service Worker Pre-Caching:</strong> In production environments only, an isolated service worker (<code>/sw.js</code>) warms static stylesheets, scripts, store thumbnails, and initial public directory listings into the visitor&apos;s local Cache API on browser idle—solely to accelerate page responsiveness. Private API routes (admin, merchant vault, live appointments, and encrypted chat) are explicitly bypassed and never cached by the service worker.
        </p>
        <p>
          <strong>7.3 Background Anti-Bot Verification:</strong> To stop automated spam on bookings, feedback, and store sign-ups without third-party trackers or cookies, your browser solves a short, single-use SHA-256 math puzzle in memory (plus a brief form-dwell check and optional quick question if rapid bursts occur). No browser fingerprint, tracking cookie, or external script is ever used.
        </p>
      </>
    ),
  },
  {
    id: "rights-and-contact",
    title: "Your Data Privacy Rights & Contact Channel",
    content: (
      <>
        <p>
          <strong>8.1 Statutory Rights:</strong> Under RA 10173, data subjects maintain the right to be informed, to access, to object, to rectify inaccuracies, and to request erasure or blocking of eligible non-cryptographic business records or optional feedback emails.
        </p>
        <p>
          <strong>8.2 Direct Contact Channels:</strong> Data privacy inquiries, verification requests, or erasure notices may be submitted to the CXVRE Data Protection Desk at <strong>legal@cxvre.com</strong> or initiated via our <a href="/legal/takedown" className="text-[#C26D53] hover:underline font-medium">Takedown &amp; Dispute Filing</a> page. Security vulnerability disclosures should be sent privately to <strong>security@cxvre.com</strong>, while product suggestions and feature recommendations may be sent to <strong>suggestions@cxvre.com</strong>.
        </p>
      </>
    ),
  },
];

export default function EnterprisePrivacyPolicyPage() {
  return (
    <LegalDocumentShell
      policySlug="privacy"
      title="Privacy Policy"
      effectiveDate="November 2026"
      summary="How CXVRE safeguards consumer, merchant, developer, and operator privacy through client-side hybrid encryption, zero behavioral tracking, auto-purging relays, and RA 10173 compliance."
      sections={SECTIONS}
    />
  );
}
