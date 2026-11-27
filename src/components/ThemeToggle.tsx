"use client";

import React, { useId } from "react";
import { useTheme } from "./ThemeProvider";
import { useI18n } from "@/lib/i18n";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const { t } = useI18n();
  const maskId = useId();

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const x = e.clientX;
    const y = e.clientY;

    if (
      typeof document === "undefined" ||
      typeof (document as unknown as { startViewTransition?: unknown }).startViewTransition !== "function"
    ) {
      // Graceful GPU radial overlay fallback for browsers without View Transitions
      if (typeof window !== "undefined") {
        const overlay = document.createElement("div");
        overlay.style.position = "fixed";
        overlay.style.inset = "0";
        overlay.style.pointerEvents = "none";
        overlay.style.zIndex = "99999";
        overlay.style.background = theme === "light" ? "#0F0F0E" : "#FAF8F5";
        overlay.style.clipPath = `circle(0px at ${x}px ${y}px)`;
        overlay.style.willChange = "clip-path";
        document.body.appendChild(overlay);

        const endRadius = Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y)
        );

        const anim = overlay.animate(
          [
            { clipPath: `circle(0px at ${x}px ${y}px)`, opacity: 0.8 },
            { clipPath: `circle(${endRadius}px at ${x}px ${y}px)`, opacity: 1 },
          ],
          {
            duration: 350,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          }
        );

        toggleTheme();
        anim.onfinish = () => {
          overlay.remove();
        };
      } else {
        toggleTheme();
      }
      return;
    }

    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const doc = document as unknown as {
      startViewTransition: (cb: () => void) => { ready: Promise<void> };
    };

    const transition = doc.startViewTransition(() => {
      toggleTheme();
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 400,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      })
      .catch(() => {
        // Fallback already toggled
      });
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      title={theme === "light" ? t("switchThemeDark") : t("switchThemeLight")}
      aria-label="Toggle theme"
      className="flex items-center justify-center w-9 h-9 rounded-full border transition-all duration-200 bg-stone-100 hover:bg-stone-200 border-stone-200 text-stone-700 dark:bg-[#1C1B19] dark:hover:bg-[#252421] dark:border-stone-800/80 dark:text-stone-300 cursor-pointer shadow-sm active:scale-95"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          theme === "dark" ? "rotate-[90deg] text-amber-300" : "rotate-0 text-stone-700"
        }`}
      >
        <mask id={maskId}>
          <rect x="0" y="0" width="100%" height="100%" fill="white" />
          <circle
            cx={theme === "dark" ? "25" : "17"}
            cy={theme === "dark" ? "0" : "7"}
            r="7"
            fill="black"
            className="transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
          />
        </mask>
        <circle
          cx="12"
          cy="12"
          r={theme === "dark" ? "4.5" : "8"}
          fill="currentColor"
          mask={`url(#${maskId})`}
          className="transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
        />
        <g
          className={`origin-center transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
            theme === "dark" ? "scale-100 opacity-100" : "scale-0 opacity-0"
          }`}
          stroke="currentColor"
        >
          <line x1="12" y1="1" x2="12" y2="3" />
          <line x1="12" y1="21" x2="12" y2="23" />
          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <line x1="1" y1="12" x2="3" y2="12" />
          <line x1="21" y1="12" x2="23" y2="12" />
          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
        </g>
      </svg>
    </button>
  );
}

export function LanguageToggle() {
  const { locale, toggleLocale } = useI18n();

  return (
    <button
      type="button"
      onClick={toggleLocale}
      title="Switch Language (English / Filipino)"
      aria-label="Toggle language"
      className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold tracking-wider rounded-full border transition-all duration-200 bg-stone-100 hover:bg-stone-200 border-stone-200 text-stone-800 dark:bg-[#1C1B19] dark:hover:bg-[#252421] dark:border-stone-800/80 dark:text-stone-200 shadow-sm active:scale-95"
    >
      <span className={locale === "en" ? "text-stone-900 dark:text-white font-bold" : "text-stone-400 dark:text-stone-500"}>
        EN
      </span>
      <span className="text-stone-300 dark:text-stone-600">/</span>
      <span className={locale === "fil" ? "text-stone-900 dark:text-white font-bold" : "text-stone-400 dark:text-stone-500"}>
        FIL
      </span>
    </button>
  );
}
