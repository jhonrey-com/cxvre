"use client";

import React, { useState, useEffect, useRef } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  AlertCircle,
  MapPin,
  Clock,
  ArrowLeft,
  Calendar,
  Globe,
  Tag,
  Star,
  ExternalLink,
  Share2,
  Check,
  Bookmark,
  ThumbsUp,
  X,
  Compass,
  Phone,
  ShieldCheck,
  Play,
  Video,
  Navigation,
  Car,
  CreditCard,
  FileText,
} from "lucide-react";
import {
  StoreListing,
  StorePhoto,
  getPhotoUrl,
  getPhotoAlt,
  parseAndSanitizeVideoUrl,
  normalizeSeatingStatus,
} from "@/lib/schemas/store";
import {
  getIndustryPreset,
  getIndustryAvailabilityLabel,
  filterCatalogTagsForCategory,
} from "@/lib/industry";
import { CatalogIcon } from "@/components/CatalogIcon";
import { Navbar } from "@/components/Navbar";
import { BookingModal } from "@/components/BookingModal";
import { ReportListingModal } from "@/components/ReportListingModal";
import { StoreCard } from "@/components/StoreCard";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { SectionErrorBoundary } from "@/components/ErrorBoundary";
import { toggleSaveStore, getSavedStoreIds } from "@/components/SavedPlacesDrawer";
import { useI18n } from "@/lib/i18n";
import {
  getGoogleMapsSearchUrl,
  getGoogleReviewsSearchUrl,
  isStoreOpenNow,
} from "@/lib/utils/maps";

