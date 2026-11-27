"use client";

import React, { useState, useRef, useEffect } from "react";
import { Search, MapPin, X, SlidersHorizontal, ChevronDown, Check, RotateCcw } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import {
  PROVINCE_NAMES,
  getCitiesForProvince,
  getBarangaysForCity,
} from "@/lib/constants/philippines";

export interface DockingSearchProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onGpsClick: () => void;
  isGpsActive: boolean;
  isGpsLoading?: boolean;
  gpsCityName?: string;
  selectedCategories?: string[];
  onCategoriesChange?: (categories: string[]) => void;
  selectedPriceLevels?: string[];
  onPriceLevelsChange?: (levels: string[]) => void;
  sortBy?: "distance" | "price_asc" | "price_desc" | "rating" | "newest";
  onSortByChange?: (sort: "distance" | "price_asc" | "price_desc" | "rating" | "newest") => void;
  selectedProvince?: string;
  onProvinceChange?: (province: string) => void;
  selectedCity?: string;
  onCityChange?: (city: string) => void;
  selectedBarangay?: string;
  onBarangayChange?: (barangay: string) => void;
}

const CATEGORY_ITEMS = [
  { label: "Cafes", value: "CAFE" },
  { label: "Dining", value: "RESTAURANT" },
  { label: "Laundry & Dry Cleaning", value: "LAUNDRY" },
  { label: "Gaming & PC Cafe", value: "GAMING_CAFE" },
  { label: "Co-Working & Study", value: "COWORKING" },
  { label: "Barbershop & Salon", value: "SALON" },
  { label: "Auto Care & Repair", value: "AUTOMOTIVE" },
  { label: "Wellness & Clinic", value: "HEALTH_WELLNESS" },
  { label: "Specialty Retail", value: "RETAIL" },
  { label: "Studio", value: "STUDIO" },
];

const PRICE_LEVEL_OPTIONS = ["₱", "₱₱", "₱₱₱", "₱₱₱₱"];

const SORT_OPTIONS: Array<{ label: string; value: "distance" | "price_asc" | "price_desc" | "rating" | "newest" }> = [
  { label: "Newest", value: "newest" },
  { label: "Distance", value: "distance" },
  { label: "Top Rated", value: "rating" },
  { label: "Price: Low to High", value: "price_asc" },
  { label: "Price: High to Low", value: "price_desc" },
];

