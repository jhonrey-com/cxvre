"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Compass, Ticket, Search, X, MapPin, Tag, Utensils, ArrowRight } from "lucide-react";
import { SavedPlacesDrawer } from "./SavedPlacesDrawer";
import { CustomerReservationModal } from "./CustomerReservationModal";
import { useI18n } from "@/lib/i18n";
import { StoreListing } from "@/lib/schemas/store";
import { buildOmniSuggestions, OmniSearchSuggestion } from "@/lib/utils/search";

interface NavbarProps {
  stores?: StoreListing[];
  onSelectStoreToBook?: (store: StoreListing) => void;
  onSearchClick?: () => void;
  externalSearchQuery?: string;
  onExternalSearchChange?: (q: string) => void;
}

export function Navbar({
  stores = [],
  onSelectStoreToBook,
  externalSearchQuery,
  onExternalSearchChange,
}: NavbarProps) {
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();

  const isLandingPage = pathname === "/";
  const [isCustomerDeskOpen, setIsCustomerDeskOpen] = useState(false);
  const [isScrolledPastHero, setIsScrolledPastHero] = useState(false);
  const [isDesktopSearchExpanded, setIsDesktopSearchExpanded] = useState(false);
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState(externalSearchQuery || "");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [fallbackStores, setFallbackStores] = useState<StoreListing[]>([]);
  const [mounted, setMounted] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const desktopInputRef = useRef<HTMLInputElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMounted(true);
    // Hydrate from URL ?q= if present on mount
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qParam = params.get("q");
      if (qParam) {
        setSearchQuery(qParam);
      }
    }
  }, []);

  // Sync with externalSearchQuery when provided by landing page
  useEffect(() => {
    if (externalSearchQuery !== undefined && externalSearchQuery !== searchQuery) {
      setSearchQuery(externalSearchQuery);
    }
  }, [externalSearchQuery, searchQuery]);

  // Fetch stores for omni-search autocomplete when on pages that don't pass `stores`
  useEffect(() => {
    if (stores.length === 0 && fallbackStores.length === 0) {
      fetch("/api/stores?limit=50")
        .then((res) => res.json())
        .then((data) => {
          if (data?.success && Array.isArray(data.stores)) {
            setFallbackStores(data.stores);
          }
        })
        .catch(() => {
          // ignore
        });
    }
  }, [stores.length, fallbackStores.length]);

  const activeStores = stores.length > 0 ? stores : fallbackStores;

  // Monitor hero search IntersectionObserver event on landing page
  useEffect(() => {
    if (!isLandingPage) {
      setIsScrolledPastHero(true);
      return;
    }
    setIsScrolledPastHero(false);
    const handleHeroVisibility = (e: Event) => {
      const custom = e as CustomEvent<{ docked: boolean }>;
      setIsScrolledPastHero(Boolean(custom.detail?.docked));
    };
    window.addEventListener("cxvre:hero-search-visibility", handleHeroVisibility);
    return () => {
      window.removeEventListener("cxvre:hero-search-visibility", handleHeroVisibility);
    };
  }, [isLandingPage]);

  // Debounce search query 200ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Click outside to collapse desktop inline search
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsDesktopSearchExpanded(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Autofocus desktop input when expanded
  useEffect(() => {
    if (isDesktopSearchExpanded) {
      setTimeout(() => desktopInputRef.current?.focus(), 60);
    } else {
      setHighlightedIndex(-1);
    }
  }, [isDesktopSearchExpanded]);

  // Autofocus mobile modal input when opened
  useEffect(() => {
    if (isMobileModalOpen) {
      setTimeout(() => mobileInputRef.current?.focus(), 60);
    } else {
      setHighlightedIndex(-1);
    }
  }, [isMobileModalOpen]);

  // Permanent on non-landing pages; visible on landing page once scrolled past hero (or always accessible on mobile)
  const shouldShowDockedSearch = !isLandingPage || isScrolledPastHero;

  const suggestions = useMemo(() => {
    if (!debouncedQuery || debouncedQuery.length < 1) return [];
    return buildOmniSuggestions(activeStores, debouncedQuery, 7);
  }, [debouncedQuery, activeStores]);

  const executeQueryNavigation = (q: string) => {
    const trimmed = q.trim();
    setIsDesktopSearchExpanded(false);
    setIsMobileModalOpen(false);
    if (onExternalSearchChange) {
      onExternalSearchChange(trimmed);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("cxvre:url-search", { detail: { q: trimmed } }));
    }
    if (trimmed) {
      router.push(`/?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/");
    }
  };

  const handleSelectSuggestion = (item: OmniSearchSuggestion) => {
    setIsDesktopSearchExpanded(false);
    setIsMobileModalOpen(false);
    if (item.type === "STORE" && item.storeId) {
      router.push(`/store/${item.storeId}`);
      return;
    }
    setSearchQuery(item.queryValue);
    executeQueryNavigation(item.queryValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setIsDesktopSearchExpanded(false);
      setIsMobileModalOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev < suggestions.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev > 0 ? prev - 1 : suggestions.length - 1
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < suggestions.length) {
        handleSelectSuggestion(suggestions[highlightedIndex]);
      } else {
        executeQueryNavigation(searchQuery);
      }
    }
  };

  const handleInputChange = (val: string) => {
    setSearchQuery(val);
    setHighlightedIndex(-1);
    if (isLandingPage && onExternalSearchChange) {
      onExternalSearchChange(val);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b backdrop-blur-xl transition-colors duration-200 bg-[#FAF8F5]/90 border-stone-200/80 text-stone-900 dark:bg-[#0F0F0E]/90 dark:border-white/[0.07] dark:text-[#F5F3EF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand / Logo */}
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-8 h-8 rounded-full flex items-center justify-center transition-transform group-hover:scale-105 bg-stone-900 text-white dark:bg-[#F5F3EF] dark:text-[#0F0F0E]">
              <Compass className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="font-display font-bold text-lg tracking-tight leading-none text-stone-900 dark:text-white">
                {t("brandName")}
              </span>
            </div>
          </Link>

          {/* Consumer Controls & Responsive Search */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <div
              className={`flex items-center transition-all duration-300 ease-out ${
                shouldShowDockedSearch
                  ? "opacity-100 scale-100 pointer-events-auto"
                  : "opacity-0 scale-95 pointer-events-none"
              }`}
              aria-hidden={!shouldShowDockedSearch}
            >
              <>
                {/* 1. MOBILE (< 768px): Magnifying Glass Trigger -> Centered Modal Dialog */}
                <button
                  type="button"
                  onClick={() => setIsMobileModalOpen(true)}
                  className="md:hidden flex items-center justify-center w-9 h-9 rounded-full border transition-all bg-stone-100 hover:bg-stone-200 border-stone-200 text-stone-700 dark:bg-[#1C1B19] dark:hover:bg-[#252421] dark:border-white/10 dark:text-stone-300 cursor-pointer shadow-xs"
                  aria-label="Open search dialog"
                  title="Search places, menu items, cities..."
                >
                  <Search className="w-4 h-4 text-[#C26D53]" />
                </button>

                {/* 2. DESKTOP (>= 768px): Left-Expanding Inline Search Bar */}
                <div ref={searchContainerRef} className="hidden md:flex relative items-center justify-end">
                  {isDesktopSearchExpanded ? (
                    <div className="relative flex items-center w-80 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]">
                      <input
                        ref={desktopInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => handleInputChange(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Search places, menu items, cities..."
                        className="w-full pl-9 pr-8 py-1.5 rounded-full text-xs bg-white dark:bg-[#1C1B19] text-stone-900 dark:text-[#F5F3EF] border border-stone-300 dark:border-white/20 shadow-md focus:outline-none focus:ring-2 focus:ring-[#C26D53]/40"
                      />
                      <Search className="w-3.5 h-3.5 text-[#C26D53] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <button
                        type="button"
                        onClick={() => {
                          if (searchQuery) {
                            handleInputChange("");
                          } else {
                            setIsDesktopSearchExpanded(false);
                          }
                        }}
                        className="p-1 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                        aria-label="Clear or close search"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsDesktopSearchExpanded(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition-all duration-300 bg-stone-100 hover:bg-stone-200 border-stone-200 text-stone-700 dark:bg-[#1C1B19] dark:hover:bg-[#252421] dark:border-white/10 dark:text-stone-300 animate-in fade-in zoom-in-95 cursor-pointer shadow-xs"
                      title="Search places, menu items, cities, amenities..."
                    >
                      <Search className="w-3.5 h-3.5 text-[#C26D53]" />
                      <span>{searchQuery ? `"${searchQuery.slice(0, 14)}"` : "Search..."}</span>
                    </button>
                  )}

                  {/* Desktop Autocomplete Dropdown Popover */}
                  {isDesktopSearchExpanded && searchQuery.trim().length > 0 && (
                    <div className="absolute right-0 top-full mt-2 w-80 bg-white/95 dark:bg-[#181716]/95 backdrop-blur-2xl rounded-2xl border border-stone-200 dark:border-white/10 shadow-2xl p-2 space-y-1 animate-in zoom-in-95 duration-200 z-50 text-left">
                      {suggestions.map((item, idx) => {
                        const isHighlighted = idx === highlightedIndex;
                        return (
                          <button
                            key={`${item.type}_${item.label}_${idx}`}
                            type="button"
                            onClick={() => handleSelectSuggestion(item)}
                            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition cursor-pointer ${
                              isHighlighted
                                ? "bg-stone-100 dark:bg-white/10 text-stone-900 dark:text-white"
                                : "hover:bg-stone-50 dark:hover:bg-white/5 text-stone-700 dark:text-stone-300"
                            }`}
                          >
                            {item.type === "STORE" && <Compass className="w-3.5 h-3.5 text-[#C26D53] shrink-0" />}
                            {item.type === "MENU_ITEM" && <Utensils className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                            {item.type === "CATEGORY" && <Tag className="w-3.5 h-3.5 text-[#5B8266] shrink-0" />}
                            {item.type === "LOCATION" && <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0" />}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate leading-tight">{item.label}</p>
                              {item.sublabel && (
                                <p className="text-[10px] text-stone-400 dark:text-stone-500 truncate leading-tight">
                                  {item.sublabel}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => executeQueryNavigation(searchQuery)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-[#C26D53] hover:bg-[#C26D53]/10 transition cursor-pointer"
                      >
                        <span className="truncate">Filter all places for &ldquo;{searchQuery.trim()}&rdquo;</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  )}
                </div>
              </>
            </div>

            {/* Customer Reception / Lookup Desk Button */}
            <button
              type="button"
              onClick={() => setIsCustomerDeskOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all duration-200 bg-stone-100 hover:bg-stone-200 border-stone-200 text-stone-700 dark:bg-[#1C1B19] dark:hover:bg-[#252421] dark:border-white/10 dark:text-stone-300 cursor-pointer"
              title="Look up your booking or check visit status"
            >
              <Ticket className="w-3.5 h-3.5 text-[#5B8266]" />
              <span className="hidden md:inline">Reception Desk</span>
            </button>

            <SavedPlacesDrawer
              stores={activeStores}
              onSelectStoreToBook={onSelectStoreToBook}
            />
          </div>
        </div>
      </header>

      {/* Dedicated Centered Mobile Search Modal Dialog (< 768px via React Portal) */}
      {mounted &&
        isMobileModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-start justify-center pt-16 px-4 animate-in fade-in duration-200"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsMobileModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Search places and menu items"
              className="w-full max-w-md bg-white dark:bg-[#181716] rounded-3xl border border-stone-200 dark:border-white/10 shadow-2xl p-4 space-y-3 animate-in zoom-in-95 duration-200"
            >
              <div className="flex items-center justify-between pb-1">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Discover Places & Menus
                </span>
                <button
                  type="button"
                  onClick={() => setIsMobileModalOpen(false)}
                  className="p-1.5 rounded-full bg-stone-100 dark:bg-white/10 text-stone-600 dark:text-stone-300 hover:bg-stone-200 transition cursor-pointer"
                  aria-label="Close search dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-stone-100 dark:bg-white/[0.06] rounded-2xl border border-stone-200/80 dark:border-white/10 focus-within:ring-2 focus-within:ring-[#C26D53]/40">
                <Search className="w-4 h-4 text-[#C26D53] shrink-0" />
                <input
                  ref={mobileInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Search stores, menu dishes, cities..."
                  className="w-full bg-transparent text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => handleInputChange("")}
                    className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Instant Mobile Autocomplete Suggestions */}
              {searchQuery.trim().length > 0 && (
                <div className="max-h-64 overflow-y-auto enterprise-scroll space-y-1 pt-1">
                  {suggestions.map((item, idx) => (
                    <button
                      key={`mob_${item.type}_${item.label}_${idx}`}
                      type="button"
                      onClick={() => handleSelectSuggestion(item)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-stone-100 dark:hover:bg-white/10 text-stone-800 dark:text-stone-200 transition cursor-pointer"
                    >
                      {item.type === "STORE" && <Compass className="w-4 h-4 text-[#C26D53] shrink-0" />}
                      {item.type === "MENU_ITEM" && <Utensils className="w-4 h-4 text-amber-600 shrink-0" />}
                      {item.type === "CATEGORY" && <Tag className="w-4 h-4 text-[#5B8266] shrink-0" />}
                      {item.type === "LOCATION" && <MapPin className="w-4 h-4 text-sky-500 shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{item.label}</p>
                        {item.sublabel && (
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                            {item.sublabel}
                          </p>
                        )}
                      </div>
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => executeQueryNavigation(searchQuery)}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#C26D53]/10 text-[#C26D53] font-semibold text-xs transition cursor-pointer"
                  >
                    <span className="truncate">Search all results for &ldquo;{searchQuery.trim()}&rdquo;</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsMobileModalOpen(false)}
                  className="px-4 py-1.5 rounded-full text-xs font-medium text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => executeQueryNavigation(searchQuery)}
                  className="px-4 py-1.5 rounded-full bg-stone-900 text-white dark:bg-[#F5F3EF] dark:text-[#0F0F0E] font-semibold text-xs cursor-pointer"
                >
                  Search Places
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Customer Reservation Management Modal */}
      <CustomerReservationModal
        isOpen={isCustomerDeskOpen}
        onClose={() => setIsCustomerDeskOpen(false)}
      />
    </>
  );
}
