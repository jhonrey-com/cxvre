import assert from "node:assert";
import path from "node:path";
import fs from "node:fs";
import {
  StoreCategoryEnum,
  STORE_CATEGORY_LABELS,
  RESERVATION_UNIT_OPTIONS,
  MerchantRegistrationSchema,
  UpdateStoreSettingsSchema,
} from "../../src/lib/schemas/store";
import { haversineDistanceKm, computeCompositeScore } from "../../src/lib/search";
import { DatabaseManager } from "../../src/lib/db";
import { acquireDeveloperApiSlot, buildRateLimitErrorResponse } from "../../src/lib/security/rateLimit";

console.log("==========================================================");
console.log("PHASE 7 MASTER ARCHITECTURAL UNIT TESTS");
console.log("==========================================================");

// 1. All-Industry Categories & Reservation Unit Label Schema Tests
console.log("1. Testing Expanded StoreCategoryEnum & reservationUnitLabel...");
const newCategories = ["LAUNDRY", "GAMING_CAFE", "COWORKING", "SALON", "STUDIO"] as const;
for (const cat of newCategories) {
  const parsed = StoreCategoryEnum.parse(cat);
  assert.strictEqual(parsed, cat);
  assert.ok(STORE_CATEGORY_LABELS[cat], `Missing label for ${cat}`);
}
assert.ok(RESERVATION_UNIT_OPTIONS.length >= 5, "Expected at least 5 reservation unit options");

const regParsed = MerchantRegistrationSchema.parse({
  name: "SpinCycle Express Laundry",
  category: "LAUNDRY",
  reservationUnitLabel: "Machines Free",
  address: "123 Taft Ave",
  city: "Manila",
  province: "Metro Manila",
  latitude: 14.5764,
  longitude: 120.9882,
  mapsUrl: "https://maps.google.com/?q=14.5764,120.9882",
  phone: "+639171112222",
  email: "owner@spincycle.ph",
  publicKeySpki: "A".repeat(120),
  encryptedPrivateKey: "B".repeat(64),
  keySalt: "salt_12345678",
  keyIv: "iv_12345678",
  authHash: "hash_1234567890",
  attestationConsented: true,
});
assert.strictEqual(regParsed.category, "LAUNDRY");
assert.strictEqual(regParsed.reservationUnitLabel, "Machines Free");

const settingsParsed = UpdateStoreSettingsSchema.parse({
  storeId: "store_test_01",
  category: "GAMING_CAFE",
  reservationUnitLabel: "PCs Available",
});
assert.strictEqual(settingsParsed.category, "GAMING_CAFE");
assert.strictEqual(settingsParsed.reservationUnitLabel, "PCs Available");
console.log("✓ All-industry categories and reservationUnitLabel validated.");

// 2. Haversine Distance & Composite Relevance Scoring Tests
console.log("2. Testing Haversine Distance & Composite Relevance Scoring...");
const distSame = haversineDistanceKm({ lat: 14.5547, lng: 121.0244 }, { lat: 14.5547, lng: 121.0244 });
assert.strictEqual(distSame, 0);

const distMakatiToBgc = haversineDistanceKm({ lat: 14.5547, lng: 121.0244 }, { lat: 14.5508, lng: 121.0503 });
assert.ok(distMakatiToBgc > 2 && distMakatiToBgc < 5, `Expected ~2.8km, got ${distMakatiToBgc}`);

const baseStore = {
  id: "s1",
  name: "Kape Makati",
  category: "CAFE" as const,
  categories: ["CAFE" as const],
  address: "123 Ayala Ave",
  city: "Makati",
  province: "Metro Manila",
  latitude: 14.5547,
  longitude: 121.0244,
  mapsUrl: "https://maps.google.com/?q=14.5547,121.0244",
  phone: "+639171112222",
  email: "kape@makati.ph",
  publicKeySpki: "spki",
  verificationStatus: "VERIFIED" as const,
  liveSeatingStatus: "AVAILABLE" as const,
  attestationConsented: true,
  amenities: ["Wi-Fi"],
  photos: [],
  createdAt: Date.now(),
  updatedAt: Date.now(),
};
const nearAvailableScore = computeCompositeScore(
  baseStore,
  "Kape",
  { lat: 14.5547, lng: 121.0244 }
);
const farFullScore = computeCompositeScore(
  {
    ...baseStore,
    latitude: 14.75,
    longitude: 121.25,
    liveSeatingStatus: "BUSY",
    verificationStatus: "PENDING_REVIEW",
  },
  "Kape",
  { lat: 14.5547, lng: 121.0244 }
);
assert.ok(
  nearAvailableScore > farFullScore,
  `Expected near available store (${nearAvailableScore}) to rank higher than far full store (${farFullScore})`
);
console.log("✓ Haversine distance and composite relevance scoring verified.");

// 3. Sliding-Window Rate Limiter & Concurrency Guard Tests
console.log("3. Testing Developer API Rate Limiter & Concurrency Guard...");
const testDbPath = path.join(process.cwd(), "data", "test_phase7_units.db");
if (fs.existsSync(testDbPath)) {
  fs.unlinkSync(testDbPath);
}
const testDb = new DatabaseManager(testDbPath);

const keyId = "key_unit_test_01";
// Test DB-level rate limit (10/min for test environment)
for (let i = 1; i <= 10; i++) {
  const res = testDb.checkDeveloperApiRateLimit(keyId, "test");
  assert.strictEqual(res.allowed, true, `Request ${i} should be allowed`);
}
const blocked = testDb.checkDeveloperApiRateLimit(keyId, "test");
assert.strictEqual(blocked.allowed, false, "11th request in test mode should be blocked");
assert.ok(blocked.retryAfterSeconds >= 1, "Retry-After should be >= 1s");

// Test concurrency guard (max 2 concurrent per key)
const slot1 = acquireDeveloperApiSlot("concurrent_key_01", "prod");
const slot2 = acquireDeveloperApiSlot("concurrent_key_01", "prod");
const slot3 = acquireDeveloperApiSlot("concurrent_key_01", "prod");
assert.strictEqual(slot1.result.allowed, true);
assert.strictEqual(slot2.result.allowed, true);
assert.strictEqual(slot3.result.allowed, false);
assert.strictEqual(slot3.result.reason, "CONCURRENCY_LIMIT");
const rateResp = buildRateLimitErrorResponse(slot3.result, "store_unit_01");
assert.strictEqual(rateResp.status, 429);
assert.ok(rateResp.headers.get("Retry-After"));
slot1.release();
slot2.release();

const slot4 = acquireDeveloperApiSlot("concurrent_key_01", "prod");
assert.strictEqual(slot4.result.allowed, true, "Slot should be available after release");
slot4.release();

try {
  if (fs.existsSync(testDbPath)) {
    fs.unlinkSync(testDbPath);
  }
} catch {
  // Windows SQLite handle releases on process exit
}
console.log("✓ Developer API rate limiter & concurrency guard verified.");
console.log("==========================================================");
console.log("ALL PHASE 7 UNIT TESTS PASSED!");
console.log("==========================================================");