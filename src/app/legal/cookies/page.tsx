import React from "react";
import { LegalDocumentShell, LegalSection } from "@/components/LegalDocumentShell";

const SECTIONS: LegalSection[] = [
  {
    id: "zero-ad-cookies",
    title: "Strict Zero Behavioral Advertising Cookie Pledge",
    content: (
      <>
        <p>
          <strong>1.1 Strictly Necessary Only:</strong> CXVRE (<strong>cxvre.com</strong>) never sets advertising pixels, third-party analytics cookies, cross-site fingerprinting tokens, or social media retargeting trackers.
        </p>
        <p>
          <strong>1.2 No Cookie Consent Trap:</strong> Because visitors browsing the public local directory do not receive tracking cookies, you can explore neighborhoods, view store menus, and make end-to-end encrypted reservations immediately with complete privacy.
        </p>
        <p>
          <strong>1.3 Cookie-Free Anti-Bot Check:</strong> Booking, feedback, and store registration forms run a local, single-use SHA-256 verification puzzle in browser memory (with a quick math fallback if rapid bursts are detected). This check uses zero cookies, zero third-party CAPTCHA scripts, and zero cross-site trackers.
        </p>
      </>
    ),
  },
  {
    id: "essential-session-cookies",
    title: "Signed HttpOnly Session & Transport-Aware Cookies",
    content: (
      <>
        <p>
          <strong>2.1 Merchant &amp; Operations Authentication Cookies:</strong> When a merchant signs into the Reception Desk or an authorized operator unlocks the stealth operations console (protected by optional RFC 6238 TOTP 2FA), CXVRE issues strictly scoped signed cookies:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li><code>cxvre_merchant_session</code>: HMAC-SHA256 signed session cookie (12-hour TTL, <code>HttpOnly</code>, <code>SameSite=Lax</code>) identifying the active store vault.</li>
          <li><code>cxvre_admin_session</code>: Short-lived (2-hour TTL, <code>HttpOnly</code>, <code>SameSite=Lax</code>) console session bound to operator identity and permissions.</li>
        </ul>
        <p>
          <strong>2.2 Protocol-Aware Secure Attribute:</strong> To protect production sessions over TLS while allowing authorized local intranet testing over direct LAN IP addresses (e.g., <code>http://192.168.x.x:3000</code>), CXVRE sets the cookie <code>Secure</code> flag dynamically based on verified HTTPS transport headers (<code>x-forwarded-proto</code> / <code>cf-visitor</code> / request URL scheme).
        </p>
      </>
    ),
  },
  {
    id: "browser-local-and-session-storage",
    title: "Client-Side Web Storage (localStorage & sessionStorage)",
    content: (
      <>
        <p>
          <strong>3.1 Public Visitor Preferences (localStorage):</strong> We store strictly functional UI choices locally on your device so your preferences survive refreshes without creating a server account:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li><code>cxvre_theme</code> &amp; <code>cxvre_locale</code>: Light/Dark mode and English/Tagalog language selection.</li>
          <li><code>cxvre_discovery_view</code> &amp; saved/hidden place lists: Grid vs. Coverflow layout and personal discovery bookmarks.</li>
          <li><code>cxvre_chat_storage_consent_&lt;ref&gt;</code>: Explicit consent confirmation recorded on your device before deriving E2EE reservation chat keys.</li>
        </ul>
        <p>
          <strong>3.2 Volatile Cryptographic Vault Storage (sessionStorage):</strong> Unwrapped merchant private decryption keys (<code>cxvre_unwrapped_key_&lt;storeId&gt;</code>) remain exclusively inside transient <code>sessionStorage</code> memory for the active browser tab and are automatically discarded when signing out or closing the browser session.
        </p>
      </>
    ),
  },
  {
    id: "service-worker-cache-api",
    title: "Production Service Worker Cache API & Pre-Warming",
    content: (
      <>
        <p>
          <strong>4.1 Static Asset &amp; Discovery Bootstrap Caching:</strong> Exclusively when running in production mode, CXVRE registers an isolated service worker (<code>/sw.js</code>) using browser idle scheduling (<code>requestIdleCallback</code>) to cache static CSS/JS chunks, UI icons, store thumbnails, and public non-personal discovery endpoints (<code>/api/cities/top</code> and <code>/api/stores?limit=12</code>) inside the local <code>cxvre-static-v1</code> Cache API store.
        </p>
        <p>
          <strong>4.2 Strict Exclusion of Sensitive Routes:</strong> The service worker unconditionally bypasses all administrative, merchant vault, reservation, SSE live stream, developer API, and encrypted chat routes so confidential data is never stored inside static offline caches. Visitors can clear Cache Storage anytime from browser site settings.
        </p>
      </>
    ),
  },
  {
    id: "managing-and-clearing-storage",
    title: "Managing, Revoking & Clearing Browser Storage",
    content: (
      <>
        <p>
          <strong>5.1 Complete User Control:</strong> Visitors and merchants can inspect or delete all local keys, cookies, and service worker caches anytime through browser developer tools or privacy settings.
        </p>
        <p>
          <strong>5.2 Global Merchant Session Revocation:</strong> Merchants managing multiple devices can sign out all active sessions across all owned branches in one click via <strong>Merchant Account &rarr; Global Active Sessions</strong> (<code>/merchant/account</code>).
        </p>
      </>
    ),
  },
];

export default function EnterpriseCookiesPolicyPage() {
  return (
    <LegalDocumentShell
      policySlug="cookies"
      title="Cookie & Local Storage Policy"
      effectiveDate="November 2026"
      summary="Transparent inventory of strictly essential HttpOnly session cookies, volatile cryptographic sessionStorage keys, non-tracking UI localStorage preferences, and production static asset cache warming."
      sections={SECTIONS}
    />
  );
}
