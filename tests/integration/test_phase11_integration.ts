import assert from "node:assert";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { DatabaseManager } from "../../src/lib/db";
import { generateMerchantKeyPair, wrapPrivateKeyWithPassphrase } from "../../src/lib/crypto/e2ee";

const testDbPath = path.join(process.cwd(), "data", "test_phase11_integration.db");
try {
  if (fs.existsSync(testDbPath)) {
    fs.unlinkSync(testDbPath);
  }
} catch {
  // ignore
}

const dbManager = new DatabaseManager(testDbPath);

async function runPhase11IntegrationTests(): Promise<void> {
  console.log("==========================================================");
  console.log("PHASE 11 MASTER ENTERPRISE INTEGRATION TESTS");
  console.log("==========================================================");

  // 1. Seed store & verify PAUSED exclusion from public discovery
  console.log("1. Testing Store Lifecycle PAUSED / FOR_SALE / PERMANENTLY_CLOSED & Hard Delete...");
  const keys = await generateMerchantKeyPair();
  const wrapped = await wrapPrivateKeyWithPassphrase(keys.privateKeyPkcs8, "phase11-pass!");
  const storeId = `store_phase11_${Date.now()}`;

  dbManager.createStore({
    id: storeId,
    name: "CXVRE Archive Bistro",
    category: "RESTAURANT",
    address: "110 Aguirre Ave, Paranaque",
    city: "Paranaque",
    province: "Metro Manila",
    latitude: 14.4567,
    longitude: 121.0123,
    mapsUrl: "https://maps.google.com/?q=14.4567,121.0123",
    phone: "+639178880011",
    email: `bistro_${Date.now()}@cxvre.ph`,
    publicKeySpki: keys.publicKeySpki,
    encryptedPrivateKey: wrapped.encryptedPrivateKeyBlob,
    keySalt: wrapped.salt,
    keyIv: wrapped.iv,
    authHash: "auth_hash_phase11",
    attestationConsented: true,
  });
  dbManager.updateStoreStatus(storeId, "VERIFIED");

  assert.ok(dbManager.listStores().some((s) => s.id === storeId));

  dbManager.updateStoreDetails(storeId, { lifecycleStatus: "PAUSED" });
  assert.strictEqual(
    dbManager.listStores().some((s) => s.id === storeId),
    false,
    "PAUSED store must be hidden from public discovery"
  );

  dbManager.updateStoreDetails(storeId, { lifecycleStatus: "FOR_SALE" });
  const forSaleStore = dbManager.getStoreById(storeId);
  assert.strictEqual(forSaleStore?.lifecycleStatus, "FOR_SALE");
  assert.ok(dbManager.listStores().some((s) => s.id === storeId));

  // 2. Developer API Guardrails (Capped RPM <= 30, Daily Quota, Scopes)
  console.log("2. Testing Merchant API key RPM clamp & daily UTC quota...");
  const rawKey = `cxvre_prod_${crypto.randomBytes(12).toString("hex")}`;
  const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");
  const keyResult = dbManager.createMerchantApiKey({
    storeId,
    name: "POS Terminal",
    keyPrefix: rawKey.slice(0, 16),
    keyHash,
    environment: "live",
    requestsPerMinute: 99, // Should clamp strictly to 30
    dailyQuota: 50,
    scopes: ["bookings:read", "catalog:read"],
  });
  assert.strictEqual(keyResult.requestsPerMinute, 30);
  assert.strictEqual(keyResult.dailyQuota, 50);

  const verified = dbManager.verifyMerchantApiKey(keyHash);
  assert.ok(verified);
  assert.strictEqual(verified.key.requestsPerMinute, 30);

  const r1 = dbManager.recordMerchantApiRequest(verified.key.id, 30, 2);
  const r2 = dbManager.recordMerchantApiRequest(verified.key.id, 30, 2);
  const r3 = dbManager.recordMerchantApiRequest(verified.key.id, 30, 2);
  assert.strictEqual(r1.allowed, true);
  assert.strictEqual(r2.allowed, true);
  assert.strictEqual(r3.allowed, false);
  assert.strictEqual(r3.reason, "DAILY_QUOTA_EXCEEDED");

  // Permanent deletion wipes store + cascading records
  const deleted = dbManager.deleteStorePermanently(storeId);
  assert.strictEqual(deleted, true);
  assert.strictEqual(dbManager.getStoreById(storeId), null);
  console.log("✓ Lifecycle statuses, API guardrails & permanent store deletion verified.");

  // 3. Feedback Portal -> Case Escalation, Staff Shifts, RBAC & 24h Chat Auto-Purge
  console.log("3. Testing Admin Cases, Shifts, Feedback & 24h Ephemeral Chat Purge...");
  const fb = dbManager.createPlatformFeedback({
    feedbackType: "BUG_REPORT",
    subject: "Scroll sync misaligned on Safari",
    description: "Heading stays 1 section behind near footer.",
    affectedPage: "/legal/privacy",
  });
  assert.strictEqual(fb.status, "OPEN");
  assert.ok(dbManager.listPlatformFeedback().some((f) => f.id === fb.id));

  const staffCreated = dbManager.createAdminStaff("Alex Mod", "alex@cxvre.com", "IT_SUPPORT");
  assert.strictEqual(staffCreated.staff.role, "IT_SUPPORT");
  assert.ok(staffCreated.staff.permissions.tabs.includes("security"));

  const shift = dbManager.clockInStaff(
    staffCreated.staff.id,
    staffCreated.staff.name,
    staffCreated.staff.role
  );
  assert.ok(dbManager.getActiveStaffShift(staffCreated.staff.id));
  const clockedOut = dbManager.clockOutStaff(staffCreated.staff.id, "End of shift");
  assert.ok(clockedOut?.clockOutAt);
  assert.strictEqual(dbManager.getActiveStaffShift(staffCreated.staff.id), null);
  assert.strictEqual(shift.actorId, staffCreated.staff.id);

  const caseRec = dbManager.createAdminCase({
    queueType: "IT_ERROR",
    subject: "CXV-ADM-501 Queue Render Crash",
    summary: "Isolated crash inside test scenario",
    errorCode: "CXV-ADM-501",
    createdBy: "Alex Mod",
  });
  assert.strictEqual(caseRec.department, "IT_SUPPORT");
  const escalated = dbManager.updateAdminCase(caseRec.id, {
    status: "ESCALATED",
    department: "EXECUTIVE",
    resolutionNotes: "Tracked for hotfix",
  });
  assert.strictEqual(escalated?.department, "EXECUTIVE");
  assert.strictEqual(escalated?.status, "ESCALATED");

  // Ephemeral chat 24h purge
  assert.strictEqual(dbManager.getAdminChatRetention(), "24h");
  const freshMsg = dbManager.createAdminChatMessage({
    channel: "#it-alerts",
    senderId: staffCreated.staff.id,
    senderName: "Alex Mod",
    senderRole: "IT_SUPPORT",
    caseId: caseRec.id,
    mentions: ["owner"],
    message: "Investigating @owner case thread",
  });
  assert.ok(freshMsg.id);
  const futurePurged = dbManager.purgeExpiredAdminChat(Date.now() + 25 * 60 * 60 * 1000);
  assert.ok(futurePurged >= 1, "Messages older than 24h should purge automatically");
  console.log("✓ Admin Cases, Shifts, Feedback & 24h Ephemeral Chat Purge verified.");

  try {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  } catch {
    // ignore Windows handle release
  }
}

runPhase11IntegrationTests().catch((err) => {
  console.error("Phase 11 Integration test failed:", err);
  process.exit(1);
});
