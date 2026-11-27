"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MapPin,
  Clock,
  Tag,
  Star,
  Globe,
  MoreVertical,
  Bookmark,
  ThumbsDown,
  Compass,
  ChevronLeft,
  ChevronRight,
  Flag,
  Share2,
  Check,
} from "lucide-react";
import { StoreListing, StorePhoto, getPhotoUrl, getPhotoAlt, normalizeSeatingStatus } from "@/lib/schemas/store";
import { getIndustryAvailabilityLabel } from "@/lib/industry";
import { useI18n } from "@/lib/i18n";
import { toggleSaveStore, getSavedStoreIds } from "./SavedPlacesDrawer";
import { PhotoLightbox } from "./PhotoLightbox";

interface StoreCardProps {
  store: StoreListing;
  onBookClick?: (store: StoreListing, promoCode?: string, originRect?: DOMRect | null) => void;
  onReportClick?: (store: StoreListing) => void;
  onRecommendSimilar?: (store: StoreListing) => void;
  onHideStore?: (storeId: string) => void;
  onCategoryClick?: (category: string, isMulti: boolean) => void;
  isCenterStage?: boolean; // For Coverflow 3D Carousel
  hideBookCta?: boolean; // If true, omits booking CTA (used on store profile nearby recommendations)
}

function formatCategoryName(category: string): string {
  const map: Record<string, string> = {
    RESTAURANT: "Restaurant",
    CAFE: "Café",
    LAUNDRY: "Laundry",
    GAMING_CAFE: "Gaming Cafe",
    COWORKING: "Co-Working",
    SALON: "Salon & Barber",
    RETAIL: "Specialty Retail",
    HEALTH_WELLNESS: "Wellness & Clinic",
    SERVICES: "Local Services",
    AUTOMOTIVE: "Auto Care",
    STUDIO: "Studio",
    OTHER: "Specialty",
  };
  return map[category] || category.replace(/_/g, " ");
}

