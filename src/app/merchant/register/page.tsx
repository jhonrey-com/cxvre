"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Lock,
  Download,
  CheckCircle2,
  AlertTriangle,
  LocateFixed,
  ArrowRight,
  ArrowLeft,
  Store,
  MapPin,
  Phone,
  ShieldCheck,
  Building,
  X,
} from "lucide-react";
import {
  generateMerchantKeyPair,
  wrapPrivateKeyWithPassphrase,
  generateMerchantRecoveryKit,
  deriveAuthKey,
} from "@/lib/crypto/e2ee";
import { MERCHANT_ATTESTATION_TEMPLATE } from "@/lib/legal/clickwrap";
import { Navbar } from "@/components/Navbar";
import { PHILIPPINE_PROVINCES } from "@/lib/data/philippines";
import { LocationMapPicker } from "@/components/LocationMapPicker";
import { useAntiBotProtection } from "@/lib/security/clientAntiBot";
import { HumanCheckFallbackCard } from "@/components/HumanCheckFallbackCard";

const CATEGORIES = [
  { value: "RESTAURANT", label: "Restaurant / Dining" },
  { value: "CAFE", label: "Specialty Coffee & Bakery" },
  { value: "HEALTH_WELLNESS", label: "Health, Spa & Wellness Studio" },
  { value: "SERVICES", label: "Professional Services & Crafts" },
  { value: "RETAIL", label: "Retail & Specialty Shop" },
  { value: "AUTOMOTIVE", label: "Automotive & Detailing" },
  { value: "OTHER", label: "Other Physical Establishment" },
];

const PH_PROVINCES: Record<string, string[]> = PHILIPPINE_PROVINCES;

const SCHEDULE_PRESETS = [
  { label: "Mon - Sun: 8:00 AM - 9:00 PM (Standard)", dayRange: "Mon - Sun", open: "08:00", close: "21:00" },
  { label: "Mon - Sun: 11:00 AM - 10:00 PM (Dining & Bistro)", dayRange: "Mon - Sun", open: "11:00", close: "22:00" },
  { label: "Mon - Sun: 7:00 AM - 8:00 PM (Morning Cafe)", dayRange: "Mon - Sun", open: "07:00", close: "20:00" },
  { label: "Mon - Sat: 9:00 AM - 6:00 PM (Commercial & Studio)", dayRange: "Mon - Sat", open: "09:00", close: "18:00" },
  { label: "Tue - Sun: 10:00 AM - 9:00 PM (Rest Day Mon)", dayRange: "Tue - Sun", open: "10:00", close: "21:00" },
  { label: "Daily: 24 Hours Open", dayRange: "Daily", open: "00:00", close: "23:59" },
  { label: "Custom Schedule...", dayRange: "Custom", open: "09:00", close: "21:00" },
];

const PRICE_LEVEL_OPTIONS: Array<"₱" | "₱₱" | "₱₱₱" | "₱₱₱₱"> = ["₱", "₱₱", "₱₱₱", "₱₱₱₱"];

