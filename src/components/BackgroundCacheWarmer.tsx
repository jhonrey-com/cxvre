"use client";

import { useEffect } from "react";

const WARM_ENDPOINTS = ["/api/cities/top", "/api/stores?limit=12"];

/**
 * Production-only Background Cache & Prefetch Engine.
 * Registers /sw.js and warms public discovery payloads & thumbnails on idle
 * so subsequent storefront transitions feel instantaneous.
 */
export function BackgroundCacheWarmer() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      return;
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const runWarmup = async () => {
      try {
        const results = await Promise.all(
          WARM_ENDPOINTS.map(async (url) => {
            const res = await fetch(url, { priority: "low" } as RequestInit);
            if (!res.ok) return null;
            return res.json().catch(() => null);
          })
        );

        // Warm visible store thumbnail URLs discovered in initial directory batch
        const storesPayload = results[1] as { stores?: Array<{ heroImage?: string }> } | null;
        if (storesPayload?.stores && typeof caches !== "undefined") {
          const cache = await caches.open("cxvre-static-v1");
          const imageUrls = storesPayload.stores
            .map((s) => s.heroImage)
            .filter((src): src is string => Boolean(src && src.startsWith("/")));

          for (const imgUrl of imageUrls.slice(0, 12)) {
            const existing = await cache.match(imgUrl);
            if (!existing) {
              fetch(imgUrl, { priority: "low" } as RequestInit)
                .then((res) => (res.ok ? cache.put(imgUrl, res) : undefined))
                .catch(() => undefined);
            }
          }
        }
      } catch {
        // Silent best-effort warmup
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === "function") {
      const idleId = win.requestIdleCallback(() => void runWarmup(), { timeout: 3500 });
      return () => {
        win.cancelIdleCallback?.(idleId);
      };
    }

    const timer = window.setTimeout(() => void runWarmup(), 1800);
    return () => window.clearTimeout(timer);
  }, []);

  return null;
}

