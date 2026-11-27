import assert from "node:assert";
import {
  deriveReservationChatKey,
  encryptChatMessage,
  decryptChatMessage,
} from "../../src/lib/crypto/e2ee";
import { getIndustryPreset, getIndustryAvailabilityLabel } from "../../src/lib/industry";
import { buildStoreJsonLd } from "../../src/lib/seo";
import { StoreListing } from "../../src/lib/schemas/store";

async function runPhase8UnitTests(): Promise<void> {
  console.log("==========================================================");
  console.log("PHASE 8 MASTER ARCHITECTURAL UNIT TESTS");
  console.log("==========================================================");

  // 1. E2EE Chat Encryption (HKDF-SHA256 + AES-256-GCM)
  console.log("1. Testing HKDF-SHA256 E2EE Chat Key Derivation & AES-256-GCM...");
  const code = "CXV-8K2M-9P4Q-7R3W";
  const keyCustomer = await deriveReservationChatKey(code);
  const keyMerchant = await deriveReservationChatKey("cxv8k2m9p4q7r3w");

  const sampleText = "Hi! Running 10 minutes late, please hold our slot.";
  const { ciphertext, iv } = await encryptChatMessage(keyCustomer, sampleText);
  assert.notStrictEqual(ciphertext, sampleText);
  const decrypted = await decryptChatMessage(keyMerchant, ciphertext, iv);
  assert.strictEqual(decrypted, sampleText);

  const wrongKey = await deriveReservationChatKey("CXV-0000-0000-0000");
  let failedWrongKey = false;
  try {
    await decryptChatMessage(wrongKey, ciphertext, iv);
  } catch {
    failedWrongKey = true;
  }
  assert.strictEqual(failedWrongKey, true, "Decryption with wrong reservation code must fail");
  console.log("✓ E2EE Chat encryption & wrong-key rejection verified.");

  // 2. Industry-Adaptive Dashboard Mappings
  console.log("2. Testing Industry-Adaptive Dashboard Presets...");
  const cafe = getIndustryPreset("CAFE");
  assert.strictEqual(cafe.availableLabel, "Tables Available");
  assert.strictEqual(cafe.capacityColumnLabel, "Party Size");

  const gaming = getIndustryPreset("GAMING_CAFE");
  assert.strictEqual(gaming.availableLabel, "PC Stations Ready");
  assert.strictEqual(gaming.limitedLabel, "Few Rigs Left");
  assert.strictEqual(gaming.busyLabel, "Busy / Short Queue");
  assert.strictEqual(gaming.fullLabel, "All Stations Full");
  assert.strictEqual(gaming.capacityColumnLabel, "Station / Hours");

  const laundry = getIndustryPreset("LAUNDRY");
  assert.strictEqual(laundry.availableLabel, "Machines Available");
  assert.strictEqual(laundry.limitedLabel, "Drop-off Queue Open");
  assert.strictEqual(laundry.capacityColumnLabel, "Load / Drop-off Slot");

  const salon = getIndustryPreset("SALON");
  assert.strictEqual(salon.availableLabel, "Chairs / Slots Open");
  assert.strictEqual(salon.limitedLabel, "By Appointment Only");
  assert.strictEqual(salon.capacityColumnLabel, "Service / Specialist");

  assert.strictEqual(
    getIndustryAvailabilityLabel("GAMING_CAFE", "AVAILABLE", "12 Rigs Free"),
    "12 Rigs Free"
  );
  console.log("✓ Industry-adaptive dashboard presets verified.");

  // 3. Dynamic LocalBusiness JSON-LD SEO Schema
  console.log("3. Testing Dynamic LocalBusiness JSON-LD SEO Schema...");
  const mockStore: StoreListing = {
    id: "store_seo_01",
    name: "Tightrope Coffee Roasters",
    category: "CAFE",
    address: "123 F. Cabahug St, Mabolo",
    city: "Cebu City",
    province: "Cebu",
    latitude: 10.326,
    longitude: 123.911,
    mapsUrl: "https://maps.google.com/?q=10.326,123.911",
    phone: "+639171234567",
    email: "hello@tightrope.ph",
    publicKeySpki: "spki",
    verificationStatus: "VERIFIED",
    attestationConsented: true,
    amenities: ["Fast Wi-Fi"],
    photos: [{ url: "https://images.unsplash.com/photo-1", alt: "Roastery" }],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    googleRating: 4.8,
    googleReviewsCount: 120,
  };
  const jsonLd = buildStoreJsonLd(mockStore);
  assert.strictEqual(jsonLd["@type"], "LocalBusiness");
  assert.strictEqual(jsonLd.name, "Tightrope Coffee Roasters");
  assert.strictEqual(jsonLd.address.addressLocality, "Cebu City");
  assert.strictEqual(jsonLd.geo.latitude, 10.326);
  assert.strictEqual(jsonLd.aggregateRating?.ratingValue, 4.8);
  console.log("✓ Dynamic JSON-LD SEO schema verified.");

  console.log("==========================================================");
  console.log("ALL PHASE 8 UNIT TESTS PASSED!");
  console.log("==========================================================");
}

runPhase8UnitTests().catch((err) => {
  console.error("Phase 8 unit tests failed:", err);
  process.exit(1);
});

