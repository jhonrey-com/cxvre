import assert from "node:assert";
import crypto from "node:crypto";
import {
  buildOtpAuthUri,
  generateBackupCodes,
  generateTotpCode,
  generateTotpSecret,
  verifyAndConsumeBackupCode,
  verifyTotpCode,
} from "../../src/lib/crypto/totp";
import { generateQrMatrix } from "../../src/lib/crypto/qrMatrix";
import {
  pureAes256GcmDecrypt,
  pureAes256GcmEncrypt,
  pureHkdfSha256,
  pureHmacSha256,
  purePbkdf2Sha256,
  pureSha256,
} from "../../src/lib/crypto/pureFallback";
import { resolveActiveSectionId } from "../../src/lib/utils/scrollSpy";
import { StoreLifecycleStatusEnum } from "../../src/lib/schemas/store";

function runPhase11UnitTests(): void {
  console.log("==========================================================");
  console.log("PHASE 11 MASTER ENTERPRISE UNIT TESTS");
  console.log("==========================================================");

  // 1. RFC 6238 TOTP Generation, Window Verification & Backup Codes
  console.log("1. Testing RFC 6238 TOTP & single-use backup codes...");
  const secret = generateTotpSecret();
  assert.ok(/^[A-Z2-7]{32}$/.test(secret), "Generated secret should be 32-char Base32");

  const otpUri = buildOtpAuthUri({
    secret,
    accountName: "owner@cxvre.com",
    issuer: "CXVRE Admin",
  });
  assert.ok(otpUri.startsWith("otpauth://totp/"));
  assert.ok(otpUri.includes(`secret=${secret}`));

  const nowMs = Date.now();
  const currentCode = generateTotpCode(secret, nowMs, 0);
  const prevStepCode = generateTotpCode(secret, nowMs, -1);
  assert.ok(/^\d{6}$/.test(currentCode));
  assert.strictEqual(verifyTotpCode(secret, currentCode, 1, nowMs), true);
  assert.strictEqual(verifyTotpCode(secret, prevStepCode, 1, nowMs), true);
  assert.strictEqual(verifyTotpCode(secret, "000000", 0, nowMs + 31_000) && currentCode !== "000000", false);

  const backups = generateBackupCodes(8);
  assert.strictEqual(backups.plainCodes.length, 8);
  assert.strictEqual(backups.hashedCodes.length, 8);

  const firstConsume = verifyAndConsumeBackupCode(backups.plainCodes[0], backups.hashedCodes);
  assert.strictEqual(firstConsume.matched, true);
  assert.strictEqual(firstConsume.remainingHashes.length, 7);

  const replayConsume = verifyAndConsumeBackupCode(
    backups.plainCodes[0],
    firstConsume.remainingHashes
  );
  assert.strictEqual(replayConsume.matched, false, "Backup code must be strictly single-use");
  console.log("✓ RFC 6238 TOTP & single-use backup codes verified.");

  // 2. Pure-TS ISO/IEC 18004 QR Code Matrix Generator
  console.log("2. Testing pure-TS QR matrix generation for short & long otpauth URIs...");
  const qrShort = generateQrMatrix("otpauth://totp/CXVRE:mod?secret=JBSWY3DPEHPK3PXP");
  assert.ok(qrShort.length >= 21);
  assert.strictEqual(qrShort.length, qrShort[0].length);
  // Top-left 7x7 finder outer corners must be dark
  assert.strictEqual(qrShort[0][0], true);
  assert.strictEqual(qrShort[0][6], true);
  assert.strictEqual(qrShort[6][0], true);
  assert.strictEqual(qrShort[qrShort.length - 8][8], true, "Dark module must exist");

  const qrLong = generateQrMatrix(otpUri);
  assert.ok(qrLong.length >= 37, "Version 5+ matrix expected for full otpauth URI");
  assert.strictEqual(qrLong.length, qrLong[0].length);
  console.log("✓ QR Code matrix generator verified.");

  // 3. Pure-TS Crypto Parity with Node Crypto (HTTP LAN IP E2EE Fallback)
  console.log("3. Testing Pure-TS SHA-256, HMAC, PBKDF2, HKDF & AES-256-GCM parity...");
  const msg = new TextEncoder().encode("CXVRE zero-PII HTTP LAN IP reservation payload");
  const digestPure = Buffer.from(pureSha256(msg)).toString("hex");
  const digestNode = crypto.createHash("sha256").update(msg).digest("hex");
  assert.strictEqual(digestPure, digestNode);

  const key = new TextEncoder().encode("cxvre-hmac-key-2026");
  const hmacPure = Buffer.from(pureHmacSha256(key, msg)).toString("hex");
  const hmacNode = crypto.createHmac("sha256", key).update(msg).digest("hex");
  assert.strictEqual(hmacPure, hmacNode);

  const salt = new TextEncoder().encode("saltsalt12345678");
  const pbPure = Buffer.from(purePbkdf2Sha256(key, salt, 100, 32)).toString("hex");
  const pbNode = crypto.pbkdf2Sync(key, salt, 100, 32, "sha256").toString("hex");
  assert.strictEqual(pbPure, pbNode);

  const hkdfPure = Buffer.from(
    pureHkdfSha256(new TextEncoder().encode("ikm"), salt, new TextEncoder().encode("cxvre-chat"), 32)
  ).toString("hex");
  const hkdfNode = Buffer.from(
    crypto.hkdfSync("sha256", "ikm", salt, "cxvre-chat", 32)
  ).toString("hex");
  assert.strictEqual(hkdfPure, hkdfNode);

  const aesKey = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const aad = new TextEncoder().encode("store_123");
  const ctPure = pureAes256GcmEncrypt(aesKey, iv, msg, aad);
  const ptPure = pureAes256GcmDecrypt(aesKey, iv, ctPure, aad);
  assert.strictEqual(Buffer.from(ptPure).toString("utf-8"), Buffer.from(msg).toString("utf-8"));

  // Tamper check on GCM auth tag
  const tampered = new Uint8Array(ctPure);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(() => pureAes256GcmDecrypt(aesKey, iv, tampered, aad));
  console.log("✓ Pure-TS E2EE fallback cryptographic primitives verified.");

  // 4. Legal Sticky Top-Synced Scroll-Spy Resolution
  console.log("4. Testing deterministic top-synced scroll-spy resolver...");
  const sections = [
    { id: "scope", top: 150 },
    { id: "collection", top: 520 },
    { id: "takedowns", top: 960 },
  ];
  assert.strictEqual(resolveActiveSectionId(sections, 0, 800, 2400), "scope");
  assert.strictEqual(
    resolveActiveSectionId(
      [
        { id: "scope", top: -240 },
        { id: "collection", top: 96 },
        { id: "takedowns", top: 580 },
      ],
      300,
      800,
      2400
    ),
    "collection"
  );
  assert.strictEqual(resolveActiveSectionId(sections, 1650, 800, 2400), "takedowns");
  console.log("✓ Scroll-spy resolver verified.");

  // 5. Lifecycle Status Enum completeness
  assert.deepStrictEqual(StoreLifecycleStatusEnum.options, [
    "ACTIVE",
    "PAUSED",
    "FOR_SALE",
    "PERMANENTLY_CLOSED",
  ]);

  console.log("✓ Phase 11 unit assertions passed.");
}

runPhase11UnitTests();

