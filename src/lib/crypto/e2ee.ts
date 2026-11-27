/**
 * CXVRE Cryptographic Engine (Web Crypto API Standard + Non-HTTPS Pure-JS Fallback)
 * Implements End-to-End Hybrid Envelope Encryption (RSA-OAEP + AES-256-GCM)
 * and Passphrase-Based Key Wrapping (PBKDF2-SHA256 + AES-256-GCM).
 * Zero plain-text customer PII ever touches server memory or disk.
 */
import {
  hasSubtleCrypto,
  pureAes256GcmDecrypt,
  pureAes256GcmEncrypt,
  pureHkdfSha256,
  pureHmacSha256,
  purePbkdf2Sha256,
  pureRsaOaepSha256Decrypt,
  pureRsaOaepSha256Encrypt,
  pureSha256,
  safeRandomBytes,
} from "./pureFallback";

export type ChatCryptoKey = CryptoKey | Uint8Array;

export interface ExportedKeyPair {
  publicKeySpki: string;
  privateKeyPkcs8: string;
}

export interface EncryptedEnvelope {
  encryptedData: string; // Base64 AES-256-GCM ciphertext
  encryptedKey: string;  // Base64 RSA-OAEP encrypted AES key
  iv: string;            // Base64 12-byte initialization vector
}

export interface WrappedPrivateKeyEnvelope {
  encryptedPrivateKeyBlob: string; // Base64 AES-256-GCM encrypted private key PKCS8
  salt: string;                    // Base64 16-byte PBKDF2 salt
  iv: string;                      // Base64 12-byte AES-GCM IV
  iterations: number;              // PBKDF2 iteration count (100,000)
}

export interface MerchantRecoveryKit {
  format: "CXVRE_MERCHANT_RECOVERY_KIT_V1";
  storeId: string;
  storeName: string;
  publicKeySpki: string;
  wrappedPrivateKey: WrappedPrivateKeyEnvelope;
  createdAt: number;
  notice: string;
}

/**
 * Universal Base64 Helpers compatible across Node.js, Web Browsers, and Edge Runtimes
 */
export function arrayBufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (typeof globalThis.btoa === "function") {
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return globalThis.btoa(binary);
  }
  return Buffer.from(bytes).toString("base64");
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  if (typeof globalThis.atob === "function") {
    const binary = globalThis.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }
  const buf = Buffer.from(base64, "base64");
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

/**
 * Generate asymmetric RSA-OAEP Keypair for Merchant
 * Browser executes this upon merchant self-serve onboarding.
 */
export async function generateMerchantKeyPair(): Promise<ExportedKeyPair> {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([0x01, 0x00, 0x01]), // 65537
      hash: "SHA-256",
    },
    true,
    ["encrypt", "decrypt"]
  );

  const spkiBuffer = await crypto.subtle.exportKey("spki", keyPair.publicKey);
  const pkcs8Buffer = await crypto.subtle.exportKey("pkcs8", keyPair.privateKey);

  return {
    publicKeySpki: arrayBufferToBase64(spkiBuffer),
    privateKeyPkcs8: arrayBufferToBase64(pkcs8Buffer),
  };
}

/**
 * Import SPKI Base64 formatted Public Key
 */
export async function importPublicKey(spkiBase64: string): Promise<CryptoKey> {
  const keyBuffer = base64ToArrayBuffer(spkiBase64);
  return crypto.subtle.importKey(
    "spki",
    keyBuffer,
    {
      name: "RSA-OAEP",
      hash: "SHA-256",
    },
    true,
    ["encrypt"]
  );
}

/**
 * Import PKCS8 Base64 formatted Private Key
 */
export async function importPrivateKey(pkcs8Base64: string): Promise<CryptoKey> {
  const keyBuffer = base64ToArrayBuffer(pkcs8Base64);
  return crypto.subtle.importKey(
    "pkcs8",
    keyBuffer,
    {
      name: "RSA-OAEP",
      hash: "SHA-256",
    },
    true,
    ["decrypt"]
  );
}

/**
 * Encrypt client-side appointment payload using Merchant Public Key (Hybrid Envelope)
 * Customer browser executes this before transmitting to server.
 */
