/**
 * Pure-TypeScript RFC-Compliant Cryptographic Primitives Fallback
 * Used automatically in browser contexts where `window.crypto.subtle` is unavailable
 * (e.g., mobile testing over non-HTTPS LAN IPs such as http://192.168.x.x:3000).
 *
 * Implements FIPS 180-4 SHA-256, RFC 2104 HMAC-SHA256, RFC 2898 PBKDF2-SHA256,
 * RFC 5869 HKDF-SHA256, FIPS 197 + NIST SP 800-38D AES-256-GCM, and
 * PKCS#1 v2.1 RSA-OAEP-SHA256 (via native BigInt CRT modular exponentiation).
 */

export function hasSubtleCrypto(): boolean {
  return (
    typeof globalThis !== "undefined" &&
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.subtle !== "undefined" &&
    typeof globalThis.crypto.subtle.importKey === "function"
  );
}

export function safeRandomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(out);
    return out;
  }
  for (let i = 0; i < length; i++) {
    out[i] = Math.floor(Math.random() * 256);
  }
  return out;
}

// ============================================================================
// SHA-256 & HMAC-SHA256
// ============================================================================

const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function pureSha256(input: Uint8Array): Uint8Array {
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = input.length * 8;
  const paddedLen = Math.ceil((input.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[input.length] = 0x80;

  const view = new DataView(padded.buffer);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  view.setUint32(paddedLen - 8, hi, false);
  view.setUint32(paddedLen - 4, lo, false);

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outView.setUint32(i * 4, h[i], false);
  }
  return out;
}

export function pureHmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  let k = key;
  if (k.length > blockSize) {
    k = pureSha256(k);
  }
  const paddedKey = new Uint8Array(blockSize);
  paddedKey.set(k);

  const iKeyPad = new Uint8Array(blockSize + message.length);
  const oKeyPad = new Uint8Array(blockSize + 32);
  for (let i = 0; i < blockSize; i++) {
    iKeyPad[i] = paddedKey[i] ^ 0x36;
    oKeyPad[i] = paddedKey[i] ^ 0x5c;
  }
  iKeyPad.set(message, blockSize);
  oKeyPad.set(pureSha256(iKeyPad), blockSize);
  return pureSha256(oKeyPad);
}

export function purePbkdf2Sha256(
  password: Uint8Array,
  salt: Uint8Array,
  iterations: number,
  keyLengthBytes: number
): Uint8Array {
  const blocks = Math.ceil(keyLengthBytes / 32);
  const out = new Uint8Array(blocks * 32);
  const saltPlusIdx = new Uint8Array(salt.length + 4);
  saltPlusIdx.set(salt);

  for (let b = 1; b <= blocks; b++) {
    saltPlusIdx[salt.length] = (b >>> 24) & 0xff;
    saltPlusIdx[salt.length + 1] = (b >>> 16) & 0xff;
    saltPlusIdx[salt.length + 2] = (b >>> 8) & 0xff;
    saltPlusIdx[salt.length + 3] = b & 0xff;

    let u = pureHmacSha256(password, saltPlusIdx);
    const t = new Uint8Array(u);
    for (let i = 1; i < iterations; i++) {
      u = pureHmacSha256(password, u);
      for (let j = 0; j < 32; j++) {
        t[j] ^= u[j];
      }
    }
    out.set(t, (b - 1) * 32);
  }

  return out.slice(0, keyLengthBytes);
}

export function pureHkdfSha256(
  ikm: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  length: number
): Uint8Array {
  const actualSalt = salt.length > 0 ? salt : new Uint8Array(32);
  const prk = pureHmacSha256(actualSalt, ikm);
  const n = Math.ceil(length / 32);
  const okm = new Uint8Array(n * 32);
  let tPrev: Uint8Array = new Uint8Array(0);
  for (let i = 1; i <= n; i++) {
    const msg = new Uint8Array(tPrev.length + info.length + 1);
    msg.set(tPrev, 0);
    msg.set(info, tPrev.length);
    msg[tPrev.length + info.length] = i;
    tPrev = pureHmacSha256(prk, msg);
    okm.set(tPrev, (i - 1) * 32);
  }
  return okm.slice(0, length);
}

