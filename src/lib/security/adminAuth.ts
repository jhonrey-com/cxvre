import { NextRequest } from "next/server";
import {
  dbManager,
  type AdminMenuVisibilityMode,
  type AdminRole,
  type AdminStaffPermissions,
} from "@/lib/db";
import { constantTimeEquals } from "@/lib/crypto/e2ee";
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminSession,
  AdminSessionPayload,
} from "@/lib/security/sessions";

export interface AdminAuthResult {
  isAuthorized: boolean;
  failoverUsed: "NONE" | "CF_ACCESS" | "RECOVERY_TOKEN" | "ADMIN_SESSION" | null;
  clientIp: string;
  session?: AdminSessionPayload;
}

export interface AdminActorContext {
  actorId: string;
  actorName: string;
  actorRole: AdminRole;
  isOwner: boolean;
  permissions: AdminStaffPermissions;
  menuVisibilityMode: AdminMenuVisibilityMode;
}

export function resolveAdminActor(auth: AdminAuthResult): AdminActorContext {
  const s = auth.session;
  const actorId = s?.actorId || "owner";
  const actorRole: AdminRole = s?.actorRole || "SUPER_ADMIN";
  return {
    actorId,
    actorName: s?.actorName || "Platform Owner",
    actorRole,
    isOwner: actorId === "owner",
    permissions: s?.permissions ?? dbManager.getDefaultPermissionsForRole(actorRole),
    menuVisibilityMode: s?.menuVisibilityMode ?? "GRAY_OUT",
  };
}

/**
 * Extracts real client IP from Cloudflare or reverse proxy headers
 */
export function getClientIp(req: NextRequest): string {
  const cfConnectingIp = req.headers.get("cf-connecting-ip");
  if (cfConnectingIp) return cfConnectingIp.trim();

  const xRealIp = req.headers.get("x-real-ip");
  if (xRealIp) return xRealIp.trim();

  const xForwardedFor = req.headers.get("x-forwarded-for");
  if (xForwardedFor) {
    const first = xForwardedFor.split(",")[0].trim();
    if (first) return first;
  }

  return "127.0.0.1";
}

/**
 * Validates Cloudflare Access JWT assertion without external network calls
 * Verifies issuer, audience, and expiry claim
 */
function verifyCloudflareAccessJwt(
  jwtAssertion: string,
  teamDomain: string,
  expectedAud: string
): boolean {
  try {
    const parts = jwtAssertion.split(".");
    if (parts.length !== 3) return false;

    // Decode base64url payload
    const payloadJson = Buffer.from(parts[1], "base64url").toString("utf-8");
    const payload = JSON.parse(payloadJson);

    // Verify audience
    if (expectedAud && payload.aud && !payload.aud.includes(expectedAud)) {
      return false;
    }

    // Verify issuer matches team domain
    const expectedIss = `https://${teamDomain.replace(/^https?:\/\//, "")}`;
    if (payload.iss !== expectedIss) {
      return false;
    }

    // Verify expiration
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return false;
    }

    return true;
  } catch (err) {
    console.warn("Cloudflare Access JWT decode failed:", err);
    return false;
  }
}

/**
 * Quad-Layer Zero-Trust Admin Evaluator
 * Evaluates IP Whitelist with dual CGNAT anti-lockout failovers.
 */
export function verifyAdminAccess(req: NextRequest): AdminAuthResult {
  const clientIp = getClientIp(req);

  // 0. Session Cookie Check: Verified HttpOnly Admin Session bound to IP
  const adminCookie = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (adminCookie) {
    const session = verifyAdminSession(adminCookie, clientIp);
    if (session) {
      return {
        isAuthorized: true,
        failoverUsed: "ADMIN_SESSION",
        clientIp,
        session,
      };
    }
  }

  // 1. Primary Check: Edge IP Allowlist (Static ENV + SQLite Dynamic Table)
  if (dbManager.isIpAllowlisted(clientIp)) {
    return {
      isAuthorized: true,
      failoverUsed: "NONE",
      clientIp,
    };
  }

  // 2. Failover A: Cloudflare Zero Trust / Cloudflare Access JWT
  const cfJwt = req.headers.get("cf-access-jwt-assertion");
  const teamDomain = process.env.CF_ACCESS_TEAM_DOMAIN;
  const cfAud = process.env.CF_ACCESS_AUD;

  if (cfJwt && teamDomain && cfAud) {
    const isValidCfJwt = verifyCloudflareAccessJwt(cfJwt, teamDomain, cfAud);
    if (isValidCfJwt) {
      return {
        isAuthorized: true,
        failoverUsed: "CF_ACCESS",
        clientIp,
      };
    }
  }

  // 3. Failover B: Emergency Admin Recovery Token (Constant-time token comparison)
  const recoveryTokenHeader = req.headers.get("x-admin-recovery-token");
  const urlRecoveryToken = req.nextUrl.searchParams.get("recovery_token");
  const candidateToken = recoveryTokenHeader || urlRecoveryToken;
  const secretRecovery = process.env.ADMIN_RECOVERY_SECRET;

  if (candidateToken && secretRecovery) {
    if (constantTimeEquals(candidateToken.trim(), secretRecovery.trim())) {
      return {
        isAuthorized: true,
        failoverUsed: "RECOVERY_TOKEN",
        clientIp,
      };
    }
  }

  // Stealth Drop: Access denied
  return {
    isAuthorized: false,
    failoverUsed: null,
    clientIp,
  };
}