export function DockingSearch({
  searchQuery,
  onSearchChange,
  onGpsClick,
  isGpsActive,
  isGpsLoading = false,
  gpsCityName,
  selectedCategories = [],
  onCategoriesChange,
  selectedPriceLevels = [],
  onPriceLevelsChange,
  sortBy = "newest",
  onSortByChange,
  selectedProvince = "ALL",
  onProvinceChange,
  selectedCity = "ALL",
  onCityChange,
  selectedBarangay = "ALL",
  onBarangayChange,
}: DockingSearchProps) {
  const { t } = useI18n();
  const [isRippling, setIsRippling] = useState(false);
  const [showFilterPopover, setShowFilterPopover] = useState(false);
  const [isScrolledPastHero, setIsScrolledPastHero] = useState(false);
  const [isSearchOverlayOpen, setIsSearchOverlayOpen] = useState(false);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const filterBtnRef = useRef<HTMLButtonElement | null>(null);
  const overlayInputRef = useRef<HTMLInputElement | null>(null);

  // Monitor scroll position to morph hero search bar
  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY || document.documentElement.scrollTop;
      setIsScrolledPastHero(scrollY > 240);
    };

    const handleOpenOverlay = () => {
      setIsSearchOverlayOpen(true);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("cxvre:open-search", handleOpenOverlay);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("cxvre:open-search", handleOpenOverlay);
    };
  }, []);

  // Autofocus input when search overlay opens
  useEffect(() => {
    if (isSearchOverlayOpen) {
      setTimeout(() => overlayInputRef.current?.focus(), 80);
    }
  }, [isSearchOverlayOpen]);

  // Handle ESC key to dismiss overlay or popover
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showFilterPopover) setShowFilterPopover(false);
        if (isSearchOverlayOpen) setIsSearchOverlayOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showFilterPopover, isSearchOverlayOpen]);

  // Close filter popover on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node) &&
        filterBtnRef.current &&
        !filterBtnRef.current.contains(e.target as Node)
      ) {
        setShowFilterPopover(false);
      }
    }

    if (showFilterPopover) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showFilterPopover]);

  const handleGpsTrigger = () => {
    setIsRippling(true);
    setTimeout(() => setIsRippling(false), 950);
    onGpsClick();
  };

  const hasActiveFilters =
    (selectedCategories && selectedCategories.length > 0) ||
    (selectedPriceLevels && selectedPriceLevels.length > 0) ||
    (sortBy && sortBy !== "newest") ||
    (selectedProvince && selectedProvince !== "ALL") ||
    (selectedCity && selectedCity !== "ALL") ||
    (selectedBarangay && selectedBarangay !== "ALL");

  const toggleCategory = (catVal: string) => {
    if (!onCategoriesChange) return;
    if (selectedCategories.includes(catVal)) {
      onCategoriesChange(selectedCategories.filter((c) => c !== catVal));
    } else {
      onCategoriesChange([...selectedCategories, catVal]);
    }
  };

  const togglePriceLevel = (price: string) => {
    if (!onPriceLevelsChange) return;
    if (selectedPriceLevels.includes(price)) {
      onPriceLevelsChange(selectedPriceLevels.filter((p) => p !== price));
    } else {
      onPriceLevelsChange([...selectedPriceLevels, price]);
    }
  };

  const handleResetFilters = () => {
    if (onCategoriesChange) onCategoriesChange([]);
    if (onPriceLevelsChange) onPriceLevelsChange([]);
    if (onSortByChange) onSortByChange("newest");
    if (onProvinceChange) onProvinceChange("ALL");
    if (onCityChange) onCityChange("ALL");
    if (onBarangayChange) onBarangayChange("ALL");
  };

  const availableCities =
    selectedProvince && selectedProvince !== "ALL"
      ? getCitiesForProvince(selectedProvince)
      : [];

  const availableBarangays =
    selectedProvince && selectedProvince !== "ALL" && selectedCity && selectedCity !== "ALL"
      ? getBarangaysForCity(selectedProvince, selectedCity)
      : [];

  return (
    <>
      {/* 1. Main In-Place Sticky Hero Search Bar */}
      <div className="sticky top-4 z-30 w-full max-w-2xl mx-auto px-2">
        <div
          className={`relative flex items-center bg-white/95 dark:bg-[#171615]/95 backdrop-blur-xl rounded-full border border-stone-200 dark:border-white/10 shadow-md hover:shadow-lg transition-all duration-300 p-1.5 pl-4 gap-2 ${
            isScrolledPastHero ? "opacity-30 pointer-events-none sm:opacity-100 sm:pointer-events-auto" : "opacity-100"
          }`}
        >
          <Search className="w-5 h-5 text-stone-400 shrink-0 mr-1 z-20" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="w-full bg-transparent text-sm text-stone-900 dark:text-[#F5F3EF] placeholder:text-stone-400 focus:outline-none z-20 min-w-0"
          />

          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="p-1 rounded-full text-stone-400 hover:text-stone-600 dark:hover:text-white mr-1 z-20 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* Near Me Tactile Button with Dual-Layer Morphing Pin <-> Loader */}
          <button
            type="button"
            onClick={handleGpsTrigger}
            disabled={isGpsLoading}
            className={`relative flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold tracking-wide transition-all shrink-0 z-20 cursor-pointer ${
              isGpsActive
                ? "bg-[#5B8266] text-white shadow-sm"
                : "bg-stone-100 hover:bg-stone-200 text-stone-700 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] dark:text-stone-300"
            }`}
          >
            <span className="w-4 h-4 relative inline-flex items-center justify-center shrink-0" aria-hidden="true">
              <MapPin
                className={`w-3.5 h-3.5 absolute inset-0 m-auto transition-all duration-300 ease-out ${
                  isGpsLoading || isRippling
                    ? "opacity-0 scale-50 -rotate-45 pointer-events-none"
                    : "opacity-100 scale-100 rotate-0"
                }`}
              />
              <svg
                className={`w-3.5 h-3.5 absolute inset-0 m-auto animate-spin text-current transition-all duration-300 ease-out ${
                  isGpsLoading || isRippling
                    ? "opacity-100 scale-100 pointer-events-none"
                    : "opacity-0 scale-75 pointer-events-none"
                }`}
                viewBox="0 0 24 24"
                fill="none"
              >
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
            </span>
            <span className="hidden sm:inline">{gpsCityName || t("nearMe")}</span>
            <span className="sm:hidden">{isGpsActive ? "Near" : "GPS"}</span>
          </button>

          {/* Vector Filter Button */}
          <button
            ref={filterBtnRef}
            type="button"
            onClick={() => setShowFilterPopover(!showFilterPopover)}
            className={`p-2 rounded-full border transition-all shrink-0 z-20 cursor-pointer relative ${
              hasActiveFilters || showFilterPopover
                ? "bg-stone-900 text-white border-stone-900 dark:bg-white dark:text-black dark:border-white shadow-sm"
                : "border-stone-200 dark:border-white/10 hover:border-stone-400 text-stone-600 dark:text-stone-300 bg-stone-100/60 dark:bg-white/[0.04]"
            }`}
            title={t("filtersLabel")}
            aria-label="Filter places"
          >
            <SlidersHorizontal className="w-4 h-4" />
            {hasActiveFilters && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#C26D53]" />
            )}
          </button>
        </div>

        {/* Vector Filter Popover Dropdown */}
        {showFilterPopover && (
          <div
            ref={popoverRef}
            className="absolute right-4 top-full mt-2 w-80 sm:w-96 max-h-[85vh] overflow-y-auto enterprise-scroll bg-white/95 dark:bg-[#181716]/95 backdrop-blur-2xl rounded-3xl border border-stone-200 dark:border-white/10 shadow-2xl p-5 space-y-4 animate-in zoom-in-95 duration-200 z-50 text-left"
          >
            <div className="flex items-center justify-between pb-2 border-b border-stone-100 dark:border-white/10">
              <h4 className="text-xs font-bold uppercase tracking-wider text-stone-800 dark:text-stone-200">
                {t("filtersLabel")}
              </h4>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="flex items-center gap-1 text-[11px] font-semibold text-[#C26D53] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{t("clearFilters")}</span>
                </button>
              )}
            </div>

            {/* Sort Order Selector */}
            {onSortByChange && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block">
                  Sort Places By
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {SORT_OPTIONS.map((opt) => {
                    const isSelected = sortBy === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onSortByChange(opt.value)}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-medium text-left transition border cursor-pointer ${
                          isSelected
                            ? "bg-stone-900 text-white border-stone-900 dark:bg-white dark:text-black dark:border-white shadow-xs"
                            : "bg-stone-50 hover:bg-stone-100 border-stone-200 text-stone-700 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] dark:border-white/10 dark:text-stone-300"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Price Level Filter */}
            {onPriceLevelsChange && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block">
                  Price Level
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {PRICE_LEVEL_OPTIONS.map((price) => {
                    const isSelected = selectedPriceLevels.includes(price);
                    return (
                      <button
                        key={price}
                        type="button"
                        onClick={() => togglePriceLevel(price)}
                        className={`py-1.5 rounded-xl text-xs font-bold text-center transition border cursor-pointer ${
                          isSelected
                            ? "bg-stone-900 text-white border-stone-900 dark:bg-white dark:text-black dark:border-white shadow-xs"
                            : "bg-stone-50 hover:bg-stone-100 border-stone-200 text-stone-700 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] dark:border-white/10 dark:text-stone-300"
                        }`}
                      >
                        {price}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cascading Location Hierarchy (Province -> City -> Barangay) */}
            <div className="space-y-3 pt-1 border-t border-stone-100 dark:border-white/10">
              {/* Province Selector */}
              <div>
                <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                  {t("filterProvince")}
                </label>
                <div className="relative">
                  <select
                    value={selectedProvince}
                    onChange={(e) => {
                      if (onProvinceChange) onProvinceChange(e.target.value);
                      if (onCityChange) onCityChange("ALL");
                      if (onBarangayChange) onBarangayChange("ALL");
                    }}
                    className="w-full appearance-none pl-3 pr-8 py-2 text-xs rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-white/[0.04] text-stone-900 dark:text-stone-100 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">{t("allProvinces")}</option>
                    {PROVINCE_NAMES.map((prov) => (
                      <option key={prov} value={prov} className="bg-white dark:bg-[#181716]">
                        {prov}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* City Selector (Cascades from Province) */}
              {availableCities.length > 0 && (
                <div>
                  <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    {t("filterCity")}
                  </label>
                  <div className="relative">
                    <select
                      value={selectedCity}
                      onChange={(e) => {
                        if (onCityChange) onCityChange(e.target.value);
                        if (onBarangayChange) onBarangayChange("ALL");
                      }}
                      className="w-full appearance-none pl-3 pr-8 py-2 text-xs rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-white/[0.04] text-stone-900 dark:text-stone-100 focus:outline-none cursor-pointer"
                    >
                      <option value="ALL">{t("allCities")}</option>
                      {availableCities.map((city) => (
                        <option key={city} value={city} className="bg-white dark:bg-[#181716]">
                          {city}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              )}

              {/* Barangay Selector (Cascades from City) */}
              {availableBarangays.length > 0 && (
                <div>
                  <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                    {t("filterBarangay")}
                  </label>
                  <div className="relative">
                    <select
                      value={selectedBarangay}
                      onChange={(e) => {
                        if (onBarangayChange) onBarangayChange(e.target.value);
                      }}
                      className="w-full appearance-none pl-3 pr-8 py-2 text-xs rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-white/[0.04] text-stone-900 dark:text-stone-100 focus:outline-none cursor-pointer"
                    >
                      <option value="ALL">{t("allBarangays")}</option>
                      {availableBarangays.map((bgy) => (
                        <option key={bgy} value={bgy} className="bg-white dark:bg-[#181716]">
                          {bgy}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              )}
            </div>

            {/* Multi-Category Selector */}
            <div className="space-y-1.5 pt-1 border-t border-stone-100 dark:border-white/10">
              <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block">
                {t("multiCategories")}
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto enterprise-scroll py-0.5">
                {CATEGORY_ITEMS.map((cat) => {
                  const isSelected = selectedCategories.includes(cat.value);
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => toggleCategory(cat.value)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition flex items-center gap-1.5 border cursor-pointer ${
                        isSelected
                          ? "bg-stone-900 text-white border-stone-900 dark:bg-white dark:text-black dark:border-white shadow-xs"
                          : "bg-stone-100 hover:bg-stone-200 border-stone-200 text-stone-700 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] dark:border-white/10 dark:text-stone-300"
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 shrink-0" />}
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Popover Footer Action */}
            <div className="pt-3 border-t border-stone-100 dark:border-white/10 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowFilterPopover(false)}
                className="px-4 py-2 rounded-full btn-alabaster font-semibold text-xs shadow-sm cursor-pointer"
              >
                {t("applyFilters")}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. Centered Search Overlay (Triggered by shortcut) */}
      {isSearchOverlayOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-start justify-center pt-20 px-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSearchOverlayOpen(false);
          }}
        >
          <div className="w-full max-w-xl bg-white dark:bg-[#181716] rounded-3xl border border-stone-200 dark:border-white/10 shadow-2xl p-4 space-y-3 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 px-3 py-2 bg-stone-100 dark:bg-white/[0.05] rounded-2xl border border-stone-200/80 dark:border-white/10">
              <Search className="w-5 h-5 text-stone-400 shrink-0" />
              <input
                ref={overlayInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="w-full bg-transparent text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between pt-1 px-1 text-xs">
              <span className="text-stone-500 dark:text-stone-400">
                Press <kbd className="px-1.5 py-0.5 rounded bg-stone-200 dark:bg-white/10 font-mono text-[10px]">ESC</kbd> to close
              </span>
              <button
                type="button"
                onClick={() => setIsSearchOverlayOpen(false)}
                className="px-4 py-1.5 rounded-full btn-alabaster font-semibold text-xs cursor-pointer"
              >
                {t("closeButton")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
