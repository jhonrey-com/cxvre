import { z } from "zod";
import { QR_IMAGE_LIMITS, validateImageDataUrl } from "@/lib/security/imageValidation";

/**
 * Supported Store Categories (All-Industry Philippine Establishments)
 */
export const StoreCategoryEnum = z.enum([
  "RESTAURANT",
  "CAFE",
  "LAUNDRY",
  "GAMING_CAFE",
  "COWORKING",
  "SALON",
  "AUTOMOTIVE",
  "HEALTH_WELLNESS",
  "RETAIL",
  "SERVICES",
  "STUDIO",
  "OTHER",
]);
export type StoreCategory = z.infer<typeof StoreCategoryEnum>;

export const STORE_CATEGORY_LABELS: Record<StoreCategory, string> = {
  RESTAURANT: "Restaurant & Dining",
  CAFE: "Cafe & Coffee",
  LAUNDRY: "Laundry & Dry Cleaning",
  GAMING_CAFE: "Computer Shop & Gaming Cafe",
  COWORKING: "Co-Working & Study Hub",
  SALON: "Barbershop & Salon",
  AUTOMOTIVE: "Auto Care & Repair",
  HEALTH_WELLNESS: "Wellness & Clinic",
  RETAIL: "Specialty Retail",
  SERVICES: "Local Services",
  STUDIO: "Studio & Creative",
  OTHER: "Other Establishments",
};

export const RESERVATION_UNIT_OPTIONS = [
  "Table",
  "PC / Gaming Station",
  "Study Desk",
  "Laundry Machine / Drop-off Slot",
  "Salon Chair",
  "Service Appointment",
] as const;
export type ReservationUnitLabel = (typeof RESERVATION_UNIT_OPTIONS)[number];

/**
 * Four-tier Price Level (PHP ₱)
 */
export const PriceLevelEnum = z.enum(["₱", "₱₱", "₱₱₱", "₱₱₱₱"]);
export type PriceLevel = z.infer<typeof PriceLevelEnum>;

/**
 * Three-tier Store Verification Status
 */
export const StoreVerificationStatusEnum = z.enum([
  "PENDING_REVIEW",
  "VERIFIED",
  "DEACTIVATED",
]);
export type StoreVerificationStatus = z.infer<typeof StoreVerificationStatusEnum>;

export const StoreLifecycleStatusEnum = z.enum([
  "ACTIVE",
  "PAUSED",
  "FOR_SALE",
  "PERMANENTLY_CLOSED",
]);
export type StoreLifecycleStatus = z.infer<typeof StoreLifecycleStatusEnum>;

/**
 * Live Seating & Capacity Availability Status (4-State)
 */
export const LiveSeatingStatusEnum = z.enum([
  "AVAILABLE",
  "LIMITED",
  "BUSY",
  "FULL",
]);
export type LiveSeatingStatus = z.infer<typeof LiveSeatingStatusEnum>;

/**
 * Normalizes stored or legacy seating status values into the 4-state enum.
 */
export function normalizeSeatingStatus(raw?: string | null): LiveSeatingStatus {
  switch ((raw || "").toUpperCase()) {
    case "LIMITED":
      return "LIMITED";
    case "BUSY":
    case "WAITLIST":
      return "BUSY";
    case "FULL":
    case "CLOSED":
      return "FULL";
    case "AVAILABLE":
    default:
      return "AVAILABLE";
  }
}

/**
 * Dynamic Dual-Mode Menu Schemas
 */
export const MenuModeEnum = z.enum(["VISUAL", "STRUCTURED"]);
export type MenuMode = z.infer<typeof MenuModeEnum>;

export const MenuStatusEnum = z.enum(["PUBLISHED", "HIDDEN", "REVISING"]);
export type MenuStatus = z.infer<typeof MenuStatusEnum>;

export const MenuItemSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(250).optional().default(""),
  price: z.coerce.number().min(0).max(100000),
  isAvailable: z.boolean().default(true),
  dietaryTags: z.array(z.string().trim().max(30)).max(5).optional().default([]),
  photoUrl: z.string().trim().url().optional().or(z.literal("")),
});
export type MenuItem = z.infer<typeof MenuItemSchema>;

export const MenuSectionSchema = z.object({
  id: z.string(),
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(200).optional(),
  items: z.array(MenuItemSchema).max(50),
});
export type MenuSection = z.infer<typeof MenuSectionSchema>;

