import assert from "node:assert";
import path from "node:path";
import fs from "node:fs";
import { DatabaseManager } from "../../src/lib/db";
import { generateMerchantKeyPair, wrapPrivateKeyWithPassphrase } from "../../src/lib/crypto/e2ee";

const testDbPath = path.join(process.cwd(), "data", "test_phase7_integration.db");
if (fs.existsSync(testDbPath)) {
  fs.unlinkSync(testDbPath);
}

const dbManager = new DatabaseManager(testDbPath);

async function runPhase7IntegrationTests(): Promise<void> {
  console.log("==========================================================");
  console.log("PHASE 7 MASTER INTEGRATION TESTS: CITIES, ADS & SUPPORTERS");
  console.log("==========================================================");

  // 1. Dynamic Top 6 Searched Cities Tracking
  console.log("1. Testing anonymized city search stats & top 6 ranking...");
  const cityCounts: Array<[string, number]> = [
    ["Makati", 12],
    ["BGC Taguig", 10],
    ["Quezon City", 9],
    ["Cebu City", 7],
    ["Davao City", 5],
    ["Baguio", 4],
    ["Iloilo City", 2],
  ];
  for (const [city, times] of cityCounts) {
    for (let i = 0; i < times; i++) {
      dbManager.incrementCitySearchCount(city);
    }
  }
  const top6 = dbManager.getTopSearchedCities(6);
  assert.strictEqual(top6.length, 6, "Should return top 6 cities");
  assert.strictEqual(top6[0].cityName, "Makati");
  assert.strictEqual(top6[0].searchCount, 12);
  assert.strictEqual(top6[5].cityName, "Baguio");
  assert.strictEqual(
    top6.some((c) => c.cityName === "Iloilo City"),
    false,
    "7th city should be excluded from top 6"
  );
  console.log("✓ Top 6 searched cities tracking verified.");

  // 2. Sponsored Spotlights Opt-In & Admin Ad Governance
  console.log("2. Testing Sponsored Spotlights early access & Admin Ad Governance...");
  const keys = await generateMerchantKeyPair();
  const wrapped = await wrapPrivateKeyWithPassphrase(keys.privateKeyPkcs8, "passphrase-phase7!");
  const storeId = `store_phase7_${Date.now()}`;
  const store = dbManager.createStore({
    id: storeId,
    name: "Nexus Esports & Gaming Lounge",
    category: "GAMING_CAFE",
    address: "Katipunan Ave, Quezon City",
    city: "Quezon City",
    province: "Metro Manila",
    latitude: 14.6391,
    longitude: 121.0746,
    mapsUrl: "https://maps.google.com/?q=14.6391,121.0746",
    phone: "+639175554444",
    email: `nexus_${Date.now()}@gaming.ph`,
    publicKeySpki: keys.publicKeySpki,
    encryptedPrivateKey: wrapped.encryptedPrivateKeyBlob,
    keySalt: wrapped.salt,
    keyIv: wrapped.iv,
    authHash: "auth_hash_phase7",
    attestationConsented: true,
  });
  dbManager.updateStoreDetails(storeId, { reservationUnitLabel: "PCs Available" });
  const updatedStore = dbManager.getStoreById(storeId);
  assert.strictEqual(store.category, "GAMING_CAFE");
  assert.strictEqual(updatedStore?.reservationUnitLabel, "PCs Available");
  assert.strictEqual(Boolean(store.sponsoredEarlyAccess), false);

  const optedIn = dbManager.setStoreSponsoredEarlyAccess(storeId, true);
  assert.strictEqual(optedIn, true);
  const earlyList = dbManager.getSponsoredEarlyAccessStores();
  assert.strictEqual(earlyList.length, 1);
  assert.strictEqual(earlyList[0].id, storeId);

  const initialGov = dbManager.getAdGovernanceSettings();
  assert.strictEqual(initialGov.adsEnabled, false);
  assert.strictEqual(initialGov.defaultCityCap, 3);

  const updatedGov = dbManager.updateAdGovernanceSettings({
    adsEnabled: true,
    defaultCityCap: 5,
    cityCaps: { Makati: 4, "Quezon City": 6 },
  });
  assert.strictEqual(updatedGov.adsEnabled, true);
  assert.strictEqual(updatedGov.defaultCityCap, 5);
  assert.strictEqual(updatedGov.cityCaps["Makati"], 4);
  console.log("✓ Sponsored Spotlights opt-in & Admin Ad Governance verified.");

  // 3. Supporter Applause Counter
  console.log("3. Testing Supporter Applause Counter...");
  const beforeCount = dbManager.getSupporterApplauseCount();
  const after1 = dbManager.incrementSupporterApplause();
  const after2 = dbManager.incrementSupporterApplause();
  assert.strictEqual(after1, beforeCount + 1);
  assert.strictEqual(after2, beforeCount + 2);
  console.log("✓ Supporter Applause Counter verified.");

  try {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  } catch {
    // Windows SQLite handle releases on process exit
  }

  console.log("==========================================================");
  console.log("ALL PHASE 7 INTEGRATION TESTS PASSED!");
  console.log("==========================================================");
}

runPhase7IntegrationTests().catch((err) => {
  console.error("Phase 7 integration tests failed:", err);
  process.exit(1);
});
