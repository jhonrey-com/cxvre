import { CatalogIconName, LiveSeatingStatus, normalizeSeatingStatus } from "@/lib/schemas/store";

export interface IndustryPreset {
  sectionTitle: string;
  availableLabel: string;
  limitedLabel: string;
  busyLabel: string;
  fullLabel: string;
  capacityColumnLabel: string;
  bookingCtaLabel: string;
  defaultCatalogTitle: string;
  defaultCatalogIcon: CatalogIconName;
}

const FOOD_BEVERAGE_PRESET: IndustryPreset = {
  sectionTitle: "Live Table & Seating Availability",
  availableLabel: "Tables Available",
  limitedLabel: "Limited Tables",
  busyLabel: "Busy / Waitlist",
  fullLabel: "Full House",
  capacityColumnLabel: "Party Size",
  bookingCtaLabel: "Reserve a Table",
  defaultCatalogTitle: "Menu & Offerings",
  defaultCatalogIcon: "Utensils",
};

const CAFE_PRESET: IndustryPreset = {
  ...FOOD_BEVERAGE_PRESET,
  defaultCatalogTitle: "Drinks, Beans & Bites",
  defaultCatalogIcon: "Coffee",
};

const GAMING_PRESET: IndustryPreset = {
  sectionTitle: "Live PC & Gaming Station Availability",
  availableLabel: "PC Stations Ready",
  limitedLabel: "Few Rigs Left",
  busyLabel: "Busy / Short Queue",
  fullLabel: "All Stations Full",
  capacityColumnLabel: "Station / Hours",
  bookingCtaLabel: "Reserve a Station",
  defaultCatalogTitle: "Hourly Rates & PC Specs",
  defaultCatalogIcon: "Gamepad2",
};

const LAUNDRY_PRESET: IndustryPreset = {
  sectionTitle: "Live Machine & Drop-Off Capacity",
  availableLabel: "Machines Available",
  limitedLabel: "Drop-off Queue Open",
  busyLabel: "Busy / High Queue",
  fullLabel: "At Full Capacity",
  capacityColumnLabel: "Load / Drop-off Slot",
  bookingCtaLabel: "Book a Slot",
  defaultCatalogTitle: "Wash, Dry & Fold Rates",
  defaultCatalogIcon: "WashingMachine",
};

const APPOINTMENT_SERVICE_PRESET: IndustryPreset = {
  sectionTitle: "Live Slot & Specialist Availability",
  availableLabel: "Chairs / Slots Open",
  limitedLabel: "By Appointment Only",
  busyLabel: "Busy / Waitlist",
  fullLabel: "Fully Booked",
  capacityColumnLabel: "Service / Specialist",
  bookingCtaLabel: "Book an Appointment",
  defaultCatalogTitle: "Service Catalog & Rates",
  defaultCatalogIcon: "Sparkles",
};

const SALON_PRESET: IndustryPreset = {
  ...APPOINTMENT_SERVICE_PRESET,
  defaultCatalogTitle: "Hair, Grooming & Services",
  defaultCatalogIcon: "Scissors",
};

const CLINIC_PRESET: IndustryPreset = {
  ...APPOINTMENT_SERVICE_PRESET,
  defaultCatalogTitle: "Consultations & Treatments",
  defaultCatalogIcon: "Stethoscope",
};

const AUTO_PRESET: IndustryPreset = {
  ...APPOINTMENT_SERVICE_PRESET,
  defaultCatalogTitle: "Bay Services & Rates",
  defaultCatalogIcon: "Wrench",
};

const RETAIL_PRESET: IndustryPreset = {
  ...APPOINTMENT_SERVICE_PRESET,
  defaultCatalogTitle: "Featured Products & Price List",
  defaultCatalogIcon: "ShoppingBag",
};

const COWORKING_PRESET: IndustryPreset = {
  sectionTitle: "Live Desk & Room Availability",
  availableLabel: "Desks Available",
  limitedLabel: "Few Desks Left",
  busyLabel: "Busy / Limited Rooms",
  fullLabel: "At Full Capacity",
  capacityColumnLabel: "Desk / Duration",
  bookingCtaLabel: "Reserve a Desk",
  defaultCatalogTitle: "Day Passes & Room Rates",
  defaultCatalogIcon: "Monitor",
};

