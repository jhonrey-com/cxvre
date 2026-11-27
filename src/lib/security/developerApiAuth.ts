import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { dbManager, type DeveloperApiScope } from "@/lib/db";
import { StoreListing } from "@/lib/schemas/store";
import { acquireDeveloperApiSlot, buildRateLimitErrorResponse } from "./rateLimit";

export interface VerifiedDeveloperApiContext {
  key: {
    id: string;
    storeId: string;
    environment: "test" | "prod";
    scopes: DeveloperApiScope[];
  };
  store: StoreListing;
  rateHeaders: Record<string, string>;
  release: () => void;
}

function getCallerIp(req: NextRequest): string {
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "127.0.0.1";
}

/**
 * Authenticates a Bearer `cxvre_test_...` / `cxvre_prod_...` API key and enforces
 * expiration, CIDR/IP allowlists, scoped permissions, capped RPM (max 30/min),
 * daily UTC quota, and max 2 concurrent requests.
 */
export function authenticateDeveloperApiRequest(
  req: NextRequest,
  requiredScope?: DeveloperApiScope
): { ok: true; context: VerifiedDeveloperApiContext } | { ok: false; response: NextResponse } {
  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Unauthorized",
          message: "Provide a valid Merchant API Key in the 'Authorization: Bearer <key>' header.",
        },
        { status: 401 }
      ),
    };
  }

  const rawApiKey = authHeader.slice(7).trim();
  if (!rawApiKey.startsWith("cxvre_test_") && !rawApiKey.startsWith("cxvre_prod_")) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Unauthorized",
          message: "Invalid API key format. Must begin with cxvre_test_ or cxvre_prod_.",
        },
        { status: 401 }
      ),
    };
  }

  const keyHash = crypto.createHash("sha256").update(rawApiKey).digest("hex");
  const verified = dbManager.verifyMerchantApiKey(keyHash);
  if (!verified) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Unauthorized",
          message: "API key is invalid, expired, revoked, or store listing is deactivated.",
        },
        { status: 401 }
      ),
    };
  }

  // Enforce IP allowlist when configured on the key
  if (verified.key.ipAllowlist.length > 0) {
    const callerIp = getCallerIp(req);
    const normalizedLocal = callerIp === "::1" || callerIp === "::ffff:127.0.0.1" ? "127.0.0.1" : callerIp;
    const matched = verified.key.ipAllowlist.some(
      (allowed) => allowed === callerIp || allowed === normalizedLocal
    );
    if (!matched) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: "Forbidden",
            message: "Caller IP is not on this API key's IP allowlist.",
          },
          { status: 403 }
        ),
      };
    }
  }

  // Enforce scoped key permission
  if (requiredScope && !verified.key.scopes.includes(requiredScope)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Forbidden",
          message: `Missing required scope '${requiredScope}'.`,
          requiredScope,
          grantedScopes: verified.key.scopes,
        },
        { status: 403 }
      ),
    };
  }

  const env: "test" | "prod" = rawApiKey.startsWith("cxvre_prod_") ? "prod" : "test";
  const slot = acquireDeveloperApiSlot(verified.key.id, env, {
    requestsPerMinute: verified.key.requestsPerMinute,
    dailyQuota: verified.key.dailyQuota,
  });

  if (!slot.result.allowed) {
    return {
      ok: false,
      response: buildRateLimitErrorResponse(slot.result, verified.store.id),
    };
  }

  return {
    ok: true,
    context: {
      key: {
        id: verified.key.id,
        storeId: verified.store.id,
        environment: env,
        scopes: verified.key.scopes,
      },
      store: verified.store,
      rateHeaders: {
        "X-RateLimit-Limit": String(slot.result.limit),
        "X-RateLimit-Remaining": String(slot.result.remaining),
        "X-RateLimit-Reset": String(slot.result.resetInSeconds),
        "X-DailyQuota-Remaining": String(slot.result.dailyRemaining),
      },
      release: slot.release,
    },
  };
}