function format12h(time24: string): string {
  if (!time24) return "9:00 AM";
  const [hStr, mStr] = time24.split(":");
  let h = parseInt(hStr, 10);
  const m = mStr || "00";
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${m} ${ampm}`;
}

type WizardStep = 1 | 2 | 3 | 4;

export default function MerchantRegisterPage() {
  const router = useRouter();
  const antiBot = useAntiBotProtection("register", true);

  const [currentStep, setCurrentStep] = useState<WizardStep>(1);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [dismissedMobileNotice, setDismissedMobileNotice] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const [formData, setFormData] = useState({
    name: "",
    category: "RESTAURANT",
    description: "",
    province: "Metro Manila (NCR)",
    city: "Makati City",
    customCity: "",
    barangay: "",
    priceLevel: "₱₱" as "₱" | "₱₱" | "₱₱₱" | "₱₱₱₱",
    address: "",
    dayRange: "Mon - Sun",
    openTime: "08:00",
    closeTime: "21:00",
    businessHours: "Mon - Sun: 8:00 AM - 9:00 PM",
    mapsUrl: "",
    latitude: "14.5995",
    longitude: "120.9842",
    phone: "",
    email: "",
    passphrase: "",
    confirmPassphrase: "",
    attestationConsented: false,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [gpsLoading, setGpsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Step Validation Helpers
  const canProceedStep1 = formData.name.trim().length >= 2;
  const canProceedStep2 =
    formData.address.trim().length >= 4 &&
    formData.latitude !== "" &&
    formData.longitude !== "" &&
    !isNaN(parseFloat(formData.latitude)) &&
    !isNaN(parseFloat(formData.longitude));
  const canProceedStep3 =
    formData.phone.trim().length >= 8 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim());

  const handleNextStep = () => {
    setErrorMessage("");
    if (currentStep === 1) {
      if (!canProceedStep1) {
        setErrorMessage("Please enter your official business name (minimum 2 characters).");
        return;
      }
      setCurrentStep(2);
    } else if (currentStep === 2) {
      if (!formData.address.trim()) {
        setErrorMessage("Please enter a street address for your establishment.");
        return;
      }
      if (!formData.latitude || !formData.longitude) {
        setErrorMessage("Please pin your physical location on the map.");
        return;
      }
      setCurrentStep(3);
    } else if (currentStep === 3) {
      if (!canProceedStep3) {
        setErrorMessage("Please enter a valid Philippine contact number and email address.");
        return;
      }
      setCurrentStep(4);
    }
  };

  const handlePrevStep = () => {
    setErrorMessage("");
    if (currentStep > 1) {
      setCurrentStep((prev) => (prev - 1) as WizardStep);
    }
  };

  // Browser Geolocation Helper
  const handleUseGps = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser");
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormData((prev) => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
          mapsUrl:
            prev.mapsUrl ||
            `https://maps.google.com/?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`,
        }));
        setGpsLoading(false);
      },
      (err) => {
        console.warn("GPS error:", err);
        alert("Could not fetch GPS coordinates. Please pin directly on the map.");
        setGpsLoading(false);
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!formData.attestationConsented) {
      setErrorMessage("Please accept the statutory physical attestation to activate your listing.");
      return;
    }

    if (formData.passphrase.length < 8) {
      setErrorMessage("Passphrase must be at least 8 characters long.");
      return;
    }

    if (formData.passphrase !== formData.confirmPassphrase) {
      setErrorMessage("Passphrases do not match.");
      return;
    }

    const lat = parseFloat(formData.latitude);
    const lng = parseFloat(formData.longitude);
    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setErrorMessage("Please enter valid map coordinates (-90 to 90 lat, -180 to 180 lng).");
      return;
    }

    try {
      setIsSubmitting(true);
      setStatusMessage("1/4 Generating Web Crypto asymmetric RSA-OAEP keypair in browser...");

      // 1. Generate client-side keypair
      const keys = await generateMerchantKeyPair();

      setStatusMessage("2/4 Deriving split keys and encrypting vault locally...");
      // 2. Client-Side Split-Key Derivation
      const authKey = await deriveAuthKey(formData.email.trim(), formData.passphrase);
      const wrappedKey = await wrapPrivateKeyWithPassphrase(
        keys.privateKeyPkcs8,
        formData.passphrase
      );

      setStatusMessage("3/4 Generating offline recovery key kit...");
      // 3. Prepare payload for server (Zero raw passphrase sent)
      const finalCity =
        formData.province === "Other / Custom"
          ? formData.customCity.trim() || formData.city.trim()
          : formData.city.trim();
      const finalHours = `${formData.dayRange}: ${format12h(formData.openTime)} - ${format12h(formData.closeTime)}`;

      const payload = {
        name: formData.name.trim(),
        category: formData.category,
        description: formData.description.trim(),
        address: formData.address.trim(),
        barangay: formData.barangay.trim() || undefined,
        city: finalCity,
        province: formData.province.trim(),
        priceLevel: formData.priceLevel,
        businessHours: finalHours,
        latitude: lat,
        longitude: lng,
        mapsUrl:
          formData.mapsUrl.trim() ||
          `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`,
        phone: formData.phone.trim(),
        email: formData.email.trim(),
        publicKeySpki: keys.publicKeySpki,
        encryptedPrivateKey: wrappedKey.encryptedPrivateKeyBlob,
        keySalt: wrappedKey.salt,
        keyIv: wrappedKey.iv,
        authKey,
        attestationConsented: true,
      };

      setStatusMessage("4/4 Transmitting store profile for immediate provisional activation...");
      const sec = await antiBot.getSubmissionSecurity();
      const res = await fetch("/api/merchant/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(sec.powHeader ? { "X-CXV-PoW": sec.powHeader } : {}),
        },
        body: JSON.stringify({
          ...payload,
          _hpWebsite: sec.honeypot,
          _fallbackToken: sec.fallbackToken,
          _fallbackAnswer: sec.fallbackAnswer,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        antiBot.handleChallengeResponse(data);
        throw new Error(data.error || "Failed to register merchant");
      }
      antiBot.resetChallenge();

      const storeId = data.store.id;

      // 4. Download Recovery Kit JSON for safe offline backup
      const recoveryKitJson = generateMerchantRecoveryKit(
        storeId,
        formData.name,
        keys.publicKeySpki,
        wrappedKey
      );

      const blob = new Blob([recoveryKitJson], { type: "application/json" });
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `cxvre-merchant-recovery-${storeId}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);

      // 5. Store unwrapped private key in memory for immediate live desk use
      sessionStorage.setItem(`cxvre_unwrapped_key_${storeId}`, keys.privateKeyPkcs8);
      sessionStorage.setItem("cxvre_active_merchant_pk", keys.privateKeyPkcs8);
      sessionStorage.setItem("cxvre_last_store_id", storeId);

      // Route to Two-Step Post-Registration Merchant & Umbrella Account Setup
      router.push(
        `/merchant/register/complete?storeId=${encodeURIComponent(storeId)}&name=${encodeURIComponent(formData.name.trim())}`
      );
    } catch (err) {
      console.error(err);
      setErrorMessage(err instanceof Error ? err.message : "Registration failed.");
      setIsSubmitting(false);
    }
  };

  const STEPS_META = [
    { step: 1, title: "Profile", icon: Store, desc: "Identity & Hours" },
    { step: 2, title: "Location", icon: MapPin, desc: "OSMap Pin & Address" },
    { step: 3, title: "Contact", icon: Phone, desc: "Host Phone & Email" },
    { step: 4, title: "Security", icon: Lock, desc: "Passphrase Vault" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF] overflow-x-hidden">
      <Navbar />

      <main className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 lg:px-8 space-y-6 sm:space-y-8 flex-1">
        {/* Desktop Recommended Advisory Banner (Strictly mobile viewports < 768px & dismissible) */}
        {isMobileViewport && !dismissedMobileNotice && (
          <div className="md:hidden p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-900 dark:text-amber-200 flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <Building className="w-4 h-4 text-[#C26D53] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Desktop Recommended:</strong> For the best experience setting your map pin and saving your offline Recovery Kit, we recommend registering on a desktop computer.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDismissedMobileNotice(true)}
              aria-label="Dismiss desktop recommendation notice"
              className="p-1 rounded-full hover:bg-amber-500/20 text-amber-800 dark:text-amber-200 shrink-0 cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Editorial Header */}
        <div className="space-y-2 text-center sm:text-left">
          <h1 className="text-2xl sm:text-4xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
            Register Your Store
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed max-w-xl">
            List your physical establishment on CXVRE with private, direct guest reservations.{" "}
            <Link
              href="/guide?role=merchant"
              className="font-semibold text-[#C26D53] hover:underline"
            >
              Read the Merchant Guide
            </Link>
          </p>
        </div>

        {/* 4-Step Progressive Disclosure Stepper Bar (Clean stacked mobile tiles 320px+, inline on sm+) */}
        <div className="p-2.5 sm:p-4 rounded-3xl bg-white/70 dark:bg-[#141413]/70 backdrop-blur-xl border border-stone-200/80 dark:border-white/[0.08] shadow-xs space-y-2">
          <div className="grid grid-cols-4 gap-1 sm:gap-2">
            {STEPS_META.map((meta) => {
              const isActive = currentStep === meta.step;
              const isCompleted = currentStep > meta.step;

              return (
                <div
                  key={meta.step}
                  className={`flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left gap-1 sm:gap-2 px-1.5 py-2 sm:p-2 rounded-2xl transition min-w-0 ${
                    isActive
                      ? "bg-stone-900 text-white dark:bg-[#F5F3EF] dark:text-[#0F0F0E] shadow-xs"
                      : isCompleted
                      ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                      : "text-stone-400 bg-transparent"
                  }`}
                >
                  <div
                    className={`w-6 h-6 sm:w-7 sm:h-7 rounded-xl flex items-center justify-center shrink-0 text-[11px] sm:text-xs font-bold ${
                      isActive
                        ? "bg-white/20 dark:bg-black/10 text-white dark:text-black"
                        : isCompleted
                        ? "bg-emerald-600 text-white"
                        : "bg-stone-200 dark:bg-white/10 text-stone-500"
                    }`}
                  >
                    {isCompleted ? "✓" : meta.step}
                  </div>
                  <div className="min-w-0 w-full">
                    <span className="block text-[10px] sm:text-xs font-semibold truncate leading-tight">
                      {meta.title}
                    </span>
                    <span
                      className={`hidden sm:block text-[10px] truncate leading-tight ${
                        isActive
                          ? "text-stone-300 dark:text-stone-600"
                          : isCompleted
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-stone-400"
                      }`}
                    >
                      {meta.desc}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="sm:hidden text-center text-[11px] font-medium text-stone-500 dark:text-stone-400 pt-0.5 border-t border-stone-200/60 dark:border-white/[0.06]">
            Step {currentStep} of 4: {STEPS_META[currentStep - 1]?.title} — {STEPS_META[currentStep - 1]?.desc}
          </div>
        </div>

        {errorMessage && (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-3 animate-in fade-in">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Dynamic Wizard Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* STEP 1: ESTABLISHMENT PROFILE & HOURS */}
          {currentStep === 1 && (
            <div className="bento-card-static p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <Store className="w-4 h-4 text-[#C26D53]" />
                <div>
                  <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                    Step 1: Establishment Profile & Hours
                  </h2>
                  <p className="text-xs text-stone-500">
                    Your brand name, primary category, price level, and regular schedule.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-stone-700 dark:text-stone-300 font-medium block">
                    Official Business Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Cafe Ilang-Ilang Baguio"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full pill-input px-4 py-2.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-stone-700 dark:text-stone-300 font-medium block">
                    Category *
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full pill-input px-4 py-2.5 text-xs text-stone-900 dark:text-stone-100 bg-white dark:bg-[#171615]"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Price Level Selector */}
                <div className="space-y-1.5">
                  <label className="text-stone-700 dark:text-stone-300 font-medium block">
                    Price Level *
                  </label>
                  <div className="flex gap-2">
                    {PRICE_LEVEL_OPTIONS.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setFormData({ ...formData, priceLevel: lvl })}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold transition border cursor-pointer ${
                          formData.priceLevel === lvl
                            ? "bg-[#C26D53] text-white border-[#C26D53] shadow-sm"
                            : "bg-white dark:bg-[#171615] text-stone-700 dark:text-stone-300 border-stone-200 dark:border-white/10 hover:border-stone-400"
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Operating Hours Pickers with Quick Presets */}
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-stone-700 dark:text-stone-300 font-medium block">
                    Operating Schedule & Hours
                  </label>
                  <select
                    onChange={(e) => {
                      const preset = SCHEDULE_PRESETS.find((p) => p.label === e.target.value);
                      if (preset && preset.dayRange !== "Custom") {
                        setFormData({
                          ...formData,
                          dayRange: preset.dayRange,
                          openTime: preset.open,
                          closeTime: preset.close,
                          businessHours: `${preset.dayRange}: ${format12h(preset.open)} - ${format12h(preset.close)}`,
                        });
                      }
                    }}
                    className="w-full pill-input px-3 py-2 text-xs text-stone-900 dark:text-stone-100 bg-white dark:bg-[#171615] mb-2"
                  >
                    <option value="">Select a common schedule preset...</option>
                    {SCHEDULE_PRESETS.map((p) => (
                      <option key={p.label} value={p.label}>
                        {p.label}
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={formData.dayRange}
                      onChange={(e) => setFormData({ ...formData, dayRange: e.target.value })}
                      placeholder="e.g. Mon - Sun"
                      className="pill-input px-3 py-2 text-xs text-stone-900 dark:text-stone-100 bg-white dark:bg-[#171615]"
                    />
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-stone-500">Open:</span>
                      <input
                        type="time"
                        value={formData.openTime}
                        onChange={(e) => setFormData({ ...formData, openTime: e.target.value })}
                        className="w-full pill-input px-3 py-2 text-xs text-stone-900 dark:text-stone-100 bg-white dark:bg-[#171615] font-mono"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-stone-500">Close:</span>
                      <input
                        type="time"
                        value={formData.closeTime}
                        onChange={(e) => setFormData({ ...formData, closeTime: e.target.value })}
                        className="w-full pill-input px-3 py-2 text-xs text-stone-900 dark:text-stone-100 bg-white dark:bg-[#171615] font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-stone-700 dark:text-stone-300 font-medium block">
                    Description & Atmosphere
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Heirloom coffee pastries, sunset views, quiet garden seating..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full bg-white dark:bg-[#1A1917] border border-stone-200 dark:border-white/[0.08] rounded-2xl p-3 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#C26D53] placeholder:text-stone-400"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: OPENSTREETMAP PIN & ADDRESS */}
          {currentStep === 2 && (
            <div className="bento-card-static p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-white/10 pb-4">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#5B8266]" />
                  <div>
                    <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                      Step 2: Map Pin & Physical Address
                    </h2>
                    <p className="text-xs text-stone-500">
                      Drag the map pin to your storefront or use GPS to auto-populate coordinates.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleUseGps}
                  disabled={gpsLoading}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold btn-stone flex items-center gap-1.5 cursor-pointer"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>{gpsLoading ? "Detecting..." : "Auto GPS"}</span>
                </button>
              </div>

              {/* Interactive OpenStreetMap Leaflet Picker */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 block">
                  Interactive Storefront Pin
                </label>
                <LocationMapPicker
                  initialLat={formData.latitude ? parseFloat(formData.latitude) : 14.5995}
                  initialLng={formData.longitude ? parseFloat(formData.longitude) : 120.9842}
                  onLocationChange={(newLat, newLng) => {
                    setFormData((prev) => ({
                      ...prev,
                      latitude: newLat.toFixed(6),
                      longitude: newLng.toFixed(6),
                      mapsUrl:
                        prev.mapsUrl ||
                        `https://maps.google.com/?q=${newLat.toFixed(6)},${newLng.toFixed(6)}`,
                    }));
                  }}
                  onReverseGeocode={(info) => {
                    if (info.address && !formData.address) {
                      setFormData((prev) => ({ ...prev, address: info.address || prev.address }));
                    }
                    if (info.city && !formData.city) {
                      setFormData((prev) => ({ ...prev, city: info.city || prev.city }));
                    }
                    if (info.province && !formData.province) {
                      setFormData((prev) => ({ ...prev, province: info.province || prev.province }));
                    }
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {/* Province / Region Dropdown */}
                <div className="space-y-1.5">
                  <label className="text-stone-700 dark:text-stone-300 font-medium block">
                    Province / Region *
                  </label>
                  <select
                    value={formData.province}
                    onChange={(e) => {
                      const newProv = e.target.value;
                      const cities = PH_PROVINCES[newProv] || [];
                      setFormData({
                        ...formData,
                        province: newProv,
                        city: cities[0] || "",
                      });
                    }}
                    className="w-full pill-input px-3 py-2 text-xs text-stone-900 dark:text-stone-100 bg-white dark:bg-[#171615]"
                  >
                    {Object.keys(PH_PROVINCES).map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>

                {/* City / Municipality */}
                <div className="space-y-1.5">
                  <label className="text-stone-700 dark:text-stone-300 font-medium block">
                    City / Municipality *
                  </label>
                  {formData.province === "Other / Custom" ? (
                    <input
                      type="text"
                      required
                      placeholder="Enter city"
                      value={formData.customCity}
                      onChange={(e) => setFormData({ ...formData, customCity: e.target.value })}
                      className="w-full pill-input px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                    />
                  ) : (
                    <select
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className="w-full pill-input px-3 py-2 text-xs text-stone-900 dark:text-stone-100 bg-white dark:bg-[#171615]"
                    >
                      {(PH_PROVINCES[formData.province] || []).map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Barangay */}
                <div className="space-y-1.5">
                  <label className="text-stone-700 dark:text-stone-300 font-medium block">
                    Barangay
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Brgy. Bel-Air"
                    value={formData.barangay}
                    onChange={(e) => setFormData({ ...formData, barangay: e.target.value })}
                    className="w-full pill-input px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-3">
                  <label className="text-stone-700 dark:text-stone-300 font-medium block">
                    Physical Street Address *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Unit, Building Number, Street Name"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full pill-input px-3 py-2.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: CONTACT & MULTI-STORE OWNER DETAILS */}
          {currentStep === 3 && (
            <div className="bento-card-static p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <Phone className="w-4 h-4 text-[#C26D53]" />
                <div>
                  <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                    Step 3: Direct Host Contact & Multi-Branch Linking
                  </h2>
                  <p className="text-xs text-stone-500">
                    Your contact phone for guests and primary email for multi-branch switching.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <label className="text-stone-700 dark:text-stone-300 font-medium block">
                    Store Contact Phone (E.164 / PH Format) *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="0917 123 4567 or +63 917 123 4567"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full pill-input px-4 py-2.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 font-mono"
                  />
                  <p className="text-[11px] text-stone-500">
                    Displayed to confirmed guests for turn-by-turn guidance and direct contact.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-stone-700 dark:text-stone-300 font-medium block">
                    Merchant Owner Email *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="manager@brand.ph"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full pill-input px-4 py-2.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                  />
                  <p className="text-[11px] text-stone-500">
                    Used to link multiple store branches under a single multi-store executive account.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: PASSPHRASE VAULT GENERATION & STATUTORY SHIELD */}
          {currentStep === 4 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="bento-card-static p-6 sm:p-8 space-y-6">
                <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                  <Lock className="w-4 h-4 text-[#5B8266]" />
                  <div>
                    <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                      Step 4: Store Passphrase &amp; Private Key Setup
                    </h2>
                    <p className="text-xs text-stone-500">
                      Your master passphrase decrypts guest reservations locally in your browser. Zero passphrases ever touch CXVRE servers.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <label className="text-stone-700 dark:text-stone-300 font-medium block">
                      Master Passphrase (min 8 characters) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      placeholder="••••••••••••"
                      value={formData.passphrase}
                      onChange={(e) => setFormData({ ...formData, passphrase: e.target.value })}
                      className="w-full pill-input px-4 py-2.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-stone-700 dark:text-stone-300 font-medium block">
                      Confirm Passphrase *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      placeholder="••••••••••••"
                      value={formData.confirmPassphrase}
                      onChange={(e) => setFormData({ ...formData, confirmPassphrase: e.target.value })}
                      className="w-full pill-input px-4 py-2.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-stone-100 dark:bg-white/[0.02] border border-stone-200 dark:border-white/[0.06] flex items-center gap-3 text-xs text-stone-600 dark:text-stone-400">
                  <Download className="w-4 h-4 text-stone-500 shrink-0" />
                  <span>
                    A portable <strong>Recovery Key Kit (.json)</strong> will be automatically downloaded to your device upon registration.
                  </span>
                </div>
              </div>

              {/* Statutory Physical Existence Attestation */}
              <div className="bento-card-static p-6 sm:p-8 space-y-4 border-amber-800/30">
                <div className="space-y-2 text-xs">
                  <h3 className="font-semibold text-stone-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-500" />
                    <span>Statutory Physical Existence Attestation</span>
                  </h3>
                  <p className="text-stone-600 dark:text-stone-400 leading-relaxed font-sans">
                    {MERCHANT_ATTESTATION_TEMPLATE(
                      formData.name || "[Your Store Name]",
                      formData.address || "[Your Physical Address]"
                    )}
                  </p>
                </div>

                <label className="flex items-start gap-3 pt-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    required
                    checked={formData.attestationConsented}
                    onChange={(e) => setFormData({ ...formData, attestationConsented: e.target.checked })}
                    className="mt-0.5 rounded border-stone-300 dark:border-stone-700 text-stone-900 focus:ring-0 cursor-pointer"
                  />
                  <span className="text-xs text-stone-700 dark:text-stone-300 font-medium">
                    I affirm that this is an authentic physical business operating at this address, and agree to CXVRE&apos;s platform terms under RA 8792, RA 10173, and RA 11967.
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* Stepper Navigation Buttons */}
          <div className="flex items-center justify-between pt-4">
            {currentStep > 1 ? (
              <button
                type="button"
                onClick={handlePrevStep}
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-full btn-stone text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            ) : (
              <div />
            )}

            <input
              type="text"
              name="websiteUrl"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={antiBot.honeypot}
              onChange={(e) => antiBot.setHoneypot(e.target.value)}
              className="sr-only"
            />

            {antiBot.humanChallenge && (
              <div className="mb-4">
                <HumanCheckFallbackCard
                  challenge={antiBot.humanChallenge}
                  answer={antiBot.humanAnswer}
                  onAnswerChange={antiBot.setHumanAnswer}
                />
              </div>
            )}

            {currentStep < 4 ? (
              <button
                type="button"
                onClick={handleNextStep}
                className="px-6 py-2.5 rounded-full btn-alabaster text-xs font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <span>Continue to {STEPS_META[currentStep].title}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-8 py-3 rounded-full btn-alabaster text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 shadow-md cursor-pointer"
              >
                {isSubmitting ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-stone-900 dark:border-stone-100 border-t-transparent rounded-full animate-spin" />
                    <span>{statusMessage}</span>
                  </div>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Generate Keys & Activate Listing</span>
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}
