"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import type { HumanFallbackChallenge } from "@/lib/security/clientAntiBot";

interface HumanCheckFallbackCardProps {
  challenge: HumanFallbackChallenge;
  answer: string;
  onAnswerChange: (value: string) => void;
}

export function HumanCheckFallbackCard({
  challenge,
  answer,
  onAnswerChange,
}: HumanCheckFallbackCardProps) {
  return (
    <div className="p-3.5 rounded-2xl border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/20 space-y-2">
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>Quick Verification Check</span>
      </div>
      <p className="text-xs text-stone-700 dark:text-stone-300 font-medium">
        {challenge.prompt}
      </p>
      <input
        type="text"
        inputMode="numeric"
        value={answer}
        onChange={(e) => onAnswerChange(e.target.value)}
        placeholder="Enter your answer"
        className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-white/15 bg-white dark:bg-[#141312] text-sm text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C26D53]"
        required
      />
    </div>
  );
}