// ============================================================================
// AES-256-GCM (FIPS 197 + NIST SP 800-38D)
// ============================================================================

const AES_SBOX = new Uint8Array([
  0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
  0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
  0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
  0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
  0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
  0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
  0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
  0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
  0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
  0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
  0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
  0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
  0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
  0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
  0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
  0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16,
]);

const RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

function expandAes256Key(key: Uint8Array): Uint8Array {
  if (key.length !== 32) throw new Error("AES-256 requires a 32-byte key");
  const rk = new Uint8Array(240); // 15 * 16
  rk.set(key);
  let bytesGenerated = 32;
  let rconIter = 0;
  const temp = new Uint8Array(4);

  while (bytesGenerated < 240) {
    temp[0] = rk[bytesGenerated - 4];
    temp[1] = rk[bytesGenerated - 3];
    temp[2] = rk[bytesGenerated - 2];
    temp[3] = rk[bytesGenerated - 1];

    if (bytesGenerated % 32 === 0) {
      const t0 = temp[0];
      temp[0] = AES_SBOX[temp[1]] ^ RCON[rconIter++];
      temp[1] = AES_SBOX[temp[2]];
      temp[2] = AES_SBOX[temp[3]];
      temp[3] = AES_SBOX[t0];
    } else if (bytesGenerated % 32 === 16) {
      temp[0] = AES_SBOX[temp[0]];
      temp[1] = AES_SBOX[temp[1]];
      temp[2] = AES_SBOX[temp[2]];
      temp[3] = AES_SBOX[temp[3]];
    }

    for (let i = 0; i < 4; i++) {
      rk[bytesGenerated] = rk[bytesGenerated - 32] ^ temp[i];
      bytesGenerated++;
    }
  }
  return rk;
}

function xtime(a: number): number {
  return ((a << 1) ^ (a & 0x80 ? 0x1b : 0)) & 0xff;
}

function aesEncryptBlock(block: Uint8Array, rk: Uint8Array): Uint8Array {
  const s = new Uint8Array(block);
  for (let i = 0; i < 16; i++) s[i] ^= rk[i];

  for (let round = 1; round <= 14; round++) {
    for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];

    // ShiftRows
    const t1 = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t1;
    const t2 = s[2]; s[2] = s[10]; s[10] = t2;
    const t6 = s[6]; s[6] = s[14]; s[14] = t6;
    const t15 = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t15;

    if (round < 14) {
      for (let c = 0; c < 16; c += 4) {
        const a0 = s[c], a1 = s[c + 1], a2 = s[c + 2], a3 = s[c + 3];
        const tmp = a0 ^ a1 ^ a2 ^ a3;
        s[c] = a0 ^ tmp ^ xtime(a0 ^ a1);
        s[c + 1] = a1 ^ tmp ^ xtime(a1 ^ a2);
        s[c + 2] = a2 ^ tmp ^ xtime(a2 ^ a3);
        s[c + 3] = a3 ^ tmp ^ xtime(a3 ^ a0);
      }
    }

    const rOff = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= rk[rOff + i];
  }
  return s;
}

function gfMul128(x: Uint8Array, y: Uint8Array): Uint8Array {
  const z = new Uint8Array(16);
  const v = new Uint8Array(y);
  for (let i = 0; i < 128; i++) {
    if ((x[i >> 3] >>> (7 - (i & 7))) & 1) {
      for (let k = 0; k < 16; k++) z[k] ^= v[k];
    }
    const lsb = v[15] & 1;
    for (let k = 15; k > 0; k--) {
      v[k] = (v[k] >>> 1) | ((v[k - 1] & 1) << 7);
    }
    v[0] = v[0] >>> 1;
    if (lsb) v[0] ^= 0xe1;
  }
  return z;
}