export function StoreCard({
  store,
  onBookClick,
  onReportClick,
  onRecommendSimilar,
  onHideStore,
  onCategoryClick,
  isCenterStage = true,
  hideBookCta = false,
}: StoreCardProps) {
  const router = useRouter();
  const { t } = useI18n();

  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [showTasteMenu, setShowTasteMenu] = useState(false);
  const [isSaved, setIsSaved] = useState(() => getSavedStoreIds().includes(store.id));
  const [copiedToast, setCopiedToast] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const tasteMenuRef = useRef<HTMLDivElement | null>(null);

  const unitLabel = store.reservationUnitLabel && store.reservationUnitLabel !== "Table"
    ? `${store.reservationUnitLabel}s`
    : "Tables";

  const normalizedStatus = normalizeSeatingStatus(store.liveSeatingStatus);
  const industryLabel = getIndustryAvailabilityLabel(
    store.category,
    normalizedStatus,
    store.reservationUnitLabel
  );

  const seatingConfig: Record<string, { label: string; dotClass: string; bgClass: string; textClass: string }> = {
    AVAILABLE: {
      label: industryLabel || `${unitLabel} Open`,
      dotClass: "bg-emerald-500",
      bgClass: "bg-emerald-500/10 border-emerald-500/20",
      textClass: "text-emerald-700 dark:text-emerald-300",
    },
    LIMITED: {
      label: industryLabel || "Limited",
      dotClass: "bg-amber-500",
      bgClass: "bg-amber-500/10 border-amber-500/20",
      textClass: "text-amber-700 dark:text-amber-300",
    },
    BUSY: {
      label: industryLabel || "Busy",
      dotClass: "bg-orange-500",
      bgClass: "bg-orange-500/10 border-orange-500/20",
      textClass: "text-orange-700 dark:text-orange-300",
    },
    FULL: {
      label: industryLabel || "Full",
      dotClass: "bg-red-500",
      bgClass: "bg-red-500/10 border-red-500/20",
      textClass: "text-red-700 dark:text-red-300",
    },
  };

  const seating = seatingConfig[normalizedStatus] || seatingConfig.AVAILABLE;

  const handleCardClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("a") || target.closest("input")) {
      return;
    }
    router.push(`/store/${store.id}`);
  };

  // Close Taste Menu on outside click
  useEffect(() => {
    if (!showTasteMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (tasteMenuRef.current && !tasteMenuRef.current.contains(e.target as Node)) {
        setShowTasteMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showTasteMenu]);

  const photos: StorePhoto[] = store.photos && store.photos.length > 0 ? store.photos : [];
  const activePhoto = photos[activePhotoIndex];
  const activePhotoUrl = getPhotoUrl(activePhoto);
  const activePhotoAlt = getPhotoAlt(activePhoto, `${store.name} photo`);

  const handleNextPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActivePhotoIndex((prev) => (prev + 1) % photos.length);
  };

  const handlePrevPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActivePhotoIndex((prev) => (prev - 1 + photos.length) % photos.length);
  };

  const handleToggleBookmark = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nowSaved = toggleSaveStore(store);
    setIsSaved(nowSaved);
    setShowTasteMenu(false);
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowTasteMenu(false);
    const storeUrl = typeof window !== "undefined" ? `${window.location.origin}/store/${store.id}` : "";
    const shareData = {
      title: `${store.name} | CXVRE`,
      text: `${store.name} in ${store.city || "Philippines"} • ${store.description}`,
      url: storeUrl,
    };

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(storeUrl);
        setCopiedToast(true);
        setTimeout(() => setCopiedToast(false), 2500);
      } catch (err) {
        console.error("Clipboard copy error:", err);
      }
    }
  };

  const handleSimilar = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowTasteMenu(false);
    if (onRecommendSimilar) {
      onRecommendSimilar(store);
    }
  };

  const handleHide = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowTasteMenu(false);
    if (onHideStore) {
      onHideStore(store.id);
    }
  };

  return (
    <article
      data-store-id={store.id}
      onClick={handleCardClick}
      className="bento-card group flex flex-col justify-between overflow-hidden relative w-full h-full rounded-3xl transition-all duration-300 ease-out shadow-xs hover:shadow-md border border-stone-200/80 dark:border-white/[0.08] hover:border-stone-300 dark:hover:border-white/15 bg-white dark:bg-[#151413] will-change-transform cursor-pointer"
      style={{
        transform: "translate3d(0, 0, 0)",
        contentVisibility: "auto",
        containIntrinsicSize: "380px 480px",
      }}
    >
      {/* 1. Top Media Header: 16:10 Aspect Ratio inside rounded-2xl Media Frame */}
      <div className="p-3 sm:p-3.5 pb-0">
        <div className="relative w-full aspect-[16/10] bg-stone-100 dark:bg-[#1A1918] overflow-hidden rounded-2xl">
          {photos.length > 0 && !imgFailed ? (
            <div className="relative w-full h-full overflow-hidden">
              {/* Inner sliding flex track with spring-damped ease-out */}
              <div
                className="w-full h-full flex will-change-transform"
                style={{
                  transform: `translate3d(-${activePhotoIndex * 100}%, 0, 0)`,
                  transition: "transform 350ms cubic-bezier(0.16, 1, 0.3, 1)",
                }}
              >
                {photos.map((photo, i) => (
                  <div key={i} className="w-full h-full shrink-0 relative overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getPhotoUrl(photo)}
                      alt={getPhotoAlt(photo, `${store.name} photo ${i + 1}`)}
                      onError={() => {
                        if (i === 0) setImgFailed(true);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsLightboxOpen(true);
                      }}
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 cursor-pointer will-change-transform"
                      loading={i === 0 ? "eager" : "lazy"}
                    />
                  </div>
                ))}
              </div>

              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevPhoto}
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70 backdrop-blur-sm transition z-10 cursor-pointer"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextPhoto}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70 backdrop-blur-sm transition z-10 cursor-pointer"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-black/40 px-2 py-0.5 rounded-full backdrop-blur-sm z-10">
                    {photos.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActivePhotoIndex(i);
                        }}
                        className={`rounded-full transition-all cursor-pointer ${
                          i === activePhotoIndex ? "w-3.5 h-1.5 bg-white" : "w-1.5 h-1.5 bg-white/50 hover:bg-white/80"
                        }`}
                        aria-label={`Go to photo ${i + 1}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-stone-100 via-stone-200 to-stone-100 dark:from-[#1D1C1A] dark:via-[#171615] dark:to-[#141413] p-4 text-center">
              <span className="text-[11px] font-bold tracking-widest uppercase text-stone-400 dark:text-stone-500 mb-1">
                {store.category}
              </span>
              <span className="text-sm font-display font-semibold text-stone-700 dark:text-stone-300">
                {store.name}
              </span>
            </div>
          )}

          {/* Top Badges (Category, Price Level & Expandable Verification Badge) */}
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 items-center">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCategoryClick?.(store.category, e.ctrlKey || e.metaKey);
              }}
              className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md transition-colors cursor-pointer"
              title="Filter by category (Ctrl+click to multi-select)"
            >
              {formatCategoryName(store.category)}
            </button>

            {store.isPhysicallyNew && (
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-700/90 text-white backdrop-blur-md shadow-sm">
                New Place
              </span>
            )}

            {store.priceLevel && (
              <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-black/60 text-white backdrop-blur-md">
                {store.priceLevel}
              </span>
            )}
          </div>

          {/* Top Right Actions (More Actions Menu - Hover on Desktop, Center Stage on Mobile) */}
          <div
            className={`absolute top-3 right-3 flex items-center gap-1.5 transition-all duration-200 z-10 ${
              showTasteMenu
                ? "opacity-100"
                : isCenterStage
                ? "opacity-100 md:opacity-0 md:group-hover:opacity-100"
                : "opacity-0 md:opacity-0 md:group-hover:opacity-100 pointer-events-none md:pointer-events-auto"
            }`}
          >
            {/* More Actions Menu */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowTasteMenu(!showTasteMenu);
              }}
              title="More actions"
              aria-label="More actions"
              className="w-8 h-8 rounded-full bg-black/50 hover:bg-black/70 text-white flex items-center justify-center backdrop-blur-md transition shadow-sm cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>

          {/* Link Copied Feedback Toast */}
          {copiedToast && (
            <div className="absolute top-14 right-3 z-30 bg-stone-900 text-white text-[11px] font-medium px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 animate-in fade-in slide-in-from-top-1">
              <Check className="w-3 h-3 text-[#5B8266]" />
              <span>{t("linkCopied")}</span>
            </div>
          )}

          {/* Brand Group Pill */}
          {store.brandName && (
            <div className="absolute bottom-3 left-3">
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-stone-900/80 text-white backdrop-blur-md">
                {t("partOfBrand")} <strong>{store.brandName}</strong>
                {store.branchCount && store.branchCount > 1
                  ? ` • ${store.branchCount} ${t("viewBranches")}`
                  : ""}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Floating Unclipped More Actions Dropdown */}
      {showTasteMenu && (
        <div
          ref={tasteMenuRef}
          className="absolute right-4 top-16 z-50 w-52 bg-white/95 dark:bg-[#1A1918]/95 backdrop-blur-xl border border-stone-200 dark:border-white/10 rounded-2xl p-1.5 shadow-2xl text-xs space-y-0.5 text-stone-800 dark:text-stone-200 animate-in fade-in zoom-in-95 duration-150"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={handleShare}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-white/5 text-left cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 text-stone-500" />
            <span>{t("sharePlace")}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleBookmark}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-white/5 text-left cursor-pointer"
          >
            <Bookmark className="w-3.5 h-3.5 text-[#C26D53]" />
            <span>{isSaved ? "Remove from Saved" : t("saveForLater")}</span>
          </button>

          <button
            type="button"
            onClick={handleSimilar}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-white/5 text-left cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-[#5B8266]" />
            <span>{t("recommendSimilar")}</span>
          </button>

          <button
            type="button"
            onClick={handleHide}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-white/5 text-left text-stone-500 hover:text-stone-700 dark:hover:text-stone-300 cursor-pointer"
          >
            <ThumbsDown className="w-3.5 h-3.5" />
            <span>{t("notInterested")}</span>
          </button>

          <div className="border-t border-stone-200 dark:border-white/5 my-1" />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowTasteMenu(false);
              if (onReportClick) onReportClick(store);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/20 text-left text-stone-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>{t("reportTitle")}</span>
          </button>
        </div>
      )}

      {/* 2. Card Body: Generous Breathing Room (p-6 sm:p-7) with Clear Section Hierarchy */}
      <div className="p-6 sm:p-7 pt-4 space-y-4 flex-1 flex flex-col justify-between">
        <div className="space-y-3">
          {/* Section 2.1: Identity & Location */}
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <Link
                href={`/store/${store.id}`}
                prefetch={true}
                className="text-lg font-display font-semibold tracking-tight text-stone-900 dark:text-white group-hover:text-[#C26D53] transition-colors line-clamp-1"
              >
                {store.name}
              </Link>

              {store.verifiedDomain && (
                <a
                  href={`https://${store.verifiedDomain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${t("verifiedSite")}: ${store.verifiedDomain}`}
                  className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/40 shrink-0 font-medium hover:underline"
                >
                  <Globe className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>{store.verifiedDomain}</span>
                </a>
              )}
            </div>

            {/* Address & Distance Pill */}
            <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
              <MapPin className="w-3.5 h-3.5 text-[#5B8266] shrink-0" />
              <span className="truncate">{store.address}</span>
              {store.distanceKm !== undefined && (
                <span className="shrink-0 font-semibold text-stone-700 dark:text-stone-300 ml-1">
                  • {store.distanceKm.toFixed(1)} {t("kmAway")}
                </span>
              )}
            </div>
          </div>

          {/* Section 2.2: Editorial Synopsis (Two-line summary with generous line-height) */}
          {store.description && (
            <p className="text-sm text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
              {store.description}
            </p>
          )}

          {/* Section 2.3: Horizontally Scrollable Perks & Amenities Strip with edge fade mask */}
          {((store.amenities && store.amenities.length > 0) || store.activePromotion) && (
            <div
              className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth pt-1 pb-1 [mask-image:linear-gradient(to_right,black_88%,transparent)]"
              onClick={(e) => e.stopPropagation()}
            >
              {store.activePromotion && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-800 border border-amber-500/25 dark:text-amber-300 shrink-0">
                  <Tag className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>{store.activePromotion.promoCode || store.activePromotion.title}</span>
                  {store.activePromotion.discountPercent ? ` • ${store.activePromotion.discountPercent}% OFF` : ""}
                </span>
              )}
              {(store.amenities || []).map((tag, idx) => (
                <span
                  key={idx}
                  className="text-[10px] font-medium px-2.5 py-1 rounded-full bg-stone-100 text-stone-700 border border-stone-200/80 dark:bg-white/[0.04] dark:text-stone-300 dark:border-white/10 shrink-0"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Section 2.4: Operating Hours & Google Rating */}
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 pt-1">
            {store.businessHours ? (
              <div className="flex items-center gap-1.5 truncate min-w-0">
                <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                <span className="truncate">{store.businessHours}</span>
              </div>
            ) : <div />}

            {store.googleRating && (
              <div className="flex items-center gap-1 shrink-0 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold border border-amber-500/20">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                <span>{store.googleRating.toFixed(1)}</span>
                {store.googleReviewsCount && (
                  <span className="text-[10px] font-normal text-stone-400 dark:text-stone-500">
                    ({store.googleReviewsCount})
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 3. Bottom Action Deck: Clean Editorial Presentation with Live Availability & Non-wrapping Explore */}
        <div className="pt-3.5 border-t border-stone-200/80 dark:border-white/[0.06] flex items-center justify-between gap-3 text-xs">
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold min-w-0 ${seating.bgClass} ${seating.textClass}`}>
            <span className={`w-2 h-2 rounded-full shrink-0 ${seating.dotClass} ${store.liveSeatingStatus === "AVAILABLE" ? "animate-pulse" : ""}`} />
            <span className="truncate">{store.customSeatingNote || seating.label}</span>
          </div>

          <span className="text-[11px] font-semibold text-stone-600 dark:text-stone-300 group-hover:text-[#C26D53] dark:group-hover:text-[#E89278] transition-colors flex items-center gap-1 whitespace-nowrap shrink-0">
            <span>Explore Place</span>
            <span className="transition-transform group-hover:translate-x-0.5">→</span>
          </span>
        </div>
      </div>

      <PhotoLightbox
        photos={photos}
        initialIndex={activePhotoIndex}
        isOpen={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
        storeName={store.name}
      />
    </article>
  );
}