/**
 * Normalize and validate E.164 Phone numbers with special handling for Philippine formats
 * (+639XXXXXXXXX or 09XXXXXXXXX -> +639XXXXXXXXX)
 */
export const phoneSchema = z
  .string()
  .trim()
  .transform((val) => {
    const cleaned = val.replace(/[\s\-()]/g, "");
    if (cleaned.startsWith("09") && cleaned.length === 11) {
      return `+63${cleaned.slice(1)}`;
    }
    if (cleaned.startsWith("9") && cleaned.length === 10) {
      return `+63${cleaned}`;
    }
    return cleaned;
  })
  .refine((val) => /^\+[1-9]\d{7,14}$/.test(val), {
    message: "Phone number must be a valid E.164 format (e.g. +639171234567)",
  });

/**
 * Sanitize string helper: strips HTML tags
 */
export const sanitizeString = (max: number, min: number = 1) =>
  z
    .string()
    .trim()
    .min(min, `Minimum ${min} character required`)
    .max(max, `Maximum ${max} characters allowed`)
    .transform((val) => val.replace(/<[^>]*>/g, ""));

/**
 * Merchant Self-Serve Registration Schema
 * No document/photo uploads required -> immediate provisional activation
 */
export const MerchantRegistrationSchema = z.object({
  name: sanitizeString(100, 2),
  category: StoreCategoryEnum,
  categoryTags: z.array(z.string().trim().max(50)).max(8).optional().default([]),
  logoUrl: z.string().trim().url().optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().default(""),
  address: sanitizeString(250, 5),
  barangay: z.string().trim().max(100).optional().default(""),
  city: z.string().trim().max(100).optional().default(""),
  province: z.string().trim().max(100).optional().default(""),
  priceLevel: PriceLevelEnum.optional().default("₱₱"),
  businessHours: z.string().trim().max(100).optional().default("Mon - Sun: 9:00 AM - 9:00 PM"),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  mapsUrl: z
    .string()
    .trim()
    .url("Must be a valid URL (Google Maps or Apple Maps link)")
    .refine(
      (url) =>
        url.includes("google.com/maps") ||
        url.includes("maps.google.com") ||
        url.includes("maps.app.goo.gl") ||
        url.includes("apple.com/maps") ||
        url.includes("maps.apple.com"),
      {
        message: "Must be a direct link to Google Maps or Apple Maps",
      }
    ),
  phone: phoneSchema,
  email: z.string().trim().email("Must be a valid email address").toLowerCase(),
  publicKeySpki: z
    .string()
    .trim()
    .min(100, "Valid Web Crypto SPKI Base64 public key required"),
  encryptedPrivateKey: z
    .string()
    .trim()
    .min(10, "Passphrase-wrapped private key required"),
  keySalt: z.string().trim().min(8, "Key salt required"),
  keyIv: z.string().trim().min(8, "Key IV required"),
  authKey: z.string().trim().min(16).optional(),
  brandId: z.string().trim().optional(),
  reservationUnitLabel: z.string().trim().max(60).optional().default("Table"),
  attestationConsented: z.literal(true, {
    message: "You must attest to physical business existence under RA 8792/10173/11967",
  }),
  turnstileToken: z.string().optional(),
});

export type MerchantRegistrationInput = z.infer<typeof MerchantRegistrationSchema>;

/**
 * Split-Key Zero-Knowledge Merchant Login Schema
 */
export const MerchantLoginSchema = z.object({
  identifier: z.string().trim().min(3, "Phone number or email required"),
  authKey: z.string().trim().min(16, "Client-derived authentication key required"),
  turnstileToken: z.string().optional(),
});

export type MerchantLoginInput = z.infer<typeof MerchantLoginSchema>;

/**
 * Store Promotion Schema (Supports Multi-Promotions & Restricted Coupon Codes)
 */
export const PromoDiscountTypeEnum = z.enum(["PERCENTAGE", "FIXED_PHP", "COMPLIMENTARY_ITEM"]);
export type PromoDiscountType = z.infer<typeof PromoDiscountTypeEnum>;