export async function encryptAppointmentPayload<T>(
  storePublicKeySpki: string,
  payload: T
): Promise<EncryptedEnvelope> {
  const encoder = new TextEncoder();
  const rawPayload = encoder.encode(JSON.stringify(payload));

  if (!hasSubtleCrypto()) {
    const rawAesKey = safeRandomBytes(32);
    const iv = safeRandomBytes(12);
    const encryptedDataBytes = pureAes256GcmEncrypt(rawAesKey, iv, rawPayload);
    const spkiDer = new Uint8Array(base64ToArrayBuffer(storePublicKeySpki));
    const encryptedKeyBytes = pureRsaOaepSha256Encrypt(spkiDer, rawAesKey);
    return {
      encryptedData: arrayBufferToBase64(encryptedDataBytes),
      encryptedKey: arrayBufferToBase64(encryptedKeyBytes),
      iv: arrayBufferToBase64(iv),
    };
  }

  // 1. Import Store Public Key
  const rsaPublicKey = await importPublicKey(storePublicKeySpki);

  // 2. Generate ephemeral AES-256-GCM symmetric session key
  const aesKey = await crypto.subtle.generateKey(
    {
      name: "AES-GCM",
      length: 256,
    },
    true,
    ["encrypt"]
  );

  // 3. Generate 12-byte IV for GCM
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // 4. Encrypt JSON serialized payload with AES-256-GCM
  const encryptedDataBuffer = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
    },
    aesKey,
    rawPayload
  );

  // 5. Export raw AES key bytes and encrypt with Merchant RSA-OAEP Public Key
  const rawAesKey = await crypto.subtle.exportKey("raw", aesKey);
  const encryptedKeyBuffer = await crypto.subtle.encrypt(
    {
      name: "RSA-OAEP",
    },
    rsaPublicKey,
    rawAesKey
  );

  return {
    encryptedData: arrayBufferToBase64(encryptedDataBuffer),
    encryptedKey: arrayBufferToBase64(encryptedKeyBuffer),
    iv: arrayBufferToBase64(iv),
  };
}

/**
 * Decrypt appointment payload client-side in Merchant Dashboard
 * Merchant browser executes this using locally held private key.
 */
export async function decryptAppointmentPayload<T>(
  privateKeyPkcs8: string,
  envelope: EncryptedEnvelope
): Promise<T> {
  const decoder = new TextDecoder();

  if (!hasSubtleCrypto()) {
    const pkcs8Der = new Uint8Array(base64ToArrayBuffer(privateKeyPkcs8));
    const encryptedKeyBytes = new Uint8Array(base64ToArrayBuffer(envelope.encryptedKey));
    const rawAesKey = pureRsaOaepSha256Decrypt(pkcs8Der, encryptedKeyBytes);
    const ivBytes = new Uint8Array(base64ToArrayBuffer(envelope.iv));
    const encryptedDataBytes = new Uint8Array(base64ToArrayBuffer(envelope.encryptedData));
    const decryptedBytes = pureAes256GcmDecrypt(rawAesKey, ivBytes, encryptedDataBytes);
    return JSON.parse(decoder.decode(decryptedBytes)) as T;
  }

  // 1. Import Merchant Private Key
  const rsaPrivateKey = await importPrivateKey(privateKeyPkcs8);

  // 2. Decrypt AES session key with RSA-OAEP
  const encryptedKeyBuffer = base64ToArrayBuffer(envelope.encryptedKey);
  const rawAesKey = await crypto.subtle.decrypt(
    {
      name: "RSA-OAEP",
    },
    rsaPrivateKey,
    encryptedKeyBuffer
  );

  // 3. Import decrypted AES key
  const aesKey = await crypto.subtle.importKey(
    "raw",
    rawAesKey,
    {
      name: "AES-GCM",
      length: 256,
    },
    false,
    ["decrypt"]
  );

  // 4. Decrypt payload with AES-GCM
  const encryptedDataBuffer = base64ToArrayBuffer(envelope.encryptedData);
  const ivBuffer = base64ToArrayBuffer(envelope.iv);

  const decryptedBuffer = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: new Uint8Array(ivBuffer),
    },
    aesKey,
    encryptedDataBuffer
  );

  const jsonString = decoder.decode(decryptedBuffer);
  return JSON.parse(jsonString) as T;
}

/**
 * Normalize an identifier (email or phone) for deterministic client-side key derivation
 */
export function normalizeLoginIdentifier(identifier: string): string {
  const trimmed = identifier.trim().toLowerCase();
  // Strip spaces, dashes, parentheses if phone number
  return trimmed.replace(/[\s\-()]/g, "");
}

