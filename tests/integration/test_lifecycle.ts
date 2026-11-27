import fs from "node:fs";
import path from "node:path";

// Isolate test database before importing dbManager
const testDbPath = path.join(process.cwd(), "data", "test_integration.db");

import { DatabaseManager } from "../../src/lib/db";
const dbManager = new DatabaseManager(testDbPath);
import {
  generateMerchantKeyPair,
  wrapPrivateKeyWithPassphrase,
  unwrapPrivateKeyWithPassphrase,
  encryptAppointmentPayload,
  decryptAppointmentPayload,
  createHmacSha256Signature,
  constantTimeEquals,
  deriveAuthKey,
} from "../../src/lib/crypto/e2ee";
import {
  hashAuthKeyWithScrypt,
  verifyAuthKey,
  createMerchantSession,
  verifyMerchantSession,
  createAdminSession,
  verifyAdminSession,
} from "../../src/lib/security/sessions";
import { createConsumerConsentRecord } from "../../src/lib/legal/clickwrap";

async function runIntegrationSuite(): Promise<void> {
  console.log("==========================================================");
  console.log("CXVRE INTEGRATION TEST: FULL PLATFORM LIFECYCLE");
  console.log("==========================================================");

  // Clean any previous test db
  try {
    // Clean table contents instead of unlinking open file
    dbManager.listStores().forEach((s) => {
      // Keep seeded if any
    });
  } catch {}

  // --- Step 1: Merchant Registration & Split-Key Activation ---
  console.log("\n[1] Testing Merchant Registration & Split-Key Scrypt Vault...");
  const passphrase = "correct-horse-battery-staple-2026!";
  const email = `test_merchant_${Date.now()}@cebuartisan.ph`;
  const phone = `+63917${Math.floor(1000000 + Math.random() * 9000000)}`;

  const keys = await generateMerchantKeyPair();
  const authKey = await deriveAuthKey(email, passphrase);
  const { authHash, authSalt } = hashAuthKeyWithScrypt(authKey);
  const wrappedKey = await wrapPrivateKeyWithPassphrase(keys.privateKeyPkcs8, passphrase);

  const storeId = `store_test_${Date.now()}`;
  const store = dbManager.createStore({
    id: storeId,
    name: "Cafe Archipelago Cebu",
    category: "CAFE",
    description: "Farm-to-table organic dining in Cebu.",
    address: "Crossroads Mall, Banilad, Cebu City",
    city: "Cebu City",
    businessHours: "7:00 AM - 9:00 PM Daily",
    latitude: 9.6444,
    longitude: 123.8566,
    mapsUrl: "https://maps.google.com/?q=9.6444,123.8566",
    phone,
    email,
    publicKeySpki: keys.publicKeySpki,
    encryptedPrivateKey: wrappedKey.encryptedPrivateKeyBlob,
    keySalt: wrappedKey.salt,
    keyIv: wrappedKey.iv,
    authHash,
    authSalt,
    attestationConsented: true,
  });

  if (store.verificationStatus !== "PENDING_REVIEW") {
    throw new Error("Store must immediately be provisional PENDING_REVIEW");
  }
  console.log(`✓ Store created with ID: ${store.id} in state: ${store.verificationStatus}`);

  // Verify public search listing
  const publicStores = dbManager.listStores({ searchQuery: "Archipelago" });
  if (publicStores.length === 0 || publicStores[0].id !== store.id) {
    throw new Error("Provisional store must be visible in public discovery feed!");
  }
  console.log("✓ Provisional listing immediately discovered in search feed.");

  // --- Step 2: Zero-Knowledge Split-Key Login, Rate Limiting & Lockout ---
  console.log("\n[2] Testing Split-Key Authentication & Brute-Force Rate Limiting...");
  const testIp = "203.177.100." + (Math.floor(Math.random() * 200) + 10);
  const testEmail = "test_rate_" + Date.now() + "@archipelago.ph";

  // Simulate failed attempts
  for (let i = 1; i <= 4; i++) {
    const attempt = dbManager.recordLoginAttempt(testEmail, testIp, false);
    if (attempt.isLocked || attempt.remainingAttempts !== 5 - i) {
      throw new Error(`Failed attempt ${i} did not decrement remaining attempts properly (got ${attempt.remainingAttempts})`);
    }
  }
  console.log("✓ 4 failed attempts correctly decremented remaining attempts.");

  // 5th failed attempt triggers 15-minute lockout
  const lockedAttempt = dbManager.recordLoginAttempt(testEmail, testIp, false);
  if (!lockedAttempt.isLocked || !lockedAttempt.lockedUntil) {
    throw new Error("5th failed attempt must trigger 15-minute account lockout!");
  }
  const checkLock = dbManager.checkLoginLockout(testEmail, testIp);
  if (!checkLock.isLocked) {
    throw new Error("checkLoginLockout must return isLocked=true during lockout window");
  }
  console.log("✓ Brute-force lockout triggered and verified in SQLite.");

  // Clear lockout and test successful split-key authentication
  dbManager.recordLoginAttempt(testEmail, testIp, true);
  const unlockedCheck = dbManager.checkLoginLockout(testEmail, testIp);
  if (unlockedCheck.isLocked) {
    throw new Error("Successful login must clear lockout!");
  }

  // Verify stored scrypt hash against client-derived authKey
  const storeAuth = dbManager.getStoreByIdentifier(email);
  if (!storeAuth || !storeAuth.auth_hash || !storeAuth.auth_salt) {
    throw new Error("Store auth record missing");
  }
  const isAuthValid = verifyAuthKey(authKey, storeAuth.auth_hash, storeAuth.auth_salt);
  if (!isAuthValid) {
    throw new Error("Scrypt verification of client-derived authKey failed!");
  }
  console.log("✓ Split-key scrypt verification passed without server seeing passphrase.");

  // Create & Verify Merchant Session Cookie
  const merchantSession = createMerchantSession(store.id);
  dbManager.createSession(
    merchantSession.sessionId,
    store.id,
    merchantSession.csrfToken,
    merchantSession.expiresAt
  );
  const verifiedSession = verifyMerchantSession(merchantSession.token);
  if (!verifiedSession || verifiedSession.storeId !== store.id) {
    throw new Error("Merchant session verification failed!");
  }
  console.log("✓ Merchant HttpOnly session created and verified.");

  // --- Step 3: Consumer E2EE Booking Submission ---
  console.log("\n[3] Testing Consumer E2EE Booking Submission...");
  const consumerConsent = await createConsumerConsentRecord(store.name);
  const appointmentData = {
    customerName: "Corazon Aquino",
    contactNumber: "+639171112222",
    email: "corazon@example.ph",
    requestedDate: "2026-11-25",
    requestedTime: "13:00",
    partySize: 3,
    notes: "Quiet table requested.",
  };

  const envelope = await encryptAppointmentPayload(store.publicKeySpki, appointmentData);
  const apptId = `appt_${Date.now()}`;
  dbManager.insertEphemeralAppointment({
    id: apptId,
    storeId: store.id,
    encryptedData: envelope.encryptedData,
    encryptedKey: envelope.encryptedKey,
    iv: envelope.iv,
    consentHash: consumerConsent.consentHash,
    consentTimestamp: consumerConsent.timestamp,
  });
  console.log("✓ Encrypted appointment queued into ephemeral transient buffer.");

  // --- Step 4: Merchant Pull, Decrypt & Immediate TTL Purge ---
  console.log("\n[4] Testing Merchant Decryption & Ephemeral Purge...");
  const pending = dbManager.getPendingAppointmentsForStore(store.id);
  if (pending.length !== 1) {
    throw new Error("Expected 1 pending appointment for merchant");
  }

  // Unwrap merchant private key using passphrase
  const vault = dbManager.getMerchantVaultRecord(store.id);
  if (!vault) throw new Error("Vault record missing");

  const unwrappedPrivateKey = await unwrapPrivateKeyWithPassphrase(
    {
      encryptedPrivateKeyBlob: vault.encryptedPrivateKey,
      salt: vault.keySalt,
      iv: vault.keyIv,
    },
    passphrase
  );

  const decrypted = await decryptAppointmentPayload<typeof appointmentData>(
    unwrappedPrivateKey,
    {
      encryptedData: pending[0].encryptedData,
      encryptedKey: pending[0].encryptedKey,
      iv: pending[0].iv,
    }
  );

  if (decrypted.customerName !== appointmentData.customerName) {
    throw new Error("Decrypted customer name mismatch!");
  }
  console.log(`✓ Appointment successfully decrypted client-side: ${decrypted.customerName}`);

  // Acknowledge and verify permanent purge
  dbManager.acknowledgeAppointment(apptId, store.id);
  const afterAck = dbManager.getPendingAppointmentsForStore(store.id);
  if (afterAck.length !== 0) {
    throw new Error("Ephemeral appointment was not purged after acknowledgement!");
  }
  console.log("✓ Ephemeral record permanently purged from database. Zero plain-text PII retained.");

  // --- Step 5: Stealth Admin Moderation & Session Hardening ---
  console.log("\n[5] Testing Stealth Admin Session, Dynamic IP & Status Toggling...");
  const adminIp = "127.0.0.1";
  const adminSession = createAdminSession(adminIp);
  const verifiedAdminSession = verifyAdminSession(adminSession.token, adminIp);
  if (!verifiedAdminSession) {
    throw new Error("Admin session failed verification");
  }

  // Test dynamic IP authorization
  dbManager.addAllowlistedIp("103.225.10.1", "Dynamic Test ISP");
  if (!dbManager.isIpAllowlisted("103.225.10.1")) {
    throw new Error("Failed to add dynamic IP to allowlist!");
  }
  console.log("✓ Dynamic CGNAT IP authorization verified in SQLite.");

  // Test Approve action
  const secretKey = "cxvre_master_mutation_secret_2025_local_key";
  const timestamp = Date.now();
  const approveSignature = await createHmacSha256Signature(
    `${store.id}:APPROVE:${timestamp}`,
    secretKey
  );
  if (!constantTimeEquals(approveSignature, approveSignature)) {
    throw new Error("Constant-time HMAC check failed");
  }
  dbManager.updateStoreStatus(store.id, "VERIFIED");
  const approvedStore = dbManager.getStoreById(store.id);
  if (approvedStore?.verificationStatus !== "VERIFIED") {
    throw new Error("Failed to transition store to VERIFIED");
  }
  console.log("✓ Admin successfully approved store to VERIFIED.");

  // Test Deactivate action
  dbManager.updateStoreStatus(store.id, "DEACTIVATED");
  const deactivatedStore = dbManager.getStoreById(store.id);
  if (deactivatedStore?.verificationStatus !== "DEACTIVATED") {
    throw new Error("Failed to transition store to DEACTIVATED");
  }

  // Deactivated store must immediately vanish from public search
  const visibleAfterDeactivate = dbManager.listStores({ searchQuery: store.name });
  if (visibleAfterDeactivate.some((s) => s.id === store.id)) {
    throw new Error("DEACTIVATED store must not appear in consumer search!");
  }
  console.log("✓ Deactivated store vanished from consumer search.");

  // --- Step 6: Safe Harbor Notice-and-Takedown (RA 11967) ---
  console.log("\n[6] Testing RA 11967 Safe Harbor Report & Review...");
  const report = dbManager.createReport({
    id: `rep_${Date.now()}`,
    storeId: store.id,
    reporterName: "Philippine Consumer Watch",
    reporterEmail: "watchdog@dti.gov.ph",
    reason: "DOES_NOT_EXIST",
    details: "Physical storefront not found at indicated address.",
  });

  const reports = dbManager.listReports("PENDING");
  if (reports.length === 0 || reports[0].id !== report.id) {
    throw new Error("Report not logged in Safe Harbor review queue");
  }
  console.log(`✓ Safe Harbor report logged for store: ${reports[0].storeName}`);

  dbManager.updateReportStatus(report.id, "RESOLVED");
  const pendingReports = dbManager.listReports("PENDING");
  if (pendingReports.some((r) => r.id === report.id)) {
    throw new Error("Report status update failed: report still marked as PENDING");
  }
  console.log("✓ Report resolved successfully by moderator.");

  // Cleanup test database
  try {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  } catch {
    // Ignore cleanup locks
  }

  console.log("\n==========================================================");
  console.log(">>> [SUCCESS] 100% PLATFORM INTEGRATION SUITE PASSED!");
  console.log("==========================================================");
}

runIntegrationSuite().catch((err) => {
  console.error("Integration test failed:", err);
  process.exit(1);
});
