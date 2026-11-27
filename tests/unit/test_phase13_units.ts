import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { generateQrMatrix } from "../../src/lib/crypto/qrMatrix";
import { DatabaseManager } from "../../src/lib/db";
import {
  createHumanFallbackChallenge,
  createPoWChallenge,
  verifyAntiBotSubmission,
} from "../../src/lib/security/antiBot";

function runPhase13UnitTests(): void {
  console.log("==========================================================");
  console.log("PHASE 13 UNIT TESTS");
  console.log("==========================================================");

  // 1. Level-H QR Matrix Generation for short book.cxvre.com URLs
  console.log("1. Testing Level-H QR Matrix generation...");
  const matrix = generateQrMatrix("https://book.cxvre.com/kap9a2", "H");
  assert.ok(matrix.length >= 29);
  assert.strictEqual(matrix.length, matrix[0].length);

  // 2. Store bookingCode generation & getStoreByBookingCode lookup
  console.log("2. Testing store booking_code generation & lookup...");
  const testDbPath = path.join(process.cwd(), "data", "test_phase13_units.db");
  try {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  } catch {
    // ignore
  }
  const db = new DatabaseManager(testDbPath);
  const store = db.createStore({
    id: "store_p13_test_01",
    name: "Kapehan Test",
    category: "CAFE",
    address: "123 Cebu",
    latitude: 10.3,
    longitude: 123.9,
    mapsUrl: "https://maps.google.com/?q=10.3,123.9",
    phone: "+639171234567",
    email: "p13@example.com",
    publicKeySpki: "spki_test",
    encryptedPrivateKey: "enc_pk",
    keySalt: "salt",
    keyIv: "iv",
    authHash: "hash",
    attestationConsented: true,
  });

  assert.ok(store.bookingCode && store.bookingCode.length >= 6);
  const lookedUp = db.getStoreByBookingCode(store.bookingCode);
  assert.ok(lookedUp);
  assert.strictEqual(lookedUp.id, store.id);
  const lookedUpUpper = db.getStoreByBookingCode(store.bookingCode.toUpperCase());
  assert.ok(lookedUpUpper);
  assert.strictEqual(lookedUpUpper.id, store.id);

  // 3. Anti-bot PoW challenge, single-use nonce, honeypot & dwell time
  console.log("3. Testing Anti-Bot PoW, honeypot, dwell time & fallback...");
  const challenge = createPoWChallenge("booking", 2); // fast 2-zero prefix for unit test
  let counter = 0;
  while (true) {
    const h = crypto
      .createHash("sha256")
      .update(`${challenge.nonce}:${counter}`)
      .digest("hex");
    if (h.startsWith("00")) break;
    counter++;
  }
  const solvedHeader = `${challenge.token}:${counter}`;

  // Honeypot filled -> 400
  const hpReq = new NextRequest("https://cxvre.com/api/appointments/send", { method: "POST" });
  const hpResult = verifyAntiBotSubmission({
    req: hpReq,
    scope: "booking",
    honeypotValue: "http://spam.example.com",
    powHeaderOrValue: solvedHeader,
    skipDwellCheck: true,
  });
  assert.strictEqual(hpResult.ok, false);
  if (!hpResult.ok) assert.strictEqual(hpResult.response.status, 400);

  // Too-fast submission without skipDwellCheck -> 429
  const fastReq = new NextRequest("https://cxvre.com/api/appointments/send", { method: "POST" });
  const fastResult = verifyAntiBotSubmission({
    req: fastReq,
    scope: "booking",
    powHeaderOrValue: solvedHeader,
    skipDwellCheck: false,
  });
  assert.strictEqual(fastResult.ok, false);
  if (!fastResult.ok) assert.strictEqual(fastResult.response.status, 429);

  // Valid PoW passes once
  const okReq = new NextRequest("https://cxvre.com/api/appointments/send", { method: "POST" });
  const okResult = verifyAntiBotSubmission({
    req: okReq,
    scope: "booking",
    powHeaderOrValue: solvedHeader,
    skipDwellCheck: true,
  });
  assert.strictEqual(okResult.ok, true);

  // Replay of same nonce fails
  const replayResult = verifyAntiBotSubmission({
    req: okReq,
    scope: "booking",
    powHeaderOrValue: solvedHeader,
    skipDwellCheck: true,
  });
  assert.strictEqual(replayResult.ok, false);

  // Fallback challenge generation produces clean prompt & token
  const fb = createHumanFallbackChallenge();
  assert.ok(fb.prompt.includes("Quick check:"));
  assert.ok(fb.token.includes("."));

  try {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  } catch {
    // ignore
  }

  console.log("ALL PHASE 13 UNIT TESTS PASSED!");
}

runPhase13UnitTests();
