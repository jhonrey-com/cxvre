import { dbManager } from "../src/lib/db";
import {
  generateMerchantKeyPair,
  wrapPrivateKeyWithPassphrase,
  deriveAuthKey,
} from "../src/lib/crypto/e2ee";
import { hashAuthKeyWithScrypt } from "../src/lib/security/sessions";

async function seedDatabase(): Promise<void> {
  console.log("==========================================================");
  console.log("SEEDING CXVRE BETA SAMPLE DATABASE (2 SAMPLE STORES)");
  console.log("==========================================================");

  const defaultPassphrase = "correct-horse-battery-staple-2026!";

  async function computeAuth(identifier: string) {
    const authKey = await deriveAuthKey(identifier, defaultPassphrase);
    return hashAuthKeyWithScrypt(authKey);
  }

  const SAMPLE_STORES = [
    {
      id: "store_sample_cafe_01",
      name: "Kapehan sa Kanto",
      category: "CAFE" as const,
      categoryTags: ["Espresso", "Pastries", "Study Friendly", "Wi-Fi"],
      description:
        "Neighborhood specialty coffee bar with quiet indoor tables, freshly baked croissants, and fast fiber Wi-Fi.",
      address: "42 Salinas Drive, Lahug, Cebu City",
      barangay: "Lahug",
      city: "Cebu City",
      province: "Cebu",
      priceLevel: "₱₱" as const,
      businessHours: "Daily: 7:00 AM - 10:00 PM",
      latitude: 10.3304,
      longitude: 123.9062,
      mapsUrl: "https://maps.google.com/?q=10.3304,123.9062",
      phone: "+639171001001",
      email: "hello@kapehansakanto.example",
      liveSeatingStatus: "AVAILABLE" as const,
      customSeatingNote: "Quiet indoor tables open now",
      reservationUnitLabel: "Table",
      photos: [
        {
          url: "https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1200&q=80",
          alt: "Kapehan sa Kanto espresso bar and indoor seating",
        },
      ],
      amenities: ["Free Wi-Fi", "Power Outlets", "Air Conditioned", "Cashless QR"],
      catalogTitle: "Coffee & Pastries",
      catalogIcon: "Coffee" as const,
      menuSections: [
        {
          id: "sec_coffee",
          title: "Hot & Iced Coffee",
          items: [
            {
              id: "item_latte",
              name: "Spanish Latte",
              description: "Double espresso with condensed milk and steamed whole milk.",
              price: 165,
              isAvailable: true,
              dietaryTags: ["Bestseller", "Hot/Iced"],
            },
            {
              id: "item_americano",
              name: "Iced Americano",
              description: "Single-origin Benguet espresso over crystal ice.",
              price: 130,
              isAvailable: true,
              dietaryTags: ["Single Origin"],
            },
          ],
        },
        {
          id: "sec_pastry",
          title: "Fresh Bakes",
          items: [
            {
              id: "item_croissant",
              name: "Butter Croissant",
              description: "Flaky laminated French-butter pastry baked every morning.",
              price: 120,
              isAvailable: true,
              dietaryTags: ["Fresh Today"],
            },
          ],
        },
      ],
    },
    {
      id: "store_sample_pc_02",
      name: "ByteHub PC Lounge",
      category: "GAMING_CAFE" as const,
      categoryTags: ["RTX 4070", "240Hz", "Fiber Internet", "VIP Booths"],
      description:
        "Clean, air-conditioned PC gaming and esports lounge with 240Hz monitors, mechanical keyboards, and private 5-seat team rooms.",
      address: "118 Dela Rosa Street, Legazpi Village, Makati",
      barangay: "San Lorenzo",
      city: "Makati",
      province: "Metro Manila",
      priceLevel: "₱₱" as const,
      businessHours: "Daily: 10:00 AM - 2:00 AM",
      latitude: 14.5547,
      longitude: 121.0168,
      mapsUrl: "https://maps.google.com/?q=14.5547,121.0168",
      phone: "+639172002002",
      email: "desk@bytehublounge.example",
      liveSeatingStatus: "LIMITED" as const,
      customSeatingNote: "6 standard PC stations left",
      reservationUnitLabel: "PC Station",
      photos: [
        {
          url: "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=1200&q=80",
          alt: "ByteHub PC Lounge gaming rigs and monitors",
        },
      ],
      amenities: ["1Gbps Fiber", "240Hz Monitors", "Mechanical Keyboards", "Snacks & Drinks"],
      catalogTitle: "Hourly Rig Rates",
      catalogIcon: "Gamepad2" as const,
      menuSections: [
        {
          id: "sec_rigs",
          title: "PC Stations",
          items: [
            {
              id: "item_std_pc",
              name: "Standard Arena PC (1 Hour)",
              description: "Ryzen 7, RTX 4060 Ti, 240Hz IPS display, HyperX headset.",
              price: 90,
              isAvailable: true,
              dietaryTags: ["240Hz", "Arena"],
            },
            {
              id: "item_vip_pc",
              name: "VIP Boot Camp Seat (1 Hour)",
              description: "RTX 4070 Super, 360Hz monitor, ergonomic chair, soundproof room.",
              price: 150,
              isAvailable: true,
              dietaryTags: ["VIP", "360Hz"],
            },
          ],
        },
      ],
    },
  ];

  for (const s of SAMPLE_STORES) {
    const existing = dbManager.getStoreById(s.id);
    if (existing) {
      console.log(`- Skipping existing sample store: ${s.name} (${existing.id}, code: ${existing.bookingCode})`);
      continue;
    }

    const keys = await generateMerchantKeyPair();
    const wrapped = await wrapPrivateKeyWithPassphrase(keys.privateKeyPkcs8, defaultPassphrase);
    const { authHash, authSalt } = await computeAuth(s.email);

    const created = dbManager.createStore({
      id: s.id,
      name: s.name,
      category: s.category,
      categoryTags: s.categoryTags,
      description: s.description,
      address: s.address,
      barangay: s.barangay,
      city: s.city,
      province: s.province,
      priceLevel: s.priceLevel,
      businessHours: s.businessHours,
      latitude: s.latitude,
      longitude: s.longitude,
      mapsUrl: s.mapsUrl,
      phone: s.phone,
      email: s.email,
      publicKeySpki: keys.publicKeySpki,
      encryptedPrivateKey: wrapped.encryptedPrivateKeyBlob,
      keySalt: wrapped.salt,
      keyIv: wrapped.iv,
      authHash,
      authSalt,
      attestationConsented: true,
    });

    dbManager.updateStoreDetails(s.id, {
      storeId: s.id,
      photos: s.photos,
      amenities: s.amenities,
      liveSeatingStatus: s.liveSeatingStatus,
      customSeatingNote: s.customSeatingNote,
      reservationUnitLabel: s.reservationUnitLabel,
      catalogEnabled: true,
      catalogTitle: s.catalogTitle,
      catalogIcon: s.catalogIcon,
      menuMode: "STRUCTURED",
      menuStatus: "PUBLISHED",
      menuSections: s.menuSections,
    });

    dbManager.updateStoreStatus(s.id, "VERIFIED");
    console.log(`+ Seeded ${s.name} (${s.id}) -> book.cxvre.com/${created.bookingCode}`);
  }

  if (dbManager.listPlatformAnnouncements().length === 0) {
    dbManager.createPlatformAnnouncement(
      "Welcome to CXVRE Beta",
      "Your Reception Desk is ready. You can update live availability, print your table-tent booking standee from the Dashboard, or manage your menu and QR fee settings anytime.",
      "FEATURE"
    );
  }

  console.log("\n==========================================================");
  console.log(">>> [SUCCESS] SEED COMPLETE! 2 Sample Stores Ready for Beta Testing.");
  console.log(`- Default Master Passphrase: ${defaultPassphrase}`);
  console.log("==========================================================");
}

seedDatabase().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
