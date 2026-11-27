import React from "react";
import { LegalDocumentShell, LegalSection } from "@/components/LegalDocumentShell";

const SECTIONS: LegalSection[] = [
  {
    id: "acceptance-of-terms",
    title: "Acceptance of Terms & Platform Relationship",
    content: (
      <>
        <p>
          <strong>1.1 Binding Agreement:</strong> By accessing, browsing, integrating with, listing an establishment on, or transmitting reservations through CXVRE (<strong>cxvre.com</strong>), you agree to be legally bound by these Terms of Use, our Privacy Policy, Cookie &amp; Local Storage Policy, and Platform Safety Guidelines.
        </p>
        <p>
          <strong>1.2 Neutral Directory &amp; Relay Role:</strong> CXVRE is an independent technical directory and encrypted communication relay. CXVRE does not own, manage, franchise, inspect in person, insure, or guarantee the quality, pricing, food safety, physical accessibility, operating hours, seating inventory, or service performance of any listed venue.
        </p>
      </>
    ),
  },
  {
    id: "directory-and-bookings",
    title: "Reservations, Storefront Lifecycle & Direct Venue Responsibility",
    content: (
      <>
        <p>
          <strong>2.1 Provisional vs. Verified Listings:</strong> Listings displayed on CXVRE may be self-submitted by merchants, marked <code>PENDING_REVIEW</code> (provisional), or designated <code>VERIFIED</code> following domain or administrative checks. Verification indicates technical domain or submission attestation only and does not constitute a regulatory license endorsement.
        </p>
        <p>
          <strong>2.2 Storefront Lifecycle States:</strong> Merchants may set venues to <code>ACTIVE</code>, <code>PAUSED</code> (hidden from search), <code>FOR_SALE</code> (open to ownership transfer), or <code>PERMANENTLY_CLOSED</code> (archived with bookings disabled). Visitors rely on direct venue confirmation before traveling, particularly for groups or special accommodations.
        </p>
        <p>
          <strong>2.3 Encrypted Key Recovery Responsibility:</strong> Because CXVRE cannot access merchant passphrases or plaintext private keys, merchants are solely responsible for preserving their master passphrase and exporting their offline Recovery Kit. Lost passphrases without a Recovery Kit permanently prevent decryption of previously sealed reservations.
        </p>
        <p>
          <strong>2.4 Direct Peer-to-Peer Reservation Fees (Non-Custodial):</strong> Merchants may optionally require a direct reservation fee or downpayment by uploading their own static payment QR code (such as GCash, Maya, Bank, or QRPh). All transfers occur directly between the guest and the merchant&apos;s designated external account. CXVRE is not a payment processor, escrow agent, or custodian, never collects or holds funds, and assumes zero liability for refunds, transfer mistakes, or no-show disputes.
        </p>
      </>
    ),
  },
  {
    id: "developer-api-and-guardrails",
    title: "Developer POS API, Rate Quotas & Acceptable Integration Use",
    content: (
      <>
        <p>
          <strong>3.1 Permitted Integration Modes:</strong> Authorized merchants and their POS engineers may connect external systems via REST JSON endpoints, HMAC-SHA256 Webhooks, Server-Sent Event streams, or Embeddable Availability Badges documented on <code>/developers</code>.
        </p>
        <p>
          <strong>3.2 Strict Guardrails &amp; Fair Use:</strong> API keys remain strictly scoped, subject to a hard ceiling of 30 requests per minute, configurable daily quotas, concurrency caps (max 2 simultaneous connections), optional IP allowlists, and configurable expiration periods. Attempting to scrape, bypass rate limiters (HTTP <code>429</code>), enumerate reservation identifiers, or probe unauthorized scopes (<code>403</code>) is strictly prohibited and triggers immediate key revocation and IP blocking.
        </p>
      </>
    ),
  },
  {
    id: "user-feedback-and-ip",
    title: "Feedback Submissions, Community Contributions & Intellectual Property",
    content: (
      <>
        <p>
          <strong>4.1 Feedback License:</strong> Any feature request, recommendation, bug report, screenshot attachment, or enhancement suggestion voluntarily submitted through <code>/feedback</code> may be freely adopted, modified, and incorporated into CXVRE without royalty, attribution obligation, or restriction.
        </p>
        <p>
          <strong>4.2 Establishment Intellectual Property &amp; Takedowns:</strong> Merchants retain ownership of uploaded logos, menus, catalog entries, and descriptions and warrant they hold full Philippine copyright and trademark rights to publish them. Rightsholders alleging infringement or unauthorized listing may invoke immediate removal via <code>/legal/takedown</code>.
        </p>
      </>
    ),
  },
  {
    id: "warranties-disclaimer",
    title: "Disclaimer of Warranties (As-Is & As-Available)",
    content: (
      <>
        <p>
          <strong>5.1 No Express or Implied Warranties:</strong> TO THE FULLEST EXTENT PERMITTED UNDER PHILIPPINE LAW AND APPLICABLE INTERNATIONAL STATUTES, THE CXVRE PLATFORM, APIs, SERVICE WORKER CACHING, ENCRYPTION UTILITIES, AND DIRECTORY DATA ARE PROVIDED STRICTLY <strong>&ldquo;AS IS&rdquo;</strong> AND <strong>&ldquo;AS AVAILABLE&rdquo;</strong> WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, NON-INFRINGEMENT, UNINTERRUPTED AVAILABILITY, OR ERROR-FREE DELIVERY.
        </p>
        <p>
          <strong>5.2 Third-Party Venues &amp; External Media:</strong> CXVRE disclaims all responsibility for third-party embedded video highlights, external map redirects, venue service disruptions, double bookings, foodborne illness, property damage, or payment disputes conducted outside the platform.
        </p>
      </>
    ),
  },
  {
    id: "limitation-of-liability",
    title: "Limitation of Liability",
    content: (
      <>
        <p>
          <strong>6.1 Exclusion of Indirect &amp; Consequential Damages:</strong> TO THE MAXIMUM EXTENT PERMITTED BY LAW, NEITHER CXVRE (<strong>cxvre.com</strong>), ITS FOUNDER/OPERATOR, NOR ITS COMMUNITY CONTRIBUTORS OR MODERATORS SHALL BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, EXEMPLARY, OR PUNITIVE DAMAGES, INCLUDING LOSS OF PROFITS, GOODWILL, CUSTOMER DATA, OR BUSINESS INTERRUPTION ARISING FROM PLATFORM USAGE, SERVICE OUTAGES, API THROTTLING, OR MISSED VENUE RESERVATIONS.
        </p>
        <p>
          <strong>6.2 Aggregate Liability Cap:</strong> IN ALL CIRCUMSTANCES WHERE LIABILITY CANNOT BE LAWFULLY EXCLUDED, THE MAXIMUM AGGREGATE LIABILITY OF CXVRE, ITS FOUNDER/OPERATOR, AND COMMUNITY CONTRIBUTORS FOR ALL CLAIMS COMBINED SHALL NOT EXCEED THE GREATER OF ONE THOUSAND PHILIPPINE PESOS (<strong>₱1,000.00</strong>) OR THE DIRECT SERVICE FEES ACTUALLY PAID BY YOU TO CXVRE IN THE PRECEDING THREE (3) MONTHS (WHICH IS ZERO FOR FREE DIRECTORY ACCESS).
        </p>
      </>
    ),
  },
  {
    id: "indemnification",
    title: "Broad Indemnification & Hold Harmless",
    content: (
      <>
        <p>
          <strong>7.1 Indemnified Parties:</strong> You agree to defend, indemnify, and hold harmless <strong>CXVRE</strong>, <strong>cxvre.com</strong>, its <strong>Founder/Operator</strong>, and its <strong>Community Contributors</strong> (including volunteer moderators, security reviewers, and technical support personnel) from and against any and all claims, regulatory fines, losses, damages, liabilities, settlements, and reasonable legal fees arising out of or relating to:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>Any listing content, pricing, menu, promotion, or external media published under your merchant account;</li>
          <li>In-person experiences, service fulfillment, physical safety, consumer disputes, or regulatory non-compliance at any merchant establishment;</li>
          <li>Misuse of Developer API credentials, webhook endpoints, or scraping automation; or</li>
          <li>Your breach of these Terms of Use, applicable Philippine law (including RA 10173, RA 8792, RA 7394, or RA 11967), or third-party intellectual property rights.</li>
        </ul>
      </>
    ),
  },
  {
    id: "governing-law-and-disputes",
    title: "Governing Law, Modifications & Safe Harbor",
    content: (
      <>
        <p>
          <strong>8.1 Governing Law &amp; Venue:</strong> These Terms of Use are governed by the laws of the Republic of the Philippines, without regard to conflict-of-law principles. Any formal dispute not resolved amicably through the CXVRE Legal Desk shall be brought before the competent courts in Metro Manila or Cebu, Philippines, as applicable by law.
        </p>
        <p>
          <strong>8.2 Policy Synchronization &amp; Updates:</strong> CXVRE continuously updates platform disclosures whenever encryption flows, local storage keys, security workflows, or API rules evolve. Continued use after posted updates constitutes acceptance of the revised Terms.
        </p>
      </>
    ),
  },
];

export default function EnterpriseTermsOfUsePage() {
  return (
    <LegalDocumentShell
      policySlug="terms"
      title="Terms of Use"
      effectiveDate="November 2026"
      summary="Binding enterprise terms governing visitor discovery, zero-knowledge bookings, merchant store lifecycle management, developer API guardrails, disclaimers, liability caps, and indemnification."
      sections={SECTIONS}
    />
  );
}