function ghash(h: Uint8Array, aad: Uint8Array, ciphertext: Uint8Array): Uint8Array {
  let y: Uint8Array = new Uint8Array(16);
  const processBlocks = (buf: Uint8Array) => {
    for (let off = 0; off < buf.length; off += 16) {
      const blk = new Uint8Array(16);
      blk.set(buf.subarray(off, Math.min(off + 16, buf.length)));
      for (let k = 0; k < 16; k++) y[k] ^= blk[k];
      y = gfMul128(y, h);
    }
  };
  processBlocks(aad);
  processBlocks(ciphertext);

  const lenBlock = new Uint8Array(16);
  const lv = new DataView(lenBlock.buffer);
  const aadBits = aad.length * 8;
  const ctBits = ciphertext.length * 8;
  lv.setUint32(0, Math.floor(aadBits / 0x100000000), false);
  lv.setUint32(4, aadBits >>> 0, false);
  lv.setUint32(8, Math.floor(ctBits / 0x100000000), false);
  lv.setUint32(12, ctBits >>> 0, false);
  for (let k = 0; k < 16; k++) y[k] ^= lenBlock[k];
  return gfMul128(y, h);
}

function inc32(counter: Uint8Array): void {
  for (let i = 15; i >= 12; i--) {
    counter[i] = (counter[i] + 1) & 0xff;
    if (counter[i] !== 0) break;
  }
}

export function pureAes256GcmEncrypt(
  key: Uint8Array,
  iv: Uint8Array,
  plaintext: Uint8Array,
  aad: Uint8Array = new Uint8Array(0)
): Uint8Array {
  if (iv.length !== 12) throw new Error("AES-GCM requires 12-byte IV");
  const rk = expandAes256Key(key);
  const h = aesEncryptBlock(new Uint8Array(16), rk);

  const j0 = new Uint8Array(16);
  j0.set(iv);
  j0[15] = 1;

  const counter = new Uint8Array(j0);
  const ciphertext = new Uint8Array(plaintext.length);
  for (let off = 0; off < plaintext.length; off += 16) {
    inc32(counter);
    const mask = aesEncryptBlock(counter, rk);
    const len = Math.min(16, plaintext.length - off);
    for (let i = 0; i < len; i++) {
      ciphertext[off + i] = plaintext[off + i] ^ mask[i];
    }
  }

  const s = ghash(h, aad, ciphertext);
  const tagMask = aesEncryptBlock(j0, rk);
  const tag = new Uint8Array(16);
  for (let i = 0; i < 16; i++) tag[i] = s[i] ^ tagMask[i];

  const out = new Uint8Array(ciphertext.length + 16);
  out.set(ciphertext, 0);
  out.set(tag, ciphertext.length);
  return out;
}

export function pureAes256GcmDecrypt(
  key: Uint8Array,
  iv: Uint8Array,
  ciphertextWithTag: Uint8Array,
  aad: Uint8Array = new Uint8Array(0)
): Uint8Array {
  if (iv.length !== 12) throw new Error("AES-GCM requires 12-byte IV");
  if (ciphertextWithTag.length < 16) throw new Error("Ciphertext shorter than GCM auth tag");

  const ctLen = ciphertextWithTag.length - 16;
  const ciphertext = ciphertextWithTag.subarray(0, ctLen);
  const providedTag = ciphertextWithTag.subarray(ctLen);

  const rk = expandAes256Key(key);
  const h = aesEncryptBlock(new Uint8Array(16), rk);

  const j0 = new Uint8Array(16);
  j0.set(iv);
  j0[15] = 1;

  const s = ghash(h, aad, ciphertext);
  const tagMask = aesEncryptBlock(j0, rk);
  let tagDiff = 0;
  for (let i = 0; i < 16; i++) {
    tagDiff |= (s[i] ^ tagMask[i]) ^ providedTag[i];
  }
  if (tagDiff !== 0) {
    throw new Error("AES-GCM authentication failed (OperationError)");
  }

  const counter = new Uint8Array(j0);
  const plaintext = new Uint8Array(ctLen);
  for (let off = 0; off < ctLen; off += 16) {
    inc32(counter);
    const mask = aesEncryptBlock(counter, rk);
    const len = Math.min(16, ctLen - off);
    for (let i = 0; i < len; i++) {
      plaintext[off + i] = ciphertext[off + i] ^ mask[i];
    }
  }
  return plaintext;
}

