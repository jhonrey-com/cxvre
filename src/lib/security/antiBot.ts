import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const CHALLENGE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MIN_DWELL_MS = 1500; // 1.5 seconds minimum human dwell time
const DEFAULT_POW_ZEROS = 4; // "0000" hex prefix (~65,536 hashes, ~150-250ms in Web Crypto)

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");

function getAntiBotSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.CXVRE_SIGNING_SECRET ||
    EPHEMERAL_FALLBACK_SECRET
  );
}

// Single-use nonce replay cache: nonce -> expiresAt
const usedNonces = new Map<string, number>();

// Burst rate tracker: key (ip or ip:storeId) -> array of timestamps
const burstWindows = new Map<string, number[]>();

function pruneMaps(now: number): void {
  if (usedNonces.size > 2000) {
    for (const [nonce, exp] of usedNonces.entries()) {
      if (exp < now) usedNonces.delete(nonce);
    }
  }
  if (burstWindows.size > 2000) {
    const cutoff = now - 120_000;
    for (const [key, stamps] of burstWindows.entries()) {
      const recent = stamps.filter((t) => t > cutoff);
      if (recent.length === 0) burstWindows.delete(key);
      else burstWindows.set(key, recent);
    }
  }
}

export interface AntiBotChallengePayload {
  nonce: string;
  issuedAt: number;
  expiresAt: number;
  difficulty: number;
  scope: string;
}

export interface SignedHumanFallback {
  prompt: string;
  token: string;
}

function signData(encoded: string): string {
  return crypto
    .createHmac("sha256", getAntiBotSecret())
    .update(encoded)
    .digest("base64url");
}

function verifySignedJson<T>(token: string): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = signData(encoded);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function createPoWChallenge(scope = "general", difficulty = DEFAULT_POW_ZEROS): {
  token: string;
  nonce: string;
  difficulty: number;
  issuedAt: number;
  expiresAt: number;
} {
  const now = Date.now();
  pruneMaps(now);
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload: AntiBotChallengePayload = {
    nonce,
    issuedAt: now,
    expiresAt: now + CHALLENGE_TTL_MS,
    difficulty,
    scope,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const token = `${encoded}.${signData(encoded)}`;
  return { token, nonce, difficulty, issuedAt: now, expiresAt: payload.expiresAt };
}

export function createHumanFallbackChallenge(): SignedHumanFallback {
  const now = Date.now();
  const mode = Math.random() < 0.5 ? "add" : "seq";
  let prompt = "";
  let answer = "";

  if (mode === "add") {
    const a = 3 + Math.floor(Math.random() * 9);
    const b = 2 + Math.floor(Math.random() * 8);
    prompt = `Quick check: What is ${a} + ${b}?`;
    answer = String(a + b);
  } else {
    const start = 2 + Math.floor(Math.random() * 5);
    const step = 2 + Math.floor(Math.random() * 3);
    prompt = `Quick check: What number comes next: ${start}, ${start + step}, ${start + step * 2}, ...?`;
    answer = String(start + step * 3);
  }

  const nonce = crypto.randomBytes(8).toString("hex");
  const payload = {
    nonce,
    answerHash: crypto.createHash("sha256").update(`${nonce}:${answer}`).digest("hex"),
    expiresAt: now + CHALLENGE_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return {
    prompt,
    token: `${encoded}.${signData(encoded)}`,
  };
}

export function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-client-ip") ||
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    "127.0.0.1"
  );
}

export interface AntiBotVerificationInput {
  req: NextRequest;
  scope: "booking" | "feedback" | "register";
  storeId?: string;
  honeypotValue?: unknown;
  powHeaderOrValue?: string | null;
  fallbackToken?: string | null;
  fallbackAnswer?: string | null;
  skipDwellCheck?: boolean;
}

export type AntiBotVerificationResult =
  | { ok: true }
  | { ok: false; response: NextResponse };

