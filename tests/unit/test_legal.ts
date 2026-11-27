import {
  CONSUMER_CLICKWRAP_TEMPLATE,
  MERCHANT_ATTESTATION_TEMPLATE,
  createConsumerConsentRecord,
  createMerchantConsentRecord,
  UNVERIFIED_LISTING_DISCLOSURE,
} from "../../src/lib/legal/clickwrap";

async function runLegalTests(): Promise<void> {
  console.log("=== 1. Clickwrap Template Statutory Citations ===");
  const storeName = "Harbor View Seafood Grill";
  const storeAddress = "Roxas Boulevard, Manila";

  const consumerText = CONSUMER_CLICKWRAP_TEMPLATE(storeName);
  if (!consumerText.includes("RA 8792") || !consumerText.includes("RA 10173") || !consumerText.includes("RA 11967")) {
    throw new Error("Missing statutory references in consumer clickwrap!");
  }
  if (!consumerText.includes(storeName)) {
    throw new Error("Store name not embedded in clickwrap!");
  }

  const merchantText = MERCHANT_ATTESTATION_TEMPLATE(storeName, storeAddress);
  if (!merchantText.includes("RA 8792") || !merchantText.includes("RA 11967")) {
    throw new Error("Missing statutory references in merchant attestation!");
  }

  console.log("Statutory text templates verified!");

  console.log("=== 2. Cryptographic Proof-of-Consent Generation ===");
  const fixedTimestamp = 1773000000000;
  const recordA = await createConsumerConsentRecord(storeName, fixedTimestamp);
  const recordB = await createConsumerConsentRecord(storeName, fixedTimestamp);

  if (recordA.consentHash !== recordB.consentHash) {
    throw new Error("Deterministic consent hash mismatch!");
  }

  if (recordA.consentHash.length !== 64) {
    throw new Error("Consent hash must be a 64-character SHA-256 hex string!");
  }

  const merchantConsent = await createMerchantConsentRecord(storeName, storeAddress, fixedTimestamp);
  if (merchantConsent.consentHash.length !== 64) {
    throw new Error("Merchant consent hash must be a 64-character SHA-256 hex string!");
  }

  console.log("=== 3. Unverified Listing Disclosure Check ===");
  if (!UNVERIFIED_LISTING_DISCLOSURE.includes("Unverified Listing")) {
    throw new Error("Invalid unverified listing disclosure text");
  }

  console.log(">>> [SUCCESS] All Legal & Clickwrap compliance tests passed 100%!");
}

runLegalTests().catch((err) => {
  console.error("Legal test failed:", err);
  process.exit(1);
});

