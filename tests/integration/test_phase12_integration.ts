import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { DatabaseManager } from "../../src/lib/db";

async function runPhase12IntegrationTests(): Promise<void> {
  console.log("==========================================================");
  console.log("PHASE 12 INTEGRATION TESTS");
  console.log("==========================================================");

  const testDbPath = path.join(process.cwd(), "data", "test_phase12_integration.db");
  try {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  } catch {
    // ignore
  }

  const dbManager = new DatabaseManager(testDbPath);

  const samplePng = `data:image/png;base64,${Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]).toString("base64")}`;

  // 1. Direct Static QR Reservation Fee Settings & Receipt Lifecycle Auto-Purge
  console.log("1. Testing Static QR Fee Settings & Automatic Receipt Purge...");
  const storeId = "store_p12_qr_01";
  dbManager.createStore({
    id: storeId,
    name: "Test Bistro QR",
    category: "RESTAURANT",
    address: "123 Cebu IT Park",
    latitude: 10.33,
    longitude: 123.906,
    mapsUrl: "https://maps.google.com/?q=10.33,123.906",
    phone: "+639171234567",
    email: "bistro@example.com",
    publicKeySpki: "mock_spki_key_1234567890",
    encryptedPrivateKey: "mock_enc_pk",
    keySalt: "mock_salt_123",
    keyIv: "mock_iv_123",
    authHash: "auth_hash_phase12",
    attestationConsented: true,
  });

  const updatedStore = dbManager.updateStoreDetails(storeId, {
    storeId,
    liveSeatingStatus: "BUSY",
    reservationFeeEnabled: true,
    reservationFeeAmount: 300,
    reservationFeeLabel: "GCash — Test Bistro",
    reservationFeeQrUrl: samplePng,
    reservationFeePolicy: "Deducted from final bill.",
  });

  assert.ok(updatedStore);
  assert.strictEqual(updatedStore.liveSeatingStatus, "BUSY");
  assert.strictEqual(updatedStore.reservationFeeEnabled, true);
  assert.strictEqual(updatedStore.reservationFeeAmount, 300);
  assert.strictEqual(updatedStore.reservationFeeLabel, "GCash — Test Bistro");
  assert.strictEqual(updatedStore.reservationFeeQrUrl, samplePng);

  // Create booking A -> verify payment -> acknowledge (COMPLETE) -> receipt must auto-purge
  const apptA = "CXV-AAAA-1111-2222";
  dbManager.insertEphemeralAppointment({
    id: apptA,
    storeId,
    encryptedData: "cipherA",
    encryptedKey: "keyA".repeat(15),
    iv: "ivA12345678",
    consentHash: "a".repeat(64),
    consentTimestamp: Date.now(),
    partySize: 2,
    paymentReceiptData: samplePng,
  });

  const beforeComplete = dbManager.getAppointmentByRef(apptA);
  assert.strictEqual(beforeComplete?.paymentReceiptData, samplePng);
  assert.strictEqual(beforeComplete?.paymentVerified, false);

  const markedPaid = dbManager.setAppointmentPaymentVerified(apptA, storeId, true);
  assert.strictEqual(markedPaid, true);
  assert.strictEqual(dbManager.getAppointmentByRef(apptA)?.paymentVerified, true);

  dbManager.acknowledgeAppointment(apptA, storeId);
  const afterComplete = dbManager.getAppointmentByRef(apptA);
  assert.strictEqual(afterComplete?.status, "COMPLETED");
  assert.strictEqual(
    afterComplete?.paymentReceiptData,
    undefined,
    "Payment receipt must be purged automatically after completion"
  );

  // Create booking B -> cancelAppointment -> receipt must auto-purge
  const apptB = "CXV-BBBB-1111-2222";
  dbManager.insertEphemeralAppointment({
    id: apptB,
    storeId,
    encryptedData: "cipherB",
    encryptedKey: "keyB".repeat(15),
    iv: "ivB12345678",
    consentHash: "b".repeat(64),
    consentTimestamp: Date.now(),
    partySize: 4,
    paymentReceiptData: samplePng,
  });
  dbManager.cancelAppointment(apptB, "Schedule changed");
  const afterCancel = dbManager.getAppointmentByRef(apptB);
  assert.strictEqual(afterCancel?.status, "CANCELLED");
  assert.strictEqual(
    afterCancel?.paymentReceiptData,
    undefined,
    "Payment receipt must be purged automatically after cancellation"
  );
  console.log("✓ Static QR settings, payment verification, and receipt auto-purge verified.");

  // 2. Feedback Portal Multi-Image Attachments (up to 3)
  console.log("2. Testing Feedback Portal 3-Image Attachment Persistence...");
  const fb = dbManager.createPlatformFeedback({
    feedbackType: "BUG_REPORT",
    subject: "Mobile alignment check",
    description: "Attached screenshots from a 375px mobile screen.",
    affectedPage: "/merchant/register",
    email: "tester@example.com",
    attachments: [samplePng, samplePng, samplePng],
  });
  assert.strictEqual(fb.attachments?.length, 3);
  const listed = dbManager.listPlatformFeedback(10);
  const fetched = listed.find((item) => item.id === fb.id);
  assert.ok(fetched);
  assert.strictEqual(fetched.attachments?.length, 3);
  console.log("✓ Platform feedback 3-image persistence verified.");

  try {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  } catch {
    // ignore
  }

  console.log("==========================================================");
  console.log("ALL PHASE 12 INTEGRATION TESTS PASSED!");
  console.log("==========================================================");
}

runPhase12IntegrationTests().catch((err) => {
  console.error("PHASE 12 INTEGRATION TEST FAILED:", err);
  process.exit(1);
});