export const StorePromotionSchema = z.object({
  id: z.string().optional(),
  storeId: z.string().min(1, "Store ID required"),
  title: sanitizeString(120, 3),
  description: z.string().trim().max(300).optional().default(""),
  promoCode: z
    .string()
    .trim()
    .min(3, "Promo code must be at least 3 characters")
    .max(20, "Promo code cannot exceed 20 characters")
    .regex(/^[A-Z0-9_\-]+$/i, "Promo code can only contain letters, numbers, and dashes")
    .transform((v) => v.toUpperCase())
    .optional(),
  discountType: PromoDiscountTypeEnum.optional().default("PERCENTAGE"),
  discountPercent: z.coerce.number().min(1).max(95).optional(),
  discountValue: z.coerce.number().min(1).max(100000).optional(),
  complimentaryItem: z.string().trim().max(100).optional(),
  startDate: z.coerce.number().optional(),
  expiresAt: z.coerce.number().optional(),
  minPartySize: z.coerce.number().min(1).max(50).optional(),
  maxRedemptions: z.coerce.number().min(1).max(10000).optional(),
  validDays: z.array(z.string().trim()).max(7).optional().default(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]),
});
export type StorePromotionInput = Omit<
  z.infer<typeof StorePromotionSchema>,
  "discountType" | "validDays" | "description"
> & {
  description?: string;
  discountType?: PromoDiscountType;
  validDays?: string[];
};

export interface StorePromotion {
  id: string;
  storeId: string;
  title: string;
  description?: string;
  promoCode?: string;
  discountType?: PromoDiscountType;
  discountPercent?: number;
  discountValue?: number;
  complimentaryItem?: string;
  startDate?: number;
  expiresAt?: number;
  minPartySize?: number;
  maxRedemptions?: number;
  currentRedemptions?: number;
  validDays?: string[];
  isActive: boolean;
  createdAt: number;
}

/**
 * Brand Group / Enterprise Family Branding Schema
 */
export const BrandGroupSchema = z.object({
  name: sanitizeString(100, 2),
  tagline: z.string().trim().max(160).optional(),
  logoUrl: z.string().trim().url().optional(),
});
export type BrandGroupInput = z.infer<typeof BrandGroupSchema>;

export interface BrandGroup {
  id: string;
  name: string;
  tagline?: string;
  logoUrl?: string;
  branchCount?: number;
  createdAt: number;
}

/**
 * Domain Verification Request Schema
 */
export const DomainVerificationSchema = z.object({
  storeId: z.string().min(1),
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/, "Valid domain required (e.g. mycafe.ph)"),
  method: z.enum(["DNS_TXT", "WELL_KNOWN_HTTP"]).default("DNS_TXT"),
});
export type DomainVerificationInput = z.infer<typeof DomainVerificationSchema>;

/**
 * Store Highlights & Amenity Tags Schema
 */
export const AmenityTagsEnum = z.enum([
  "Outdoor Seating",
  "Fast Wi-Fi",
  "Pet Friendly",
  "Airtight AC",
  "Acoustic Nights",
  "Locally Sourced",
  "Wheelchair Accessible",
  "Parking Available",
  "Cashless Payments",
  "Quiet Workspaces",
  "Specialty Coffee",
  "Organic Ingredients",
]);
export type AmenityTag = z.infer<typeof AmenityTagsEnum>;
export const AMENITY_TAGS = AmenityTagsEnum.options;

export const StoreAmenitiesSchema = z.object({
  storeId: z.string().min(1),
  amenities: z.array(z.string().trim().max(50)).max(12),
});

/**
 * Google Reviews & Testimonials Schema
 */
export const GoogleReviewItemSchema = z.object({
  author: sanitizeString(80, 1),
  rating: z.coerce.number().min(1).max(5),
  text: sanitizeString(400, 3),
  date: z.string().trim().max(40).optional().default("Recently"),
});

export const StoreReviewsUpdateSchema = z.object({
  storeId: z.string().min(1),
  googlePlaceId: z.string().trim().max(120).optional(),
  googleRating: z.coerce.number().min(1.0).max(5.0).optional(),
  googleReviewsCount: z.coerce.number().min(0).max(50000).optional(),
  reviews: z.array(GoogleReviewItemSchema).max(3).optional(),
});

/**
 * Structured Store Highlight Photo Item Schema (with custom alt text)
 */
export const StorePhotoItemSchema = z.union([
  z
    .string()
    .trim()
    .min(1)
    .transform((url) => ({
      url,
      alt: "Store Highlight Photo",
    })),
  z.object({
    url: z.string().trim().min(1),
    alt: z
      .string()
      .trim()
      .max(160, "Alt text cannot exceed 160 characters")
      .transform((val) => val.replace(/<[^>]*>/g, ""))
      .default("Store Highlight Photo"),
  }),
]);

export type StorePhoto = { url: string; alt: string };

/**
 * Normalizes legacy strings or object arrays into strictly typed StorePhoto[]
 */
