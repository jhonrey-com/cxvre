"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export function RouteProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, setIsNavigating] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    // Finish progress bar on route change
    setProgress(100);
    const timeout = setTimeout(() => {
      setIsNavigating(false);
      setProgress(0);
    }, 250);

    return () => clearTimeout(timeout);
  }, [pathname, searchParams]);

  // Listen to custom navigation events or standard link clicks
  useEffect(() => {
    const handleLinkClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest("a");
      if (!target || !target.href) return;

      const url = new URL(target.href, window.location.origin);
      if (
        url.origin === window.location.origin &&
        url.pathname !== window.location.pathname &&
        !target.hasAttribute("download") &&
        target.target !== "_blank"
      ) {
        setIsNavigating(true);
        setProgress(30);
        setTimeout(() => setProgress(75), 150);
      }
    };

    document.addEventListener("click", handleLinkClick);
    return () => document.removeEventListener("click", handleLinkClick);
  }, []);

  if (!isNavigating && progress === 0) return null;

  return (
    <div
      className="fixed top-0 inset-x-0 h-[2.5px] z-[99999] pointer-events-none bg-transparent overflow-hidden"
      aria-hidden="true"
    >
      <div
        className="h-full bg-gradient-to-r from-[#C26D53] via-[#E07A5F] to-[#5B8266] transition-all duration-300 ease-out shadow-[0_0_8px_rgba(194,109,83,0.8)]"
        style={{
          width: `${progress}%`,
          opacity: progress === 100 ? 0 : 1,
          transitionProperty: "width, opacity",
        }}
      />
    </div>
  );
}

