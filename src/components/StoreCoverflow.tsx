"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import { Compass, Loader2 } from "lucide-react";
import { StoreListing } from "@/lib/schemas/store";
import { StoreCard } from "./StoreCard";
import { useI18n } from "@/lib/i18n";

interface StoreCoverflowProps {
  stores: StoreListing[];
  onBookClick: (store: StoreListing, promoCode?: string, originRect?: DOMRect | null) => void;
  onReportClick: (store: StoreListing) => void;
  onRecommendSimilar?: (store: StoreListing) => void;
  onHideStore?: (storeId: string) => void;
  onCategoryClick?: (category: string, isMulti: boolean) => void;
  hasMore?: boolean;
  onLoadMore?: () => void;
  loadingMore?: boolean;
  remainingCount?: number;
}

export function StoreCoverflow({
  stores,
  onBookClick,
  onReportClick,
  onRecommendSimilar,
  onHideStore,
  onCategoryClick,
  hasMore,
  onLoadMore,
  loadingMore,
  remainingCount,
}: StoreCoverflowProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  // Pointer drag tracking to suppress clicks during swipe gestures
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);
  const isVerticalScrollRef = useRef(false);

  // Pull-to-load-more overscroll state
  const [pullDistance, setPullDistance] = useState(0);
  const isAtEndRef = useRef(false);

  const totalCards = stores.length + (hasMore ? 1 : 0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let rafId: number | null = null;
    const updateActiveFromScroll = () => {
      const containerCenter = container.scrollLeft + container.clientWidth / 2;
      const children = Array.from(container.children) as HTMLElement[];
      let closestIdx = 0;
      let minDistance = Infinity;

      children.forEach((child, idx) => {
        // Exclude tail pull indicator if present
        if (child.dataset.role === "overscroll-spinner") return;
        const childCenter = child.offsetLeft + child.clientWidth / 2;
        const distance = Math.abs(containerCenter - childCenter);

        if (distance < minDistance) {
          minDistance = distance;
          closestIdx = idx;
        }
      });

      setActiveIndex(closestIdx);
      isAtEndRef.current =
        container.scrollLeft + container.clientWidth >= container.scrollHeight - 20 ||
        container.scrollLeft + container.clientWidth >= container.scrollWidth - 30;
    };

    const handleScroll = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateActiveFromScroll);
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      container.removeEventListener("scroll", handleScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [stores, hasMore]);

  const scrollToCard = useCallback((index: number) => {
    const container = containerRef.current;
    if (!container) return;

    const children = Array.from(container.children) as HTMLElement[];
    if (children[index]) {
      const child = children[index];
      const targetScrollLeft = child.offsetLeft - (container.clientWidth - child.clientWidth) / 2;
      container.scrollTo({
        left: targetScrollLeft,
        behavior: "smooth",
      });
      setActiveIndex(index);
    }
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    isDraggingRef.current = false;
    isVerticalScrollRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pointerStartRef.current) return;
    if (isVerticalScrollRef.current) return;

    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    // Touch Delta Disambiguation: if user is scrolling vertically down the page,
    // immediately release any carousel drag capture and permit vertical native window scrolling.
    if (!isDraggingRef.current) {
      if (absY > absX && absY > 8) {
        isVerticalScrollRef.current = true;
        setPullDistance(0);
        return;
      }
      if (absX > absY && absX > 6) {
        isDraggingRef.current = true;
      }
    }

    // Horizontal overscroll resistance check at tail
    if (isDraggingRef.current && isAtEndRef.current && dx < 0 && hasMore && !loadingMore) {
      const pulled = Math.min(Math.abs(dx) * 0.4, 80);
      setPullDistance(pulled);
    }
  };

  const handlePointerUp = () => {
    if (!isVerticalScrollRef.current && pullDistance > 45 && hasMore && !loadingMore && onLoadMore) {
      onLoadMore();
    }
    setPullDistance(0);
    pointerStartRef.current = null;
    isVerticalScrollRef.current = false;
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 120);
  };

  if (stores.length === 0) return null;

  return (
    <div className="relative w-full py-4 group/coverflow select-none">
      {/* Centered Store Count Above Showcase */}
      <div className="flex justify-center items-center mb-3">
        <span className="text-xs font-mono font-medium text-stone-500 dark:text-stone-400 bg-stone-100/90 dark:bg-white/[0.05] px-3.5 py-1 rounded-full border border-stone-200/60 dark:border-white/10 shadow-xs">
          {activeIndex + 1} / {totalCards}
        </span>
      </div>

      {/* Center-Stage Carousel Track with Exact Center Padding, Touch pan-y, and Mobile Peeking */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onClickCapture={(e) => {
          if (isDraggingRef.current) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
        className="relative flex gap-3 sm:gap-6 overflow-x-auto no-scrollbar py-4 px-[calc(50%-41vw)] sm:px-[calc(50%-210px)] snap-x snap-mandatory"
        style={{
          scrollSnapType: "x mandatory",
          touchAction: "pan-y pinch-zoom",
          WebkitOverflowScrolling: "touch",
        }}
      >
        {stores.map((store, index) => {
          const isCenter = index === activeIndex;

          return (
            <div
              key={store.id}
              onClick={() => {
                if (isDraggingRef.current) return;
                if (!isCenter) scrollToCard(index);
              }}
              className={`w-[82vw] max-w-[360px] sm:w-[420px] shrink-0 snap-center cursor-pointer transition-all duration-350 ease-out transform bg-transparent border-0 shadow-none p-0 overflow-visible mx-2 sm:mx-0 ${
                isCenter
                  ? "scale-100 opacity-100 z-10"
                  : "scale-[0.88] sm:scale-[0.92] opacity-65 hover:opacity-90 z-0"
              }`}
              style={{ scrollSnapAlign: "center" }}
            >
              <StoreCard
                store={store}
                onBookClick={onBookClick}
                onReportClick={onReportClick}
                onRecommendSimilar={onRecommendSimilar}
                onHideStore={onHideStore}
                onCategoryClick={onCategoryClick}
                isCenterStage={isCenter}
              />
            </div>
          );
        })}

        {/* Far-Right "Show More Places" Card inside carousel */}
        {hasMore && (
          <div
            onClick={() => {
              if (isDraggingRef.current) return;
              if (onLoadMore) onLoadMore();
            }}
            className={`w-[82vw] max-w-[360px] sm:w-[380px] shrink-0 snap-center bento-card p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:border-[#C26D53]/60 transition-all duration-350 ease-out transform group mx-2 sm:mx-0 ${
              activeIndex === stores.length
                ? "scale-100 opacity-100 border-[#C26D53]/40"
                : "scale-[0.88] sm:scale-[0.92] opacity-65 hover:opacity-90"
            }`}
          >
            <div className="w-16 h-16 rounded-full bg-stone-100 dark:bg-white/5 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform text-[#C26D53]">
              <Compass className="w-8 h-8" />
            </div>
            <h3 className="font-display font-bold text-lg text-stone-900 dark:text-white mb-1.5">
              {t("showMorePlaces")}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mb-6 max-w-xs">
              {remainingCount ? `${remainingCount} ${t("remainingPlaces")}` : "Discover more neighborhood favorites across the country."}
            </p>
            <button
              type="button"
              disabled={loadingMore}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full text-sm font-medium transition-all duration-200 bg-white text-stone-900 border border-stone-200/90 shadow-sm hover:bg-stone-50 hover:border-stone-300 dark:bg-stone-900 dark:text-stone-100 dark:border-stone-800 dark:hover:bg-stone-800/80 disabled:opacity-50 cursor-pointer"
            >
              {loadingMore ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading...</span>
                </div>
              ) : (
                <span>{t("showMorePlaces")}</span>
              )}
            </button>
          </div>
        )}

        {/* Tail Overscroll Rubber-Band Pull Indicator */}
        {pullDistance > 0 && hasMore && (
          <div
            data-role="overscroll-spinner"
            className="shrink-0 flex items-center justify-center px-4"
            style={{ width: `${pullDistance}px` }}
          >
            <div
              className="w-10 h-10 rounded-full border-2 border-stone-300 dark:border-stone-700 border-t-[#C26D53] flex items-center justify-center transition-transform"
              style={{
                transform: `rotate(${pullDistance * 4}deg) scale(${Math.min(1, pullDistance / 40)})`,
              }}
            >
              <Loader2 className="w-5 h-5 text-[#C26D53] animate-spin" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
