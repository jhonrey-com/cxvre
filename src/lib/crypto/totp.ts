import crypto from "node:crypto";

/**
 * RFC 6238 TOTP (Time-based One-Time Password) Engine (HMAC-SHA1, 30s interval, 6 digits).
 * Zero external runtime libraries; powered exclusively by Node.js `node:crypto`.
 */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

export function buildOtpAuthUri(params: {
  secret: string;
  accountName: string;
  issuer?: string;
}): string {
  const issuer = params.issuer || "CXVRE Admin";
  const label = encodeURIComponent(`${issuer}:${params.accountName}`);
  const qIssuer = encodeURIComponent(issuer);
  return `otpauth://totp/${label}?secret=${params.secret}&issuer=${qIssuer}&algorithm=SHA1&digits=6&period=30`;
}

export function generateTotpCode(
  secretBase32: string,
  timestampMs: number = Date.now(),
  stepOffset: number = 0
): string {
  const secretBytes = base32Decode(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / 30) + stepOffset;
  const counterBuf = Buffer.alloc(8);
  const hi = Math.floor(counter / 0x100000000);
  const lo = counter >>> 0;
  counterBuf.writeUInt32BE(hi, 0);
  counterBuf.writeUInt32BE(lo, 4);

  const hmac = crypto.createHmac("sha1", secretBytes).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binaryCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binaryCode % 1_000_000;
  return otp.toString().padStart(6, "0");
}

export function verifyTotpCode(
  secretBase32: string,
  submittedCode: string,
  windowSteps: number = 1,
  timestampMs: number = Date.now()
): boolean {
  const clean = submittedCode.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean)) return false;

  for (let offset = -windowSteps; offset <= windowSteps; offset++) {
    const candidate = generateTotpCode(secretBase32, timestampMs, offset);
    if (
      crypto.timingSafeEqual(
        Buffer.from(candidate, "utf-8"),
        Buffer.from(clean, "utf-8")
      )
    ) {
      return true;
    }
  }
  return false;
}

export function generateBackupCodes(count: number = 8): {
  plainCodes: string[];
  hashedCodes: string[];
} {
  const plainCodes: string[] = [];
  const hashedCodes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(4).toString("hex").toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    plainCodes.push(formatted);
    hashedCodes.push(crypto.createHash("sha256").update(formatted).digest("hex"));
  }
  return { plainCodes, hashedCodes };
}

export function verifyAndConsumeBackupCode(
  submittedCode: string,
  hashedCodes: string[]
): { matched: boolean; remainingHashes: string[] } {
  const normalized = submittedCode.trim().toUpperCase();
  const digest = crypto.createHash("sha256").update(normalized).digest("hex");
  const idx = hashedCodes.findIndex((h) => {
    try {
      return crypto.timingSafeEqual(Buffer.from(h, "hex"), Buffer.from(digest, "hex"));
    } catch {
      return false;
    }
  });
  if (idx === -1) {
    return { matched: false, remainingHashes: hashedCodes };
  }
  const remainingHashes = hashedCodes.filter((_, i) => i !== idx);
  return { matched: true, remainingHashes };
}