export function StoreProfileClient() {
  const params = useParams();
  const searchParams = useSearchParams();
  const storeId = params?.id as string;
  const { t } = useI18n();
  const autoOpenedBookRef = useRef(false);

  const [store, setStore] = useState<StoreListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isAllReviewsOpen, setIsAllReviewsOpen] = useState(false);
  const [selectedPromoCode, setSelectedPromoCode] = useState<string | undefined>(undefined);
  const [copiedToast, setCopiedToast] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [menuLightboxIndex, setMenuLightboxIndex] = useState<number | null>(null);
  const [bookingOriginRect, setBookingOriginRect] = useState<DOMRect | null>(null);
  const [isVideoActivated, setIsVideoActivated] = useState(false);

  // Bookmark State
  const [isSaved, setIsSaved] = useState(false);

  // Reco Store State
  const [recoCount, setRecoCount] = useState<number>(0);
  const [isRecommended, setIsRecommended] = useState<boolean>(false);
  const [recoLoading, setRecoLoading] = useState<boolean>(false);

  // Recommended Nearby Places (Strictly Excludes Current Store)
  const [nearbyStores, setNearbyStores] = useState<StoreListing[]>([]);

  useEffect(() => {
    if (!storeId) return;

    fetch(`/api/merchant/store?id=${storeId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.store) {
          const s = data.store as StoreListing;
          setStore(s);
          setRecoCount(s.recoCount || 0);
          setIsSaved(getSavedStoreIds().includes(s.id));

          // Fetch recommended nearby stores from same category/city
          fetch(`/api/stores?category=${s.category}&limit=6`)
            .then((r) => r.json())
            .then((resNearby) => {
              if (resNearby.success && Array.isArray(resNearby.stores)) {
                // Strictly exclude currently viewed store
                const filtered = resNearby.stores
                  .filter((item: StoreListing) => item.id !== s.id)
                  .slice(0, 3);
                setNearbyStores(filtered);
              }
            })
            .catch(() => {});
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [storeId]);

  useEffect(() => {
    if (store && searchParams?.get("book") === "1" && !autoOpenedBookRef.current) {
      autoOpenedBookRef.current = true;
      setIsModalOpen(true);
    }
  }, [store, searchParams]);

  const handleShare = async () => {
    if (!store) return;
    const storeUrl = typeof window !== "undefined" ? window.location.href : "";
    const shareData = {
      title: `${store.name} | CXVRE`,
      text: `${store.name} in ${store.city || store.province || "Philippines"} • ${store.description}`,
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

  const handleToggleBookmark = () => {
    if (!store) return;
    const nowSaved = toggleSaveStore(store);
    setIsSaved(nowSaved);
  };

  const handleReco = async () => {
    if (!store || isRecommended || recoLoading) return;
    setRecoLoading(true);
    try {
      const res = await fetch("/api/stores/reco", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId: store.id }),
      });
      const data = await res.json();
      if (data.success) {
        setRecoCount(data.recoCount);
        setIsRecommended(true);
      }
    } catch (err) {
      console.error("Reco error:", err);
    } finally {
      setRecoLoading(false);
    }
  };

  const handleOpenBooking = (promoCode?: string, originRect?: DOMRect | null) => {
    if (store?.lifecycleStatus === "PERMANENTLY_CLOSED") return;
    setSelectedPromoCode(promoCode);
    setBookingOriginRect(originRect || null);
    setIsModalOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E]">
        <Navbar />
        <div className="max-w-6xl mx-auto px-6 py-24 text-center flex-1 flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-stone-400 border-t-[#C26D53] rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E]">
        <Navbar />
        <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-4 flex-1">
          <h1 className="text-2xl font-display font-bold text-stone-900 dark:text-white">
            {t("noStoresFound")}
          </h1>
          <p className="text-sm text-stone-500">
            This place may have been moved or deactivated.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full btn-alabaster text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Discovery</span>
          </Link>
        </div>
      </div>
    );
  }

  const photos: StorePhoto[] = store.photos || [];
  const openStatus = isStoreOpenNow(store.businessHours);
  const googleMapsUrl = getGoogleMapsSearchUrl(
    store.name,
    store.address,
    store.city,
    store.latitude,
    store.longitude
  );
  const googleReviewsUrl = getGoogleReviewsSearchUrl(store.name, store.city);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      <Navbar />

      {/* Main Expansive Container: w-full max-w-[min(94vw,1560px)] mx-auto px-4 sm:px-6 lg:px-10 py-8 */}
      <main className="w-full max-w-[min(94vw,1560px)] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-8 flex-1">
        {/* Top Bar: Breadcrumb on left, Floating action pills on right */}
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition group"
          >
            <div className="w-7 h-7 rounded-full bg-stone-200/70 dark:bg-white/[0.06] flex items-center justify-center group-hover:scale-105 transition-transform">
              <ArrowLeft className="w-3.5 h-3.5" />
            </div>
            <span>Back to Places</span>
          </Link>

          {/* Floating Action Pills on Top Right */}
          <div className="flex items-center gap-2">
            {/* Recommend Thumbs-Up */}
            <button
              type="button"
              onClick={handleReco}
              disabled={isRecommended || recoLoading}
              className={`px-3 py-1.5 rounded-full border text-xs font-semibold tracking-wide flex items-center gap-1.5 transition cursor-pointer ${
                isRecommended
                  ? "bg-[#5B8266] text-white border-[#5B8266]"
                  : "border-stone-300 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5 text-stone-700 dark:text-stone-300 bg-white/70 dark:bg-stone-900/60"
              }`}
              title="Recommend this place"
            >
              <ThumbsUp className={`w-3.5 h-3.5 ${isRecommended ? "fill-white" : ""}`} />
              <span>{recoCount}</span>
            </button>

            {/* Save for Later Bookmark */}
            <button
              type="button"
              onClick={handleToggleBookmark}
              className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold tracking-wide flex items-center gap-1.5 transition cursor-pointer shadow-xs ${
                isSaved
                  ? "bg-[#C26D53] text-white border-[#C26D53]"
                  : "border-stone-300 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5 text-stone-700 dark:text-stone-300 bg-white/70 dark:bg-stone-900/60"
              }`}
              title={t("saveForLater")}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? "fill-white" : ""}`} />
              <span className="hidden sm:inline">{isSaved ? "Saved" : t("saveForLater")}</span>
            </button>

            {/* Share Pill with Toast */}
            <button
              type="button"
              onClick={handleShare}
              className="px-3.5 py-1.5 rounded-full border border-stone-300 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5 text-stone-700 dark:text-stone-300 text-xs font-semibold tracking-wide flex items-center gap-1.5 transition shadow-xs bg-white/70 dark:bg-stone-900/60 cursor-pointer"
              title={t("sharePlace")}
            >
              {copiedToast ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#5B8266]" />
                  <span>{t("linkCopied")}</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t("share")}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Responsive Two-Column Editorial Grid (Desktop: lg:grid lg:grid-cols-12 lg:gap-10) */}
        <div className="lg:grid lg:grid-cols-12 lg:gap-10 items-start">
          {/* ==================================================================== */}
          {/* LEFT COLUMN (lg:col-span-7) — Visuals, Story, Amenities & Testimonials */}
          {/* ==================================================================== */}
          <div className="lg:col-span-7 space-y-8">
            {/* 1. Hero Media Presentation: aspect-[16/10] with rounded-3xl and Lightbox */}
            <SectionErrorBoundary fallbackCode="CXV-UI-405" sectionTitle="Store Media Gallery">
              {photos.length > 0 ? (
                <div className="space-y-3">
                  <div
                    onClick={() => setLightboxIndex(0)}
                    className="relative w-full aspect-[16/10] bg-stone-200 dark:bg-stone-900 rounded-3xl overflow-hidden cursor-pointer group shadow-sm"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getPhotoUrl(photos[0])}
                      alt={getPhotoAlt(photos[0], `${store.name} hero photo`)}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out will-change-transform"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-5">
                      <p className="text-xs text-white/90 line-clamp-1 font-medium">
                        {getPhotoAlt(photos[0], `${store.name} highlight`)} • Tap to enlarge
                      </p>
                    </div>
                  </div>

                  {/* If 2 highlight photos exist: clean secondary strip with merchant-defined Alt Text */}
                  {photos.length > 1 && (
                    <div
                      onClick={() => setLightboxIndex(1)}
                      className="relative w-full aspect-[21/9] sm:aspect-[24/9] bg-stone-200 dark:bg-stone-900 rounded-2xl overflow-hidden cursor-pointer group shadow-xs"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getPhotoUrl(photos[1])}
                        alt={getPhotoAlt(photos[1], `${store.name} second highlight photo`)}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out will-change-transform"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-4">
                        <p className="text-xs text-white/90 line-clamp-1 font-medium">
                          {getPhotoAlt(photos[1], `${store.name} interior & ambiance`)} • Tap to enlarge
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-full aspect-[16/10] bg-gradient-to-br from-stone-100 via-stone-200 to-stone-100 dark:from-[#1D1C1A] dark:via-[#171615] dark:to-[#141413] rounded-3xl flex items-center justify-center text-stone-400 font-display font-semibold text-lg">
                  {store.name}
                </div>
              )}
            </SectionErrorBoundary>

            {/* 1b. Optional Embedded Video Highlight (Privacy-Enhanced Click-to-Load) */}
            {(() => {
              const videoParsed = parseAndSanitizeVideoUrl(store.videoUrl);
              if (!videoParsed.valid || !videoParsed.embedUrl) return null;
              return (
                <div className="rounded-2xl overflow-hidden border border-stone-200 dark:border-white/10 bg-stone-950 shadow-sm">
                  <div className="aspect-video relative w-full">
                    {isVideoActivated ? (
                      <iframe
                        src={videoParsed.embedUrl}
                        title={`${store.name} Featured Video`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        loading="lazy"
                        referrerPolicy="strict-origin-when-cross-origin"
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsVideoActivated(true)}
                        className="w-full h-full relative group cursor-pointer flex items-center justify-center bg-stone-900 text-white"
                        aria-label={`Play featured video for ${store.name}`}
                      >
                        {videoParsed.thumbnailUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={videoParsed.thumbnailUrl}
                            alt={`${store.name} video highlight preview`}
                            className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover:scale-105 group-hover:opacity-80 transition duration-500"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/20" />
                        <div className="relative z-10 flex flex-col items-center gap-2.5 px-4 text-center">
                          <span className="w-14 h-14 rounded-full bg-white/95 text-stone-900 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                            <Play className="w-6 h-6 fill-stone-900 ml-0.5" />
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-white/95">
                            <Video className="w-3.5 h-3.5 text-[#C26D53]" />
                            <span>Play Video Highlight</span>
                          </span>
                          <span className="text-[10px] text-stone-300">
                            Click to load via{" "}
                            {videoParsed.provider === "youtube" ? "YouTube No-Cookie" : "Vimeo"}
                          </span>
                        </div>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* 2. Store Identity, Tags & Trust Badges */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-stone-200/80 dark:bg-white/10 text-stone-800 dark:text-stone-200">
                  {store.category}
                </span>

                {store.priceLevel && (
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-stone-200/80 dark:bg-white/10 text-stone-800 dark:text-stone-200">
                    {store.priceLevel}
                  </span>
                )}

                {store.verificationStatus === "VERIFIED" ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{t("verifiedPlace")}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-stone-200 text-stone-700 dark:bg-white/[0.08] dark:text-stone-300 border border-stone-300 dark:border-white/10">
                    <AlertCircle className="w-3.5 h-3.5 text-stone-500" />
                    <span>{t("provisionalPlace")}</span>
                  </span>
                )}

                {store.lifecycleStatus === "PERMANENTLY_CLOSED" && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Permanently Closed</span>
                  </span>
                )}

                {store.lifecycleStatus === "FOR_SALE" && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                    <Tag className="w-3.5 h-3.5" />
                    <span>Open to Ownership Transfer / For Sale</span>
                  </span>
                )}

                {/* Live Seating & Availability Status Pill */}
                {store.liveSeatingStatus && (() => {
                  const normStatus = normalizeSeatingStatus(store.liveSeatingStatus);
                  return (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                      normStatus === "AVAILABLE"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                        : normStatus === "LIMITED"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                        : normStatus === "BUSY"
                        ? "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border-orange-300 dark:border-orange-800"
                        : "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border-red-300 dark:border-red-800"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        normStatus === "AVAILABLE"
                          ? "bg-emerald-500 animate-pulse"
                          : normStatus === "LIMITED"
                          ? "bg-amber-500"
                          : normStatus === "BUSY"
                          ? "bg-orange-500"
                          : "bg-red-500"
                      }`}
                    />
                    <span>
                      {getIndustryAvailabilityLabel(
                        store.category,
                        normStatus,
                        store.reservationUnitLabel
                      )}
                    </span>
                    {store.customSeatingNote && (
                      <span className="text-[10px] opacity-80">
                        • {store.customSeatingNote}
                      </span>
                    )}
                  </span>
                  );
                })()}

                {store.brandName && (
                  <span className="text-xs font-medium px-3 py-1 rounded-full bg-stone-100 text-stone-700 border border-stone-200 dark:bg-white/[0.04] dark:text-stone-300 dark:border-white/10">
                    Part of {store.brandName}
                  </span>
                )}
              </div>

              <h1 className="text-3xl sm:text-5xl font-display font-bold tracking-tight text-stone-900 dark:text-white leading-[1.15]">
                {store.name}
              </h1>

              {/* Official Domain Link */}
              {store.verifiedDomain && (
                <div>
                  <a
                    href={`https://${store.verifiedDomain}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 text-xs px-3.5 py-1.5 rounded-full font-medium hover:underline transition ${
                      store.domainVerifiedAt
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/40"
                        : "bg-stone-100 text-stone-600 border border-stone-200 dark:bg-white/[0.04] dark:text-stone-400 dark:border-white/10"
                    }`}
                  >
                    <Globe className={`w-3.5 h-3.5 ${store.domainVerifiedAt ? "text-emerald-600 dark:text-emerald-400" : "text-stone-400"}`} />
                    <span>Official Site: {store.verifiedDomain}</span>
                    <ExternalLink className="w-3 h-3 ml-0.5 opacity-60" />
                  </a>
                </div>
              )}

              {/* Active Merchant Announcement Callout */}
              {store.announcement && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5">
                  <Tag className="w-4 h-4 text-[#C26D53] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">Announcement from {store.name}</span>
                    <p className="mt-0.5 leading-relaxed">{store.announcement}</p>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Editorial Description (Generous line-height) */}
            {store.description && (
              <div className="space-y-2 pt-2 border-t border-stone-200/80 dark:border-white/[0.06]">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  About This Spot
                </h3>
                <p className="text-base text-stone-700 dark:text-stone-300 leading-relaxed">
                  {store.description}
                </p>
              </div>
            )}

            {/* 4. Highlights & Amenities Grid */}
            {store.amenities && store.amenities.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-stone-200/80 dark:border-white/[0.06]">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  Highlights & Amenities
                </h3>
                <div className="flex flex-wrap gap-2">
                  {store.amenities.map((amenity, i) => (
                    <span
                      key={i}
                      className="text-xs font-medium px-3.5 py-1.5 rounded-full bg-white dark:bg-[#181716] text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-white/10 shadow-xs"
                    >
                      {amenity}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 4b. Expanded Store Details, Accepted Payments & Booking Policy (Conditional) */}
            {(store.landmarkNotes ||
              store.parkingInfo ||
              (store.paymentMethods && store.paymentMethods.length > 0) ||
              store.reservationPolicy ||
              (store.socialLinks &&
                (store.socialLinks.facebook || store.socialLinks.instagram || store.socialLinks.tiktok))) && (
              <div className="space-y-4 pt-4 border-t border-stone-200/80 dark:border-white/[0.06]">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  Visitor Logistics &amp; Accepted Payments
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {store.landmarkNotes && (
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-[#181716] border border-stone-200 dark:border-white/10 flex items-start gap-2.5">
                      <Navigation className="w-4 h-4 text-[#5B8266] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-stone-900 dark:text-white block">
                          Landmark / Getting Here
                        </span>
                        <p className="text-stone-600 dark:text-stone-300 mt-0.5 leading-relaxed">
                          {store.landmarkNotes}
                        </p>
                      </div>
                    </div>
                  )}

                  {store.parkingInfo && (
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-[#181716] border border-stone-200 dark:border-white/10 flex items-start gap-2.5">
                      <Car className="w-4 h-4 text-[#C26D53] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-stone-900 dark:text-white block">
                          Parking Notes
                        </span>
                        <p className="text-stone-600 dark:text-stone-300 mt-0.5 leading-relaxed">
                          {store.parkingInfo}
                        </p>
                      </div>
                    </div>
                  )}

                  {store.reservationPolicy && (
                    <div className="sm:col-span-2 p-3.5 rounded-2xl bg-white dark:bg-[#181716] border border-stone-200 dark:border-white/10 flex items-start gap-2.5">
                      <FileText className="w-4 h-4 text-[#C26D53] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-stone-900 dark:text-white block">
                          Booking &amp; Walk-In Policy
                        </span>
                        <p className="text-stone-600 dark:text-stone-300 mt-0.5 leading-relaxed">
                          {store.reservationPolicy}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {store.paymentMethods && store.paymentMethods.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 dark:text-stone-400 mr-1">
                      <CreditCard className="w-3.5 h-3.5" />
                      Payments:
                    </span>
                    {store.paymentMethods.map((pm) => (
                      <span
                        key={pm}
                        className="text-[11px] font-semibold px-3 py-1 rounded-full bg-stone-100 dark:bg-white/[0.06] text-stone-700 dark:text-stone-200 border border-stone-200 dark:border-white/10"
                      >
                        {pm}
                      </span>
                    ))}
                  </div>
                )}

                {store.socialLinks &&
                  (store.socialLinks.facebook || store.socialLinks.instagram || store.socialLinks.tiktok) && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {store.socialLinks.facebook && (
                        <a
                          href={
                            store.socialLinks.facebook.startsWith("http")
                              ? store.socialLinks.facebook
                              : `https://${store.socialLinks.facebook}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-white dark:bg-[#181716] border border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300 hover:border-stone-400 transition"
                        >
                          <span>Facebook</span>
                          <ExternalLink className="w-3 h-3 opacity-60" />
                        </a>
                      )}
                      {store.socialLinks.instagram && (
                        <a
                          href={
                            store.socialLinks.instagram.startsWith("http")
                              ? store.socialLinks.instagram
                              : `https://${store.socialLinks.instagram}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-white dark:bg-[#181716] border border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300 hover:border-stone-400 transition"
                        >
                          <span>Instagram</span>
                          <ExternalLink className="w-3 h-3 opacity-60" />
                        </a>
                      )}
                      {store.socialLinks.tiktok && (
                        <a
                          href={
                            store.socialLinks.tiktok.startsWith("http")
                              ? store.socialLinks.tiktok
                              : `https://${store.socialLinks.tiktok}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-white dark:bg-[#181716] border border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300 hover:border-stone-400 transition"
                        >
                          <span>TikTok</span>
                          <ExternalLink className="w-3 h-3 opacity-60" />
                        </a>
                      )}
                    </div>
                  )}
              </div>
            )}

            {/* 5. Customizable Offerings & Catalog Section */}
            {store.catalogEnabled !== false && store.menuStatus !== "HIDDEN" && (
              (store.visualMenuImages && store.visualMenuImages.length > 0) ||
              (store.menuSections && store.menuSections.length > 0) ||
              store.menuStatus === "REVISING"
            ) && (
              <div className="space-y-4 pt-4 border-t border-stone-200/80 dark:border-white/[0.06]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CatalogIcon
                      name={store.catalogIcon || getIndustryPreset(store.category).defaultCatalogIcon}
                      className="w-4 h-4 text-[#C26D53]"
                    />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
                      {store.catalogTitle || getIndustryPreset(store.category).defaultCatalogTitle}
                    </h3>
                  </div>
                  {store.menuStatus === "REVISING" && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                      Under Seasonal Updates
                    </span>
                  )}
                </div>

                {store.menuStatus === "REVISING" && (
                  <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    This establishment is currently updating its menu offerings. Please inquire directly with their team or ask for daily specials when visiting.
                  </div>
                )}

                {/* Mode A: Visual Menu Photo Gallery */}
                {store.menuMode === "VISUAL" && store.visualMenuImages && store.visualMenuImages.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {store.visualMenuImages.map((img, i) => (
                      <div
                        key={i}
                        onClick={() => setMenuLightboxIndex(i)}
                        className="group relative rounded-2xl overflow-hidden aspect-[3/4] bg-stone-200 dark:bg-stone-800 cursor-pointer border border-stone-200 dark:border-white/10 shadow-xs hover:shadow-md transition"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img}
                          alt={`${store.name} Menu Page ${i + 1}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent flex items-end p-2.5 opacity-90 group-hover:opacity-100 transition">
                          <span className="text-white text-[11px] font-bold">
                            Page {i + 1} • Zoom
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Mode B: Structured Menu Sections & Items */}
                {store.menuMode === "STRUCTURED" && store.menuSections && store.menuSections.length > 0 && (
                  <div className="space-y-6">
                    {store.menuSections.map((sec) => (
                      <div key={sec.id} className="space-y-3">
                        <div>
                          <h4 className="text-sm font-display font-bold text-stone-900 dark:text-white">
                            {sec.title}
                          </h4>
                          {sec.description && (
                            <p className="text-[11px] text-stone-500">{sec.description}</p>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {sec.items.map((item) => (
                            <div
                              key={item.id}
                              className="p-3.5 rounded-2xl bg-white dark:bg-[#181716] border border-stone-200 dark:border-white/10 shadow-xs space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-bold text-stone-900 dark:text-white">
                                  {item.name}
                                </span>
                                <span className="text-xs font-bold font-mono text-[#C26D53] shrink-0">
                                  ₱{item.price.toLocaleString()}
                                </span>
                              </div>

                              {item.description && (
                                <p className="text-[11px] text-stone-500 leading-relaxed">
                                  {item.description}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-1 pt-1">
                                {!item.isAvailable && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200">
                                    Sold Out
                                  </span>
                                )}
                                {filterCatalogTagsForCategory(store.category, item.dietaryTags).map((tag) => (
                                  <span
                                    key={tag}
                                    className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 dark:bg-white/[0.04] dark:text-stone-300 border border-stone-200 dark:border-white/10"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 6. Guest Testimonials & Community Reviews */}
            {(store.googleRating || (store.googleReviews && store.googleReviews.length > 0)) && (
              <div className="space-y-4 pt-4 border-t border-stone-200/80 dark:border-white/[0.06]">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
                      {t("reviewsHeading")}
                    </h3>
                    {store.googleRating && (
                      <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold text-xs border border-amber-500/20">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{store.googleRating.toFixed(1)}</span>
                        {store.googleReviewsCount && (
                          <span className="text-[10px] text-stone-400 font-normal">
                            ({store.googleReviewsCount} reviews)
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Targeted Google Reviews / Knowledge Panel Search Launcher */}
                    <a
                      href={googleReviewsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-[#C26D53] hover:underline font-semibold"
                    >
                      <Star className="w-3.5 h-3.5 fill-[#C26D53] text-[#C26D53]" />
                      <span>{t("reviewOnGoogle")}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>

                    {store.googleReviews && store.googleReviews.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setIsAllReviewsOpen(true)}
                        className="text-xs text-stone-500 hover:text-stone-900 dark:hover:text-white underline cursor-pointer"
                      >
                        {t("seeAllReviews")}
                      </button>
                    )}
                  </div>
                </div>

                {store.googleReviews && store.googleReviews.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {store.googleReviews.slice(0, 2).map((rev, i) => (
                      <div
                        key={i}
                        className="p-4 rounded-2xl bg-white dark:bg-[#181716] border border-stone-200 dark:border-white/10 space-y-2 text-xs shadow-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-stone-900 dark:text-white">
                            {rev.author}
                          </span>
                          <div className="flex items-center gap-0.5 text-amber-400">
                            {Array.from({ length: rev.rating }).map((_, starIdx) => (
                              <Star key={starIdx} className="w-3 h-3 fill-current" />
                            ))}
                          </div>
                        </div>
                        <p className="text-stone-600 dark:text-stone-400 italic leading-relaxed">
                          &ldquo;{rev.text}&rdquo;
                        </p>
                        {rev.date && (
                          <span className="text-[10px] text-stone-400 block">{rev.date}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ==================================================================== */}
          {/* RIGHT COLUMN (lg:col-span-5) — Sticky Concierge & Booking Desk        */}
          {/* ==================================================================== */}
          <div className="hidden lg:block lg:col-span-5 sticky top-24 self-start space-y-6">
            {/* Primary Booking Action Card */}
            <div className="bento-card-static p-7 rounded-3xl bg-white dark:bg-[#161514] border border-stone-200 dark:border-white/10 shadow-lg space-y-5">
              {/* Card Header & Status Highlights */}
              <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      openStatus.isOpen ? "bg-emerald-500 animate-pulse" : "bg-stone-400"
                    }`}
                  />
                  <span className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                    {openStatus.label}
                  </span>
                </div>

                {store.distanceKm !== undefined && (
                  <span className="text-xs text-stone-500 font-medium">
                    {store.distanceKm.toFixed(1)} km away
                  </span>
                )}
              </div>

              {/* Live Table & Seating Availability Status inside Concierge Card */}
              {(() => {
                const normCardStatus = normalizeSeatingStatus(store.liveSeatingStatus);
                return (
                  <div
                    className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs ${
                      normCardStatus === "AVAILABLE"
                        ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-emerald-900 dark:text-emerald-200"
                        : normCardStatus === "LIMITED"
                        ? "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/50 text-amber-900 dark:text-amber-200"
                        : normCardStatus === "BUSY"
                        ? "bg-orange-50/70 dark:bg-orange-950/30 border-orange-200 dark:border-orange-800/50 text-orange-900 dark:text-orange-200"
                        : "bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-800/50 text-red-900 dark:text-red-200"
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 mt-1 ${
                        normCardStatus === "AVAILABLE"
                          ? "bg-emerald-500 animate-pulse"
                          : normCardStatus === "LIMITED"
                          ? "bg-amber-500"
                          : normCardStatus === "BUSY"
                          ? "bg-orange-500"
                          : "bg-red-500"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">
                          {getIndustryAvailabilityLabel(
                            store.category,
                            normCardStatus,
                            store.reservationUnitLabel
                          )}
                        </span>
                        <span className="text-[10px] uppercase tracking-wider opacity-70 font-semibold">
                          Live Status
                        </span>
                      </div>
                      {store.customSeatingNote && (
                        <p className="text-[11px] opacity-85 mt-0.5 leading-snug">
                          {store.customSeatingNote}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Active Promo Perks Banner (Supports Multiple Active Promotions) */}
              {(store.promotions && store.promotions.length > 0
                ? store.promotions
                : store.activePromotion
                ? [store.activePromotion]
                : []
              ).map((promo) => (
                <div
                  key={promo.id}
                  onClick={(e) =>
                    handleOpenBooking(
                      promo.promoCode,
                      (e.currentTarget as HTMLElement).getBoundingClientRect()
                    )
                  }
                  className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 flex items-center justify-between text-xs text-amber-900 dark:text-amber-200 cursor-pointer hover:border-amber-400 transition"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Tag className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-semibold block truncate">{promo.title}</span>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        {promo.promoCode && (
                          <span className="font-mono text-[10px] text-amber-700 dark:text-amber-300 font-bold">
                            Code: {promo.promoCode}
                          </span>
                        )}
                        {promo.minPartySize && (
                          <span className="text-[10px] opacity-75">• Min {promo.minPartySize} pax</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="font-bold text-amber-700 dark:text-amber-300 shrink-0 ml-2">
                    {promo.discountType === "FIXED_PHP" && promo.discountValue
                      ? `₱${promo.discountValue} OFF`
                      : promo.discountType === "COMPLIMENTARY_ITEM" && promo.complimentaryItem
                      ? `Free ${promo.complimentaryItem}`
                      : promo.discountPercent
                      ? `${promo.discountPercent}% OFF`
                      : "Apply"}
                  </span>
                </div>
              ))}

              {/* Primary Call to Action Button */}
              {store.lifecycleStatus === "PERMANENTLY_CLOSED" ? (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 text-center space-y-1.5">
                  <p className="text-xs font-semibold text-rose-800 dark:text-rose-300">
                    Permanently Closed · Archived Listing
                  </p>
                  <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80 leading-relaxed">
                    {store.closedNotice || "This establishment is no longer accepting new reservations."}
                  </p>
                </div>
              ) : store.activePromotion?.promoCode ? (
                <button
                  type="button"
                  onClick={(e) =>
                    handleOpenBooking(
                      store.activePromotion?.promoCode,
                      (e.currentTarget as HTMLElement).getBoundingClientRect()
                    )
                  }
                  className="w-full py-3.5 px-6 rounded-full text-sm font-semibold tracking-wide transition flex items-center justify-center gap-2 bg-[#C26D53] hover:bg-[#B05B42] text-white shadow-md cursor-pointer"
                >
                  <Tag className="w-4 h-4" />
                  <span>{t("bookWithPromo")}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={(e) =>
                    handleOpenBooking(
                      undefined,
                      (e.currentTarget as HTMLElement).getBoundingClientRect()
                    )
                  }
                  className="w-full py-3.5 px-6 rounded-full text-sm font-semibold tracking-wide transition flex items-center justify-center gap-2 bg-[#C26D53] hover:bg-[#B05B42] text-white shadow-md cursor-pointer"
                >
                  <Calendar className="w-4 h-4" />
                  <span>{t("bookVisit")}</span>
                </button>
              )}

              {/* Statutory Privacy Statement */}
              <p className="text-[11px] text-stone-500 dark:text-stone-400 text-center leading-relaxed">
                Direct reservation sent straight to the store. Zero account required. (RA 10173/8792/11967)
              </p>
            </div>

            {/* Store Details Bento Card */}
            <div className="bento-card-static p-6 rounded-3xl bg-white dark:bg-[#161514] border border-stone-200 dark:border-white/10 shadow-sm space-y-4 text-xs">
              {/* Physical Address with Named Google Maps Search */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                  Physical Address
                </span>
                <p className="text-stone-800 dark:text-stone-200 font-medium flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#5B8266] shrink-0 mt-0.5" />
                  <span>{store.address}</span>
                </p>
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-[#C26D53] hover:underline inline-flex items-center gap-1 pt-1 font-semibold"
                >
                  <span>Open in Google Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {/* Operating Hours */}
              <div className="space-y-1.5 pt-3 border-t border-stone-100 dark:border-white/[0.06]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                  Operating Hours
                </span>
                <p className="text-stone-800 dark:text-stone-200 font-medium flex items-center gap-2">
                  <Clock className="w-4 h-4 text-stone-400 shrink-0" />
                  <span>{store.businessHours || "Mon - Sun: 9:00 AM - 9:00 PM"}</span>
                </p>
              </div>

              {/* Contact Phone & Website */}
              {(store.phone || store.verifiedDomain) && (
                <div className="space-y-2 pt-3 border-t border-stone-100 dark:border-white/[0.06]">
                  {store.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      <a href={`tel:${store.phone}`} className="hover:underline font-medium text-stone-700 dark:text-stone-300">
                        {store.phone}
                      </a>
                    </div>
                  )}
                  {store.verifiedDomain && (
                    <div className="flex items-center gap-2">
                      <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <a
                        href={`https://${store.verifiedDomain}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline text-emerald-700 dark:text-emerald-300 font-medium truncate"
                      >
                        {store.verifiedDomain}
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* Safe Harbor Takedown Trigger */}
              <div className="pt-2 text-right">
                <button
                  type="button"
                  onClick={() => setIsReportOpen(true)}
                  className="text-[11px] text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 underline cursor-pointer"
                >
                  Report / Claim Listing
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Section 2.3: Recommended Places Nearby (Strictly excludes current store, NO booking CTAs) */}
        {nearbyStores.length > 0 && (
          <section className="space-y-4 pt-8 border-t border-stone-200 dark:border-white/[0.06]">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#C26D53]" />
              <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white">
                {t("nearbyRecommended")}
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
              {nearbyStores.map((nearby) => (
                <StoreCard
                  key={nearby.id}
                  store={nearby}
                  isCenterStage={true}
                  hideBookCta={true}
                />
              ))}
            </div>
          </section>
        )}
      </main>

      {/* ==================================================================== */}
      {/* 2.2 FLUID MOBILE ADAPTABILITY: Persistent Floating Bottom Booking Bar */}
      {/* ==================================================================== */}
      <div className="fixed bottom-4 inset-x-4 z-40 p-3 bg-stone-900/95 dark:bg-stone-900/95 backdrop-blur-xl border border-stone-800 rounded-2xl flex items-center justify-between shadow-2xl lg:hidden">
        <div className="min-w-0 pr-3">
          <p className="text-xs font-semibold text-white truncate">{store.name}</p>
          <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
            <span
              className={`w-2 h-2 rounded-full ${
                openStatus.isOpen ? "bg-emerald-400 animate-pulse" : "bg-stone-500"
              }`}
            />
            <span>{openStatus.label}</span>
            {store.businessHours && <span>• {store.businessHours.split(":")[0]}</span>}
          </div>
        </div>

        {store.lifecycleStatus === "PERMANENTLY_CLOSED" ? (
          <span className="px-4 py-2 rounded-full bg-rose-950/70 border border-rose-700/50 text-rose-200 text-xs font-semibold shrink-0">
            Permanently Closed
          </span>
        ) : store.activePromotion?.promoCode ? (
          <button
            type="button"
            onClick={(e) =>
              handleOpenBooking(
                store.activePromotion?.promoCode,
                (e.currentTarget as HTMLElement).getBoundingClientRect()
              )
            }
            className="px-5 py-2.5 rounded-full text-xs font-semibold tracking-wide bg-[#C26D53] hover:bg-[#B05B42] text-white flex items-center gap-1.5 shadow-md cursor-pointer shrink-0"
          >
            <Tag className="w-3.5 h-3.5" />
            <span>{t("bookWithPromo")}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={(e) =>
              handleOpenBooking(
                undefined,
                (e.currentTarget as HTMLElement).getBoundingClientRect()
              )
            }
            className="px-5 py-2.5 rounded-full text-xs font-semibold tracking-wide bg-[#C26D53] hover:bg-[#B05B42] text-white flex items-center gap-1.5 shadow-md cursor-pointer shrink-0"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{t("bookVisit")}</span>
          </button>
        )}
      </div>

      {/* Booking Concierge Modal with Origin Rect */}
      <SectionErrorBoundary fallbackCode="CXV-UI-404" sectionTitle="Booking Concierge">
        <BookingModal
          store={store}
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setSelectedPromoCode(undefined);
            setBookingOriginRect(null);
          }}
          initialPromoCode={selectedPromoCode}
          originRect={bookingOriginRect}
        />
      </SectionErrorBoundary>

      {/* Report Modal */}
      <ReportListingModal
        storeId={store.id}
        storeName={store.name}
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
      />

      {/* See All Reviews Modal */}
      {isAllReviewsOpen && store.googleReviews && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setIsAllReviewsOpen(false)}
        >
          <div
            className="relative w-full max-w-lg bento-card p-6 rounded-3xl shadow-2xl space-y-4 bg-[#FAF8F5] dark:bg-[#141413] max-h-[85vh] overflow-y-auto enterprise-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-stone-200 dark:border-white/10">
              <h3 className="font-display font-semibold text-base text-stone-900 dark:text-white">
                {t("reviewsHeading")} • {store.name}
              </h3>
              <button
                type="button"
                onClick={() => setIsAllReviewsOpen(false)}
                className="p-1 rounded-full text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              {store.googleReviews.map((rev, i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-2xl bg-stone-100 dark:bg-white/[0.03] space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-stone-900 dark:text-white">
                      {rev.author}
                    </span>
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {Array.from({ length: rev.rating }).map((_, starIdx) => (
                        <Star key={starIdx} className="w-3 h-3 fill-current" />
                      ))}
                    </div>
                  </div>
                  <p className="text-stone-600 dark:text-stone-400 italic leading-relaxed">
                    &ldquo;{rev.text}&rdquo;
                  </p>
                  {rev.date && (
                    <span className="text-[10px] text-stone-400 block">{rev.date}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Photo Lightbox Dialog */}
      {photos.length > 0 && lightboxIndex !== null && (
        <PhotoLightbox
          photos={photos}
          initialIndex={lightboxIndex}
          isOpen={lightboxIndex !== null}
          onClose={() => setLightboxIndex(null)}
          storeName={store.name}
        />
      )}

      {/* Visual Menu Lightbox Dialog */}
      {menuLightboxIndex !== null && store.visualMenuImages && store.visualMenuImages.length > 0 && (
        <PhotoLightbox
          photos={store.visualMenuImages.map((img, i) => ({
            url: img,
            alt: `${store.name} Menu Page ${i + 1}`,
          }))}
          initialIndex={menuLightboxIndex}
          isOpen={menuLightboxIndex !== null}
          onClose={() => setMenuLightboxIndex(null)}
          storeName={`${store.name} • Menu`}
        />
      )}
    </div>
  );
}
