"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sha256Hex } from "@/lib/crypto/e2ee";

export interface ChallengeState {
  token: string;
  nonce: string;
  difficulty: number;
  issuedAt: number;
}

export interface HumanFallbackChallenge {
  prompt: string;
  token: string;
}

async function computeSha256Hex(input: string): Promise<string> {
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const bytes = new TextEncoder().encode(input);
    const buf = await window.crypto.subtle.digest("SHA-256", bytes);
    const arr = new Uint8Array(buf);
    let hex = "";
    for (let i = 0; i < arr.length; i++) {
      hex += arr[i].toString(16).padStart(2, "0");
    }
    return hex;
  }
  return sha256Hex(input);
}

export async function solvePoWChallenge(challenge: ChallengeState): Promise<string> {
  const prefix = "0".repeat(Math.max(1, Math.min(6, challenge.difficulty)));
  let counter = 0;
  // Yield briefly every 1500 iterations so the UI stays responsive
  while (counter < 2_000_000) {
    const hash = await computeSha256Hex(`${challenge.nonce}:${counter}`);
    if (hash.startsWith(prefix)) {
      return `${challenge.token}:${counter}`;
    }
    counter++;
    if (counter % 1500 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  throw new Error("Proof-of-work timeout");
}

export function useAntiBotProtection(scope: "booking" | "feedback" | "register", enabled = true) {
  const [honeypot, setHoneypot] = useState("");
  const [humanChallenge, setHumanChallenge] = useState<HumanFallbackChallenge | null>(null);
  const [humanAnswer, setHumanAnswer] = useState("");
  const challengeRef = useRef<ChallengeState | null>(null);
  const solvedHeaderRef = useRef<string | null>(null);
  const solvingPromiseRef = useRef<Promise<string | null> | null>(null);

  const fetchAndSolve = useCallback(async (): Promise<string | null> => {
    try {
      const res = await fetch(`/api/security/challenge?scope=${encodeURIComponent(scope)}`, {
        cache: "no-store",
      });
      if (!res.ok) return null;
      const data = (await res.json()) as Partial<ChallengeState> & { success?: boolean };
      if (!data.token || !data.nonce || !data.difficulty) return null;
      const ch: ChallengeState = {
        token: data.token,
        nonce: data.nonce,
        difficulty: data.difficulty,
        issuedAt: data.issuedAt || Date.now(),
      };
      challengeRef.current = ch;
      const solved = await solvePoWChallenge(ch);
      solvedHeaderRef.current = solved;
      return solved;
    } catch {
      return null;
    }
  }, [scope]);

  useEffect(() => {
    if (!enabled) return;
    solvedHeaderRef.current = null;
    solvingPromiseRef.current = fetchAndSolve();
  }, [enabled, fetchAndSolve]);

  const getSubmissionSecurity = useCallback(async (): Promise<{
    powHeader: string | null;
    honeypot: string;
    fallbackToken?: string;
    fallbackAnswer?: string;
  }> => {
    if (humanChallenge && humanAnswer.trim()) {
      return {
        powHeader: solvedHeaderRef.current,
        honeypot,
        fallbackToken: humanChallenge.token,
        fallbackAnswer: humanAnswer.trim(),
      };
    }

    let pow = solvedHeaderRef.current;
    if (!pow && solvingPromiseRef.current) {
      pow = await solvingPromiseRef.current;
    }
    if (!pow) {
      pow = await fetchAndSolve();
    }

    return {
      powHeader: pow,
      honeypot,
    };
  }, [fetchAndSolve, honeypot, humanAnswer, humanChallenge]);

  const handleChallengeResponse = useCallback(
    (data: { requiresHumanCheck?: boolean; humanChallenge?: HumanFallbackChallenge }) => {
      if (data?.requiresHumanCheck && data.humanChallenge) {
        setHumanChallenge(data.humanChallenge);
        setHumanAnswer("");
        return true;
      }
      return false;
    },
    []
  );

  const resetChallenge = useCallback(() => {
    solvedHeaderRef.current = null;
    setHumanChallenge(null);
    setHumanAnswer("");
    solvingPromiseRef.current = fetchAndSolve();
  }, [fetchAndSolve]);

  return {
    honeypot,
    setHoneypot,
    humanChallenge,
    humanAnswer,
    setHumanAnswer,
    getSubmissionSecurity,
    handleChallengeResponse,
    resetChallenge,
  };
}
