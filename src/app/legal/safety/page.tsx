import React from "react";
import { LegalDocumentShell, LegalSection } from "@/components/LegalDocumentShell";

const SECTIONS: LegalSection[] = [
  {
    id: "merchant-verification-and-trust",
    title: "Merchant Authenticity, Verification & Safe Listing Standards",
    content: (
      <>
        <p>
          <strong>1.1 Authentic Local Establishments:</strong> Listings on CXVRE must represent legitimate, publicly discoverable venues or service counters with accurate street addresses, GIS map coordinates, categories, operating hours, and contact information.
        </p>
        <p>
          <strong>1.2 Prohibited Activities &amp; Content:</strong> Merchants and visitors may not post unlawful services, fraudulent discount promotions, counterfeit business impersonations, abusive harassment, malicious webhook URLs targeting private/internal networks (SSRF), or unauthorized personal contact information belonging to third parties.
        </p>
      </>
    ),
  },
  {
    id: "fault-isolation-and-resilience",
    title: "Infrastructure Safety, Fault Isolation & Incident Escalation",
    content: (
      <>
        <p>
          <strong>2.1 Component Fault Containment:</strong> Interactive surfaces (Discovery Feed, Media Galleries, Booking Concierge, E2EE Chat, Analytics Graphs, and Moderation Queues) run inside isolated error boundaries tagged with standardized reference error codes (e.g., <code>CXV-UI-402</code>, <code>CXV-E2E-601</code>) so transient defects never cascade across pages or leak raw technical stack traces.
        </p>
        <p>
          <strong>2.2 Escalation &amp; Security Triage:</strong> Internal moderation and IT engineering queues follow role-based access control (<code>SUPER_ADMIN</code>, <code>OPS_LEAD</code>, <code>MODERATOR</code>, <code>IT_SUPPORT</code>) protected by optional TOTP 2FA and time-clock shift accountability, enabling single-click escalation of critical fault codes directly to IT Support.
        </p>
      </>
    ),
  },
  {
    id: "media-and-external-links",
    title: "Embedded Video Highlights & Third-Party Navigation Links",
    content: (
      <>
        <p>
          <strong>3.1 Strict Video Embed Allowlist:</strong> Storefront video highlights are strictly validated against privacy-enhanced YouTube (<code>youtube-nocookie.com</code>) and Vimeo allowlists and remain click-to-load so external player scripts never execute automatically during directory browsing.
        </p>
        <p>
          <strong>3.2 External Links &amp; Map Deep-Links:</strong> Outbound Google Maps, Waze, and merchant social links exit CXVRE&apos;s zero-tracking boundary and become subject to those third-party providers&apos; own privacy and safety policies.
        </p>
        <p>
          <strong>3.3 Direct Static QR Payments &amp; Binary Image Validation:</strong> Merchant payment QR codes, reservation payment screenshots, and feedback attachments undergo binary magic-byte inspection (allowing genuine <code>PNG</code>, <code>JPG</code>, <code>WEBP</code>, or <code>GIF</code> images within strict size limits). Visitors sending optional reservation fees directly to a merchant&apos;s static QR account should verify the venue&apos;s displayed recipient label in their wallet or banking app before transferring funds.
        </p>
      </>
    ),
  },
  {
    id: "takedown-and-ownership-disputes",
    title: "Safe Harbor Notice-and-Takedown & Ownership Claims",
    content: (
      <>
        <p>
          <strong>4.1 Immediate Dispute Filing:</strong> Rightsholders, property owners, or affected individuals may request rapid review or provisional suspension of any disputed venue listing, impersonated storefront, or inaccurate claim via <a href="/legal/takedown" className="text-[#C26D53] hover:underline font-medium">Takedown &amp; Dispute Filing</a> or by emailing <strong>legal@cxvre.com</strong>.
        </p>
        <p>
          <strong>4.2 Bug, Suggestion &amp; Vulnerability Reporting:</strong> Platform bugs, display defects, and product suggestions (including up to 3 supporting screenshots) may be submitted through our public <a href="/feedback" className="text-[#C26D53] hover:underline font-medium">Feedback &amp; Bug Report Portal</a>. Suspected security vulnerabilities must be disclosed privately to <strong>security@cxvre.com</strong>.
        </p>
      </>
    ),
  },
  {
    id: "indemnity-and-liability-notice",
    title: "Safe Harbor Protection & Indemnification of Operators",
    content: (
      <>
        <p>
          <strong>5.1 Safe Harbor &amp; Neutral Relay:</strong> CXVRE operates strictly as a neutral intermediary relay. In accordance with Republic Act No. 8792 (Philippine E-Commerce Act) and international safe-harbor principles, CXVRE, <strong>cxvre.com</strong>, its Founder/Operator, and Community Contributors act promptly upon valid takedown notices without assuming pre-publication liability for independent third-party merchant representations or patron conduct.
        </p>
      </>
    ),
  },
];

export default function EnterpriseSafetyGuidelinesPage() {
  return (
    <LegalDocumentShell
      policySlug="safety"
      title="Platform Safety Guidelines"
      effectiveDate="November 2026"
      summary="Operational safety standards, fault-isolated platform resilience, strict third-party media allowlists, and notice-and-takedown safe harbor rules across CXVRE."
      sections={SECTIONS}
    />
  );
}