// ============================================================================
// Pure-JS RSA-OAEP-SHA256 via BigInt & ASN.1 DER
// ============================================================================

interface DerNode {
  tag: number;
  bytes: Uint8Array;
  children?: DerNode[];
}

function parseDer(data: Uint8Array, offset = 0): { node: DerNode; nextOffset: number } {
  const tag = data[offset++];
  let len = data[offset++];
  if (len & 0x80) {
    const numOctets = len & 0x7f;
    len = 0;
    for (let i = 0; i < numOctets; i++) {
      len = (len << 8) | data[offset++];
    }
  }
  const content = data.subarray(offset, offset + len);
  const nextOffset = offset + len;

  if (tag === 0x30) {
    const children: DerNode[] = [];
    let pos = 0;
    while (pos < content.length) {
      const parsed = parseDer(content, pos);
      children.push(parsed.node);
      pos = parsed.nextOffset;
    }
    return { node: { tag, bytes: content, children }, nextOffset };
  }
  return { node: { tag, bytes: content }, nextOffset };
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let result = 0n;
  for (let i = 0; i < bytes.length; i++) {
    result = (result << 8n) + BigInt(bytes[i]);
  }
  return result;
}

function bigIntToBytes(value: bigint, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let v = value;
  for (let i = length - 1; i >= 0; i--) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    e >>= 1n;
    b = (b * b) % mod;
  }
  return result;
}

function mgf1Sha256(seed: Uint8Array, maskLen: number): Uint8Array {
  const t = new Uint8Array(Math.ceil(maskLen / 32) * 32);
  const buf = new Uint8Array(seed.length + 4);
  buf.set(seed);
  const numBlocks = Math.ceil(maskLen / 32);
  for (let c = 0; c < numBlocks; c++) {
    buf[seed.length] = (c >>> 24) & 0xff;
    buf[seed.length + 1] = (c >>> 16) & 0xff;
    buf[seed.length + 2] = (c >>> 8) & 0xff;
    buf[seed.length + 3] = c & 0xff;
    t.set(pureSha256(buf), c * 32);
  }
  return t.subarray(0, maskLen);
}

export function pureRsaOaepSha256Encrypt(spkiDer: Uint8Array, message: Uint8Array): Uint8Array {
  const root = parseDer(spkiDer).node;
  const bitString = root.children?.[1];
  if (!bitString || bitString.tag !== 0x03) {
    throw new Error("Invalid SPKI public key format");
  }
  // Skip unused-bits byte (0x00) at index 0 of BIT STRING
  const rsaPubSeq = parseDer(bitString.bytes.subarray(1)).node;
  const nBytes = rsaPubSeq.children?.[0]?.bytes;
  const eBytes = rsaPubSeq.children?.[1]?.bytes;
  if (!nBytes || !eBytes) throw new Error("Invalid RSA SPKI key fields");

  const n = bytesToBigInt(nBytes);
  const e = bytesToBigInt(eBytes);
  // Key byte length excluding leading sign 0x00 byte
  const k = nBytes[0] === 0 ? nBytes.length - 1 : nBytes.length;
  const hLen = 32;
  if (message.length > k - 2 * hLen - 2) {
    throw new Error("Message too long for RSA-OAEP");
  }

  const lHash = pureSha256(new Uint8Array(0));
  const psLen = k - message.length - 2 * hLen - 2;
  const db = new Uint8Array(k - hLen - 1);
  db.set(lHash, 0);
  db[hLen + psLen] = 0x01;
  db.set(message, hLen + psLen + 1);

  const seed = safeRandomBytes(hLen);
  const dbMask = mgf1Sha256(seed, k - hLen - 1);
  const maskedDB = new Uint8Array(db.length);
  for (let i = 0; i < db.length; i++) maskedDB[i] = db[i] ^ dbMask[i];

  const seedMask = mgf1Sha256(maskedDB, hLen);
  const maskedSeed = new Uint8Array(hLen);
  for (let i = 0; i < hLen; i++) maskedSeed[i] = seed[i] ^ seedMask[i];

  const em = new Uint8Array(k);
  em[0] = 0x00;
  em.set(maskedSeed, 1);
  em.set(maskedDB, 1 + hLen);

  const c = modPow(bytesToBigInt(em), e, n);
  return bigIntToBytes(c, k);
}

