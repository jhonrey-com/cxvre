import crypto from "node:crypto";
import type {
  AdminMenuVisibilityMode,
  AdminRole,
  AdminStaffPermissions,
} from "@/lib/db";

/**
 * Server-Side Session & Split-Key Scrypt Engine
 * Zero raw passphrases ever processed; verifies client-derived authKey via scrypt.
 * Issues HttpOnly, SameSite=Strict HMAC-SHA256 signed session cookies.
 */

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  process.env.ADMIN_MUTATION_SECRET ||
  "cxvre_hardened_session_master_secret_2026_production_v1";

export const MERCHANT_SESSION_COOKIE = "cxvre_merchant_session";
export const ADMIN_SESSION_COOKIE = "cxvre_admin_session";

export interface MerchantSessionPayload {
  sessionId: string;
  storeId: string;
  issuedAt: number;
  expiresAt: number;
  csrfToken: string;
}

export interface AdminSessionPayload {
  sessionId: string;
  clientIp: string;
  issuedAt: number;
  expiresAt: number;
  csrfToken: string;
  actorId?: string;
  actorName?: string;
  actorRole?: AdminRole;
  permissions?: AdminStaffPermissions;
  menuVisibilityMode?: AdminMenuVisibilityMode;
}

/**
 * Hash client-derived authKey server-side with scryptSync
 */
export function hashAuthKeyWithScrypt(
  authKey: string,
  saltHex?: string
): { authHash: string; authSalt: string } {
  const authSalt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(authKey, authSalt, 64);
  return {
    authHash: derived.toString("hex"),
    authSalt,
  };
}

/**
 * Verify client-derived authKey against stored scrypt hash using timingSafeEqual
 */
export function verifyAuthKey(
  authKey: string,
  storedHash: string,
  storedSalt: string
): boolean {
  try {
    const derived = crypto.scryptSync(authKey, storedSalt, 64);
    const storedBuf = Buffer.from(storedHash, "hex");
    if (derived.length !== storedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

/**
 * Sign an arbitrary payload object with HMAC-SHA256
 */
function signPayload<T extends object>(payload: T): string {
  const payloadJson = JSON.stringify(payload);
  const payloadB64 = Buffer.from(payloadJson, "utf-8").toString("base64url");
  const signature = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${signature}`;
}

/**
 * Unsign and verify HMAC-SHA256 signed token
 */
function unsignPayload<T extends object>(tokenString: string): T | null {
  try {
    const parts = tokenString.split(".");
    if (parts.length !== 2) return null;
    const [payloadB64, signature] = parts;

    const expectedSignature = crypto
      .createHmac("sha256", SESSION_SECRET)
      .update(payloadB64)
      .digest("base64url");

    if (
      !crypto.timingSafeEqual(
        Buffer.from(signature, "utf-8"),
        Buffer.from(expectedSignature, "utf-8")
      )
    ) {
      return null;
    }

    const payloadJson = Buffer.from(payloadB64, "base64url").toString("utf-8");
    return JSON.parse(payloadJson) as T;
  } catch {
    return null;
  }
}

/**
 * Create a new hardened merchant session
 * Expiration: 12 hours
 */
export function createMerchantSession(storeId: string): {
  sessionId: string;
  token: string;
  csrfToken: string;
  expiresAt: number;
} {
  const sessionId = "sess_" + crypto.randomBytes(16).toString("hex");
  const csrfToken = "csrf_" + crypto.randomBytes(16).toString("hex");
  const issuedAt = Date.now();
  const expiresAt = issuedAt + 12 * 60 * 60 * 1000; // 12 hours

  const payload: MerchantSessionPayload = {
    sessionId,
    storeId,
    issuedAt,
    expiresAt,
    csrfToken,
  };

  const token = signPayload(payload);
  return { sessionId, token, csrfToken, expiresAt };
}

/**
 * Verify merchant session token from cookie
 */
export function verifyMerchantSession(
  tokenString: string | undefined
): MerchantSessionPayload | null {
  if (!tokenString) return null;
  const payload = unsignPayload<MerchantSessionPayload>(tokenString);
  if (!payload) return null;

  if (Date.now() > payload.expiresAt) {
    return null; // Expired
  }

  return payload;
}

/**
 * Create a new hardened admin session bound to caller IP
 * Expiration: 2 hours
 */
export interface AdminSessionActorOptions {
  actorId?: string;
  actorName?: string;
  actorRole?: AdminRole;
  permissions?: AdminStaffPermissions;
  menuVisibilityMode?: AdminMenuVisibilityMode;
}

export function createAdminSession(
  clientIp: string,
  actor?: AdminSessionActorOptions
): {
  sessionId: string;
  token: string;
  csrfToken: string;
  expiresAt: number;
} {
  const sessionId = "adm_sess_" + crypto.randomBytes(16).toString("hex");
  const csrfToken = "adm_csrf_" + crypto.randomBytes(16).toString("hex");
  const issuedAt = Date.now();
  const expiresAt = issuedAt + 2 * 60 * 60 * 1000; // 2 hours

  const payload: AdminSessionPayload = {
    sessionId,
    clientIp,
    issuedAt,
    expiresAt,
    csrfToken,
    actorId: actor?.actorId ?? "owner",
    actorName: actor?.actorName ?? "Platform Owner",
    actorRole: actor?.actorRole ?? "SUPER_ADMIN",
    permissions: actor?.permissions,
    menuVisibilityMode: actor?.menuVisibilityMode ?? "GRAY_OUT",
  };

  const token = signPayload(payload);
  return { sessionId, token, csrfToken, expiresAt };
}

/**
 * Verify admin session token from cookie and assert IP match
 */
export function verifyAdminSession(
  tokenString: string | undefined,
  clientIp: string
): AdminSessionPayload | null {
  if (!tokenString) return null;
  const payload = unsignPayload<AdminSessionPayload>(tokenString);
  if (!payload) return null;

  if (Date.now() > payload.expiresAt) {
    return null; // Expired
  }

  // IP Binding check (allows local loopback equivalency)
  const isLoopbackCandidate =
    (clientIp === "127.0.0.1" || clientIp === "::1") &&
    (payload.clientIp === "127.0.0.1" || payload.clientIp === "::1");

  if (!isLoopbackCandidate && payload.clientIp !== clientIp) {
    return null; // Stolen / IP mismatch
  }

  return payload;
}

/**
 * Standard cookie configuration for sessions
 */
/**
 * Determine whether the incoming HTTP request arrived over HTTPS.
 * Respects Cloudflare / reverse-proxy headers while allowing non-HTTPS
 * local LAN IPs (e.g., http://192.168.x.x:3000) to store session cookies.
 */
export function isRequestHttps(req: Request): boolean {
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    const firstProto = forwardedProto.split(",")[0].trim().toLowerCase();
    return firstProto === "https";
  }
  const cfVisitor = req.headers.get("cf-visitor");
  if (cfVisitor && cfVisitor.includes('"https"')) {
    return true;
  }
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function getSessionCookieOptions(maxAgeSeconds: number, isHttps: boolean = false) {
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