export function verifyAntiBotSubmission(
  input: AntiBotVerificationInput
): AntiBotVerificationResult {
  const now = Date.now();
  pruneMaps(now);

  // Layer 2a: Honeypot trap check
  if (typeof input.honeypotValue === "string" && input.honeypotValue.trim().length > 0) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Submission rejected by anti-spam filter." },
        { status: 400 }
      ),
    };
  }

  // Layer 3a: Burst cooldown check (per IP and per IP+store)
  const ip = getClientIp(input.req);
  const windowMs = 60_000;
  const ipKey = `ip:${input.scope}:${ip}`;
  const ipStamps = (burstWindows.get(ipKey) || []).filter((t) => t > now - windowMs);
  ipStamps.push(now);
  burstWindows.set(ipKey, ipStamps);

  let storeBurst = false;
  if (input.storeId) {
    const storeKey = `store:${ip}:${input.storeId}`;
    const storeStamps = (burstWindows.get(storeKey) || []).filter((t) => t > now - windowMs);
    storeStamps.push(now);
    burstWindows.set(storeKey, storeStamps);
    if (storeStamps.length > 6) {
      storeBurst = true;
    }
  }

  const isBursting = ipStamps.length > 10 || storeBurst;

  // If bursting and user already provided a valid human fallback answer, allow it through
  if (input.fallbackToken && input.fallbackAnswer) {
    const fb = verifySignedJson<{ nonce: string; answerHash: string; expiresAt: number }>(
      input.fallbackToken
    );
    if (!fb || fb.expiresAt < now || usedNonces.has(`fb:${fb.nonce}`)) {
      const nextFallback = createHumanFallbackChallenge();
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: "Verification expired. Please answer the quick check below.",
            requiresHumanCheck: true,
            humanChallenge: nextFallback,
          },
          { status: 428 }
        ),
      };
    }

    const answerDigest = crypto
      .createHash("sha256")
      .update(`${fb.nonce}:${input.fallbackAnswer.trim()}`)
      .digest("hex");

    if (answerDigest !== fb.answerHash) {
      const nextFallback = createHumanFallbackChallenge();
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: "Incorrect answer. Please try the quick check below.",
            requiresHumanCheck: true,
            humanChallenge: nextFallback,
          },
          { status: 428 }
        ),
      };
    }

    usedNonces.set(`fb:${fb.nonce}`, fb.expiresAt);
    return { ok: true };
  }

  if (isBursting) {
    const fallback = createHumanFallbackChallenge();
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Too many rapid requests. Please complete this quick check to continue.",
          requiresHumanCheck: true,
          humanChallenge: fallback,
        },
        { status: 429 }
      ),
    };
  }

  // Layer 1 + Layer 2b: Verify X-CXV-PoW token + solution + >= 1.5s dwell time
  const powRaw =
    input.powHeaderOrValue ||
    input.req.headers.get("x-cxv-pow") ||
    "";

  // Format: "<encoded>.<sig>:<counter>"
  const colonIdx = powRaw.lastIndexOf(":");
  if (colonIdx <= 0) {
    const fallback = createHumanFallbackChallenge();
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Security verification required. Please complete this quick check.",
          requiresHumanCheck: true,
          humanChallenge: fallback,
        },
        { status: 428 }
      ),
    };
  }

  const tokenPart = powRaw.slice(0, colonIdx);
  const counterPart = powRaw.slice(colonIdx + 1);
  const challenge = verifySignedJson<AntiBotChallengePayload>(tokenPart);

  if (
    !challenge ||
    challenge.expiresAt < now ||
    usedNonces.has(challenge.nonce) ||
    !/^\d{1,12}$/.test(counterPart)
  ) {
    const fallback = createHumanFallbackChallenge();
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Security challenge expired. Please complete this quick check.",
          requiresHumanCheck: true,
          humanChallenge: fallback,
        },
        { status: 428 }
      ),
    };
  }

  if (!input.skipDwellCheck && now - challenge.issuedAt < MIN_DWELL_MS) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Please take a moment to review the form before submitting." },
        { status: 429 }
      ),
    };
  }

  const digest = crypto
    .createHash("sha256")
    .update(`${challenge.nonce}:${counterPart}`)
    .digest("hex");
  const requiredPrefix = "0".repeat(Math.max(1, Math.min(6, challenge.difficulty)));

  if (!digest.startsWith(requiredPrefix)) {
    const fallback = createHumanFallbackChallenge();
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Security proof check failed. Please complete this quick check.",
          requiresHumanCheck: true,
          humanChallenge: fallback,
        },
        { status: 428 }
      ),
    };
  }

  usedNonces.set(challenge.nonce, challenge.expiresAt);
  return { ok: true };
}
