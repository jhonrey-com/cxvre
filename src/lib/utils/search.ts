import { StoreListing } from "@/lib/schemas/store";

export interface OmniSearchSuggestion {
  type: "STORE" | "MENU_ITEM" | "CATEGORY" | "LOCATION";
  label: string;
  sublabel?: string;
  storeId?: string;
  queryValue: string;
}

/**
 * Normalized, case-insensitive matching across:
 * Store Name, Multi-Categories, Street Address, Barangay, City, Province, Amenities/Highlights, and Menu Item Names.
 */
export function matchesStoreOmniSearch(store: StoreListing, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const menuItemText = (store.menuSections || [])
    .flatMap((section) => [
      section.title,
      ...section.items.map((item) => `${item.name} ${item.description || ""} ${(item.dietaryTags || []).join(" ")}`),
    ])
    .join(" ");

  const searchableCorpus = [
    store.name,
    store.category,
    store.category.replace(/_/g, " "),
    ...(store.categoryTags || []),
    store.address,
    store.barangay || "",
    store.city || "",
    store.province || "",
    store.description || "",
    ...(store.amenities || []),
    menuItemText,
  ]
    .join(" ")
    .toLowerCase();

  // Support multi-word token matching or full substring matching
  if (searchableCorpus.includes(q)) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    return tokens.every((tok) => searchableCorpus.includes(tok));
  }
  return false;
}

/**
 * Filter a list of stores client-side using normalized omni-search
 */
export function filterStoresOmni(stores: StoreListing[], rawQuery: string): StoreListing[] {
  const q = rawQuery.trim();
  if (!q) return stores;
  return stores.filter((s) => matchesStoreOmniSearch(s, q));
}

/**
 * Build real-time autocomplete suggestions across Places, Menu Items, Categories, and Locations
 */
export function buildOmniSuggestions(
  stores: StoreListing[],
  rawQuery: string,
  maxTotal = 8
): OmniSearchSuggestion[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const suggestions: OmniSearchSuggestion[] = [];
  const seenKeys = new Set<string>();

  // 1. Direct Store Name matches
  for (const store of stores) {
    if (store.name.toLowerCase().includes(q)) {
      const key = `STORE:${store.id}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        suggestions.push({
          type: "STORE",
          label: store.name,
          sublabel: `${store.category.replace(/_/g, " ")} • ${store.city || store.province || store.address}`,
          storeId: store.id,
          queryValue: store.name,
        });
      }
    }
    if (suggestions.length >= maxTotal) return suggestions;
  }

  // 2. Menu Item matches
  for (const store of stores) {
    for (const sec of store.menuSections || []) {
      for (const item of sec.items || []) {
        if (item.name.toLowerCase().includes(q)) {
          const key = `MENU:${store.id}:${item.name.toLowerCase()}`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            suggestions.push({
              type: "MENU_ITEM",
              label: item.name,
              sublabel: `₱${item.price} at ${store.name} (${store.city || "PH"})`,
              storeId: store.id,
              queryValue: item.name,
            });
          }
        }
        if (suggestions.length >= maxTotal) return suggestions;
      }
    }
  }

  // 3. Category & Amenity matches
  for (const store of stores) {
    const cats = [store.category.replace(/_/g, " "), ...(store.categoryTags || []), ...(store.amenities || [])];
    for (const cat of cats) {
      if (cat.toLowerCase().includes(q)) {
        const key = `CAT:${cat.toLowerCase()}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          suggestions.push({
            type: "CATEGORY",
            label: cat,
            sublabel: "Category / Highlight",
            queryValue: cat,
          });
        }
      }
      if (suggestions.length >= maxTotal) return suggestions;
    }
  }

  // 4. Location (Barangay / City / Province) matches
  for (const store of stores) {
    const locs = [store.barangay, store.city, store.province].filter(Boolean) as string[];
    for (const loc of locs) {
      if (loc.toLowerCase().includes(q)) {
        const key = `LOC:${loc.toLowerCase()}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          suggestions.push({
            type: "LOCATION",
            label: loc,
            sublabel: "Location in Philippines",
            queryValue: loc,
          });
        }
      }
      if (suggestions.length >= maxTotal) return suggestions;
    }
  }

  return suggestions;
}

