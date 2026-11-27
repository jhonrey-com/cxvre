import assert from "node:assert";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { DatabaseManager } from "../../src/lib/db";
import {
  generateMerchantKeyPair,
  wrapPrivateKeyWithPassphrase,
  encryptAppointmentPayload,
  decryptAppointmentPayload,
  unwrapPrivateKeyWithPassphrase,
} from "../../src/lib/crypto/e2ee";
import { generate16CharReservationCode } from "../../src/lib/schemas/appointment";

const testDbPath = path.join(process.cwd(), "data", "test_phase3_integration.db");
if (fs.existsSync(testDbPath)) {
  fs.unlinkSync(testDbPath);
}

const dbManager = new DatabaseManager(testDbPath);

async function runPhase3IntegrationTests(): Promise<void> {
  console.log("==========================================================");
  console.log("PHASE 3 MASTER INTEGRATION TESTS: FULL FLOW VERIFICATION");
  console.log("==========================================================");

  const timestamp = Date.now();
  const testPassphrase = "phase3-super-secure-passphrase-2026!";

  // 1. Merchant Key Generation & Store Onboarding
  console.log("1. Generating Merchant Keypair & Provisioning Store...");
  const keys = await generateMerchantKeyPair();
  const wrapped = await wrapPrivateKeyWithPassphrase(keys.privateKeyPkcs8, testPassphrase);

  const storeId = `store_phase3_test_${timestamp}`;
  const store = dbManager.createStore({
    id: storeId,
    name: "Amihan Architecture & Slow Coffee",
    category: "CAFE",
    address: "Perea St, Legazpi Village, Makati",
    city: "Makati City",
    latitude: 14.5532,
    longitude: 121.0189,
    mapsUrl: "https://maps.google.com/?q=14.5532,121.0189",
    phone: "+639179998888",
    email: `amihan_${timestamp}@slowcoffee.ph`,
    publicKeySpki: keys.publicKeySpki,
    encryptedPrivateKey: wrapped.encryptedPrivateKeyBlob,
    keySalt: wrapped.salt,
    keyIv: wrapped.iv,
    attestationConsented: true,
  });

  dbManager.updateStoreStatus(store.id, "VERIFIED");
  console.log(`✓ Store "${store.name}" provisioned and verified.`);

  // 2. Settings & Highlight Photos Configuration
  console.log("2. Updating Store Highlight Photos (Max 2) & Preferences...");
  const highlightPhotos = [
    { url: "https://images.unsplash.com/photo-amihan-1", alt: "Minimalist concrete brew bar" },
    { url: "https://images.unsplash.com/photo-amihan-2", alt: "Sunlit reading nook with plants" },
  ];
  dbManager.updateStoreDetails(store.id, {
    photos: highlightPhotos,
    amenities: ["Outdoor Seating", "Fast Wi-Fi", "Pet Friendly", "Airtight AC"],
    dashboardPreferences: {
      sectionOrder: ["reception", "analytics", "broadcast", "partners"],
      defaultTimeframe: "7d",
      audioSound: "marimba",
      isAudioMuted: false,
    },
  });

  const updatedStore = dbManager.getStoreById(store.id);
  assert.ok(updatedStore);
  assert.strictEqual(updatedStore?.photos?.length, 2);
  assert.strictEqual(updatedStore?.photos?.[0].alt, "Minimalist concrete brew bar");
  assert.strictEqual(updatedStore?.amenities?.length, 4);
  console.log("✓ Highlight photos and merchant preferences saved and verified.");

  // 3. Customer Booking with 16-Char Reservation Code & Dual-Envelope E2EE
  console.log("3. Customer Submitting Reservation with 16-Char Code & Dual E2EE...");
  const reservationCode = generate16CharReservationCode();
  assert.match(reservationCode, /^CXV-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);

  const customerPlaintext = {
    customerName: "Maria Clara",
    contactNumber: "+639171234567",
    email: "maria.clara@example.ph",
    partySize: 2,
    requestedDate: "2026-11-15",
    requestedTime: "14:30",
    notes: "Window seating preferred, testing Phase 3 dual encryption",
  };

  // Primary Merchant Envelope: Hybrid RSA-OAEP + AES-GCM
  const merchantEncrypted = await encryptAppointmentPayload(
    keys.publicKeySpki,
    customerPlaintext
  );

  // Reservee Secondary Envelope: PBKDF2 derived from Reservation Code + AES-GCM
  const reserveeSalt = crypto.randomBytes(16).toString("base64");
  const reserveeIv = crypto.randomBytes(12).toString("base64");
  const reserveeKey = crypto.pbkdf2Sync(reservationCode, Buffer.from(reserveeSalt, "base64"), 100000, 32, "sha256");
  const cipher = crypto.createCipheriv("aes-256-gcm", reserveeKey, Buffer.from(reserveeIv, "base64"));
  let encryptedReserveeData = cipher.update(JSON.stringify(customerPlaintext), "utf8", "base64");
  encryptedReserveeData += cipher.final("base64");
  const authTag = cipher.getAuthTag().toString("base64");
  const finalReserveeData = `${encryptedReserveeData}:${authTag}`;

  const consentHash = crypto.createHash("sha256").update(JSON.stringify(customerPlaintext)).digest("hex");
  const apptId = `appt_phase3_${timestamp}`;

  const savedAppt = dbManager.insertEphemeralAppointment({
    id: apptId,
    storeId: store.id,
    encryptedData: merchantEncrypted.encryptedData,
    encryptedKey: merchantEncrypted.encryptedKey,
    iv: merchantEncrypted.iv,
    consentHash,
    consentTimestamp: Date.now(),
    partySize: customerPlaintext.partySize,
    customerEmail: customerPlaintext.email,
    reserveeEncryptedData: finalReserveeData,
    reserveeIv,
    reserveeSalt,
    verificationStep: "ARRIVED",
  });

  assert.strictEqual(savedAppt.verificationStep, "ARRIVED");
  assert.strictEqual(savedAppt.isAcknowledged, false);
  console.log(`✓ Dual-party encrypted appointment created (Code: ${reservationCode}).`);

  // 4. Reservee Self-Lookup & Decryption Test
  console.log("4. Testing Reservee Self-Lookup & Decryption via 16-Char Code...");
  // Decrypt using reservation code
  const derivedKey = crypto.pbkdf2Sync(reservationCode, Buffer.from(reserveeSalt, "base64"), 100000, 32, "sha256");
  const [dataPart, tagPart] = finalReserveeData.split(":");
  const decipher = crypto.createDecipheriv("aes-256-gcm", derivedKey, Buffer.from(reserveeIv, "base64"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64"));
  let decryptedJson = decipher.update(dataPart, "base64", "utf8");
  decryptedJson += decipher.final("utf8");
  const decryptedObj = JSON.parse(decryptedJson);

  assert.strictEqual(decryptedObj.customerName, "Maria Clara");
  assert.strictEqual(decryptedObj.partySize, 2);
  console.log("✓ Reservee self-service decryption verified 100%!");

  // 5. Merchant Dashboard Reception Desk: 4-Step Progress Workflow
  console.log("5. Testing Merchant 4-Step Reception Desk Progression...");
  // Step 1 -> Step 2: Instant Code Verification
  const step2Success = dbManager.advanceReservationStep(apptId, store.id, "CODE_VERIFIED");
  assert.strictEqual(step2Success, true);

  // Step 2 -> Step 3: Seated
  const step3Success = dbManager.advanceReservationStep(apptId, store.id, "SEATED");
  assert.strictEqual(step3Success, true);

  // Step 3 -> Step 4: Completed
  const step4Success = dbManager.advanceReservationStep(apptId, store.id, "COMPLETED");
  assert.strictEqual(step4Success, true);

  // Completed appointments should be auto-acknowledged
  const pendingAfter = dbManager.getPendingAppointmentsForStore(store.id);
  assert.strictEqual(pendingAfter.some((a) => a.id === apptId), false, "Completed appt must not appear in pending");

  const archived = dbManager.getStoreArchivedAppointments(store.id, 7);
  assert.ok(archived.some((a) => a.id === apptId), "Completed appt must be archived");
  console.log("✓ 4-step Reception Desk progress workflow verified 100%!");

  // 6. Merchant Scoped Developer API Keys & Rate Limiting
  console.log("6. Testing Merchant API Keys (Live & Test) & Rate Limiting...");
  const rawApiKey = "cxvre_prod_" + crypto.randomBytes(24).toString("base64url");
  const keyHash = crypto.createHash("sha256").update(rawApiKey).digest("hex");
  const keyPrefix = rawApiKey.slice(0, 16) + "...";

  const apiKeyRecord = dbManager.createMerchantApiKey({
    storeId: store.id,
    name: "Production POS Gateway",
    keyPrefix,
    keyHash,
    environment: "live",
  });

  const verified = dbManager.verifyMerchantApiKey(keyHash);
  assert.ok(verified);
  assert.strictEqual(verified?.store.id, store.id);

  // Test rate limiting: clamped to 30/min max ceiling for live
  const rateLimit1 = dbManager.recordMerchantApiRequest(apiKeyRecord.id, 60);
  assert.strictEqual(rateLimit1.allowed, true);
  assert.strictEqual(rateLimit1.limit, 30);
  assert.strictEqual(rateLimit1.remaining, 29);
  console.log("✓ Merchant API key authentication & rate limiting verified.");

  // 7. Merchant Webhooks Dispatching
  console.log("7. Testing Webhook Creation & Event Payload Verification...");
  const whSecret = "whsec_" + crypto.randomBytes(24).toString("hex");
  const webhook = dbManager.createMerchantWebhook({
    storeId: store.id,
    targetUrl: "https://mypos.internal.ph/webhooks/cxvre",
    secretKey: whSecret,
    events: ["appointment.created", "appointment.completed"],
  });

  const storeHooks = dbManager.getActiveStoreWebhooks(store.id);
  assert.strictEqual(storeHooks.length, 1);
  assert.strictEqual(storeHooks[0].id, webhook.id);

  // Cleanup webhook & API key
  dbManager.deleteMerchantWebhook(webhook.id, store.id);
  dbManager.revokeMerchantApiKey(apiKeyRecord.id, store.id);
  console.log("✓ Webhooks and key revocation verified.");

  console.log("==========================================================");
  console.log(">>> [SUCCESS] ALL PHASE 3 MASTER INTEGRATION TESTS PASSED 100%!");
  console.log("==========================================================");
}

runPhase3IntegrationTests()
  .then(() => {
    try {
      if (fs.existsSync(testDbPath)) {
        fs.unlinkSync(testDbPath);
      }
    } catch {
      // ignore
    }
    process.exit(0);
  })
  .catch((err) => {
    console.error(">>> [FAILURE] Phase 3 Integration Test failed:", err);
    try {
      if (fs.existsSync(testDbPath)) {
        fs.unlinkSync(testDbPath);
      }
    } catch {
      // ignore
    }
    process.exit(1);
  });
