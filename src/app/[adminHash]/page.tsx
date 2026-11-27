import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { AdminConsole } from "@/components/AdminConsole";
import { dbManager } from "@/lib/db";
import { constantTimeEquals } from "@/lib/crypto/e2ee";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface AdminPageProps {
  params: { adminHash: string };
  searchParams: { recovery_token?: string };
}

export default function StealthAdminPage({ params, searchParams }: AdminPageProps) {
  const secretHash = (
    process.env.ADMIN_ROUTE_HASH ||
    process.env.ADMIN_SECRET_HASH_PATH ||
    ""
  ).trim();

  // Layer 2: Cryptographic URL Hash Verification
  if (!secretHash || !constantTimeEquals(params.adminHash, secretHash)) {
    notFound();
  }

  // Layer 1: Quad-Layer Zero-Trust IP Allowlist & CGNAT Failover Gate
  const headersList = headers();
  const clientIp =
    headersList.get("cf-connecting-ip") ||
    headersList.get("x-real-ip") ||
    headersList.get("x-forwarded-client-ip") ||
    headersList.get("x-forwarded-for")?.split(",")[0].trim() ||
    "127.0.0.1";

  let isAuthorized = false;
  let failoverUsed = "NONE";

  // Check static ENV + dynamic SQLite allowlist
  if (dbManager.isIpAllowlisted(clientIp)) {
    isAuthorized = true;
    failoverUsed = "Direct IP Allowlist";
  } else {
    // Failover A: Cloudflare Access JWT
    const cfJwt = headersList.get("cf-access-jwt-assertion");
    if (cfJwt && process.env.CF_ACCESS_TEAM_DOMAIN && process.env.CF_ACCESS_AUD) {
      try {
        const parts = cfJwt.split(".");
        if (parts.length === 3) {
          const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf-8"));
          if (
            payload.aud?.includes(process.env.CF_ACCESS_AUD) &&
            payload.exp > Math.floor(Date.now() / 1000)
          ) {
            isAuthorized = true;
            failoverUsed = "Cloudflare Access JWT";
          }
        }
      } catch {
        // CF JWT invalid
      }
    }

    // Failover B: Emergency Admin Recovery Token
    if (!isAuthorized) {
      const recoveryHeader = headersList.get("x-admin-recovery-token");
      const candidateToken = recoveryHeader || searchParams.recovery_token;
      const secretRecovery = process.env.ADMIN_RECOVERY_SECRET;

      if (candidateToken && secretRecovery && constantTimeEquals(candidateToken.trim(), secretRecovery.trim())) {
        isAuthorized = true;
        failoverUsed = "Emergency Recovery Token";
      }
    }
  }

  // Stealth Drop Rule: Return generic 404 (never 401 or 403)
  if (!isAuthorized) {
    notFound();
  }

  return (
    <AdminConsole
      initialClientIp={clientIp}
      failoverUsed={failoverUsed}
    />
  );
}

