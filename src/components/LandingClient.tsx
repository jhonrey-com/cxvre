"use client";

import React, { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  LayoutGrid,
  GalleryHorizontal,
  RotateCcw,
  X,
  Compass,
  ChevronDown,
  Search,
} from "lucide-react";
import { StoreListing } from "@/lib/schemas/store";
import { Navbar } from "@/components/Navbar";
import { DockingSearch } from "@/components/DockingSearch";
import { StoreCard } from "@/components/StoreCard";
import { StoreCoverflow } from "@/components/StoreCoverflow";
import { BookingModal } from "@/components/BookingModal";
import { ReportListingModal } from "@/components/ReportListingModal";
import { useI18n } from "@/lib/i18n";
import { matchesStoreOmniSearch } from "@/lib/utils/search";
import { formatReferenceError } from "@/lib/errors/codes";
import { SectionErrorBoundary } from "@/components/ErrorBoundary";

// Skeleton loading rotating warm phrases
const LOADING_PHRASES = [
  "Find your new favs!",
  "Getting the nearest spots...",
  "Locating neighborhood gems...",
  "Discovering verified menus & perks...",
];

interface LandingClientProps {
  initialStores: StoreListing[];
  initialTotal: number;
  initialHasMore: boolean;
}

function ConsumerDiscoveryContent({ initialStores, initialTotal, initialHasMore }: LandingClientProps) {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [stores, setStores] = useState<StoreListing[]>(initialStores);
  const [totalCount, setTotalCount] = useState<number>(initialTotal);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [offset, setOffset] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(initialStores.length === 0);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const heroSearchRef = useRef<HTMLDivElement | null>(null);
  const isFirstFilterRunRef = useRef<boolean>(true);

  // Filters
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedPriceLevels, setSelectedPriceLevels] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"distance" | "price_asc" | "price_desc" | "rating" | "newest">("newest");
  const [selectedProvince, setSelectedProvince] = useState<string>("ALL");
  const [selectedCity, setSelectedCity] = useState<string>("ALL");
  const [selectedBarangay, setSelectedBarangay] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>(() => searchParams.get("q") || "");
  const [similarStore, setSimilarStore] = useState<StoreListing | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isGpsActive, setIsGpsActive] = useState<boolean>(false);
  const [isGpsLoading, setIsGpsLoading] = useState<boolean>(false);
  const [gpsCityName, setGpsCityName] = useState<string>("");
  const [phraseIndex, setPhraseIndex] = useState(0);

  useEffect(() => {
    if (!loading) return;
    const interval = setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % LOADING_PHRASES.length);
    }, 1800);
    return () => clearInterval(interval);
  }, [loading]);

  // Hidden Stores (Taste Intent)
  const [hiddenStoreIds, setHiddenStoreIds] = useState<string[]>([]);
  const [lastHiddenStore, setLastHiddenStore] = useState<StoreListing | null>(null);

  // View Mode: 'grid' or 'carousel' (Defaults to carousel on mobile, grid on desktop)
  const [viewMode, setViewMode] = useState<"grid" | "carousel">("grid");

  // Restore session state AND prioritize URL search parameters (?q=, ?categories=, ?city=)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const urlParams = new URLSearchParams(window.location.search);
    const urlQ = urlParams.get("q");
    const urlCategories = urlParams.get("categories");
    const urlCity = urlParams.get("city");

    try {
      const saved = sessionStorage.getItem("cxvre_discovery_state");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.categories && !urlCategories) setSelectedCategories(parsed.categories);
        if (parsed.province) setSelectedProvince(parsed.province);
        if (parsed.city && !urlCity) setSelectedCity(parsed.city);
        if (parsed.barangay) setSelectedBarangay(parsed.barangay);
        if (parsed.query && urlQ === null) setSearchQuery(parsed.query);
        if (parsed.viewMode && window.innerWidth >= 768) setViewMode(parsed.viewMode);
      }
    } catch {
      // ignore
    }

    if (urlQ !== null) {
      setSearchQuery(urlQ);
    }
    if (urlCategories) {
      setSelectedCategories(urlCategories.split(",").filter(Boolean));
    }
    if (urlCity) {
      setSelectedCity(urlCity);
    }
  }, []);

  // Listen to URL search parameter updates (e.g. from Navbar search)
  useEffect(() => {
    const urlQ = searchParams.get("q");
    if (urlQ !== null && urlQ !== searchQuery) {
      setSearchQuery(urlQ);
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handleCustomUrlSearch = (e: Event) => {
      const custom = e as CustomEvent<{ q?: string }>;
      if (custom.detail && typeof custom.detail.q === "string") {
        setSearchQuery(custom.detail.q);
      }
    };
    window.addEventListener("cxvre:url-search", handleCustomUrlSearch);
    return () => window.removeEventListener("cxvre:url-search", handleCustomUrlSearch);
  }, []);

  // Bi-directionally sync `searchQuery` back to URL `?q=` parameter (debounced)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const currentUrlQ = params.get("q") || "";
      const trimmed = searchQuery.trim();
      if (trimmed !== currentUrlQ) {
        if (trimmed) {
          params.set("q", trimmed);
        } else {
          params.delete("q");
        }
        const qs = params.toString();
        router.replace(qs ? `/?${qs}` : "/", { scroll: false });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, router]);

  // Persist session state on filter/mode/scroll change
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const state = {
        categories: selectedCategories,
        province: selectedProvince,
        city: selectedCity,
        barangay: selectedBarangay,
        query: searchQuery,
        viewMode,
        scrollY: window.scrollY,
      };
      sessionStorage.setItem("cxvre_discovery_state", JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [selectedCategories, selectedProvince, selectedCity, selectedBarangay, searchQuery, viewMode]);

  // Modals & Origin Tracking
  const [selectedStoreForBooking, setSelectedStoreForBooking] = useState<StoreListing | null>(null);
  const [selectedPromoCode, setSelectedPromoCode] = useState<string | undefined>(undefined);
  const [bookingOriginRect, setBookingOriginRect] = useState<DOMRect | null>(null);
  const [storeToReport, setStoreToReport] = useState<StoreListing | null>(null);

  // Fetch Stores
  const fetchStores = useCallback(
    async (currentOffset = 0, append = false) => {
      try {
        if (append) {
          setLoadingMore(true);
        } else {
          setLoading(true);
        }

        const params = new URLSearchParams();
        if (selectedCategories.length > 0) {
          params.set("categories", selectedCategories.join(","));
        }
        if (selectedPriceLevels.length > 0) {
          params.set("priceLevels", selectedPriceLevels.join(","));
        }
        if (sortBy && sortBy !== "newest") {
          params.set("sortBy", sortBy);
        }
        if (selectedProvince !== "ALL") params.set("province", selectedProvince);
        if (selectedCity !== "ALL") params.set("city", selectedCity);
        if (selectedBarangay !== "ALL") params.set("barangay", selectedBarangay);
        if (searchQuery.trim()) params.set("q", searchQuery.trim());
        if (similarStore) {
          params.set("category", similarStore.category);
          if (similarStore.city) params.set("q", similarStore.city);
        }
        if (userLocation) {
          params.set("lat", userLocation.lat.toString());
          params.set("lng", userLocation.lng.toString());
        }
        params.set("limit", "12");
        params.set("offset", currentOffset.toString());

        const res = await fetch(`/api/stores?${params.toString()}`);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} fetching stores`);
        }
        const data = await res.json();

        if (data.success) {
          if (append) {
            setStores((prev) => [...prev, ...data.stores]);
          } else {
            setStores(data.stores);
          }
          setTotalCount(data.total);
          setHasMore(data.hasMore);
          setOffset(data.offset);
        } else {
          formatReferenceError(new Error(data.error || "Failed to load stores"), {
            fallback: "CXV-NET-101",
            context: "LandingClient.fetchStores",
          });
        }
      } catch (err) {
        formatReferenceError(err, {
          fallback: "CXV-NET-101",
          context: "LandingClient.fetchStores",
        });
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [selectedCategories, selectedPriceLevels, sortBy, selectedProvince, selectedCity, selectedBarangay, searchQuery, similarStore, userLocation]
  );

  // IntersectionObserver for exact hero search docking in Navbar (header height = 72px)
  useEffect(() => {
    const el = heroSearchRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const docked = !entry.isIntersecting && entry.boundingClientRect.top < 72;
        window.dispatchEvent(
          new CustomEvent("cxvre:hero-search-visibility", { detail: { docked } })
        );
      },
      { rootMargin: "-72px 0px 0px 0px", threshold: 0 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (isFirstFilterRunRef.current) {
      isFirstFilterRunRef.current = false;
      const hasActiveFilters =
        selectedCategories.length > 0 ||
        selectedPriceLevels.length > 0 ||
        sortBy !== "newest" ||
        selectedProvince !== "ALL" ||
        selectedCity !== "ALL" ||
        selectedBarangay !== "ALL" ||
        searchQuery.trim().length > 0 ||
        Boolean(similarStore) ||
        Boolean(userLocation);
      if (!hasActiveFilters && initialStores.length > 0) {
        return;
      }
    }
    const timer = setTimeout(() => {
      fetchStores(0, false);
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchStores, initialStores.length, searchQuery, selectedBarangay, selectedCategories.length, selectedCity, selectedPriceLevels.length, selectedProvince, similarStore, sortBy, userLocation]);

  // Load More Handler
  const handleLoadMore = () => {
    const nextOffset = offset + 12;
    fetchStores(nextOffset, true);
  };

  // FLIP Physics View Mode Switcher
  const handleSwitchViewMode = (newMode: "grid" | "carousel") => {
    if (newMode === viewMode) return;

    // 1. First: Record starting rects of all visible cards
    const cardElements = document.querySelectorAll<HTMLElement>("[data-store-id]");
    const firstRects = new Map<string, DOMRect>();
    cardElements.forEach((el) => {
      const id = el.getAttribute("data-store-id");
      if (id) firstRects.set(id, el.getBoundingClientRect());
    });

    // 2. Invert & Play: Change mode and animate to new positions
    setViewMode(newMode);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const updatedCards = document.querySelectorAll<HTMLElement>("[data-store-id]");
        updatedCards.forEach((el) => {
          const id = el.getAttribute("data-store-id");
          if (!id) return;
          const first = firstRects.get(id);
          if (!first) return;
          const last = el.getBoundingClientRect();
          const dx = first.left - last.left;
          const dy = first.top - last.top;

          if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
            el.animate(
              [
                { transform: `translate3d(${dx}px, ${dy}px, 0)` },
                { transform: "translate3d(0, 0, 0)" },
              ],
              {
                duration: 350,
                easing: "cubic-bezier(0.16, 1, 0.3, 1)",
              }
            );
          }
        });
      });
    });
  };

  // GPS Near Me Trigger
  const handleToggleNearMe = () => {
    if (isGpsActive) {
      setUserLocation(null);
      setIsGpsActive(false);
      setGpsCityName("");
      return;
    }

    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser.");
      return;
    }

    setIsGpsLoading(true);
    setGpsCityName(t("findingLocation"));

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsGpsLoading(false);
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setIsGpsActive(true);
        setGpsCityName(t("nearMe"));
      },
      (err) => {
        setIsGpsLoading(false);
        console.warn("GPS error:", err);
        setGpsCityName("");
        alert("Could not access your location. Please check browser permissions.");
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  // Taste Actions: Hide Store & Undo
  const handleHideStore = (storeId: string) => {
    const store = stores.find((s) => s.id === storeId);
    if (store) {
      setLastHiddenStore(store);
      setHiddenStoreIds((prev) => [...prev, storeId]);
    }
  };

  const handleUndoHide = () => {
    if (lastHiddenStore) {
      setHiddenStoreIds((prev) => prev.filter((id) => id !== lastHiddenStore.id));
      setLastHiddenStore(null);
    }
  };

  // Taste Actions: Recommend Similar
  const handleRecommendSimilar = (store: StoreListing) => {
    setSimilarStore(store);
    setSelectedCategories([store.category]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // In-Card Category Click (Supports Ctrl/Cmd Multi-Select)
  const handleCategoryClick = (category: string, isMulti: boolean) => {
    setSimilarStore(null);
    if (isMulti) {
      setSelectedCategories((prev) =>
        prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]
      );
    } else {
      setSelectedCategories((prev) =>
        prev.length === 1 && prev[0] === category ? [] : [category]
      );
    }
  };

  // Booking Trigger with Origin Bounding Rect for Smooth Morphing
  const handleOpenBooking = (
    store: StoreListing,
    promoCode?: string,
    originRect?: DOMRect | null
  ) => {
    setSelectedStoreForBooking(store);
    setSelectedPromoCode(promoCode);
    setBookingOriginRect(originRect || null);
  };

  const visibleStores = stores.filter(
    (s) => !hiddenStoreIds.includes(s.id) && matchesStoreOmniSearch(s, searchQuery)
  );
  const remainingCount = Math.max(0, totalCount - (offset + visibleStores.length));

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      {/* 1. Header Navigation Bar */}
      <Navbar
        stores={stores}
        onSelectStoreToBook={(s) => handleOpenBooking(s)}
        externalSearchQuery={searchQuery}
        onExternalSearchChange={setSearchQuery}
      />

      {/* 2. Hero Section & In-Place Sticky Search with Popover Filter */}
      <section className="relative pt-10 sm:pt-14 pb-6 px-4 sm:px-6 lg:px-10 w-full max-w-[min(94vw,1560px)] mx-auto text-center space-y-6">
        <div className="space-y-3.5 max-w-2xl mx-auto">
          <h1 className="text-3xl sm:text-5xl font-display font-bold tracking-tight text-stone-900 dark:text-white leading-[1.1]">
            {t("heroTitle")}
          </h1>

          <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 max-w-xl mx-auto leading-relaxed">
            Book tables, gaming stations, study desks, laundry slots, and local services across the Philippines — directly with zero accounts or fees.
          </p>
        </div>

        {/* Scroll-Driven In-Place Docking Search with Cascading Filters */}
        <div ref={heroSearchRef}>
          <DockingSearch
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onGpsClick={handleToggleNearMe}
          isGpsActive={isGpsActive}
          isGpsLoading={isGpsLoading}
          gpsCityName={gpsCityName}
          selectedCategories={selectedCategories}
          onCategoriesChange={(cats) => {
            setSelectedCategories(cats);
            setSimilarStore(null);
          }}
          selectedPriceLevels={selectedPriceLevels}
          onPriceLevelsChange={(levels) => {
            setSelectedPriceLevels(levels);
            setSimilarStore(null);
          }}
          sortBy={sortBy}
          onSortByChange={(sort) => {
            setSortBy(sort);
            setSimilarStore(null);
          }}
          selectedProvince={selectedProvince}
          onProvinceChange={(prov) => {
            setSelectedProvince(prov);
            setSimilarStore(null);
          }}
          selectedCity={selectedCity}
          onCityChange={(city) => {
            setSelectedCity(city);
            setSimilarStore(null);
          }}
          selectedBarangay={selectedBarangay}
          onBarangayChange={(bgy) => {
            setSelectedBarangay(bgy);
            setSimilarStore(null);
          }}
        />
        </div>

        {/* Recommended Near You Quick Pills (City or GPS active) */}
        {(isGpsActive || (selectedCity && selectedCity !== "ALL")) && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Recommended near {gpsCityName || selectedCity}:
            </span>
            {["Cafe", "Laundry", "Co-Working", "Gaming", "Salon"].map((quickTag) => (
              <button
                key={quickTag}
                type="button"
                onClick={() => setSearchQuery(quickTag)}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-stone-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-stone-700 dark:text-stone-300 hover:border-[#C26D53]/60 transition cursor-pointer"
              >
                {quickTag}
              </button>
            ))}
          </div>
        )}

        {/* Active Search Query & "Clear search" Pill */}
        {searchQuery.trim().length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 animate-in fade-in duration-200">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#C26D53]/10 text-[#C26D53] border border-[#C26D53]/25">
              <Search className="w-3.5 h-3.5" />
              <span>
                Filtered by: <strong>&ldquo;{searchQuery.trim()}&rdquo;</strong>
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="ml-1 px-2 py-0.5 rounded-full bg-[#C26D53] text-white font-semibold text-[11px] hover:opacity-90 transition cursor-pointer"
              >
                Clear search
              </button>
            </div>
          </div>
        )}

        {/* Active "Similar To" Filter Chip */}
        {similarStore && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-[#5B8266]/10 text-[#5B8266] dark:text-[#6B9377] border border-[#5B8266]/20">
            <Compass className="w-3.5 h-3.5" />
            <span>
              {t("similarTo")} <strong>{similarStore.name}</strong> ({similarStore.category})
            </span>
            <button
              type="button"
              onClick={() => setSimilarStore(null)}
              className="p-0.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10"
              aria-label="Remove filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* 3. Controls Strip (Results Count & FLIP View Switcher) */}
      <section className="w-full max-w-[min(94vw,1560px)] mx-auto px-4 sm:px-6 lg:px-10 py-2 flex items-center justify-between border-b border-stone-200 dark:border-white/[0.06]">
        <div className="text-xs text-stone-500 dark:text-stone-400 font-medium">
          {loading ? (
            <span>{t("loadingPlaces")}</span>
          ) : (
            <span>
              {t("showingPlaces")} {visibleStores.length} {t("ofPlaces")} {totalCount} {t("placesCount")}
            </span>
          )}
        </div>

        {/* FLIP-Enabled View Switcher (Desktop/Tablet only; Mobile locked to Vertical Grid) */}
        <div className="hidden md:flex items-center gap-1 bg-stone-200/60 dark:bg-white/[0.06] p-1 rounded-full text-xs">
          <button
            type="button"
            onClick={() => handleSwitchViewMode("grid")}
            title={t("viewGrid")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full font-semibold transition cursor-pointer ${
              viewMode === "grid"
                ? "bg-white dark:bg-[#1C1B19] text-stone-900 dark:text-white shadow-xs"
                : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            {viewMode === "grid" && <span>{t("viewGrid")}</span>}
          </button>

          <button
            type="button"
            onClick={() => handleSwitchViewMode("carousel")}
            title={t("viewCarousel")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full font-semibold transition cursor-pointer ${
              viewMode === "carousel"
                ? "bg-white dark:bg-[#1C1B19] text-stone-900 dark:text-white shadow-xs"
                : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white"
            }`}
          >
            <GalleryHorizontal className="w-3.5 h-3.5" />
            {viewMode === "carousel" && <span>{t("viewCarousel")}</span>}
          </button>
        </div>
      </section>

      {/* 4. Main Feed Content */}
      <main className="w-full max-w-[min(94vw,1560px)] mx-auto px-4 sm:px-6 lg:px-10 py-8 flex-1">
        {loading && visibleStores.length === 0 ? (
          <div className="space-y-6">
            <div className="flex flex-col items-center justify-center py-10 text-center animate-in fade-in duration-300">
              <p className="text-xl sm:text-2xl font-display font-bold tracking-tight text-stone-900 dark:text-white bg-gradient-to-r from-stone-900 via-[#C26D53] to-stone-900 dark:from-white dark:via-[#E28D75] dark:to-white bg-clip-text text-transparent animate-pulse transition-all duration-700">
                {LOADING_PHRASES[phraseIndex]}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6 lg:gap-8">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div
                  key={n}
                  className="bento-card h-80 animate-pulse bg-stone-200/50 dark:bg-white/[0.03] rounded-3xl"
                />
              ))}
            </div>
          </div>
        ) : visibleStores.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center bg-stone-200/60 dark:bg-white/5">
              <Compass className="w-8 h-8 text-stone-400" />
            </div>
            <h3 className="text-lg font-display font-semibold text-stone-900 dark:text-white">
              {t("noStoresFound")}
            </h3>
            <p className="text-xs text-stone-500 max-w-sm mx-auto">
              {t("tryDifferentSearch")}
            </p>
          </div>
        ) : (
          <SectionErrorBoundary fallbackCode="CXV-UI-402" sectionTitle="Store Discovery Feed">
            {viewMode === "carousel" ? (
              <StoreCoverflow
                stores={visibleStores}
                onBookClick={handleOpenBooking}
                onReportClick={setStoreToReport}
                onRecommendSimilar={handleRecommendSimilar}
                onHideStore={handleHideStore}
                onCategoryClick={handleCategoryClick}
                hasMore={hasMore}
                onLoadMore={handleLoadMore}
                loadingMore={loadingMore}
                remainingCount={remainingCount}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6 lg:gap-8">
                {visibleStores.map((store) => (
                  <StoreCard
                    key={store.id}
                    store={store}
                    onBookClick={handleOpenBooking}
                    onReportClick={setStoreToReport}
                    onRecommendSimilar={handleRecommendSimilar}
                    onHideStore={handleHideStore}
                    onCategoryClick={handleCategoryClick}
                    isCenterStage={true}
                  />
                ))}
              </div>
            )}
          </SectionErrorBoundary>
        )}

        {/* 5. Pagination (for Grid View only, since Carousel displays it inside) */}
        {hasMore && viewMode !== "carousel" && (
          <div className="mt-12 mb-6 flex justify-center">
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full text-sm font-medium transition-all duration-200 bg-white text-stone-900 border border-stone-200/90 shadow-sm hover:bg-stone-50 hover:border-stone-300 dark:bg-stone-900 dark:text-stone-100 dark:border-stone-800 dark:hover:bg-stone-800/80 disabled:opacity-50 cursor-pointer"
            >
              {loadingMore ? (
                <>
                  <span className="w-4 h-4 border-2 border-stone-300 border-t-stone-700 dark:border-stone-700 dark:border-t-stone-200 rounded-full animate-spin" />
                  <span>Loading more places...</span>
                </>
              ) : (
                <>
                  <span>{t("showMorePlaces")}</span>
                  {remainingCount > 0 && (
                    <span className="bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400 px-2.5 py-0.5 rounded-full text-xs font-medium">
                      {remainingCount} {t("remainingPlaces")}
                    </span>
                  )}
                  <ChevronDown className="w-4 h-4 text-stone-500 dark:text-stone-400" />
                </>
              )}
            </button>
          </div>
        )}
      </main>

      {/* Undo Hidden Store Toast */}
      {lastHiddenStore && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-stone-900 text-white dark:bg-[#1A1918] dark:text-[#F5F3EF] border border-stone-800 dark:border-white/10 px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-3 text-xs animate-in slide-in-from-bottom-4">
          <span>{t("placeHidden")}</span>
          <button
            type="button"
            onClick={handleUndoHide}
            className="flex items-center gap-1 font-bold text-[#C26D53] hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t("undo")}</span>
          </button>
        </div>
      )}

      {/* Booking Concierge Drawer Modal with Origin Bounding Rect Morph */}
      {selectedStoreForBooking && (
        <SectionErrorBoundary fallbackCode="CXV-UI-404" sectionTitle="Booking Concierge">
          <BookingModal
            store={selectedStoreForBooking}
            isOpen={Boolean(selectedStoreForBooking)}
            onClose={() => {
              setSelectedStoreForBooking(null);
              setSelectedPromoCode(undefined);
              setBookingOriginRect(null);
            }}
            initialPromoCode={selectedPromoCode}
            originRect={bookingOriginRect}
          />
        </SectionErrorBoundary>
      )}

      {/* Report Listing (Safe Harbor Takedown) Modal */}
      {storeToReport && (
        <ReportListingModal
          storeId={storeToReport.id}
          storeName={storeToReport.name}
          isOpen={Boolean(storeToReport)}
          onClose={() => setStoreToReport(null)}
        />
      )}
    </div>
  );
}

export function LandingClient(props: LandingClientProps) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0F0F0E]" />}>
      <ConsumerDiscoveryContent {...props} />
    </Suspense>
  );
}
