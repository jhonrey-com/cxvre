import { sha256Hex } from "../crypto/e2ee";

/**
 * Statutory Legal Terms & Consent Definitions
 * Formatted under Philippine Law:
 * - RA 10173: Data Privacy Act of 2012
 * - RA 8792: Electronic Commerce Act of 2000
 * - RA 11967: Internet Transactions Act of 2023
 */

export const CONSUMER_CLICKWRAP_TEMPLATE = (storeName: string): string =>
  `I consent to send my encrypted reservation directly to ${storeName}. I understand that my details can only be read by the destination store and by me using my 16-character reservation code. CXVRE (cxvre.com) acts as a neutral technology intermediary (RA 8792 / RA 11967), stores zero personal data on its servers (RA 10173), does not guarantee unverified listings, and is not liable for merchant fulfillment or accuracy.`;

export const MERCHANT_ATTESTATION_TEMPLATE = (storeName: string, address: string): string =>
  `I declare and attest under penalty of administrative deactivation and statutory remedies that I am the authorized representative of ${storeName}, a physical business operating at ${address} verifiable on Google Maps, Apple Maps, or official registries. I understand CXVRE (cxvre.com) operates as an online intermediary under RA 8792, RA 10173, and RA 11967, and reserves the unconditional right to deactivate listings failing physical location verification with zero liability.`;

export const UNVERIFIED_LISTING_DISCLOSURE =
  "Unverified Listing: This business recently joined and is awaiting manual physical location verification on Google/Apple Maps. Proceed at your own discretion.";

export interface ConsentRecord {
  consentText: string;
  timestamp: number;
  consentHash: string;
}

/**
 * Generates an immutable, cryptographic SHA-256 proof of consent
 */
export async function createConsumerConsentRecord(
  storeName: string,
  timestamp: number = Date.now()
): Promise<ConsentRecord> {
  const consentText = CONSUMER_CLICKWRAP_TEMPLATE(storeName);
  const payloadToHash = `${consentText}|timestamp:${timestamp}`;
  const consentHash = await sha256Hex(payloadToHash);

  return {
    consentText,
    timestamp,
    consentHash,
  };
}

/**
 * Generates an immutable, cryptographic SHA-256 proof of merchant attestation
 */
export async function createMerchantConsentRecord(
  storeName: string,
  address: string,
  timestamp: number = Date.now()
): Promise<ConsentRecord> {
  const consentText = MERCHANT_ATTESTATION_TEMPLATE(storeName, address);
  const payloadToHash = `${consentText}|timestamp:${timestamp}`;
  const consentHash = await sha256Hex(payloadToHash);

  return {
    consentText,
    timestamp,
    consentHash,
  };
}