export function normalizeStorePhotos(photos?: unknown): StorePhoto[] {
  if (!photos) return [];
  let rawList: unknown[] = [];
  if (typeof photos === "string") {
    try {
      const parsed = JSON.parse(photos);
      rawList = Array.isArray(parsed) ? parsed : [photos];
    } catch {
      rawList = [photos];
    }
  } else if (Array.isArray(photos)) {
    rawList = photos;
  }
  return rawList
    .slice(0, 2)
    .map((item) => {
      if (typeof item === "string") {
        return { url: item.trim(), alt: "Store Highlight Photo" };
      }
      if (item && typeof item === "object") {
        const obj = item as { url?: string; alt?: string };
        const url = String(obj.url || "").trim();
        const alt = String(obj.alt || "Store Highlight Photo")
          .slice(0, 160)
          .replace(/<[^>]*>/g, "");
        return { url, alt };
      }
      return null;
    })
    .filter((p): p is StorePhoto => Boolean(p && p.url.length > 0));
}

export function getPhotoUrl(photo: string | StorePhoto | undefined): string {
  if (!photo) return "";
  if (typeof photo === "string") return photo;
  return photo.url || "";
}

export function getPhotoAlt(photo: string | StorePhoto | undefined, fallback = "Store Highlight Photo"): string {
  if (!photo) return fallback;
  if (typeof photo === "string") return fallback;
  return photo.alt || fallback;
}

/**
 * Strict Phase 3 Highlight Photos Schema: Maximum 2 Photos with sanitized alt text
 */
export const StoreHighlightPhotosSchema = z.object({
  storeId: z.string().min(1),
  photos: z.array(StorePhotoItemSchema).max(2, "Maximum 2 highlight photos allowed per store"),
});

/**
 * Store Photo Gallery Schema (Backwards-compatible)
 */
export const StorePhotosUpdateSchema = z.object({
  storeId: z.string().min(1),
  photos: z
    .array(StorePhotoItemSchema)
    .max(5, "Maximum 5 photos allowed per store"),
});

/**
 * Merchant Dashboard View Preferences
 */
export const MerchantDashboardPreferencesSchema = z.object({
  sectionOrder: z.array(z.enum(["reception", "analytics", "broadcast", "partners"])).optional(),
  hiddenSections: z.array(z.string()).optional(),
  defaultTimeframe: z.enum(["24h", "7d", "30d"]).optional(),
  audioSound: z.enum(["marimba", "bell", "harp", "pulse"]).optional(),
  isAudioMuted: z.boolean().optional(),
});

export type MerchantDashboardPreferences = z.infer<typeof MerchantDashboardPreferencesSchema>;

/**
 * Public Store Listing Entity (No private keys or confidential data)
 */
export interface StoreListing {
  id: string;
  name: string;
  category: StoreCategory;
  categoryTags?: string[];
  logoUrl?: string;
  description?: string;
  address: string;
  barangay?: string;
  city?: string;
  province?: string;
  priceLevel?: PriceLevel;
  recoCount?: number;
  businessHours?: string;
  latitude: number;
  longitude: number;
  mapsUrl: string;
  phone: string;
  email: string;
  publicKeySpki: string;
  verificationStatus: StoreVerificationStatus;
  attestationConsented: boolean;
  createdAt: number;
  updatedAt: number;
  distanceKm?: number;
  // Phase 2 & Phase 3 Extensions
  brandId?: string;
  brandName?: string;
  branchCount?: number;
  verifiedDomain?: string;
  domainVerifiedAt?: number;
  photos?: StorePhoto[];
  amenities?: string[];
  googlePlaceId?: string;
  googleRating?: number;
  googleReviewsCount?: number;
  googleReviews?: Array<{ author: string; rating: number; text: string; date: string }>;
  activePromotion?: StorePromotion;
  promotions?: StorePromotion[];
  announcement?: string;
  isPhysicallyNew?: boolean;
  dashboardPreferences?: MerchantDashboardPreferences;
  partnerStoreIds?: string[];
  partnerStores?: Array<{ id: string; name: string; category: string; city?: string; verifiedDomain?: string }>;
  apiKeysCount?: { test: number; prod: number };
  webhookConfig?: { testUrl?: string; prodUrl?: string };
  // Phase 5 Multi-Store, Dynamic Menu & Live Availability Extensions
  liveSeatingStatus?: LiveSeatingStatus;
  customSeatingNote?: string;
  verifiedAt?: number;
  deactivationReason?: string;
  ownerEmail?: string;
  merchantAccountId?: string;
  menuMode?: MenuMode;
  menuStatus?: MenuStatus;
  visualMenuImages?: string[];
  menuSections?: MenuSection[];
  // Phase 7 All-Industry & Sponsored Spotlights Extensions
  reservationUnitLabel?: string;
  sponsoredEarlyAccess?: boolean;
  // Phase 10 Video Highlights, Customizable Catalog & Expanded Details
  videoUrl?: string;
  catalogEnabled?: boolean;
  catalogTitle?: string;
  catalogIcon?: CatalogIconName;
  landmarkNotes?: string;
  parkingInfo?: string;
  paymentMethods?: string[];
  reservationPolicy?: string;
  socialLinks?: StoreSocialLinks;
  // Phase 11 Store Lifecycle Management
  lifecycleStatus?: StoreLifecycleStatus;
  pausedUntilNote?: string;
  reopenDate?: string;
  forSaleToken?: string;
  closedNotice?: string;
  // Phase 12 Optional Direct QR Reservation Fee
  reservationFeeEnabled?: boolean;
  reservationFeeAmount?: number;
  reservationFeeLabel?: string;
  reservationFeeQrUrl?: string;
  reservationFeePolicy?: string;
  // Phase 13 Short Booking Link Code
  bookingCode?: string;
}

