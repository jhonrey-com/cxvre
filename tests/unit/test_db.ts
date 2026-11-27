import path from "node:path";
import fs from "node:fs";
import { DatabaseManager } from "../../src/lib/db";
import { createMerchantConsentRecord, createConsumerConsentRecord } from "../../src/lib/legal/clickwrap";

const testDbPath = path.join(process.cwd(), "data", "test_unit_db.db");
const dbManager = new DatabaseManager(testDbPath);
import {
  generateMerchantKeyPair,
  wrapPrivateKeyWithPassphrase,
  unwrapPrivateKeyWithPassphrase,
  encryptAppointmentPayload,
  decryptAppointmentPayload,
} from "../../src/lib/crypto/e2ee";

async function testDatabaseAndE2EE() {
  console.log("--- 1. Generating Merchant Keypair & Wrapping ---");
  const keys = await generateMerchantKeyPair();
  const passphrase = "secure-merchant-passphrase-2026";
  const wrapped = await wrapPrivateKeyWithPassphrase(keys.privateKeyPkcs8, passphrase);

  const storeName = "Kape Cordillera";
  const storeAddress = "Upper Session Road, Baguio City";
  const merchantConsent = await createMerchantConsentRecord(storeName, storeAddress);

  console.log("--- 2. Onboarding Store with Wrapped Key in DB ---");
  const storeId = `store_test_suite_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const store = dbManager.createStore({
    id: storeId,
    name: storeName,
    category: "CAFE",
    description: "High altitude Arabica beans roasted on site.",
    address: storeAddress,
    city: "Baguio City",
    businessHours: "7:00 AM - 10:00 PM Daily",
    latitude: 16.4124,
    longitude: 120.5962,
    mapsUrl: "https://maps.google.com/?q=16.4124,120.5962",
    phone: "+639178889999",
    email: "barista@kapecordillera.ph",
    publicKeySpki: keys.publicKeySpki,
    encryptedPrivateKey: wrapped.encryptedPrivateKeyBlob,
    keySalt: wrapped.salt,
    keyIv: wrapped.iv,
    attestationConsented: true,
  });

  if (store.verificationStatus !== "PENDING_REVIEW") {
    throw new Error("Store must start as PENDING_REVIEW!");
  }

  console.log("--- 3. Testing Merchant Vault Record Retrieval & Unwrapping ---");
  const vault = dbManager.getMerchantVaultRecord(store.id);
  if (!vault) throw new Error("Vault record not found!");

  const restoredPrivateKey = await unwrapPrivateKeyWithPassphrase(
    {
      encryptedPrivateKeyBlob: vault.encryptedPrivateKey,
      salt: vault.keySalt,
      iv: vault.keyIv,
    },
    passphrase
  );

  if (restoredPrivateKey !== keys.privateKeyPkcs8) {
    throw new Error("Restored private key from DB vault does not match original!");
  }

  console.log("--- 4. Customer Submitting E2EE Appointment ---");
  const consumerConsent = await createConsumerConsentRecord(storeName);
  const appointmentPlaintext = {
    customerName: "Ana Reyes",
    contactNumber: "+639192223333",
    email: "ana@reyes.ph",
    requestedDate: "2026-11-22",
    requestedTime: "15:00",
    partySize: 4,
    notes: "Birthday celebration.",
  };

  const envelope = await encryptAppointmentPayload(store.publicKeySpki, appointmentPlaintext);

  const ephemeralRecord = dbManager.insertEphemeralAppointment({
    id: `appt_suite_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    storeId: store.id,
    encryptedData: envelope.encryptedData,
    encryptedKey: envelope.encryptedKey,
    iv: envelope.iv,
    consentHash: consumerConsent.consentHash,
    consentTimestamp: consumerConsent.timestamp,
  });

  console.log("--- 5. Merchant Dashboard Pulls & Decrypts Pending Appointments ---");
  const pending = dbManager.getPendingAppointmentsForStore(store.id);
  const decrypted = await decryptAppointmentPayload<typeof appointmentPlaintext>(
    restoredPrivateKey,
    {
      encryptedData: pending[0].encryptedData,
      encryptedKey: pending[0].encryptedKey,
      iv: pending[0].iv,
    }
  );

  if (decrypted.customerName !== appointmentPlaintext.customerName) {
    throw new Error("Customer name mismatch after decryption!");
  }

  console.log("--- 6. Merchant Acknowledges (Immediate Transient Purge) ---");
  dbManager.acknowledgeAppointment(ephemeralRecord.id, store.id);
  const remaining = dbManager.getPendingAppointmentsForStore(store.id);
  if (remaining.length !== 0) {
    throw new Error("Ephemeral record was not purged!");
  }

  // Cleanup isolated test database
  try {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  } catch {}

  console.log(">>> [SUCCESS] All DB & Vault tests passed 100%!");
}

testDatabaseAndE2EE().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