const INDUSTRY_PRESET_MAP: Record<string, IndustryPreset> = {
  RESTAURANT: FOOD_BEVERAGE_PRESET,
  CAFE: CAFE_PRESET,
  GAMING_CAFE: GAMING_PRESET,
  LAUNDRY: LAUNDRY_PRESET,
  COWORKING: COWORKING_PRESET,
  SALON: SALON_PRESET,
  HEALTH_WELLNESS: CLINIC_PRESET,
  STUDIO: APPOINTMENT_SERVICE_PRESET,
  AUTOMOTIVE: AUTO_PRESET,
  RETAIL: RETAIL_PRESET,
  SERVICES: APPOINTMENT_SERVICE_PRESET,
  OTHER: APPOINTMENT_SERVICE_PRESET,
};

export function getIndustryPreset(category?: string): IndustryPreset {
  if (!category) return APPOINTMENT_SERVICE_PRESET;
  return INDUSTRY_PRESET_MAP[category.toUpperCase()] || APPOINTMENT_SERVICE_PRESET;
}

export function getIndustryAvailabilityLabel(
  category: string | undefined,
  status: LiveSeatingStatus | string | undefined,
  customUnitLabel?: string
): string {
  const preset = getIndustryPreset(category);
  const normalized = normalizeSeatingStatus(status);
  switch (normalized) {
    case "LIMITED":
      return preset.limitedLabel;
    case "BUSY":
      return preset.busyLabel;
    case "FULL":
      return preset.fullLabel;
    case "AVAILABLE":
    default:
      return customUnitLabel?.trim() || preset.availableLabel;
  }
}

const FOOD_CATEGORIES = new Set(["RESTAURANT", "CAFE"]);

const INDUSTRY_CATALOG_TAGS_MAP: Record<string, readonly string[]> = {
  RESTAURANT: ["House Specialty", "Bestseller", "Vegetarian", "Vegan", "Spicy", "Halal-Friendly"],
  CAFE: ["House Specialty", "Bestseller", "Vegetarian", "Vegan", "Spicy", "Halal-Friendly"],
  GAMING_CAFE: ["High-Spec Rig", "VIP Booth", "Promo Rate", "Popular", "24/7 Access"],
  LAUNDRY: ["Wash & Dry", "Express", "Heavy Duty", "Detergent Included", "Bestseller"],
  SALON: ["Most Booked", "Senior Stylist", "Package Deal", "Express Service"],
  HEALTH_WELLNESS: ["Popular", "Recommended", "Package", "Walk-In Ready"],
  STUDIO: ["Popular", "Recommended", "Package", "Walk-In Ready"],
  COWORKING: ["Popular", "Recommended", "Package", "Walk-In Ready"],
  AUTOMOTIVE: ["Popular", "Recommended", "Package", "Walk-In Ready"],
  RETAIL: ["Popular", "Recommended", "Package", "Walk-In Ready"],
  SERVICES: ["Popular", "Recommended", "Package", "Walk-In Ready"],
  OTHER: ["Popular", "Recommended", "Package", "Walk-In Ready"],
};

const FOOD_ONLY_TAGS = new Set([
  "vegetarian",
  "vegan",
  "gluten-free",
  "halal",
  "halal-friendly",
  "spicy",
  "chef's pick",
  "house specialty",
]);

/**
 * Returns relevant item tag presets tailored to the business category.
 */
export function getIndustryCatalogTags(category?: string): string[] {
  const key = (category || "OTHER").toUpperCase();
  return [...(INDUSTRY_CATALOG_TAGS_MAP[key] || INDUSTRY_CATALOG_TAGS_MAP.OTHER)];
}

/**
 * Strips food-only dietary labels when displaying or saving items for non-food businesses.
 */
export function filterCatalogTagsForCategory(
  category: string | undefined,
  tags: readonly string[] | undefined
): string[] {
  if (!tags || tags.length === 0) return [];
  const key = (category || "OTHER").toUpperCase();
  if (FOOD_CATEGORIES.has(key)) {
    return tags.filter((t) => t.trim().length > 0);
  }
  return tags.filter((t) => {
    const cleaned = t.trim().toLowerCase();
    return cleaned.length > 0 && !FOOD_ONLY_TAGS.has(cleaned);
  });
}
