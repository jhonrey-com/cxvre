import assert from "node:assert";
import path from "node:path";
import fs from "node:fs";
import { DatabaseManager } from "../../src/lib/db";
import { generateMerchantKeyPair, wrapPrivateKeyWithPassphrase } from "../../src/lib/crypto/e2ee";

const testDbPath = path.join(process.cwd(), "data", "test_phase8_integration.db");
try {
  if (fs.existsSync(testDbPath)) {
    fs.unlinkSync(testDbPath);
  }
} catch {
  // ignore
}

const dbManager = new DatabaseManager(testDbPath);

async function runPhase8IntegrationTests(): Promise<void> {
  console.log("==========================================================");
  console.log("PHASE 8 MASTER INTEGRATION TESTS: CHAT PURGE & POLICY CMS");
  console.log("==========================================================");

  // 1. E2EE Chat Persistence & Auto-Purge on Reservation Completion
  console.log("1. Testing E2EE Chat persistence & auto-purge on completion...");
  const keys = await generateMerchantKeyPair();
  const wrapped = await wrapPrivateKeyWithPassphrase(keys.privateKeyPkcs8, "phase8-secret!");
  const storeId = `store_phase8_${Date.now()}`;
  dbManager.createStore({
    id: storeId,
    name: "SpinCycle Laundry Cebu",
    category: "LAUNDRY",
    address: "Gorordo Ave, Cebu City",
    city: "Cebu City",
    province: "Cebu",
    latitude: 10.3157,
    longitude: 123.8854,
    mapsUrl: "https://maps.google.com/?q=10.3157,123.8854",
    phone: "+639171230000",
    email: `spincycle_${Date.now()}@cebu.ph`,
    publicKeySpki: keys.publicKeySpki,
    encryptedPrivateKey: wrapped.encryptedPrivateKeyBlob,
    keySalt: wrapped.salt,
    keyIv: wrapped.iv,
    authHash: "auth_hash_phase8",
    attestationConsented: true,
  });

  const apptId = "CXV-TEST-CHAT-0001";
  dbManager.insertEphemeralAppointment({
    id: apptId,
    storeId,
    encryptedData: "ciphertext_appt",
    encryptedKey: "enc_key",
    iv: "iv_12345678",
    consentHash: "consent_hash",
    consentTimestamp: Date.now(),
  });

  dbManager.saveChatMessage({
    id: "msg_1",
    reservationCode: apptId,
    storeId,
    senderRole: "CUSTOMER",
    ciphertext: "cipher_msg_1",
    iv: "iv_msg_1",
  });
  dbManager.saveChatMessage({
    id: "msg_2",
    reservationCode: apptId,
    storeId,
    senderRole: "MERCHANT",
    ciphertext: "cipher_msg_2",
    iv: "iv_msg_2",
  });

  const activeMessages = dbManager.getChatMessages(apptId);
  assert.strictEqual(activeMessages.length, 2, "Expected 2 encrypted chat messages");

  // Completing reservation must auto-purge chat messages
  dbManager.acknowledgeAppointment(apptId, storeId);
  const purgedMessages = dbManager.getChatMessages(apptId);
  assert.strictEqual(purgedMessages.length, 0, "Chat messages must auto-purge on completion");
  console.log("✓ E2EE Chat persistence & automatic completion purge verified.");

  // 2. Policy CMS Persistence
  console.log("2. Testing Admin Policies & Legal CMS persistence...");
  const savedPolicy = dbManager.upsertSitePolicy({
    slug: "privacy",
    title: "Privacy Policy",
    effectiveDate: "November 13, 2026",
    sections: [
      {
        id: "scope",
        title: "Scope & Transient Conduit Role",
        body: "Updated via CMS test.",
      },
    ],
  });
  assert.strictEqual(savedPolicy.effectiveDate, "November 13, 2026");

  const fetched = dbManager.getSitePolicy("privacy");
  assert.ok(fetched);
  assert.strictEqual(fetched?.sections.length, 1);
  assert.strictEqual(fetched?.sections[0].body, "Updated via CMS test.");
  console.log("✓ Policies & Legal CMS persistence verified.");

  try {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  } catch {
    // Windows SQLite handle releases on process exit
  }

  console.log("==========================================================");
  console.log("ALL PHASE 8 INTEGRATION TESTS PASSED!");
  console.log("==========================================================");
}

runPhase8IntegrationTests().catch((err) => {
  console.error("Phase 8 integration tests failed:", err);
  process.exit(1);
});