/**
 * Split-Key Zero-Knowledge Derivation: Client-Side Auth Key
 * Derives the authKey sent to the server for login/registration using domain separation
 * Salt = "cxvre-auth-v1:" + normalizedIdentifier
 * Raw passphrase NEVER reaches the server.
 */
export async function deriveAuthKey(
  identifier: string,
  passphrase: string,
  iterations: number = 100000
): Promise<string> {
  const encoder = new TextEncoder();
  // Domain-separated client-side auth key derivation.
  // Independent of identifier format so merchants can log in with either phone or email seamlessly.
  const salt = encoder.encode("cxvre-auth-v1:client-key");
  const passBytes = encoder.encode(passphrase);

  if (!hasSubtleCrypto()) {
    const derivedBytes = purePbkdf2Sha256(passBytes, salt, iterations, 32);
    return arrayBufferToBase64(derivedBytes);
  }

  const baseKey = await crypto.subtle.importKey(
    "raw",
    passBytes,
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    256 // 32 bytes
  );

  return arrayBufferToBase64(derivedBits);
}

/**
 * Split-Key Zero-Knowledge Derivation: Client-Side Vault Wrapping Key
 * Derives the AES-256-GCM key that stays 100% in browser memory to unwrap private keys.
 */
export async function deriveVaultWrappingKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number = 100000
): Promise<ChatCryptoKey> {
  const encoder = new TextEncoder();
  const passBytes = encoder.encode(passphrase);

  if (!hasSubtleCrypto()) {
    return purePbkdf2Sha256(passBytes, salt, iterations, 32);
  }

  const baseKey = await crypto.subtle.importKey(
    "raw",
    passBytes,
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as unknown as BufferSource,
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/**
 * Split-Key Dual Derivation Helper
 * Derives both authKey (for server) and vaultWrappingKey (stays in browser memory) in one step.
 */
export async function deriveSplitKeys(
  identifier: string,
  passphrase: string,
  existingKeySaltBase64?: string
): Promise<{
  authKey: string;
  vaultWrappingKey: ChatCryptoKey;
  keySaltBase64: string;
}> {
  const authKey = await deriveAuthKey(identifier, passphrase);
  const saltBytes = existingKeySaltBase64
    ? new Uint8Array(base64ToArrayBuffer(existingKeySaltBase64))
    : safeRandomBytes(16);

  const vaultWrappingKey = await deriveVaultWrappingKey(passphrase, saltBytes);
  return {
    authKey,
    vaultWrappingKey,
    keySaltBase64: arrayBufferToBase64(saltBytes),
  };
}

/**
 * Wrap Merchant Private Key with Passphrase using PBKDF2 + AES-256-GCM
 * Allows merchant private key portability across multiple devices without server holding plaintext.
 */
export async function wrapPrivateKeyWithPassphrase(
  privateKeyPkcs8: string,
  passphrase: string,
  iterations: number = 100000
): Promise<WrappedPrivateKeyEnvelope> {
  const encoder = new TextEncoder();
  const salt = safeRandomBytes(16);
  const iv = safeRandomBytes(12);
  const passBytes = encoder.encode(passphrase);
  const plainBytes = encoder.encode(privateKeyPkcs8);

  if (!hasSubtleCrypto()) {
    const wrappingKey = purePbkdf2Sha256(passBytes, salt, iterations, 32);
    const encryptedBytes = pureAes256GcmEncrypt(wrappingKey, iv, plainBytes);
    return {
      encryptedPrivateKeyBlob: arrayBufferToBase64(encryptedBytes),
      salt: arrayBufferToBase64(salt),
      iv: arrayBufferToBase64(iv),
      iterations,
    };
  }

  // 1. Import raw passphrase as PBKDF2 base key
  const passphraseKey = await crypto.subtle.importKey(
    "raw",
    passBytes,
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  // 2. Derive AES-256-GCM wrapping key
  const wrappingKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as unknown as BufferSource,
      iterations,
      hash: "SHA-256",
    },
    passphraseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );

  // 3. Encrypt PKCS8 private key string
  const encryptedBlobBuffer = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: iv as unknown as BufferSource,
    },
    wrappingKey,
    plainBytes
  );

  return {
    encryptedPrivateKeyBlob: arrayBufferToBase64(encryptedBlobBuffer),
    salt: arrayBufferToBase64(salt),
    iv: arrayBufferToBase64(iv),
    iterations,
  };
}

