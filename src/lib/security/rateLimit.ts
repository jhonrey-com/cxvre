import { NextResponse } from "next/server";
import { dbManager } from "@/lib/db";

const MAX_CONCURRENT_PER_KEY = 2;
const activeConnections = new Map<string, number>();

export interface ApiRateCheckResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  dailyLimit: number;
  dailyRemaining: number;
  resetInSeconds: number;
  retryAfterSeconds: number;
  reason?: "RATE_LIMIT" | "DAILY_QUOTA" | "CONCURRENCY_LIMIT";
}

/**
 * Enforces sliding-window rate limits (max 30/min prod, customizable <= 30),
 * daily UTC quota limits, AND max 2 concurrent requests per API key.
 */
export function acquireDeveloperApiSlot(
  apiKeyId: string,
  environment: "test" | "live" | "prod",
  options?: { requestsPerMinute?: number; dailyQuota?: number }
): { result: ApiRateCheckResult; release: () => void } {
  const defaultRpm = environment === "live" || environment === "prod" ? 30 : 10;
  const maxRpm = Math.max(1, Math.min(30, options?.requestsPerMinute ?? defaultRpm));
  const dailyQuota = Math.max(1, options?.dailyQuota ?? 5000);

  const currentActive = activeConnections.get(apiKeyId) ?? 0;
  if (currentActive >= MAX_CONCURRENT_PER_KEY) {
    return {
      result: {
        allowed: false,
        limit: maxRpm,
        remaining: 0,
        dailyLimit: dailyQuota,
        dailyRemaining: dailyQuota,
        resetInSeconds: 2,
        retryAfterSeconds: 2,
        reason: "CONCURRENCY_LIMIT",
      },
      release: () => {},
    };
  }

  const rate = dbManager.recordMerchantApiRequest(apiKeyId, maxRpm, dailyQuota);
  if (!rate.allowed) {
    return {
      result: {
        allowed: false,
        limit: rate.limit,
        remaining: rate.remaining,
        dailyLimit: rate.dailyLimit,
        dailyRemaining: rate.dailyRemaining,
        resetInSeconds: rate.resetInSeconds,
        retryAfterSeconds: rate.resetInSeconds,
        reason: rate.reason === "DAILY_QUOTA_EXCEEDED" ? "DAILY_QUOTA" : "RATE_LIMIT",
      },
      release: () => {},
    };
  }

  activeConnections.set(apiKeyId, currentActive + 1);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    const count = activeConnections.get(apiKeyId) ?? 1;
    if (count <= 1) {
      activeConnections.delete(apiKeyId);
    } else {
      activeConnections.set(apiKeyId, count - 1);
    }
  };

  return {
    result: {
      allowed: true,
      limit: rate.limit,
      remaining: rate.remaining,
      dailyLimit: rate.dailyLimit,
      dailyRemaining: rate.dailyRemaining,
      resetInSeconds: rate.resetInSeconds,
      retryAfterSeconds: 0,
    },
    release,
  };
}

export function buildRateLimitErrorResponse(
  check: ApiRateCheckResult,
  storeId: string
): NextResponse {
  const actionMap = {
    CONCURRENCY_LIMIT: "DEV_API_CONCURRENCY_EXCEEDED",
    DAILY_QUOTA: "DEV_API_DAILY_QUOTA_EXCEEDED",
    RATE_LIMIT: "DEV_API_RATE_LIMIT_EXCEEDED",
  } as const;
  const auditAction = actionMap[check.reason || "RATE_LIMIT"];

  try {
    dbManager.recordAuditLog(
      auditAction,
      storeId,
      "127.0.0.1",
      `Limit=${check.limit}/min, DailyRemaining=${check.dailyRemaining}, RetryAfter=${check.retryAfterSeconds}s`
    );
  } catch {
    // non-fatal
  }

  const message =
    check.reason === "CONCURRENCY_LIMIT"
      ? "Too many concurrent requests for this API key (max 2 concurrent connections)."
      : check.reason === "DAILY_QUOTA"
        ? "Daily API request quota exhausted for this key. Resets at 00:00 UTC."
        : "Rate limit exceeded. Please slow down your polling interval.";

  return NextResponse.json(
    {
      error: message,
      code:
        check.reason === "DAILY_QUOTA"
          ? "DAILY_QUOTA_EXCEEDED"
          : check.reason === "CONCURRENCY_LIMIT"
            ? "CONCURRENCY_LIMIT_EXCEEDED"
            : "RATE_LIMIT_EXCEEDED",
      limitPerMinute: check.limit,
      dailyQuota: check.dailyLimit,
      dailyRemaining: check.dailyRemaining,
      retryAfterSeconds: check.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(check.retryAfterSeconds),
        "X-RateLimit-Limit": String(check.limit),
        "X-RateLimit-Remaining": String(check.remaining),
        "X-RateLimit-Reset": String(check.resetInSeconds),
        "X-DailyQuota-Remaining": String(check.dailyRemaining),
      },
    }
  );
}
