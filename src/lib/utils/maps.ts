/**
 * Dual-Mode Map Utility for CXVRE
 * Generates both direct coordinate pin links and complete street address navigation directions.
 */

export interface DualMapLinks {
  coordinatesUrl: string;
  directionsUrl: string;
}

export function getDualMapLinks(
  latitude: number,
  longitude: number,
  address: string,
  storeName?: string
): DualMapLinks {
  const encodedName = storeName ? encodeURIComponent(storeName) : "";
  const encodedAddress = encodeURIComponent(address);

  // 1. Direct Coordinates Pin (Precise GIS Marker)
  const coordinatesUrl = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

  // 2. Complete Street Address Navigation / Turn-by-Turn Directions
  const destinationQuery = encodedName ? `${encodedName},+${encodedAddress}` : encodedAddress;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${destinationQuery}`;

  return {
    coordinatesUrl,
    directionsUrl,
  };
}

/**
 * Exact Coordinate Google Maps Query URL
 * Mandatory URL format: queries by exact latitude,longitude for reliable GIS routing across the Philippines.
 */
export function getGoogleMapsCoordinateUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

/**
 * Google Maps URL Generator (defaults to exact coordinates)
 */
export function getGoogleMapsSearchUrl(
  storeName: string,
  address: string,
  city?: string,
  latitude?: number,
  longitude?: number
): string {
  if (latitude !== undefined && longitude !== undefined && !isNaN(latitude) && !isNaN(longitude)) {
    return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
  }
  const query = encodeURIComponent(
    `${storeName}, ${address}, ${city ? `${city}, ` : ""}Philippines`
  );
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

/**
 * Google Reviews Knowledge Panel Search URL
 * Queries by Store Name + Locality + reviews
 */
export function getGoogleReviewsSearchUrl(storeName: string, city?: string): string {
  const query = encodeURIComponent(`${storeName} ${city || ""} reviews`.trim());
  return `https://www.google.com/search?q=${query}`;
}

/**
 * Parses business hours string and checks if establishment is currently open
 */
export function isStoreOpenNow(businessHours?: string): { isOpen: boolean; label: string } {
  if (!businessHours || typeof businessHours !== "string") {
    return { isOpen: true, label: "Open Now" };
  }

  try {
    // Look for patterns like "9:00 AM - 9:00 PM", "07:30 AM - 10:00 PM"
    const match = businessHours.match(/(\d{1,2}):(\d{2})\s*(AM|PM)\s*[-–]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    if (!match) {
      return { isOpen: true, label: "Open Now" };
    }

    const [, startHStr, startMStr, startP, endHStr, endMStr, endP] = match;
    let startH = parseInt(startHStr, 10);
    const startM = parseInt(startMStr, 10);
    if (startP.toUpperCase() === "PM" && startH !== 12) startH += 12;
    if (startP.toUpperCase() === "AM" && startH === 12) startH = 0;

    let endH = parseInt(endHStr, 10);
    const endM = parseInt(endMStr, 10);
    if (endP.toUpperCase() === "PM" && endH !== 12) endH += 12;
    if (endP.toUpperCase() === "AM" && endH === 12) endH = 0;

    const now = new Date();
    // Philippine time is UTC+8
    const utcHours = now.getUTCHours();
    const utcMinutes = now.getUTCMinutes();
    const phtHours = (utcHours + 8) % 24;
    const currentMins = phtHours * 60 + utcMinutes;

    const startMins = startH * 60 + startM;
    const endMins = endH * 60 + endM;

    let isOpen = false;
    if (endMins >= startMins) {
      isOpen = currentMins >= startMins && currentMins <= endMins;
    } else {
      // Overnight hours (e.g. 7 PM to 2 AM)
      isOpen = currentMins >= startMins || currentMins <= endMins;
    }

    return {
      isOpen,
      label: isOpen ? "Open Now" : "Closed",
    };
  } catch {
    return { isOpen: true, label: "Open Now" };
  }
}