/**
 * Unwrap Merchant Private Key in Memory using Passphrase
 */
export async function unwrapPrivateKeyWithPassphrase(
  wrapped: {
    encryptedPrivateKeyBlob: string;
    salt: string;
    iv: string;
    iterations?: number;
  },
  passphrase: string
): Promise<string> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const salt = new Uint8Array(base64ToArrayBuffer(wrapped.salt));
  const iv = new Uint8Array(base64ToArrayBuffer(wrapped.iv));
  const iterations = wrapped.iterations || 100000;
  const passBytes = encoder.encode(passphrase);

  if (!hasSubtleCrypto()) {
    const unwrappingKey = purePbkdf2Sha256(passBytes, salt, iterations, 32);
    const encryptedBytes = new Uint8Array(base64ToArrayBuffer(wrapped.encryptedPrivateKeyBlob));
    const decryptedBytes = pureAes256GcmDecrypt(unwrappingKey, iv, encryptedBytes);
    return decoder.decode(decryptedBytes);
  }

  // 1. Import raw passphrase as PBKDF2 base key
  const passphraseKey = await crypto.subtle.importKey(
    "raw",
    passBytes,
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  // 2. Derive AES-256-GCM unwrapping key
  const unwrappingKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    passphraseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );

  // 3. Decrypt ciphertext back to PKCS8 string
  const encryptedBlobBuffer = base64ToArrayBuffer(wrapped.encryptedPrivateKeyBlob);
  const decryptedBuffer = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv,
    },
    unwrappingKey,
    encryptedBlobBuffer
  );

  return decoder.decode(decryptedBuffer);
}

/**
 * Generate 1-Click Offline Recovery Kit (.json) for Merchant
 */
export function generateMerchantRecoveryKit(
  storeId: string,
  storeName: string,
  publicKeySpki: string,
  wrappedPrivateKey: WrappedPrivateKeyEnvelope
): string {
  const kit: MerchantRecoveryKit = {
    format: "CXVRE_MERCHANT_RECOVERY_KIT_V1",
    storeId,
    storeName,
    publicKeySpki,
    wrappedPrivateKey,
    createdAt: Date.now(),
    notice:
      "Keep this file safe. It contains your encrypted store keys. You will need your secret passphrase to unwrap these keys on new devices. CXVRE servers do not store your plaintext private key or passphrase.",
  };
  return JSON.stringify(kit, null, 2);
}

/**
 * Generate SHA-256 Hash of string (Hex)
 */
export async function sha256Hex(content: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(content);
  const hashBytes = hasSubtleCrypto()
    ? new Uint8Array(await crypto.subtle.digest("SHA-256", data))
    : pureSha256(data);
  return Array.from(hashBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Compute HMAC-SHA256 signature for admin mutations
 */
export async function createHmacSha256Signature(
  message: string,
  secretKey: string
): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secretKey);
  const msgData = encoder.encode(message);

  let signatureBytes: Uint8Array;
  if (!hasSubtleCrypto()) {
    signatureBytes = pureHmacSha256(keyData, msgData);
  } else {
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyData,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const signatureBuffer = await crypto.subtle.sign("HMAC", cryptoKey, msgData);
    signatureBytes = new Uint8Array(signatureBuffer);
  }

  return Array.from(signatureBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Constant-time comparison to prevent timing attacks
 */
export function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

export interface ReserveeEnvelope {
  encryptedData: string;
  iv: string;
  salt: string;
}

/**
 * Dual-Party Reservee Encryption Helper
 * Uses PBKDF2 (100k rounds SHA-256) on normalized reservation code + AES-256-GCM
 * Allows the customer to decrypt their own booking details client-side using their reservation code
 */
export async function encryptPayloadForReservee(
  reservationCode: string,
  payload: Record<string, unknown>
): Promise<ReserveeEnvelope> {
  const normalized = reservationCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const salt = safeRandomBytes(16);
  const iv = safeRandomBytes(12);
  const encoder = new TextEncoder();
  const passBytes = encoder.encode(normalized);
  const dataBytes = encoder.encode(JSON.stringify(payload));

  if (!hasSubtleCrypto()) {
    const aesKeyBytes = purePbkdf2Sha256(passBytes, salt, 100000, 32);
    const encryptedBytes = pureAes256GcmEncrypt(aesKeyBytes, iv, dataBytes);
    return {
      encryptedData: arrayBufferToBase64(encryptedBytes),
      iv: arrayBufferToBase64(iv),
      salt: arrayBufferToBase64(salt),
    };
  }

  const baseKey = await crypto.subtle.importKey(
    "raw",
    passBytes,
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as unknown as BufferSource,
      iterations: 100000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );

  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as unknown as BufferSource },
    aesKey,
    dataBytes
  );

  return {
    encryptedData: arrayBufferToBase64(encryptedBuffer),
    iv: arrayBufferToBase64(iv),
    salt: arrayBufferToBase64(salt),
  };
}