export function pureRsaOaepSha256Decrypt(pkcs8Der: Uint8Array, ciphertext: Uint8Array): Uint8Array {
  const root = parseDer(pkcs8Der).node;
  const octet = root.children?.[2];
  if (!octet || octet.tag !== 0x04) {
    throw new Error("Invalid PKCS#8 private key format");
  }
  const rsaPrivSeq = parseDer(octet.bytes).node;
  const fields = rsaPrivSeq.children;
  if (!fields || fields.length < 9) {
    throw new Error("Invalid RSA private key structure");
  }
  // RSAPrivateKey: [0]=version, [1]=n, [2]=e, [3]=d, [4]=p, [5]=q, [6]=dP, [7]=dQ, [8]=qInv
  const nBytes = fields[1].bytes;
  const n = bytesToBigInt(nBytes);
  const k = nBytes[0] === 0 ? nBytes.length - 1 : nBytes.length;
  const p = bytesToBigInt(fields[4].bytes);
  const q = bytesToBigInt(fields[5].bytes);
  const dP = bytesToBigInt(fields[6].bytes);
  const dQ = bytesToBigInt(fields[7].bytes);
  const qInv = bytesToBigInt(fields[8].bytes);

  const c = bytesToBigInt(ciphertext);
  if (c >= n) throw new Error("RSA decryption input out of range");

  // CRT modular exponentiation for fast decryption in pure JS
  const m1 = modPow(c, dP, p);
  const m2 = modPow(c, dQ, q);
  let h = (qInv * ((m1 - m2) % p + p)) % p;
  if (h < 0n) h += p;
  const m = m2 + h * q;
  const em = bigIntToBytes(m, k);

  const hLen = 32;
  const lHash = pureSha256(new Uint8Array(0));
  const maskedSeed = em.subarray(1, 1 + hLen);
  const maskedDB = em.subarray(1 + hLen);

  const seedMask = mgf1Sha256(maskedDB, hLen);
  const seed = new Uint8Array(hLen);
  for (let i = 0; i < hLen; i++) seed[i] = maskedSeed[i] ^ seedMask[i];

  const dbMask = mgf1Sha256(seed, k - hLen - 1);
  const db = new Uint8Array(maskedDB.length);
  for (let i = 0; i < maskedDB.length; i++) db[i] = maskedDB[i] ^ dbMask[i];

  let invalid = em[0] !== 0;
  for (let i = 0; i < hLen; i++) {
    if (db[i] !== lHash[i]) invalid = true;
  }

  let msgStart = -1;
  for (let i = hLen; i < db.length; i++) {
    if (db[i] === 0x01) {
      msgStart = i + 1;
      break;
    } else if (db[i] !== 0x00) {
      invalid = true;
      break;
    }
  }
  if (invalid || msgStart === -1) {
    throw new Error("RSA-OAEP decryption failed");
  }
  return db.subarray(msgStart);
}