export const CATALOG_ICON_OPTIONS = [
  "Utensils",
  "Coffee",
  "Monitor",
  "Gamepad2",
  "WashingMachine",
  "Scissors",
  "Stethoscope",
  "Wrench",
  "Sparkles",
  "ShoppingBag",
  "BookOpen",
  "Tag",
] as const;

export const CatalogIconEnum = z.enum(CATALOG_ICON_OPTIONS);
export type CatalogIconName = z.infer<typeof CatalogIconEnum>;

export const PAYMENT_METHOD_OPTIONS = [
  "Cash",
  "GCash",
  "Maya",
  "QRPh",
  "Credit/Debit Cards",
  "Bank Transfer",
] as const;

export interface StoreSocialLinks {
  facebook?: string;
  instagram?: string;
  tiktok?: string;
}

const optionalSocialUrlSchema = z
  .string()
  .trim()
  .max(200)
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const u = new URL(val.startsWith("http") ? val : `https://${val}`);
        return u.protocol === "http:" || u.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Must be a valid http(s) URL" }
  )
  .optional()
  .or(z.literal(""));

export const StoreSocialLinksSchema = z.object({
  facebook: optionalSocialUrlSchema,
  instagram: optionalSocialUrlSchema,
  tiktok: optionalSocialUrlSchema,
});

export interface ParsedVideoUrlResult {
  valid: boolean;
  provider?: "youtube" | "vimeo";
  videoId?: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  error?: string;
}

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

const VIMEO_HOSTS = new Set([
  "vimeo.com",
  "www.vimeo.com",
  "player.vimeo.com",
]);

/**
 * Strictly parses a merchant-submitted video URL against an explicit YouTube / Vimeo allowlist
 * and returns a privacy-enhanced canonical embed URL. Rejects javascript:/data: and unknown hosts.
 */
export function parseAndSanitizeVideoUrl(rawUrl?: string | null): ParsedVideoUrlResult {
  const trimmed = (rawUrl ?? "").trim();
  if (!trimmed) {
    return { valid: true, embedUrl: undefined };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "Enter a valid full URL starting with https://." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, error: "Only http(s) YouTube or Vimeo links are permitted." };
  }

  const host = parsed.hostname.toLowerCase();

  if (YOUTUBE_HOSTS.has(host)) {
    let videoId: string | null = null;
    const segments = parsed.pathname.split("/").filter(Boolean);

    if (host === "youtu.be") {
      videoId = segments[0] || null;
    } else if (parsed.pathname === "/watch" || parsed.pathname === "/watch/") {
      videoId = parsed.searchParams.get("v");
    } else if (
      segments.length >= 2 &&
      (segments[0] === "embed" || segments[0] === "shorts" || segments[0] === "live")
    ) {
      videoId = segments[1];
    }

    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      return {
        valid: false,
        error: "Could not recognize a valid 11-character YouTube video ID.",
      };
    }

    return {
      valid: true,
      provider: "youtube",
      videoId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    };
  }

  if (VIMEO_HOSTS.has(host)) {
    const segments = parsed.pathname.split("/").filter(Boolean);
    const candidate =
      host === "player.vimeo.com" && segments[0] === "video"
        ? segments[1]
        : segments[segments.length - 1];

    if (!candidate || !/^\d{4,15}$/.test(candidate)) {
      return {
        valid: false,
        error: "Could not recognize a valid numeric Vimeo video ID.",
      };
    }

    return {
      valid: true,
      provider: "vimeo",
      videoId: candidate,
      embedUrl: `https://player.vimeo.com/video/${candidate}`,
    };
  }

  return {
    valid: false,
    error: "Only YouTube (youtube.com, youtu.be) and Vimeo (vimeo.com) links are allowed.",
  };
}

