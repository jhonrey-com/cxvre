import { en, fil, translate, TranslationKey } from "../../src/lib/i18n";
import {
  isPrivateOrReservedIp,
  generateDomainVerificationToken,
} from "../../src/lib/security/domainVerification";
import {
  StorePromotionSchema,
  StorePhotosUpdateSchema,
  StoreAmenitiesSchema,
  StoreReviewsUpdateSchema,
} from "../../src/lib/schemas/store";
import { dbManager } from "../../src/lib/db";

async function runPhase2UnitTests(): Promise<void> {
  console.log("==========================================================");
  console.log("PHASE 2 & 2.1 UNIT TESTS");
  console.log("==========================================================");

  // 1. i18n Translation Dictionary Completeness
  console.log("1. Testing EN/FIL Dictionary Completeness & Consistency...");
  const enKeys = Object.keys(en) as TranslationKey[];
  const filKeys = Object.keys(fil) as TranslationKey[];

  if (enKeys.length === 0) {
    throw new Error("English dictionary is empty!");
  }

  for (const key of enKeys) {
    if (!fil[key] || typeof fil[key] !== "string" || fil[key].trim().length === 0) {
      throw new Error(`Missing or empty Filipino translation for key: "${key}"`);
    }
  }

  const sampleEn = translate("verifiedPlace", "en");
  const sampleFil = translate("verifiedPlace", "fil");

  if (sampleEn !== "Verified Place" || sampleFil !== "Verified na Spot") {
    throw new Error(`Unexpected translation output: EN="${sampleEn}", FIL="${sampleFil}"`);
  }
  console.log(`✓ 100% dictionary completeness verified (${enKeys.length} keys translated).`);

  // 2. SSRF Protection: Private and Reserved IP Blocker
  console.log("2. Testing SSRF Private and Reserved IP Blocker...");
  const restrictedIps = [
    "127.0.0.1",
    "127.0.0.254",
    "10.0.0.1",
    "10.255.255.255",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.0.1",
    "192.168.1.254",
    "169.254.169.254", // AWS/Cloud metadata
    "0.0.0.0",
    "::1",
    "::",
    "localhost",
  ];

  for (const ip of restrictedIps) {
    if (!isPrivateOrReservedIp(ip)) {
      throw new Error(`SSRF Failure: Restricted IP ${ip} was NOT blocked!`);
    }
  }

  const safePublicIps = ["8.8.8.8", "1.1.1.1", "104.21.50.100"];
  for (const ip of safePublicIps) {
    if (isPrivateOrReservedIp(ip)) {
      throw new Error(`False Positive: Public safe IP ${ip} was incorrectly blocked!`);
    }
  }
  console.log("✓ SSRF IP blocker successfully rejected 100% of internal/loopback vectors.");

  // 3. DNS Verification Token Generation
  console.log("3. Testing Deterministic Domain Verification Token Generation...");
  const token1 = generateDomainVerificationToken("store_cebu_01", "mycafe.ph");
  const token2 = generateDomainVerificationToken("store_cebu_01", "mycafe.ph");
  const tokenDifferent = generateDomainVerificationToken("store_cebu_02", "mycafe.ph");

  if (!token1.startsWith("cxvre_") || token1 !== token2) {
    throw new Error("Domain token is not deterministic across repeated calls for same store/domain!");
  }
  if (token1 === tokenDifferent) {
    throw new Error("Domain tokens must differ across different stores!");
  }
  console.log(`✓ Domain token generation verified (${token1}).`);

  // 4. Promo Code Schema Validation
  console.log("4. Testing Promo Code Schema Validation...");
  const validPromo = StorePromotionSchema.parse({
    storeId: "store_cebu_01",
    title: "Rainy Day 15% Off",
    description: "Applicable on pastries",
    promoCode: "cebu15", // should transform to uppercase
    discountPercent: 15,
  });

  if (validPromo.promoCode !== "CEBU15") {
    throw new Error(`Expected uppercase CEBU15, got ${validPromo.promoCode}`);
  }

  let invalidPromoCaught = false;
  try {
    StorePromotionSchema.parse({
      storeId: "store_cebu_01",
      title: "Bad Promo",
      promoCode: "INVALID CODE WITH SPACES!",
      discountPercent: 99, // Max allowed is 90%
    });
  } catch {
    invalidPromoCaught = true;
  }
  if (!invalidPromoCaught) {
    throw new Error("Invalid promo code format or discount bounds was not rejected!");
  }
  console.log("✓ Promo code schema validation and uppercase normalization verified.");

  // 5. Media & Amenities Schemas
  console.log("5. Testing Photo Limiters and Amenity Schemas...");
  const validPhotos = StorePhotosUpdateSchema.parse({
    storeId: "store_01",
    photos: [
      "https://images.unsplash.com/photo-1",
      "https://images.unsplash.com/photo-2",
      "data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=",
    ],
  });

  if (validPhotos.photos.length !== 3) {
    throw new Error("Photos array mismatch");
  }

  // Reject more than 5 photos
  let photoOverflowCaught = false;
  try {
    StorePhotosUpdateSchema.parse({
      storeId: "store_01",
      photos: [
        "https://example.com/1.jpg",
        "https://example.com/2.jpg",
        "https://example.com/3.jpg",
        "https://example.com/4.jpg",
        "https://example.com/5.jpg",
        "https://example.com/6.jpg", // 6th photo exceeds max 5
      ],
    });
  } catch {
    photoOverflowCaught = true;
  }
  if (!photoOverflowCaught) {
    throw new Error("Exceeding 5 photos limit was not rejected!");
  }

  // Amenities Schema
  const validAmenities = StoreAmenitiesSchema.parse({
    storeId: "store_01",
    amenities: ["Outdoor Seating", "Fast Wi-Fi", "Pet Friendly"],
  });
  if (validAmenities.amenities.length !== 3) {
    throw new Error("Amenities array mismatch");
  }

  // Reviews Schema
  const validReviews = StoreReviewsUpdateSchema.parse({
    storeId: "store_01",
    googleRating: 4.8,
    googleReviewsCount: 150,
    reviews: [
      {
        author: "Maria Santos",
        rating: 5,
        text: "Exceptional dining and warm atmosphere.",
        date: "Yesterday",
      },
    ],
  });
  if (!validReviews.reviews || validReviews.reviews.length !== 1) {
    throw new Error("Reviews parsing failed");
  }
  console.log("✓ Photo limiters (max 5), Amenities, and Google Reviews schemas verified.");

  // 6. Database Cursor/Offset Pagination
  console.log("6. Testing Database Store Pagination Bounds (12 per page)...");
  const paged1 = dbManager.listStoresPaginated({ limit: 12, offset: 0 });
  if (paged1.limit !== 12 || paged1.offset !== 0) {
    throw new Error(`Expected limit=12, offset=0, got limit=${paged1.limit}, offset=${paged1.offset}`);
  }
  console.log(`✓ Paginated query verified (returned ${paged1.stores.length} items, total: ${paged1.total}).`);

  console.log("==========================================================");
  console.log(">>> [SUCCESS] ALL PHASE 2 & 2.1 UNIT TESTS PASSED 100%!");
  console.log("==========================================================");
}

runPhase2UnitTests().catch((err) => {
  console.error("Phase 2 unit tests failed:", err);
  process.exit(1);
});

