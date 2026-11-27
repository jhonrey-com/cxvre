"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { resolveActiveSectionId } from "@/lib/utils/scrollSpy";

export interface LegalSection {
  id: string;
  title: string;
  content: React.ReactNode;
}

interface LegalDocumentShellProps {
  title: string;
  effectiveDate: string;
  summary: string;
  sections: LegalSection[];
  policySlug?: "privacy" | "terms" | "cookies" | "safety";
}

const LEGAL_NAV = [
  { href: "/legal/privacy", label: "Privacy Policy" },
  { href: "/legal/terms", label: "Terms of Use" },
  { href: "/legal/cookies", label: "Cookie & Local Storage Policy" },
  { href: "/legal/safety", label: "Platform Safety Guidelines" },
  { href: "/legal/takedown", label: "Takedown & Dispute Filing" },
];

export function LegalDocumentShell({
  title,
  effectiveDate,
  summary,
  sections,
  policySlug,
}: LegalDocumentShellProps) {
  const pathname = usePathname();
  const [liveTitle, setLiveTitle] = useState(title);
  const [liveEffectiveDate, setLiveEffectiveDate] = useState(effectiveDate);
  const [liveSections, setLiveSections] = useState<LegalSection[]>(sections);
  const [activeSectionId, setActiveSectionId] = useState<string>(sections[0]?.id || "");

  // Fetch optional live CMS override from Admin Policies CMS
  useEffect(() => {
    if (!policySlug) return;
    fetch(`/api/policies?slug=${encodeURIComponent(policySlug)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && data.policy && Array.isArray(data.policy.sections) && data.policy.sections.length > 0) {
          setLiveTitle(data.policy.title || title);
          setLiveEffectiveDate(data.policy.effectiveDate || effectiveDate);
          setLiveSections(
            data.policy.sections.map((s: { id: string; title: string; body: string }) => ({
              id: s.id,
              title: s.title,
              content: (
                <div className="space-y-3 whitespace-pre-line">
                  {s.body}
                </div>
              ),
            }))
          );
        }
      })
      .catch(() => {
        // Fallback cleanly to static baseline policy
      });
  }, [policySlug, title, effectiveDate]);

  const syncActiveSection = useCallback(() => {
    if (liveSections.length === 0) return;
    const positions = liveSections
      .map((s) => {
        const el = document.getElementById(s.id);
        return el ? { id: s.id, top: el.getBoundingClientRect().top } : null;
      })
      .filter((item): item is { id: string; top: number } => Boolean(item));

    if (positions.length === 0) return;

    const nextId = resolveActiveSectionId(
      positions,
      window.scrollY,
      window.innerHeight,
      document.documentElement.scrollHeight
    );
    if (nextId) {
      setActiveSectionId((prev) => (prev === nextId ? prev : nextId));
    }
  }, [liveSections]);

  // Top-synced rAF-throttled scroll-spy
  useEffect(() => {
    if (typeof window === "undefined" || liveSections.length === 0) return;

    let rafId: number | null = null;
    const handleScrollOrResize = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncActiveSection();
      });
    };

    syncActiveSection();
    window.addEventListener("scroll", handleScrollOrResize, { passive: true });
    window.addEventListener("resize", handleScrollOrResize, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScrollOrResize);
      window.removeEventListener("resize", handleScrollOrResize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [liveSections, syncActiveSection]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      <Navbar />

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        {/* Policy Navigation Strip */}
        <nav
          aria-label="Legal policy navigation"
          className="flex flex-wrap items-center gap-2 pb-8 mb-10 border-b border-stone-200 dark:border-white/[0.08]"
        >
          {LEGAL_NAV.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
                  isActive
                    ? "bg-stone-900 text-white dark:bg-[#F5F3EF] dark:text-[#0F0F0E]"
                    : "bg-stone-100 text-stone-600 hover:text-stone-900 dark:bg-white/[0.05] dark:text-stone-400 dark:hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
          {/* Left Sticky Scroll-Spy Table of Contents */}
          <aside className="lg:col-span-4">
            <div className="lg:sticky lg:top-24 space-y-6">
              <div className="space-y-2">
                <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
                  {liveTitle}
                </h1>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Effective Date: {liveEffectiveDate}
                </p>
              </div>

              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                {summary}
              </p>

              <div className="pt-4 border-t border-stone-200 dark:border-white/[0.08] space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                  Table of Contents
                </p>
                <ul className="space-y-1 text-xs border-l border-stone-200 dark:border-white/10">
                  {liveSections.map((sec, idx) => {
                    const isCurrent = activeSectionId === sec.id;
                    return (
                      <li key={sec.id}>
                        <a
                          href={`#${sec.id}`}
                          onClick={() => setActiveSectionId(sec.id)}
                          className={`transition-all flex items-baseline gap-2 py-1 pl-3 -ml-px border-l-2 ${
                            isCurrent
                              ? "border-[#C26D53] font-bold text-[#C26D53] dark:text-[#E89278]"
                              : "border-transparent text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white"
                          }`}
                        >
                          <span className="text-[10px] text-stone-400 dark:text-stone-500 tabular-nums">
                            {String(idx + 1).padStart(2, "0")}.
                          </span>
                          <span>{sec.title}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </aside>

          {/* Right Readable Content with Sticky Section Headings */}
          <article className="lg:col-span-8 space-y-10">
            {liveSections.map((sec, idx) => (
              <section
                key={sec.id}
                id={sec.id}
                className="scroll-mt-24 pb-8 border-b border-stone-200/70 dark:border-white/[0.06] last:border-b-0 space-y-4"
              >
                <h2 className="sticky top-16 md:top-20 z-10 bg-[#FAF8F5]/95 dark:bg-[#0F0F0E]/95 backdrop-blur-sm py-3 border-b border-stone-200/70 dark:border-white/[0.08] text-lg sm:text-xl font-display font-bold text-stone-900 dark:text-white">
                  {idx + 1}. {sec.title}
                </h2>
                <div className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed space-y-3 pt-1">
                  {sec.content}
                </div>
              </section>
            ))}
          </article>
        </div>
      </main>
    </div>
  );
}
