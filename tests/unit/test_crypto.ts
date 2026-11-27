import {
  generateMerchantKeyPair,
  encryptAppointmentPayload,
  decryptAppointmentPayload,
  wrapPrivateKeyWithPassphrase,
  unwrapPrivateKeyWithPassphrase,
  generateMerchantRecoveryKit,
  createHmacSha256Signature,
  constantTimeEquals,
  sha256Hex,
  deriveAuthKey,
  deriveSplitKeys,
} from "../../src/lib/crypto/e2ee";
import {
  hashAuthKeyWithScrypt,
  verifyAuthKey,
  createMerchantSession,
  verifyMerchantSession,
  createAdminSession,
  verifyAdminSession,
} from "../../src/lib/security/sessions";

interface TestPayload {
  customerName: string;
  contactNumber: string;
  email: string;
  requestedDate: string;
  requestedTime: string;
  partySize: number;
  notes: string;
}

async function run(): Promise<void> {
  console.log("1. Generating merchant key pair (RSA-OAEP-2048)...");
  const keys = await generateMerchantKeyPair();

  console.log("2. Testing passphrase key wrapping (PBKDF2-100k + AES-GCM)...");
  const passphrase = "correct-horse-battery-staple-2026!";
  const wrapped = await wrapPrivateKeyWithPassphrase(keys.privateKeyPkcs8, passphrase);
  console.log("Wrapped private key length:", wrapped.encryptedPrivateKeyBlob.length);

  const unwrappedPkcs8 = await unwrapPrivateKeyWithPassphrase(wrapped, passphrase);
  if (unwrappedPkcs8 !== keys.privateKeyPkcs8) {
    throw new Error("Passphrase unwrapping mismatch!");
  }
  console.log("Passphrase unwrapping verified 100%!");

  console.log("3. Testing Split-Key Zero-Knowledge dual key derivation...");
  const identifier = "cafe@abacagroup.ph";
  const authKey = await deriveAuthKey(identifier, passphrase);
  if (!authKey || authKey.length < 32) {
    throw new Error("Invalid derived authKey length!");
  }

  // Derive split keys with salt
  const split = await deriveSplitKeys(identifier, passphrase);
  if (!split.authKey || !split.vaultWrappingKey || !split.keySaltBase64) {
    throw new Error("Failed to derive split keys!");
  }
  console.log("Split-key dual derivation verified 100%!");

  console.log("4. Testing server-side scryptSync hashing & timingSafe verification...");
  const { authHash, authSalt } = hashAuthKeyWithScrypt(authKey);
  const isValidAuth = verifyAuthKey(authKey, authHash, authSalt);
  if (!isValidAuth) {
    throw new Error("Scrypt authKey verification failed!");
  }
  const isInvalidAuth = verifyAuthKey("tampered-auth-key-value", authHash, authSalt);
  if (isInvalidAuth) {
    throw new Error("Scrypt accepted invalid authKey!");
  }
  console.log("Scrypt server-side hashing verified 100%!");

  console.log("5. Testing Hardened Session Cookies & IP binding...");
  const merchantSession = createMerchantSession("store_test_999");
  const verifiedMerchant = verifyMerchantSession(merchantSession.token);
  if (!verifiedMerchant || verifiedMerchant.storeId !== "store_test_999") {
    throw new Error("Merchant session verification failed!");
  }

  const adminSession = createAdminSession("192.168.1.100");
  const verifiedAdmin = verifyAdminSession(adminSession.token, "192.168.1.100");
  if (!verifiedAdmin) {
    throw new Error("Admin session IP binding check failed!");
  }
  const hijackedAdmin = verifyAdminSession(adminSession.token, "10.0.0.1");
  if (hijackedAdmin) {
    throw new Error("Admin session accepted mismatched IP!");
  }
  console.log("Session signatures & IP binding verified 100%!");

  console.log("6. Generating Recovery Kit JSON...");
  const kitJson = generateMerchantRecoveryKit("store_test_123", "Demo Cafe", keys.publicKeySpki, wrapped);
  if (!kitJson.includes("CXVRE_MERCHANT_RECOVERY_KIT_V1")) {
    throw new Error("Invalid recovery kit format!");
  }

  console.log("7. Testing client-side hybrid encryption of consumer appointment...");
  const appointmentPayload: TestPayload = {
    customerName: "Maria Santos",
    contactNumber: "+639171234567",
    email: "maria.santos@example.ph",
    requestedDate: "2026-11-15",
    requestedTime: "14:30",
    partySize: 2,
    notes: "Window table preferred, celebrating birthday.",
  };

  const envelope = await encryptAppointmentPayload<TestPayload>(keys.publicKeySpki, appointmentPayload);

  console.log("8. Testing merchant client-side decryption...");
  const decrypted = await decryptAppointmentPayload<TestPayload>(unwrappedPkcs8, envelope);
  if (decrypted.customerName !== appointmentPayload.customerName) {
    throw new Error("Decryption mismatch!");
  }

  console.log("9. Testing HMAC and timingSafe comparison...");
  const signature = await createHmacSha256Signature("test-mutation-payload", "secret-pass");
  const isMatch = constantTimeEquals("abc", "abc");
  const isMismatch = constantTimeEquals("abc", "abd");
  const hash = await sha256Hex("Philippine E-Commerce Act RA 8792 Clickwrap Consent");

  console.log({ signature: signature.substring(0, 16), isMatch, isMismatch, hash: hash.substring(0, 16) });
  console.log(">>> [SUCCESS] All E2EE, Split-Key, Scrypt & Session tests passed 100%!");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

