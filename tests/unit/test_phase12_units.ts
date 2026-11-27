import assert from "node:assert";
import {
  validateImageDataUrl,
  QR_IMAGE_LIMITS,
  RECEIPT_IMAGE_LIMITS,
  FEEDBACK_IMAGE_LIMITS,
} from "../../src/lib/security/imageValidation";
import {
  LiveSeatingStatusEnum,
  normalizeSeatingStatus,
  UpdateStoreSettingsSchema,
} from "../../src/lib/schemas/store";
import { EncryptedAppointmentSubmissionSchema } from "../../src/lib/schemas/appointment";
import {
  getIndustryCatalogTags,
  filterCatalogTagsForCategory,
  getIndustryAvailabilityLabel,
} from "../../src/lib/industry";

console.log("Running Phase 12 Unit Tests...");

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BYTES.toString("base64")}`;

const VALID_GIF_BYTES = Buffer.from([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00,
]);
const VALID_GIF_DATA_URL = `data:image/gif;base64,${VALID_GIF_BYTES.toString("base64")}`;

// 1. Image Magic-Byte Validation & Spoofing Rejection
const qrValid = validateImageDataUrl(VALID_PNG_DATA_URL, QR_IMAGE_LIMITS);
assert.strictEqual(qrValid.valid, true, "Genuine PNG QR image should pass");

const spoofedPng = `data:image/png;base64,${Buffer.from("<svg><script>alert(1)</script></svg>").toString("base64")}`;
const spoofCheck = validateImageDataUrl(spoofedPng, QR_IMAGE_LIMITS);
assert.strictEqual(spoofCheck.valid, false, "Spoofed SVG claiming image/png must fail");

const gifForQr = validateImageDataUrl(VALID_GIF_DATA_URL, QR_IMAGE_LIMITS);
assert.strictEqual(gifForQr.valid, false, "GIF must be rejected for static payment QR");

const gifForFeedback = validateImageDataUrl(VALID_GIF_DATA_URL, FEEDBACK_IMAGE_LIMITS);
assert.strictEqual(gifForFeedback.valid, true, "GIF must be accepted for feedback screenshots");

const validReceipt = validateImageDataUrl(VALID_PNG_DATA_URL, RECEIPT_IMAGE_LIMITS);
assert.strictEqual(validReceipt.valid, true, "Genuine PNG payment receipt should pass");
console.log("✓ Magic-byte image validation and anti-spoofing checks passed.");

// 2. 4-State Live Availability & Backward Normalization
assert.deepStrictEqual([...LiveSeatingStatusEnum.options], ["AVAILABLE", "LIMITED", "BUSY", "FULL"]);
assert.strictEqual(normalizeSeatingStatus("WAITLIST"), "BUSY");
assert.strictEqual(normalizeSeatingStatus("CLOSED"), "FULL");
assert.strictEqual(normalizeSeatingStatus("LIMITED"), "LIMITED");
assert.strictEqual(normalizeSeatingStatus(undefined), "AVAILABLE");
assert.strictEqual(getIndustryAvailabilityLabel("RESTAURANT", "WAITLIST"), "Busy / Waitlist");
assert.strictEqual(getIndustryAvailabilityLabel("GAMING_CAFE", "CLOSED"), "All Stations Full");
console.log("✓ 4-state availability & legacy normalization verified.");

// 3. Industry-Aware Catalog Tags
const foodTags = getIndustryCatalogTags("CAFE");
assert.ok(foodTags.includes("House Specialty") && foodTags.includes("Vegan"));
const gamingTags = getIndustryCatalogTags("GAMING_CAFE");
assert.ok(gamingTags.includes("High-Spec Rig") && !gamingTags.includes("Vegan"));
assert.deepStrictEqual(
  filterCatalogTagsForCategory("GAMING_CAFE", ["Vegan", "Chef's Pick", "VIP Booth", "1hr Rate"]),
  ["VIP Booth", "1hr Rate"]
);
assert.deepStrictEqual(
  filterCatalogTagsForCategory("CAFE", ["Vegan", "House Specialty"]),
  ["Vegan", "House Specialty"]
);
console.log("✓ Industry-aware catalog tag presets & food-tag filtering verified.");

// 4. Schema Validation for Direct QR Reservation Fee & Payment Receipt
const validSettings = UpdateStoreSettingsSchema.safeParse({
  storeId: "store_123",
  reservationFeeEnabled: true,
  reservationFeeAmount: 250,
  reservationFeeLabel: "GCash — Sample Store (09171234567)",
  reservationFeeQrUrl: VALID_PNG_DATA_URL,
  reservationFeePolicy: "Credited toward bill.",
});
assert.strictEqual(validSettings.success, true);

const badSettingsQr = UpdateStoreSettingsSchema.safeParse({
  storeId: "store_123",
  reservationFeeEnabled: true,
  reservationFeeAmount: 250,
  reservationFeeQrUrl: spoofedPng,
});
assert.strictEqual(badSettingsQr.success, false, "Spoofed QR data URL must fail schema");

const validBookingWithReceipt = EncryptedAppointmentSubmissionSchema.safeParse({
  storeId: "store_123",
  encryptedData: "ciphertext_payload_1234567890",
  encryptedKey: "A".repeat(60),
  iv: "123456789012",
  consentHash: "a".repeat(64),
  consentTimestamp: Date.now(),
  clickwrapConsented: true,
  paymentReceiptData: VALID_PNG_DATA_URL,
});
assert.strictEqual(validBookingWithReceipt.success, true);
console.log("✓ Direct QR fee & booking receipt Zod schemas verified.");

console.log("ALL PHASE 12 UNIT TESTS PASSED!");
