import assert from "node:assert";
import path from "node:path";
import fs from "node:fs";
import { DatabaseManager } from "../../src/lib/db";
import { generateMerchantKeyPair, wrapPrivateKeyWithPassphrase } from "../../src/lib/crypto/e2ee";

const testDbPath = path.join(process.cwd(), "data", "test_phase10_integration.db");
try {
  if (fs.existsSync(testDbPath)) {
    fs.unlinkSync(testDbPath);
  }
} catch {
  // ignore
}

const dbManager = new DatabaseManager(testDbPath);

async function runPhase10IntegrationTests(): Promise<void> {
  console.log("==========================================================");
  console.log("PHASE 10 MASTER INTEGRATION TESTS");
  console.log("==========================================================");

  // 1. Seed Store & Persist Video + Customizable Catalog + Expanded Details
  console.log("1. Testing Video, Catalog & Store Details persistence...");
  const keys = await generateMerchantKeyPair();
  const wrapped = await wrapPrivateKeyWithPassphrase(keys.privateKeyPkcs8, "phase10-pass!");
  const storeId = `store_phase10_${Date.now()}`;

  dbManager.createStore({
    id: storeId,
    name: "Arcade Hub QC",
    category: "GAMING_CAFE",
    address: "Katipunan Ave, Quezon City",
    city: "Quezon City",
    province: "Metro Manila",
    latitude: 14.6377,
    longitude: 121.0748,
    mapsUrl: "https://maps.google.com/?q=14.6377,121.0748",
    phone: "+639175551212",
    email: `arcade_${Date.now()}@qc.ph`,
    publicKeySpki: keys.publicKeySpki,
    encryptedPrivateKey: wrapped.encryptedPrivateKeyBlob,
    keySalt: wrapped.salt,
    keyIv: wrapped.iv,
    authHash: "auth_hash_phase10",
    attestationConsented: true,
  });

  const updated = dbManager.updateStoreDetails(storeId, {
    videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    catalogEnabled: false,
    catalogTitle: "RTX Rig Tiers & VIP Rates",
    catalogIcon: "Gamepad2",
    landmarkNotes: "2nd Floor above 7-Eleven",
    parkingInfo: "4 basement slots available",
    paymentMethods: ["Cash", "GCash", "Maya"],
    reservationPolicy: "Seats held 10 mins past slot start",
    socialLinks: {
      facebook: "https://facebook.com/arcadehubqc",
      tiktok: "https://tiktok.com/@arcadehubqc",
    },
  });

  assert.ok(updated);
  assert.strictEqual(
    updated.videoUrl,
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0"
  );
  assert.strictEqual(updated.catalogEnabled, false);
  assert.strictEqual(updated.catalogTitle, "RTX Rig Tiers & VIP Rates");
  assert.strictEqual(updated.catalogIcon, "Gamepad2");
  assert.strictEqual(updated.landmarkNotes, "2nd Floor above 7-Eleven");
  assert.strictEqual(updated.parkingInfo, "4 basement slots available");
  assert.deepStrictEqual(updated.paymentMethods, ["Cash", "GCash", "Maya"]);
  assert.strictEqual(updated.reservationPolicy, "Seats held 10 mins past slot start");
  assert.strictEqual(updated.socialLinks?.tiktok, "https://tiktok.com/@arcadehubqc");
  console.log("✓ Video, Catalog & Expanded Store Details persisted cleanly.");

  // 2. Merchant Broadcast Announcements & Archival
  console.log("2. Testing Merchant Notice Broadcast & Archive...");
  const ann = dbManager.createPlatformAnnouncement(
    "API Webhook Timeout Upgrade",
    "We are upgrading webhook retries this Sunday at 2 AM PHT.",
    "MAINTENANCE"
  );
  let activeAnns = dbManager.getActiveAnnouncements();
  assert.ok(activeAnns.some((a) => a.id === ann.id));

  dbManager.deactivatePlatformAnnouncement(ann.id);
  activeAnns = dbManager.getActiveAnnouncements();
  assert.ok(!activeAnns.some((a) => a.id === ann.id));
  console.log("✓ Merchant notices create & archive flow verified.");

  // 3. Admin IP Allowlist Add/Relabel/Revoke
  console.log("3. Testing Admin IP Allowlist CRUD...");
  dbManager.addAllowlistedIp("203.177.12.5", "Initial Office");
  dbManager.updateAllowlistedIpLabel("203.177.12.5", "Makati Backup ISP");
  let ips = dbManager.listAllowlistedIps();
  const matchIp = ips.find((i) => i.ip === "203.177.12.5");
  assert.strictEqual(matchIp?.label, "Makati Backup ISP");

  dbManager.removeAllowlistedIp("203.177.12.5");
  ips = dbManager.listAllowlistedIps();
  assert.ok(!ips.some((i) => i.ip === "203.177.12.5"));
  console.log("✓ IP allowlist relabel & revocation verified.");

  // 4. City Search Telemetry Pinning & Reset
  console.log("4. Testing City Search Telemetry Pinning & Reset...");
  dbManager.incrementCitySearchCount("Iloilo");
  dbManager.incrementCitySearchCount("Baguio");
  dbManager.pinCitySearchStat("Iloilo", true);
  let topCities = dbManager.getTopSearchedCities(5);
  assert.strictEqual(topCities[0]?.cityName, "Iloilo");
  assert.strictEqual(topCities[0]?.isPinned, true);

  dbManager.resetCitySearchStat("Baguio");
  topCities = dbManager.getTopSearchedCities(5);
  assert.ok(!topCities.some((c) => c.cityName === "Baguio"));
  console.log("✓ City telemetry pinning & reset verified.");

  // 5. Admin Store Overrides & Audit Filtering
  console.log("5. Testing Admin Store Overrides & Audit Filtering...");
  dbManager.createPromotion({
    storeId,
    title: "Suspicious Promo",
    promoCode: "FREE999",
    discountPercent: 90,
  });
  const overridden = dbManager.adminOverrideStore(storeId, {
    sponsoredEarlyAccess: true,
    liveSeatingStatus: "FULL",
    customSeatingNote: "At full capacity",
    clearPromos: true,
    clearVideoUrl: true,
  });
  assert.ok(overridden);
  assert.strictEqual(overridden.sponsoredEarlyAccess, true);
  assert.strictEqual(overridden.liveSeatingStatus, "FULL");
  assert.strictEqual(overridden.videoUrl, undefined);
  assert.strictEqual(overridden.promotions?.length || 0, 0);

  dbManager.recordAuditLog("ADMIN_STORE_OVERRIDE", storeId, "127.0.0.1", "Test override");
  const filteredAudits = dbManager.listAuditLogsFiltered("ADMIN_STORE_OVERRIDE", 20);
  assert.ok(filteredAudits.length >= 1);
  assert.strictEqual(filteredAudits[0].targetId, storeId);
  console.log("✓ Admin store override & audit filter verified.");

  try {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  } catch {
    // ignore cleanup issues
  }

  console.log("ALL PHASE 10 INTEGRATION TESTS PASSED!");
}

runPhase10IntegrationTests().catch((err) => {
  console.error("PHASE 10 INTEGRATION TEST FAILED:", err);
  process.exit(1);
});