/**
 * Merchant Self-Serve Store Profile Settings Update Schema
 */
export const UpdateStoreSettingsSchema = z.object({
  storeId: z.string().min(1),
  name: sanitizeString(100, 2).optional(),
  category: StoreCategoryEnum.optional(),
  categoryTags: z.array(z.string().trim().max(50)).max(8).optional(),
  logoUrl: z.string().trim().url().optional().or(z.literal("")),
  description: z.string().trim().max(500).optional(),
  address: sanitizeString(250, 5).optional(),
  barangay: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  province: z.string().trim().max(100).optional(),
  priceLevel: PriceLevelEnum.optional(),
  businessHours: z.string().trim().max(100).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  mapsUrl: z.string().trim().url().optional(),
  phone: phoneSchema.optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  photos: z.array(StorePhotoItemSchema).max(2, "Maximum 2 highlight photos allowed").optional(),
  amenities: z.array(z.string().trim().max(50)).max(12).optional(),
  announcement: z.string().trim().max(300).optional(),
  dashboardPreferences: MerchantDashboardPreferencesSchema.optional(),
  partnerStoreIds: z.array(z.string().trim()).max(10).optional(),
  liveSeatingStatus: LiveSeatingStatusEnum.optional(),
  customSeatingNote: z.string().trim().max(200).optional(),
  reservationUnitLabel: z.string().trim().max(60).optional(),
  sponsoredEarlyAccess: z.boolean().optional(),
  menuMode: MenuModeEnum.optional(),
  menuStatus: MenuStatusEnum.optional(),
  visualMenuImages: z.array(z.string().trim().url()).max(4).optional(),
  menuSections: z.array(MenuSectionSchema).max(20).optional(),
  deactivationReason: z.string().trim().max(300).optional(),
  videoUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .or(z.literal(""))
    .superRefine((val, ctx) => {
      if (!val) return;
      const check = parseAndSanitizeVideoUrl(val);
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: check.error || "Invalid video URL",
        });
      }
    })
    .transform((val) => {
      if (!val) return "";
      return parseAndSanitizeVideoUrl(val).embedUrl || "";
    }),
  catalogEnabled: z.boolean().optional(),
  catalogTitle: z.string().trim().max(80).optional(),
  catalogIcon: CatalogIconEnum.optional(),
  landmarkNotes: z.string().trim().max(200).optional(),
  parkingInfo: z.string().trim().max(200).optional(),
  paymentMethods: z.array(z.string().trim().max(40)).max(10).optional(),
  reservationPolicy: z.string().trim().max(300).optional(),
  socialLinks: StoreSocialLinksSchema.optional(),
  lifecycleStatus: StoreLifecycleStatusEnum.optional(),
  pausedUntilNote: z.string().trim().max(240).optional(),
  reopenDate: z.string().trim().max(60).optional(),
  forSaleToken: z.string().trim().max(120).optional(),
  closedNotice: z.string().trim().max(280).optional(),
  reservationFeeEnabled: z.boolean().optional(),
  reservationFeeAmount: z.coerce.number().min(0).max(50000).optional(),
  reservationFeeLabel: z.string().trim().max(100).optional(),
  reservationFeeQrUrl: z
    .string()
    .trim()
    .max(3_200_000)
    .optional()
    .or(z.literal(""))
    .superRefine((val, ctx) => {
      if (!val) return;
      const checked = validateImageDataUrl(val, QR_IMAGE_LIMITS);
      if (!checked.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: checked.error || "Invalid payment QR image.",
        });
      }
    }),
  reservationFeePolicy: z.string().trim().max(280).optional(),
});
export type UpdateStoreSettingsInput = z.infer<typeof UpdateStoreSettingsSchema>;

/**
 * Extended Merchant Profile for Decryption Portal
 */
export interface MerchantVaultRecord extends StoreListing {
  encryptedPrivateKey: string;
  keySalt: string;
  keyIv: string;
}