export async function decryptPayloadForReservee<T = unknown>(
  reservationCode: string,
  envelope: ReserveeEnvelope
): Promise<T> {
  const normalized = reservationCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const saltBuffer = base64ToArrayBuffer(envelope.salt);
  const ivBuffer = base64ToArrayBuffer(envelope.iv);
  const dataBuffer = base64ToArrayBuffer(envelope.encryptedData);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const passBytes = encoder.encode(normalized);

  if (!hasSubtleCrypto()) {
    const aesKeyBytes = purePbkdf2Sha256(passBytes, new Uint8Array(saltBuffer), 100000, 32);
    const decryptedBytes = pureAes256GcmDecrypt(
      aesKeyBytes,
      new Uint8Array(ivBuffer),
      new Uint8Array(dataBuffer)
    );
    return JSON.parse(decoder.decode(decryptedBytes)) as T;
  }

  const baseKey = await crypto.subtle.importKey(
    "raw",
    passBytes,
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: new Uint8Array(saltBuffer),
      iterations: 100000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(ivBuffer) },
    aesKey,
    dataBuffer
  );

  return JSON.parse(decoder.decode(decryptedBuffer)) as T;
}

/**
 * Derive a dedicated AES-256-GCM chat encryption key via HKDF-SHA256
 * from the 16-character alphanumeric Reservation Code.
 * Both Reservee and Merchant hold the reservation code, so neither CXVRE
 * nor intermediate relays can decrypt chat messages.
 */
export async function deriveReservationChatKey(reservationCode: string): Promise<ChatCryptoKey> {
  const normalized = reservationCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const encoder = new TextEncoder();
  const ikmBytes = encoder.encode(normalized);
  const saltBytes = encoder.encode("cxvre-e2ee-chat-v1");
  const infoBytes = encoder.encode("cxvre-chat-aes-256-gcm");

  if (!hasSubtleCrypto()) {
    return pureHkdfSha256(ikmBytes, saltBytes, infoBytes, 32);
  }

  const ikm = await crypto.subtle.importKey(
    "raw",
    ikmBytes,
    { name: "HKDF" },
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: saltBytes,
      info: infoBytes,
    },
    ikm,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptChatMessage(
  key: ChatCryptoKey,
  plaintext: string
): Promise<{ ciphertext: string; iv: string }> {
  const iv = safeRandomBytes(12);
  const encoder = new TextEncoder();
  const plainBytes = encoder.encode(plaintext);

  if (key instanceof Uint8Array || !hasSubtleCrypto()) {
    const rawKey = key instanceof Uint8Array ? key : new Uint8Array(32);
    const encryptedBytes = pureAes256GcmEncrypt(rawKey, iv, plainBytes);
    return {
      ciphertext: arrayBufferToBase64(encryptedBytes),
      iv: arrayBufferToBase64(iv),
    };
  }

  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as unknown as BufferSource },
    key,
    plainBytes
  );
  return {
    ciphertext: arrayBufferToBase64(encrypted),
    iv: arrayBufferToBase64(iv),
  };
}

export async function decryptChatMessage(
  key: ChatCryptoKey,
  ciphertext: string,
  iv: string
): Promise<string> {
  const ivBytes = new Uint8Array(base64ToArrayBuffer(iv));
  const cipherBytes = base64ToArrayBuffer(ciphertext);
  const decoder = new TextDecoder();

  if (key instanceof Uint8Array || !hasSubtleCrypto()) {
    const rawKey = key instanceof Uint8Array ? key : new Uint8Array(32);
    const decryptedBytes = pureAes256GcmDecrypt(
      rawKey,
      ivBytes,
      new Uint8Array(cipherBytes)
    );
    return decoder.decode(decryptedBytes);
  }

  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: ivBytes },
    key,
    cipherBytes
  );
  return decoder.decode(decrypted);
}
