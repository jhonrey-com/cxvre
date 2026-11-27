"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  MapPin,
  Key,
  Webhook,
  Sliders,
  Shield,
  LogOut,
  Save,
  ExternalLink,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  Globe,
  ClipboardList,
  Tag,
  Building2,
  ArrowRightLeft,
  Copy,
  Check,
  Video,
  CreditCard,
  Navigation,
  FileText,
  Eye,
  EyeOff,
  QrCode,
} from "lucide-react";
import { BookingQrModal } from "@/components/BookingQrModal";
import {
  StoreListing,
  StorePhoto,
  normalizeStorePhotos,
  getPhotoUrl,
  getPhotoAlt,
  AMENITY_TAGS,
  MerchantDashboardPreferences,
  MenuItem,
  MenuSection,
  MenuMode,
  MenuStatus,
  STORE_CATEGORY_LABELS,
  RESERVATION_UNIT_OPTIONS,
  CATALOG_ICON_OPTIONS,
  CatalogIconName,
  PAYMENT_METHOD_OPTIONS,
  StoreSocialLinks,
  parseAndSanitizeVideoUrl,
  StoreLifecycleStatus,
} from "@/lib/schemas/store";
import { deriveAuthKey } from "@/lib/crypto/e2ee";
import {
  getIndustryPreset,
  getIndustryCatalogTags,
  filterCatalogTagsForCategory,
} from "@/lib/industry";
import { QR_IMAGE_LIMITS, validateImageDataUrl } from "@/lib/security/imageValidation";
import { CatalogIcon } from "@/components/CatalogIcon";
import { LocationMapPicker } from "@/components/LocationMapPicker";
import { MerchantHeader } from "@/components/MerchantHeader";
import { getDualMapLinks } from "@/lib/utils/maps";

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  environment: "test" | "live";
  requestsPerMinute?: number;
  dailyQuota?: number;
  scopes?: string[];
  ipAllowlist?: string[];
  expiresAt?: number;
  createdAt?: number;
}

interface WebhookItem {
  id: string;
  targetUrl: string;
  createdAt?: number;
}

type SettingsTab =
  | "media"
  | "menu"
  | "location"
  | "perks"
  | "ownership"
  | "api"
  | "preferences";

export default function MerchantSettingsPage() {
  const router = useRouter();

  const [store, setStore] = useState<StoreListing | null>(null);
  const [branches, setBranches] = useState<
    Array<{
      id: string;
      name: string;
      category: string;
      city?: string;
      province?: string;
      liveSeatingStatus?: string;
      verificationStatus?: string;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Active Tab Module
  const [activeTab, setActiveTab] = useState<SettingsTab>("media");
  const [showBookingQrModal, setShowBookingQrModal] = useState(false);

  // 1. Store Identity & Media
  const [category, setCategory] = useState("CAFE");
  const [reservationUnitLabel, setReservationUnitLabel] = useState("Tables Available");
  const [logoUrl, setLogoUrl] = useState("");
  const [photos, setPhotos] = useState<StorePhoto[]>([]);
  const [newPhotoUrl, setNewPhotoUrl] = useState("");
  const [newPhotoAlt, setNewPhotoAlt] = useState("");
  const [videoUrl, setVideoUrl] = useState("");

  // 1b. Expanded Store Details & Policies
  const [landmarkNotes, setLandmarkNotes] = useState("");
  const [parkingInfo, setParkingInfo] = useState("");
  const [paymentMethods, setPaymentMethods] = useState<string[]>([]);
  const [reservationPolicy, setReservationPolicy] = useState("");
  const [socialLinks, setSocialLinks] = useState<StoreSocialLinks>({});
  const [reservationFeeEnabled, setReservationFeeEnabled] = useState(false);
  const [reservationFeeAmount, setReservationFeeAmount] = useState("");
  const [reservationFeeLabel, setReservationFeeLabel] = useState("");
  const [reservationFeeQrUrl, setReservationFeeQrUrl] = useState("");
  const [reservationFeePolicy, setReservationFeePolicy] = useState("");
  const [qrUploadError, setQrUploadError] = useState("");

  // 2. Location & Coordinates
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [latitude, setLatitude] = useState(14.5995);
  const [longitude, setLongitude] = useState(120.9842);
  const [mapsUrl, setMapsUrl] = useState("");

  // 3. Amenities (Max 12) & Custom Tag Generator
  const [amenities, setAmenities] = useState<string[]>([]);
  const [customAmenityInput, setCustomAmenityInput] = useState("");

  // 4. Customizable Industry Catalog & Dual-Mode Menu Engine
  const [catalogEnabled, setCatalogEnabled] = useState(true);
  const [catalogTitle, setCatalogTitle] = useState("");
  const [catalogIcon, setCatalogIcon] = useState<CatalogIconName>("Utensils");
  const [menuMode, setMenuMode] = useState<MenuMode>("VISUAL");
  const [menuStatus, setMenuStatus] = useState<MenuStatus>("PUBLISHED");
  const [visualMenuImages, setVisualMenuImages] = useState<string[]>([]);
  const [newVisualImageUrl, setNewVisualImageUrl] = useState("");
  const [menuSections, setMenuSections] = useState<MenuSection[]>([]);

  // 5. Store Ownership Transfer & Umbrella Group State
  const [parentGroupName, setParentGroupName] = useState("");
  const [isSavingUmbrella, setIsSavingUmbrella] = useState(false);
  const [umbrellaFeedback, setUmbrellaFeedback] = useState("");
  const [generatedTransferToken, setGeneratedTransferToken] = useState<string | null>(null);
  const [transferTokenCopied, setTransferTokenCopied] = useState(false);
  const [isGeneratingToken, setIsGeneratingToken] = useState(false);
  const [redeemTokenInput, setRedeemTokenInput] = useState("");
  const [isRedeemingToken, setIsRedeemingToken] = useState(false);
  const [transferFeedback, setTransferFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [claimStoreQuery, setClaimStoreQuery] = useState("");
  const [claimProofNotes, setClaimProofNotes] = useState("");
  const [claimDomain, setClaimDomain] = useState("");
  const [isSubmittingClaim, setIsSubmittingClaim] = useState(false);

  // 6. API Keys & Webhooks
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyEnv, setNewKeyEnv] = useState<"test" | "live">("test");
  const [newKeyRpm, setNewKeyRpm] = useState(30);
  const [newKeyDailyQuota, setNewKeyDailyQuota] = useState(5000);
  const [newKeyScopes, setNewKeyScopes] = useState<string[]>([
    "bookings:read",
    "availability:write",
    "catalog:read",
  ]);
  const [newKeyIpAllowlist, setNewKeyIpAllowlist] = useState("");
  const [newKeyExpiresDays, setNewKeyExpiresDays] = useState<string>("90");
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);
  const [apiSnippetLang, setApiSnippetLang] = useState<"curl" | "node" | "python">("curl");
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [newWebhookUrl, setNewWebhookUrl] = useState("");
  const [createdWebhookSecret, setCreatedWebhookSecret] = useState<string | null>(null);
  const [testWebhookStatus, setTestWebhookStatus] = useState<string | null>(null);

  // Domain verification
  const [domainInput, setDomainInput] = useState("");
  const [isVerifyingDomain, setIsVerifyingDomain] = useState(false);
  const [domainStatus, setDomainStatus] = useState<string | null>(null);

  // 7. Store Lifecycle & Dashboard Preferences
  const [lifecycleStatus, setLifecycleStatus] = useState<StoreLifecycleStatus>("ACTIVE");
  const [pausedUntilNote, setPausedUntilNote] = useState("");
  const [reopenDate, setReopenDate] = useState("");
  const [closedNotice, setClosedNotice] = useState("");
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [deletePassphrase, setDeletePassphrase] = useState("");
  const [isDeletingStore, setIsDeletingStore] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [audioTone, setAudioTone] = useState<"marimba" | "bell" | "harp" | "pulse">("marimba");
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [defaultTimeframe, setDefaultTimeframe] = useState<"24h" | "7d" | "30d">("7d");
  const [customItemTags, setCustomItemTags] = useState<Record<string, string>>({});

  const hydrateStoreState = useCallback((s: StoreListing, parentGroup?: string) => {
    setStore(s);
    setCategory(s.category || "CAFE");
    setReservationUnitLabel(s.reservationUnitLabel || "Tables Available");
    setLogoUrl(s.logoUrl || "");
    setPhotos(normalizeStorePhotos(s.photos));
    setAmenities(s.amenities || []);
    setAddress(s.address || "");
    setCity(s.city || "");
    setProvince(s.province || "");
    setLatitude(s.latitude || 14.5995);
    setLongitude(s.longitude || 120.9842);
    setMapsUrl(s.mapsUrl || "");
    setDomainInput(s.verifiedDomain || "");
    setClaimDomain(s.verifiedDomain || "");
    const preset = getIndustryPreset(s.category);
    setVideoUrl(s.videoUrl || "");
    setCatalogEnabled(s.catalogEnabled ?? true);
    setCatalogTitle(s.catalogTitle || preset.defaultCatalogTitle);
    setCatalogIcon(s.catalogIcon || preset.defaultCatalogIcon);
    setLandmarkNotes(s.landmarkNotes || "");
    setParkingInfo(s.parkingInfo || "");
    setPaymentMethods(s.paymentMethods || []);
    setReservationPolicy(s.reservationPolicy || "");
    setSocialLinks(s.socialLinks || {});
    setReservationFeeEnabled(Boolean(s.reservationFeeEnabled));
    setReservationFeeAmount(s.reservationFeeAmount ? String(s.reservationFeeAmount) : "");
    setReservationFeeLabel(s.reservationFeeLabel || "");
    setReservationFeeQrUrl(s.reservationFeeQrUrl || "");
    setReservationFeePolicy(s.reservationFeePolicy || "");
    setMenuMode(s.menuMode || "VISUAL");
    setMenuStatus(s.menuStatus || "PUBLISHED");
    setVisualMenuImages(s.visualMenuImages || []);
    setMenuSections(s.menuSections || []);
    setLifecycleStatus(s.lifecycleStatus || "ACTIVE");
    setPausedUntilNote(s.pausedUntilNote || "");
    setReopenDate(s.reopenDate || "");
    setClosedNotice(s.closedNotice || "");
    if (parentGroup !== undefined) {
      setParentGroupName(parentGroup);
    }
    if (s.dashboardPreferences) {
      setAudioTone(s.dashboardPreferences.audioSound || "marimba");
      setIsAudioMuted(Boolean(s.dashboardPreferences.isAudioMuted));
      setDefaultTimeframe(s.dashboardPreferences.defaultTimeframe || "7d");
    }
  }, []);

  // Load Session and Store Settings
  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetch("/api/merchant/session");
        const data = await res.json();

        if (!res.ok || !data.authenticated || !data.store) {
          router.replace("/merchant/login");
          return;
        }

        const s: StoreListing = data.store;
        setBranches(data.branches || []);
        hydrateStoreState(s, data.merchantAccount?.parentGroupName || "");

        fetchApiKeys();
        fetchWebhooks();
      } catch (err) {
        console.error("Failed loading settings:", err);
        setSaveError("Failed loading merchant profile.");
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, [router, hydrateStoreState]);

  async function fetchApiKeys() {
    try {
      const res = await fetch("/api/merchant/api-keys");
      const data = await res.json();
      if (data.success) {
        setApiKeys(data.keys || []);
      }
    } catch {
      // ignore
    }
  }

  async function fetchWebhooks() {
    try {
      const res = await fetch("/api/merchant/webhooks");
      const data = await res.json();
      if (data.success) {
        setWebhooks(data.webhooks || []);
      }
    } catch {
      // ignore
    }
  }

  // Handle Photo Add
  const handleAddPhoto = () => {
    if (!newPhotoUrl.trim()) return;
    if (photos.length >= 2) {
      alert("Maximum 2 highlight photos allowed per store.");
      return;
    }
    const sanitizedAlt = newPhotoAlt.trim() ? newPhotoAlt.trim().slice(0, 160) : "Store Highlight Photo";
    setPhotos([...photos, { url: newPhotoUrl.trim(), alt: sanitizedAlt }]);
    setNewPhotoUrl("");
    setNewPhotoAlt("");
  };

  const handleRemovePhoto = (idx: number) => {
    setPhotos(photos.filter((_, i) => i !== idx));
  };

  // Handle Amenity Toggle
  const handleToggleAmenity = (tag: string) => {
    if (amenities.includes(tag)) {
      setAmenities(amenities.filter((t) => t !== tag));
    } else {
      if (amenities.length >= 12) {
        alert("Maximum 12 perks allowed.");
        return;
      }
      setAmenities([...amenities, tag]);
    }
  };

  // Generate / Revoke API Key
  const handleCreateApiKey = async () => {
    try {
      const expiresDaysNum = Number(newKeyExpiresDays);
      const res = await fetch("/api/merchant/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newKeyName || "API Key",
          environment: newKeyEnv,
          requestsPerMinute: Math.max(1, Math.min(30, newKeyRpm)),
          dailyQuota: Math.max(50, Math.min(100000, newKeyDailyQuota)),
          scopes: newKeyScopes,
          ipAllowlist: newKeyIpAllowlist,
          expiresInDays: Number.isFinite(expiresDaysNum) && expiresDaysNum > 0 ? expiresDaysNum : null,
        }),
      });
      const data = await res.json();
      if (data.success && data.apiKey) {
        setCreatedRawKey(data.apiKey.rawApiKey);
        setNewKeyName("");
        fetchApiKeys();
      } else {
        alert(data.error || "Failed creating API key");
      }
    } catch {
      alert("Network error creating API key");
    }
  };

  const handleToggleKeyScope = (scope: string) => {
    setNewKeyScopes((prev) =>
      prev.includes(scope)
        ? prev.length > 1
          ? prev.filter((s) => s !== scope)
          : prev
        : [...prev, scope]
    );
  };

  const handleDeleteStorePermanently = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;
    setDeleteError("");
    if (deleteConfirmName.trim() !== store.name.trim()) {
      setDeleteError(`Please type "${store.name}" exactly to confirm permanent deletion.`);
      return;
    }
    if (!deletePassphrase.trim()) {
      setDeleteError("Please enter your master passphrase to authorize store deletion.");
      return;
    }

    setIsDeletingStore(true);
    try {
      const identifier = store.ownerEmail || store.email;
      const authKey = await deriveAuthKey(identifier, deletePassphrase.trim());
      const res = await fetch("/api/merchant/delete-store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmStoreName: deleteConfirmName.trim(),
          authKey,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Permanent deletion failed.");
      }
      sessionStorage.removeItem(`cxvre_unwrapped_key_${store.id}`);
      router.replace("/");
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed deleting store.");
    } finally {
      setIsDeletingStore(false);
    }
  };

  const handleRevokeApiKey = async (id: string) => {
    if (!confirm("Revoke this API key? Applications using it will be disconnected.")) return;
    try {
      const res = await fetch(`/api/merchant/api-keys?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        fetchApiKeys();
      }
    } catch {
      // ignore
    }
  };

  // Create Webhook
  const handleCreateWebhook = async () => {
    if (!newWebhookUrl.trim()) return;
    try {
      const res = await fetch("/api/merchant/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUrl: newWebhookUrl.trim(), events: ["*"] }),
      });
      const data = await res.json();
      if (data.success && data.webhook) {
        setCreatedWebhookSecret(data.webhook.secretKey);
        setNewWebhookUrl("");
        fetchWebhooks();
      } else {
        alert(data.error || "Failed registering webhook");
      }
    } catch {
      alert("Network error registering webhook");
    }
  };

  const handleDeleteWebhook = async (id: string) => {
    if (!confirm("Delete this webhook endpoint?")) return;
    try {
      const res = await fetch(`/api/merchant/webhooks?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        fetchWebhooks();
      }
    } catch {
      // ignore
    }
  };

  const handleTestWebhook = async () => {
    if (webhooks.length === 0) {
      alert("Please configure a webhook endpoint first.");
      return;
    }
    setTestWebhookStatus("Sending test event...");
    try {
      const res = await fetch("/api/merchant/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", targetUrl: webhooks[0].targetUrl }),
      });
      const data = await res.json();
      if (data.success) {
        setTestWebhookStatus("Test event dispatched successfully.");
      } else {
        setTestWebhookStatus(data.error || "Failed sending test event.");
      }
    } catch {
      setTestWebhookStatus("Failed connecting to webhook dispatcher.");
    }
    setTimeout(() => setTestWebhookStatus(null), 4000);
  };

  const handleVerifyDomain = async () => {
    if (!domainInput.trim()) return;
    setIsVerifyingDomain(true);
    setDomainStatus(null);
    try {
      const res = await fetch("/api/merchant/verify-domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: domainInput.trim(), method: "META_TAG" }),
      });
      const data = await res.json();
      if (data.success) {
        setDomainStatus("Domain verified successfully!");
      } else {
        setDomainStatus(data.error || "Verification pending. Ensure DNS or meta tag is live.");
      }
    } catch {
      setDomainStatus("Failed connecting to verification service.");
    } finally {
      setIsVerifyingDomain(false);
    }
  };

  // Custom Amenity Generator
  const handleAddCustomAmenity = () => {
    const trimmed = customAmenityInput.trim();
    if (!trimmed) return;
    if (amenities.includes(trimmed)) {
      setCustomAmenityInput("");
      return;
    }
    if (amenities.length >= 12) {
      alert("Maximum 12 guest perks allowed.");
      return;
    }
    setAmenities([...amenities, trimmed]);
    setCustomAmenityInput("");
  };

  // Visual Menu Helpers
  const handleAddVisualImage = () => {
    if (!newVisualImageUrl.trim()) return;
    if (visualMenuImages.length >= 4) {
      alert("Maximum 4 visual menu images allowed.");
      return;
    }
    setVisualMenuImages([...visualMenuImages, newVisualImageUrl.trim()]);
    setNewVisualImageUrl("");
  };

  const handleRemoveVisualImage = (index: number) => {
    setVisualMenuImages(visualMenuImages.filter((_, i) => i !== index));
  };

  // Structured Menu Helpers
  const handleAddSection = () => {
    const newSection: MenuSection = {
      id: "sec_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      title: "New Category / Section",
      description: "",
      items: [],
    };
    setMenuSections([...menuSections, newSection]);
  };

  const handleUpdateSectionTitle = (secId: string, title: string) => {
    setMenuSections(
      menuSections.map((s) => (s.id === secId ? { ...s, title } : s))
    );
  };

  const handleUpdateSectionDesc = (secId: string, description: string) => {
    setMenuSections(
      menuSections.map((s) => (s.id === secId ? { ...s, description } : s))
    );
  };

  const handleRemoveSection = (secId: string) => {
    setMenuSections(menuSections.filter((s) => s.id !== secId));
  };

  const handleAddItemToSection = (secId: string) => {
    const newItem: MenuItem = {
      id: "item_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      name: "Item Name",
      price: 250,
      description: "",
      dietaryTags: [],
      isAvailable: true,
    };
    setMenuSections(
      menuSections.map((s) =>
        s.id === secId ? { ...s, items: [...s.items, newItem] } : s
      )
    );
  };

  const handleUpdateItem = (
    secId: string,
    itemId: string,
    field: keyof MenuItem,
    value: unknown
  ) => {
    setMenuSections(
      menuSections.map((s) => {
        if (s.id !== secId) return s;
        return {
          ...s,
          items: s.items.map((item) => {
            if (item.id !== itemId) return item;
            return { ...item, [field]: value };
          }),
        };
      })
    );
  };

  const handleToggleDietaryTag = (
    secId: string,
    itemId: string,
    tag: string
  ) => {
    setMenuSections(
      menuSections.map((s) => {
        if (s.id !== secId) return s;
        return {
          ...s,
          items: s.items.map((item) => {
            if (item.id !== itemId) return item;
            const currentTags = item.dietaryTags || [];
            const newTags = currentTags.includes(tag)
              ? currentTags.filter((t) => t !== tag)
              : [...currentTags, tag];
            return { ...item, dietaryTags: newTags };
          }),
        };
      })
    );
  };

  const handleRemoveItem = (secId: string, itemId: string) => {
    setMenuSections(
      menuSections.map((s) => {
        if (s.id !== secId) return s;
        return { ...s, items: s.items.filter((item) => item.id !== itemId) };
      })
    );
  };

  // Umbrella / Parent Organization Handler
  const handleSaveUmbrellaGroup = async () => {
    setIsSavingUmbrella(true);
    setUmbrellaFeedback("");
    try {
      const res = await fetch("/api/merchant/onboarding-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          setupType: parentGroupName.trim() ? "UMBRELLA_GROUP" : "SINGLE_STORE",
          parentGroupName: parentGroupName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setUmbrellaFeedback(
          parentGroupName.trim()
            ? `Parent / Umbrella organization updated to "${parentGroupName.trim()}".`
            : "Set as independent single-store entity."
        );
      } else {
        setUmbrellaFeedback(data.error || "Failed updating organization structure.");
      }
    } catch {
      setUmbrellaFeedback("Network error saving organization structure.");
    } finally {
      setIsSavingUmbrella(false);
      setTimeout(() => setUmbrellaFeedback(""), 4000);
    }
  };

  // Path 1A: Generate 24h Ownership Transfer Token
  const handleGenerateTransferToken = async () => {
    if (!store) return;
    setIsGeneratingToken(true);
    setTransferFeedback(null);
    try {
      const res = await fetch("/api/merchant/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "GENERATE_TOKEN", storeId: store.id }),
      });
      const data = await res.json();
      if (data.success && data.transferToken) {
        setGeneratedTransferToken(data.transferToken);
        setTransferFeedback({
          type: "success",
          text: `Generated 24-hour single-use transfer token for ${store.name}.`,
        });
      } else {
        setTransferFeedback({
          type: "error",
          text: data.error || "Failed generating transfer token.",
        });
      }
    } catch {
      setTransferFeedback({
        type: "error",
        text: "Network error generating transfer token.",
      });
    } finally {
      setIsGeneratingToken(false);
    }
  };

  // Path 1B: Redeem Ownership Transfer Token to link store
  const handleRedeemTransferToken = async () => {
    if (!redeemTokenInput.trim()) return;
    setIsRedeemingToken(true);
    setTransferFeedback(null);
    try {
      const res = await fetch("/api/merchant/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REDEEM_TOKEN",
          token: redeemTokenInput.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setRedeemTokenInput("");
        if (data.branches) {
          setBranches(data.branches);
        }
        setTransferFeedback({
          type: "success",
          text: data.message || "Store successfully linked to your merchant account!",
        });
      } else {
        setTransferFeedback({
          type: "error",
          text: data.error || "Invalid or expired transfer code.",
        });
      }
    } catch {
      setTransferFeedback({
        type: "error",
        text: "Network error redeeming transfer code.",
      });
    } finally {
      setIsRedeemingToken(false);
    }
  };

  // Path 2: Submit Admin-Verified Proof-of-Ownership Claim
  const handleSubmitOwnershipClaim = async () => {
    if (!claimStoreQuery.trim() || !claimProofNotes.trim()) {
      setTransferFeedback({
        type: "error",
        text: "Please enter the target store ID/name and proof-of-ownership details.",
      });
      return;
    }
    setIsSubmittingClaim(true);
    setTransferFeedback(null);
    try {
      const res = await fetch("/api/merchant/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SUBMIT_CLAIM",
          targetStoreQuery: claimStoreQuery.trim(),
          proofNotes: claimProofNotes.trim(),
          domainVerified: claimDomain.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setClaimStoreQuery("");
        setClaimProofNotes("");
        setTransferFeedback({
          type: "success",
          text:
            data.message ||
            "Ownership claim queued for Admin Console verification.",
        });
      } else {
        setTransferFeedback({
          type: "error",
          text: data.error || "Failed submitting ownership claim.",
        });
      }
    } catch {
      setTransferFeedback({
        type: "error",
        text: "Network error submitting ownership claim.",
      });
    } finally {
      setIsSubmittingClaim(false);
    }
  };

  const handleTogglePaymentMethod = (method: string) => {
    setPaymentMethods((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method]
    );
  };

  // Save All Settings
  const handleSaveAll = async () => {
    if (!store) return;
    setIsSaving(true);
    setSaveError("");
    setSaveSuccess(false);

    const trimmedVideo = videoUrl.trim();
    if (trimmedVideo) {
      const videoCheck = parseAndSanitizeVideoUrl(trimmedVideo);
      if (!videoCheck.valid) {
        setSaveError(videoCheck.error || "Please enter a valid YouTube or Vimeo link.");
        setIsSaving(false);
        return;
      }
    }

    try {
      const prefs: MerchantDashboardPreferences = {
        audioSound: audioTone,
        isAudioMuted,
        defaultTimeframe,
      };

      const res = await fetch("/api/merchant/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: store.id,
          category,
          reservationUnitLabel: reservationUnitLabel.trim() || undefined,
          logoUrl: logoUrl.trim() || undefined,
          videoUrl: trimmedVideo,
          catalogEnabled,
          catalogTitle: catalogTitle.trim() || undefined,
          catalogIcon,
          landmarkNotes: landmarkNotes.trim(),
          parkingInfo: parkingInfo.trim(),
          paymentMethods,
          reservationPolicy: reservationPolicy.trim(),
          reservationFeeEnabled,
          reservationFeeAmount: reservationFeeEnabled ? Math.max(0, Number(reservationFeeAmount) || 0) : 0,
          reservationFeeLabel: reservationFeeLabel.trim(),
          reservationFeeQrUrl: reservationFeeQrUrl.trim(),
          reservationFeePolicy: reservationFeePolicy.trim(),
          socialLinks,
          address,
          city,
          province,
          latitude,
          longitude,
          mapsUrl: mapsUrl || getDualMapLinks(latitude, longitude, address, store.name).coordinatesUrl,
          photos: photos.slice(0, 2),
          amenities: amenities.slice(0, 12),
          dashboardPreferences: prefs,
          menuMode,
          menuStatus,
          visualMenuImages: visualMenuImages.slice(0, 4),
          menuSections: menuSections.map((sec) => ({
            ...sec,
            items: sec.items.map((item) => ({
              ...item,
              dietaryTags: filterCatalogTagsForCategory(category, item.dietaryTags),
            })),
          })),
          lifecycleStatus,
          pausedUntilNote: pausedUntilNote.trim() || undefined,
          reopenDate: reopenDate.trim() || undefined,
          closedNotice: closedNotice.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed saving settings.");
      }

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : "Failed saving settings.");
    } finally {
      setIsSaving(false);
    }
  };

  // Sign Out
  const handleSignOut = async () => {
    try {
      await fetch("/api/merchant/session", { method: "DELETE" });
      router.replace("/merchant/login");
    } catch {
      router.replace("/merchant/login");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
        <header className="sticky top-0 z-40 bg-[#FAF8F5]/90 dark:bg-[#0F0F0E]/90 backdrop-blur-md border-b border-stone-200 dark:border-white/10 px-4 sm:px-8 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-stone-200/60 dark:bg-white/5 animate-pulse" />
            <div className="space-y-1">
              <div className="w-36 h-4 bg-stone-200/60 dark:bg-white/5 rounded-md animate-pulse" />
              <div className="w-24 h-3 bg-stone-200/40 dark:bg-white/[0.03] rounded-md animate-pulse" />
            </div>
          </div>
          <div className="w-28 h-9 rounded-full bg-stone-200/60 dark:bg-white/5 animate-pulse" />
        </header>

        <main className="w-full max-w-[min(94vw,1560px)] mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8 flex-1">
          <div className="lg:grid lg:grid-cols-12 lg:gap-8 items-start">
            <div className="lg:col-span-3 space-y-2 mb-6 lg:mb-0">
              {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                <div key={i} className="h-12 rounded-2xl bg-stone-200/50 dark:bg-white/[0.03] animate-pulse" />
              ))}
            </div>
            <div className="lg:col-span-9">
              <div className="bento-card-static h-[480px] p-8 rounded-3xl bg-stone-200/30 dark:bg-white/[0.02] border border-stone-200/60 dark:border-white/5 animate-pulse space-y-4">
                <div className="w-48 h-6 bg-stone-200/60 dark:bg-white/5 rounded-md" />
                <div className="w-72 h-4 bg-stone-200/40 dark:bg-white/[0.03] rounded-md" />
                <div className="pt-6 grid grid-cols-2 gap-4">
                  <div className="h-28 rounded-2xl bg-stone-200/40 dark:bg-white/[0.03]" />
                  <div className="h-28 rounded-2xl bg-stone-200/40 dark:bg-white/[0.03]" />
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const dualLinks = getDualMapLinks(latitude, longitude, address, store?.name);

  const TABS = [
    { id: "media" as SettingsTab, label: "Identity & Media", icon: Camera, desc: "Logo & highlight photos (Max 2)" },
    { id: "menu" as SettingsTab, label: "Catalog & Menu Builder", icon: ClipboardList, desc: "Visual upload or structured items" },
    { id: "location" as SettingsTab, label: "Map Pin & Address", icon: MapPin, desc: "GIS coordinates & street address" },
    { id: "perks" as SettingsTab, label: "Perks & Amenities", icon: Tag, desc: "Guest tags & establishment badges" },
    { id: "ownership" as SettingsTab, label: "Ownership & Umbrella", icon: ArrowRightLeft, desc: "Transfer tokens & parent group" },
    { id: "api" as SettingsTab, label: "API Keys & Domain", icon: Key, desc: "Webhooks, keys & verification" },
    { id: "preferences" as SettingsTab, label: "Preferences & Sign Out", icon: Sliders, desc: "Alert tones, security & session" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      {/* Merchant Role-Based Navigation Header */}
      {store && (
        <MerchantHeader
          currentStore={store}
          branches={branches}
          soundEnabled={!isAudioMuted}
          onToggleSound={() => setIsAudioMuted(!isAudioMuted)}
          onStoreSwitched={(newStore) => {
            hydrateStoreState(newStore);
            router.replace("/merchant/settings", { scroll: false });
          }}
        />
      )}

      {/* Settings Sub-Header Control Bar */}
      <div className="bg-[#FAF8F5]/90 dark:bg-[#0F0F0E]/90 backdrop-blur-md border-b border-stone-200 dark:border-white/10 px-4 sm:px-8 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/merchant/dashboard"
            className="p-1.5 rounded-full hover:bg-stone-200 dark:hover:bg-white/10 text-stone-500 dark:text-stone-400 transition cursor-pointer"
            title="Back to Dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-sm sm:text-base font-display font-bold text-stone-900 dark:text-white leading-tight">
              Store Settings & Control Panel
            </h1>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {store?.name} • ID: <span className="font-mono">{store?.id}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {store && (
            <button
              type="button"
              onClick={() => setShowBookingQrModal(true)}
              className="px-4 py-2 rounded-full border border-stone-200 dark:border-white/15 hover:bg-stone-100 dark:hover:bg-white/[0.06] text-xs font-semibold text-stone-700 dark:text-stone-200 flex items-center gap-1.5 cursor-pointer transition"
            >
              <QrCode className="w-3.5 h-3.5 text-[#C26D53]" />
              <span className="hidden sm:inline">Booking QR Code</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={isSaving}
            className="px-5 py-2 rounded-full btn-alabaster text-xs font-semibold flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? "Saving..." : "Save Changes"}</span>
          </button>
        </div>
      </div>

      {/* Master-Detail Main Container */}
      <main className="w-full max-w-[min(94vw,1560px)] mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8 flex-1">
        {/* Mobile Horizontal Tab Strip */}
        <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-3 mb-6 border-b border-stone-200 dark:border-white/10">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition shrink-0 cursor-pointer ${
                  isActive
                    ? "bg-stone-900 text-white dark:bg-white dark:text-black shadow-xs"
                    : "text-stone-600 dark:text-stone-400 bg-stone-100 dark:bg-white/[0.04] hover:bg-stone-200 dark:hover:bg-white/[0.08]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="lg:grid lg:grid-cols-12 lg:gap-8 items-start">
          {/* Left Column (lg:col-span-3): Untruncated Sidebar Navigation */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-20 space-y-1.5">
            <div className="p-3 bg-white/70 dark:bg-[#141413]/70 backdrop-blur-xl rounded-3xl border border-stone-200/80 dark:border-white/[0.08] shadow-xs space-y-1">
              <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                Settings Modules
              </div>
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-left transition cursor-pointer ${
                      isActive
                        ? "bg-stone-900 text-white dark:bg-[#F5F3EF] dark:text-[#0F0F0E] shadow-sm font-semibold"
                        : "text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-white/5"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        isActive
                          ? "bg-white/20 dark:bg-black/10 text-white dark:text-black"
                          : "bg-stone-100 dark:bg-white/[0.05] text-stone-600 dark:text-stone-400"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold truncate leading-tight">
                        {tab.label}
                      </span>
                      <span
                        className={`block text-[11px] truncate leading-tight pt-0.5 ${
                          isActive
                            ? "text-stone-300 dark:text-stone-700"
                            : "text-stone-400 dark:text-stone-500"
                        }`}
                      >
                        {tab.desc}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Column (lg:col-span-9): Master-Detail Content Deck */}
          <div className="lg:col-span-9 space-y-6">
            {saveSuccess && (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 shadow-xs animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-[#5B8266]" />
                <span>Settings and store profile updated successfully!</span>
              </div>
            )}

            {saveError && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 text-xs text-rose-800 dark:text-rose-300 flex items-center gap-2 shadow-xs animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-rose-500" />
                <span>{saveError}</span>
              </div>
            )}

        {/* TAB 1: STORE IDENTITY & MEDIA */}
        {activeTab === "media" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Industry Category & Reservation Unit Section */}
            <section className="bento-card-static p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <Building2 className="w-4 h-4 text-[#C26D53]" />
                <div>
                  <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                    Industry Category &amp; Availability Unit
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Tailor your discovery classification and live availability label for guests.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Primary Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs pill-input bg-white dark:bg-[#1A1918]"
                  >
                    {Object.entries(STORE_CATEGORY_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Reservation / Availability Unit Label
                  </label>
                  <select
                    value={RESERVATION_UNIT_OPTIONS.includes(reservationUnitLabel as typeof RESERVATION_UNIT_OPTIONS[number]) ? reservationUnitLabel : "__custom"}
                    onChange={(e) => {
                      if (e.target.value !== "__custom") {
                        setReservationUnitLabel(e.target.value);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs pill-input bg-white dark:bg-[#1A1918]"
                  >
                    {RESERVATION_UNIT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    <option value="__custom">Custom Label...</option>
                  </select>
                  <input
                    type="text"
                    value={reservationUnitLabel}
                    onChange={(e) => setReservationUnitLabel(e.target.value)}
                    placeholder="e.g. Tables Available, Machines Free, Service Bays Open"
                    maxLength={48}
                    className="w-full px-3 py-1.5 text-xs pill-input mt-1.5"
                  />
                </div>
              </div>
            </section>

            {/* Store Logo Section */}
            <section className="bento-card-static p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <ImageIcon className="w-4 h-4 text-[#C26D53]" />
                <div>
                  <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                    Store Logo
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Square establishment logo displayed on your dashboard desk and customer cards.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-5">
                <div className="w-20 h-20 rounded-2xl overflow-hidden border border-stone-300 dark:border-white/10 shrink-0 bg-stone-100 dark:bg-stone-900 flex items-center justify-center">
                  {logoUrl.trim() ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoUrl.trim()}
                      alt="Store Logo Preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-8 h-8 text-stone-400" />
                  )}
                </div>
                <div className="flex-1 w-full space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Logo Image URL
                  </label>
                  <input
                    type="url"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="https://.../logo.png"
                    className="w-full px-3 py-2 text-xs pill-input"
                  />
                  <span className="text-[11px] text-stone-400 block">
                    Recommended: 512x512 transparent PNG or crisp JPG.
                  </span>
                </div>
              </div>
            </section>

            {/* Highlight Photos Section (Max 2) */}
            <section className="bento-card-static p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <Camera className="w-4 h-4 text-[#C26D53]" />
                <div>
                  <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                    Highlight Photos (Strictly Max 2)
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Curated imagery presented on your public listing card and store profile page.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {photos.map((photo, idx) => (
                  <div
                    key={idx}
                    className="relative rounded-2xl overflow-hidden border border-stone-200 dark:border-white/10 group bg-stone-100 dark:bg-stone-900"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getPhotoUrl(photo)}
                      alt={getPhotoAlt(photo)}
                      className="w-full h-44 object-cover"
                    />
                    <div className="p-3 bg-white dark:bg-[#1A1918] flex items-center justify-between gap-2 border-t border-stone-200 dark:border-white/10">
                      <span className="text-xs text-stone-600 dark:text-stone-300 truncate max-w-[200px]">
                        {getPhotoAlt(photo)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(idx)}
                        className="p-1 rounded-full text-stone-400 hover:text-red-500 hover:bg-stone-100 dark:hover:bg-white/5 transition"
                        title="Remove Photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {photos.length < 2 && (
                  <div className="p-5 rounded-2xl border-2 border-dashed border-stone-300 dark:border-white/10 flex flex-col justify-center space-y-3 bg-stone-50/50 dark:bg-white/[0.01]">
                    <div className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Add Highlight Photo {photos.length + 1} of 2
                    </div>
                    <input
                      type="url"
                      placeholder="Direct image URL (e.g. https://.../photo.jpg)"
                      value={newPhotoUrl}
                      onChange={(e) => setNewPhotoUrl(e.target.value)}
                      className="w-full px-3 py-2 text-xs pill-input"
                    />
                    <input
                      type="text"
                      maxLength={160}
                      placeholder="Alt caption (max 160 chars, e.g. Specialty pour-over bar)"
                      value={newPhotoAlt}
                      onChange={(e) => setNewPhotoAlt(e.target.value)}
                      className="w-full px-3 py-2 text-xs pill-input"
                    />
                    <button
                      type="button"
                      onClick={handleAddPhoto}
                      className="w-full py-2 rounded-full btn-alabaster text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Attach Highlight Photo</span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Featured Video Highlight (Privacy-Enhanced YouTube / Vimeo) */}
            <section className="bento-card-static p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <Video className="w-4 h-4 text-[#C26D53]" />
                <div>
                  <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                    Featured Video Highlight
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Attach 1 YouTube or Vimeo showcase URL. Automatically converted to privacy-enhanced embed mode.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    YouTube or Vimeo URL (Optional)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                      className="flex-1 px-3 py-2 text-xs pill-input"
                    />
                    {videoUrl.trim() && (
                      <button
                        type="button"
                        onClick={() => setVideoUrl("")}
                        className="px-4 py-2 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-white/[0.05] cursor-pointer shrink-0"
                      >
                        Clear Video
                      </button>
                    )}
                  </div>
                </div>

                {videoUrl.trim() && (() => {
                  const parsed = parseAndSanitizeVideoUrl(videoUrl);
                  if (!parsed.valid) {
                    return (
                      <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{parsed.error}</span>
                      </div>
                    );
                  }
                  if (!parsed.embedUrl) return null;
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified {parsed.provider === "youtube" ? "YouTube No-Cookie" : "Vimeo"} Embed
                        </span>
                        <span className="font-mono text-[10px] text-stone-400 truncate max-w-[260px]">
                          {parsed.embedUrl}
                        </span>
                      </div>
                      <div className="w-full aspect-video rounded-2xl overflow-hidden bg-stone-950 border border-stone-200 dark:border-white/10">
                        <iframe
                          src={parsed.embedUrl}
                          title="Store Video Preview"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          loading="lazy"
                          className="w-full h-full border-0"
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>
            </section>

            {/* Expanded Store Details, Accepted Payments & Booking Policy */}
            <section className="bento-card-static p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <FileText className="w-4 h-4 text-[#C26D53]" />
                <div>
                  <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                    Visitor Logistics, Payment Methods &amp; Policies
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Optional practical details shown cleanly on your public store page when filled.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-[#5B8266]" />
                    <span>Landmark / Wayfinding Note</span>
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={landmarkNotes}
                    onChange={(e) => setLandmarkNotes(e.target.value)}
                    placeholder="e.g. Beside BPI building, 2nd floor above the pharmacy"
                    className="w-full px-3 py-2 text-xs pill-input"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Parking Availability Note
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={parkingInfo}
                    onChange={(e) => setParkingInfo(e.target.value)}
                    placeholder="e.g. 6 street slots in front + mall basement parking"
                    className="w-full px-3 py-2 text-xs pill-input"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-[#C26D53]" />
                  <span>Accepted Payment Methods</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {PAYMENT_METHOD_OPTIONS.map((method) => {
                    const active = paymentMethods.includes(method);
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => handleTogglePaymentMethod(method)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                          active
                            ? "bg-stone-900 text-white border-stone-900 dark:bg-white dark:text-black dark:border-white shadow-xs"
                            : "bg-stone-100 text-stone-600 border-stone-200 dark:bg-white/[0.04] dark:text-stone-300 dark:border-white/10"
                        }`}
                      >
                        {active ? `✓ ${method}` : `+ ${method}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Booking / Walk-In Grace Policy (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={reservationPolicy}
                  onChange={(e) => setReservationPolicy(e.target.value)}
                  placeholder="e.g. Reservations are held for 15 minutes past arrival time. Walk-ins welcome when seats clear."
                  className="w-full px-3.5 py-2.5 text-xs rounded-2xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-white/[0.03] text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C26D53]/40"
                />
              </div>

              {/* Direct Static QR Reservation Fee / Downpayment */}
              <div className="p-4 sm:p-5 rounded-2xl border border-stone-200 dark:border-white/10 bg-stone-50/70 dark:bg-white/[0.02] space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-[#C26D53]" />
                      <h3 className="text-xs font-bold text-stone-900 dark:text-white">
                        Optional Reservation Fee / Downpayment (Direct QR)
                      </h3>
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Let guests scan or save your own static GCash, Maya, Bank, or QRPh code and upload a payment screenshot before booking. CXVRE does not collect or hold funds.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={reservationFeeEnabled}
                    onClick={() => setReservationFeeEnabled(!reservationFeeEnabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                      reservationFeeEnabled ? "bg-[#C26D53]" : "bg-stone-300 dark:bg-white/15"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition ${
                        reservationFeeEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {reservationFeeEnabled && (
                  <div className="space-y-3 pt-3 border-t border-stone-200/80 dark:border-white/10 animate-in fade-in duration-150">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                          Reservation Fee Amount (PHP ₱)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50000}
                          step="1"
                          value={reservationFeeAmount}
                          onChange={(e) => setReservationFeeAmount(e.target.value)}
                          placeholder="e.g. 200"
                          className="w-full px-3 py-2 text-xs pill-input"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                          Payment Channel &amp; Account Label
                        </label>
                        <input
                          type="text"
                          maxLength={100}
                          value={reservationFeeLabel}
                          onChange={(e) => setReservationFeeLabel(e.target.value)}
                          placeholder="e.g. GCash — Juan Dela Cruz (0917...)"
                          className="w-full px-3 py-2 text-xs pill-input"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-stone-700 dark:text-stone-300 block">
                        Static Payment QR Image (PNG, JPG, WEBP — max 2MB)
                      </label>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-stone-300 dark:border-white/15 bg-white dark:bg-[#191816] text-xs font-semibold text-stone-800 dark:text-stone-200 hover:border-[#C26D53] cursor-pointer transition w-fit">
                          <ImageIcon className="w-3.5 h-3.5 text-[#C26D53]" />
                          <span>{reservationFeeQrUrl ? "Replace QR Image" : "Upload QR Image"}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              setQrUploadError("");
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (!file) return;
                              if (file.size > QR_IMAGE_LIMITS.maxBytes) {
                                setQrUploadError("Payment QR image must be 2MB or smaller.");
                                return;
                              }
                              const reader = new FileReader();
                              reader.onload = () => {
                                const raw = typeof reader.result === "string" ? reader.result : "";
                                const check = validateImageDataUrl(raw, QR_IMAGE_LIMITS);
                                if (!check.valid || !check.dataUrl) {
                                  setQrUploadError(check.error || "Invalid payment QR image.");
                                  return;
                                }
                                setReservationFeeQrUrl(check.dataUrl);
                              };
                              reader.readAsDataURL(file);
                            }}
                          />
                        </label>
                        {reservationFeeQrUrl && (
                          <div className="flex items-center gap-3">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={reservationFeeQrUrl}
                              alt="Uploaded store payment QR"
                              className="w-16 h-16 rounded-xl object-contain bg-white border border-stone-200 dark:border-white/10 p-1"
                            />
                            <button
                              type="button"
                              onClick={() => setReservationFeeQrUrl("")}
                              className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                            >
                              Remove QR
                            </button>
                          </div>
                        )}
                      </div>
                      {qrUploadError && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                          {qrUploadError}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                        Refund / Forfeiture Note (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={280}
                        value={reservationFeePolicy}
                        onChange={(e) => setReservationFeePolicy(e.target.value)}
                        placeholder="e.g. Credited toward your final bill; non-refundable for no-shows without prior notice."
                        className="w-full px-3 py-2 text-xs pill-input"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-stone-200/70 dark:border-white/[0.06]">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                    Facebook Page URL
                  </label>
                  <input
                    type="url"
                    value={socialLinks.facebook || ""}
                    onChange={(e) => setSocialLinks((prev) => ({ ...prev, facebook: e.target.value }))}
                    placeholder="https://facebook.com/..."
                    className="w-full px-3 py-1.5 text-xs pill-input"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                    Instagram URL
                  </label>
                  <input
                    type="url"
                    value={socialLinks.instagram || ""}
                    onChange={(e) => setSocialLinks((prev) => ({ ...prev, instagram: e.target.value }))}
                    placeholder="https://instagram.com/..."
                    className="w-full px-3 py-1.5 text-xs pill-input"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                    TikTok URL
                  </label>
                  <input
                    type="url"
                    value={socialLinks.tiktok || ""}
                    onChange={(e) => setSocialLinks((prev) => ({ ...prev, tiktok: e.target.value }))}
                    placeholder="https://tiktok.com/@..."
                    className="w-full px-3 py-1.5 text-xs pill-input"
                  />
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: LOCATION & MAP PIN */}
        {activeTab === "location" && (
          <section className="bento-card-static p-6 sm:p-8 space-y-5 animate-in fade-in duration-200">
            <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
              <MapPin className="w-4 h-4 text-[#5B8266]" />
              <div>
                <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                  Physical Address & Interactive Map Pin
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  OpenStreetMap pin picker with Sensitivity Lock to prevent accidental movement on mobile.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Street Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-xs pill-input"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  City / Municipality
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 text-xs pill-input"
                />
              </div>
            </div>

            {/* Interactive OpenStreetMap Leaflet Pin Picker with Sensitivity Lock & Reverse Geocoding */}
            <LocationMapPicker
              initialLat={latitude}
              initialLng={longitude}
              onLocationChange={(newLat, newLng) => {
                setLatitude(newLat);
                setLongitude(newLng);
              }}
              onReverseGeocode={(info) => {
                if (info.address && !address) setAddress(info.address);
                if (info.city && !city) setCity(info.city);
                if (info.province && !province) setProvince(info.province);
              }}
            />

            {/* Dual Mode Google Maps Links */}
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 space-y-2">
              <span className="text-xs font-semibold text-stone-700 dark:text-stone-300 block">
                Dual-Mode Customer Maps Links
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <a
                  href={dualLinks.coordinatesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-stone-200 dark:border-white/10 flex items-center justify-between text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white transition"
                >
                  <span>Direct Coordinates Pin</span>
                  <ExternalLink className="w-3.5 h-3.5 text-stone-400" />
                </a>
                <a
                  href={dualLinks.directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-stone-200 dark:border-white/10 flex items-center justify-between text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white transition"
                >
                  <span>Turn-by-Turn Directions</span>
                  <ExternalLink className="w-3.5 h-3.5 text-stone-400" />
                </a>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: COMBINED PERKS & AMENITIES */}
        {activeTab === "perks" && (
          <section className="bento-card-static p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
            <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
              <Tag className="w-4 h-4 text-amber-500" />
              <div>
                <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                  Perks & Amenities ({amenities.length} / 12)
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Tap to toggle up to 12 guest perks displayed across CXVRE discovery.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {AMENITY_TAGS.map((tag: string) => {
                const active = amenities.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleToggleAmenity(tag)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition border cursor-pointer ${
                      active
                        ? "bg-stone-900 text-white border-stone-900 dark:bg-[#F5F3EF] dark:text-[#0F0F0E] dark:border-white shadow-xs"
                        : "bg-white text-stone-700 border-stone-200 dark:bg-white/[0.04] dark:text-stone-300 dark:border-white/10 hover:border-stone-400"
                    }`}
                  >
                    {active ? `✓ ${tag}` : `+ ${tag}`}
                  </button>
                );
              })}
              {/* Display any custom tags not in preset list */}
              {amenities
                .filter((t) => !AMENITY_TAGS.includes(t as typeof AMENITY_TAGS[number]))
                .map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleToggleAmenity(tag)}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold transition border cursor-pointer bg-[#C26D53] text-white border-[#C26D53] shadow-xs flex items-center gap-1.5"
                    title="Click to remove custom perk"
                  >
                    <span>✓ {tag}</span>
                    <span className="text-[10px] opacity-75">✕</span>
                  </button>
                ))}
            </div>

            {/* Custom Amenity Generator */}
            <div className="pt-4 border-t border-stone-200 dark:border-white/10 space-y-2">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 block">
                Add Custom Guest Perk / Amenity
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. Rooftop Garden, Vinyl Listening Lounge"
                  value={customAmenityInput}
                  onChange={(e) => setCustomAmenityInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomAmenity();
                    }
                  }}
                  className="flex-1 px-3 py-2 text-xs pill-input"
                />
                <button
                  type="button"
                  onClick={handleAddCustomAmenity}
                  className="px-4 py-2 rounded-full btn-alabaster text-xs font-semibold shrink-0 cursor-pointer"
                >
                  + Add Perk
                </button>
              </div>
            </div>

            {/* Single-Source-of-Truth Redirect to Dashboard Promotions Engine */}
            <div className="pt-6 border-t border-stone-200 dark:border-white/10">
              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-900 dark:text-white">
                    <Tag className="w-3.5 h-3.5 text-[#C26D53]" />
                    <span>Multi-Promotion & Restricted Coupon Code Engine</span>
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    All live promotions, restricted coupon codes, valid days, and party-size rules are managed directly in your Live Desk under Broadcasts &amp; Promotions.
                  </p>
                </div>
                <Link
                  href="/merchant/dashboard"
                  className="px-4 py-2 rounded-full btn-alabaster text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5 text-amber-500" />
                  <span>Open Broadcasts &amp; Promotions</span>
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: CUSTOMIZABLE OFFERINGS & CATALOG ENGINE */}
        {activeTab === "menu" && (
          <section className="bento-card-static p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 dark:border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <CatalogIcon name={catalogIcon} className="w-4 h-4 text-[#C26D53]" />
                <div>
                  <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                    {catalogTitle.trim() || getIndustryPreset(category).defaultCatalogTitle}
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Customize your catalog visibility, heading, icon, visual gallery, or structured price list for guests.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {/* Catalog Visibility Toggle On/Off */}
                <button
                  type="button"
                  onClick={() => setCatalogEnabled(!catalogEnabled)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                    catalogEnabled
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50"
                      : "bg-stone-100 text-stone-600 border-stone-200 dark:bg-white/[0.04] dark:text-stone-400 dark:border-white/10"
                  }`}
                >
                  {catalogEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{catalogEnabled ? "Catalog Visible" : "Catalog Hidden"}</span>
                </button>

                {/* Menu Status Controls */}
                <div className="flex items-center gap-1 p-1 rounded-full bg-stone-100 dark:bg-white/[0.04] border border-stone-200 dark:border-white/10">
                  {(["PUBLISHED", "REVISING", "HIDDEN"] as MenuStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setMenuStatus(st)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                        menuStatus === st
                          ? st === "PUBLISHED"
                            ? "bg-emerald-600 text-white shadow-xs"
                            : st === "REVISING"
                            ? "bg-amber-600 text-white shadow-xs"
                            : "bg-stone-800 text-white shadow-xs"
                          : "text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                      }`}
                    >
                      {st === "PUBLISHED" ? "Published" : st === "REVISING" ? "Revising" : "Hidden"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Industry Catalog Customization Controls */}
            <div className="p-4 sm:p-5 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                <div className="sm:col-span-8 space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Public Catalog Section Title
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={catalogTitle}
                    onChange={(e) => setCatalogTitle(e.target.value)}
                    placeholder={getIndustryPreset(category).defaultCatalogTitle}
                    className="w-full px-3.5 py-2 text-xs pill-input"
                  />
                </div>
                <div className="sm:col-span-4">
                  <button
                    type="button"
                    onClick={() => {
                      const preset = getIndustryPreset(category);
                      setCatalogTitle(preset.defaultCatalogTitle);
                      setCatalogIcon(preset.defaultCatalogIcon);
                    }}
                    className="w-full px-3.5 py-2 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-white dark:hover:bg-white/[0.05] transition cursor-pointer"
                  >
                    Use Category Default
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-stone-700 dark:text-stone-300 block">
                  Section Icon
                </span>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {CATALOG_ICON_OPTIONS.map((iconName) => {
                    const selected = catalogIcon === iconName;
                    return (
                      <button
                        key={iconName}
                        type="button"
                        onClick={() => setCatalogIcon(iconName)}
                        className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-medium border transition cursor-pointer ${
                          selected
                            ? "bg-stone-900 text-white border-stone-900 dark:bg-white dark:text-black dark:border-white shadow-xs"
                            : "bg-white dark:bg-white/[0.03] text-stone-600 dark:text-stone-300 border-stone-200 dark:border-white/10 hover:border-stone-400"
                        }`}
                        title={iconName}
                      >
                        <CatalogIcon name={iconName} className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate hidden sm:inline">{iconName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Mode Switcher: Visual vs Structured */}
            <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-stone-100 dark:bg-white/[0.04] border border-stone-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setMenuMode("VISUAL")}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                  menuMode === "VISUAL"
                    ? "bg-white dark:bg-[#1A1918] text-stone-900 dark:text-white shadow-xs"
                    : "text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Mode A: Visual Menu (Up to 4 Photos)</span>
              </button>
              <button
                type="button"
                onClick={() => setMenuMode("STRUCTURED")}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                  menuMode === "STRUCTURED"
                    ? "bg-white dark:bg-[#1A1918] text-stone-900 dark:text-white shadow-xs"
                    : "text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Mode B: Structured Builder</span>
              </button>
            </div>

            {/* Mode A: Visual Menu Upload & Gallery */}
            {menuMode === "VISUAL" && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row items-center gap-2">
                  <input
                    type="url"
                    placeholder="Paste WebP/JPEG Menu Image URL (e.g. https://images.unsplash.com/...)"
                    value={newVisualImageUrl}
                    onChange={(e) => setNewVisualImageUrl(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs pill-input w-full"
                  />
                  <button
                    type="button"
                    onClick={handleAddVisualImage}
                    disabled={visualMenuImages.length >= 4}
                    className="px-4 py-2 rounded-full btn-alabaster text-xs font-semibold shrink-0 w-full sm:w-auto disabled:opacity-50 cursor-pointer"
                  >
                    + Add Page ({visualMenuImages.length}/4)
                  </button>
                </div>

                {visualMenuImages.length === 0 ? (
                  <div className="p-8 rounded-2xl border border-dashed border-stone-300 dark:border-white/10 text-center text-xs text-stone-400">
                    No visual menu images added. Add up to 4 high-resolution photo URLs of your printed menu.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {visualMenuImages.map((imgUrl, idx) => (
                      <div
                        key={idx}
                        className="relative group rounded-2xl overflow-hidden border border-stone-200 dark:border-white/10 bg-black/5 aspect-[3/4]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgUrl}
                          alt={`Menu Page ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end justify-between p-3 opacity-90 group-hover:opacity-100 transition">
                          <span className="text-white text-xs font-bold">Page {idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveVisualImage(idx)}
                            className="p-1.5 rounded-full bg-rose-600/90 hover:bg-rose-600 text-white text-xs cursor-pointer"
                            title="Remove image"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Mode B: Structured Menu Builder */}
            {menuMode === "STRUCTURED" && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Menu Categories & Items ({menuSections.length} sections)
                  </span>
                  <button
                    type="button"
                    onClick={handleAddSection}
                    className="px-4 py-1.5 rounded-full btn-alabaster text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Section</span>
                  </button>
                </div>

                {menuSections.length === 0 ? (
                  <div className="p-8 rounded-2xl border border-dashed border-stone-300 dark:border-white/10 text-center text-xs text-stone-400">
                    No sections created yet. Click &quot;Add Section&quot; to build your categorized menu.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {menuSections.map((sec) => (
                      <div
                        key={sec.id}
                        className="p-5 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 space-y-4"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={sec.title}
                              onChange={(e) => handleUpdateSectionTitle(sec.id, e.target.value)}
                              placeholder="Section Title (e.g. Specialty Beverages)"
                              className="px-3 py-1.5 text-xs font-semibold pill-input"
                            />
                            <input
                              type="text"
                              value={sec.description || ""}
                              onChange={(e) => handleUpdateSectionDesc(sec.id, e.target.value)}
                              placeholder="Section Description (Optional)"
                              className="px-3 py-1.5 text-xs pill-input"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveSection(sec.id)}
                            className="p-2 text-stone-400 hover:text-rose-500 transition cursor-pointer"
                            title="Delete section"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Items in Section */}
                        <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-white/5">
                          {sec.items.map((item) => (
                            <div
                              key={item.id}
                              className="p-3 rounded-xl bg-white dark:bg-white/[0.03] border border-stone-200/80 dark:border-white/5 space-y-2.5 text-xs"
                            >
                              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                                <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2 w-full">
                                  <input
                                    type="text"
                                    value={item.name}
                                    onChange={(e) => handleUpdateItem(sec.id, item.id, "name", e.target.value)}
                                    placeholder="Item name"
                                    className="px-2.5 py-1 text-xs pill-input sm:col-span-2"
                                  />
                                  <div className="relative">
                                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 font-bold">₱</span>
                                    <input
                                      type="number"
                                      value={item.price}
                                      onChange={(e) => handleUpdateItem(sec.id, item.id, "price", Number(e.target.value))}
                                      placeholder="Price"
                                      className="pl-7 pr-2.5 py-1 text-xs pill-input w-full"
                                    />
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 self-end sm:self-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateItem(sec.id, item.id, "isAvailable", !item.isAvailable)}
                                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                                      item.isAvailable !== false
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/40"
                                        : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/40"
                                    }`}
                                  >
                                    {item.isAvailable !== false ? "In Stock" : "Sold Out"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveItem(sec.id, item.id)}
                                    className="p-1 text-stone-400 hover:text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <input
                                type="text"
                                value={item.description || ""}
                                onChange={(e) => handleUpdateItem(sec.id, item.id, "description", e.target.value)}
                                placeholder="Flavor profile, key ingredients, preparation note..."
                                className="w-full px-2.5 py-1 text-[11px] pill-input"
                              />

                              {/* Industry-Aware Item Tags */}
                              <div className="space-y-1.5 pt-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {(() => {
                                    const presetTags = getIndustryCatalogTags(category);
                                    const sanitizedCurrent = filterCatalogTagsForCategory(
                                      category,
                                      item.dietaryTags
                                    );
                                    const combinedTags = Array.from(
                                      new Set([...presetTags, ...sanitizedCurrent])
                                    );
                                    return combinedTags.map((tag) => {
                                      const active = sanitizedCurrent.includes(tag);
                                      return (
                                        <button
                                          key={tag}
                                          type="button"
                                          onClick={() =>
                                            handleToggleDietaryTag(sec.id, item.id, tag)
                                          }
                                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition cursor-pointer border ${
                                            active
                                              ? "bg-stone-900 text-white border-stone-900 dark:bg-white dark:text-black dark:border-white shadow-xs"
                                              : "bg-stone-100 text-stone-600 border-stone-200 dark:bg-white/[0.04] dark:text-stone-400 dark:border-white/10"
                                          }`}
                                        >
                                          {active ? `✓ ${tag}` : `+ ${tag}`}
                                        </button>
                                      );
                                    });
                                  })()}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    maxLength={28}
                                    value={customItemTags[item.id] || ""}
                                    onChange={(e) =>
                                      setCustomItemTags((prev) => ({
                                        ...prev,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        const tag = (customItemTags[item.id] || "").trim();
                                        if (tag && !(item.dietaryTags || []).includes(tag) && (item.dietaryTags || []).length < 5) {
                                          handleToggleDietaryTag(sec.id, item.id, tag);
                                          setCustomItemTags((prev) => ({ ...prev, [item.id]: "" }));
                                        }
                                      }
                                    }}
                                    placeholder="Add custom tag (e.g. Best Value, 1hr Rate)"
                                    className="flex-1 px-2.5 py-1 text-[10px] pill-input"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const tag = (customItemTags[item.id] || "").trim();
                                      if (tag && !(item.dietaryTags || []).includes(tag) && (item.dietaryTags || []).length < 5) {
                                        handleToggleDietaryTag(sec.id, item.id, tag);
                                        setCustomItemTags((prev) => ({ ...prev, [item.id]: "" }));
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-stone-200 text-stone-700 hover:bg-stone-300 dark:bg-white/[0.08] dark:text-stone-200 dark:hover:bg-white/15 transition cursor-pointer"
                                  >
                                    Add Tag
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}

                          <button
                            type="button"
                            onClick={() => handleAddItemToSection(sec.id)}
                            className="w-full py-2 rounded-xl border border-dashed border-stone-300 dark:border-white/10 hover:border-stone-400 text-xs text-stone-600 dark:text-stone-300 font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Item to {sec.title || "Section"}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: DOMAIN VERIFICATION & API KEYS */}
        {activeTab === "api" && (
          <section className="bento-card-static p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
            <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
              <Key className="w-4 h-4 text-[#C26D53]" />
              <div>
                <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                  Domain Verification & Developer API Keys
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Dedicated REST endpoint at <code className="font-mono text-[#C26D53]">/api/v1/merchant/reservations</code> with HMAC-SHA256 signature relay.
                </p>
              </div>
            </div>

            {/* Official Website Verification */}
            <div className="space-y-3 pb-4 border-b border-stone-200 dark:border-white/10">
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-800 dark:text-stone-200">
                <Globe className="w-3.5 h-3.5 text-emerald-600" />
                <span>Official Website Domain Verification</span>
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-2">
                <input
                  type="url"
                  placeholder="https://yourstore.ph"
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs pill-input w-full"
                />
                <button
                  type="button"
                  onClick={handleVerifyDomain}
                  disabled={isVerifyingDomain}
                  className="px-4 py-2 rounded-full btn-alabaster text-xs font-semibold shrink-0 w-full sm:w-auto cursor-pointer"
                >
                  {isVerifyingDomain ? "Verifying..." : "Verify Domain"}
                </button>
              </div>
              {domainStatus && (
                <p className="text-[11px] text-stone-500 font-medium">{domainStatus}</p>
              )}
            </div>

            {/* API Keys */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 block">
                    Active Scoped API Keys &amp; Guardrails
                  </span>
                  <span className="text-[11px] text-stone-500">
                    Supports REST JSON, Signed HMAC Webhooks, SSE Live Stream &amp; Embeddable Availability Badges.
                  </span>
                </div>
                <Link
                  href="/merchant/developers"
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-stone-200 dark:border-white/10 text-[11px] font-semibold text-[#C26D53] hover:border-[#C26D53] transition"
                >
                  <span>Full Developer Guardrail Docs</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>

              {createdRawKey && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-1.5">
                  <span className="font-bold text-amber-800 dark:text-amber-300 block">
                    Copy your new API key now (It will never be shown again):
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={createdRawKey}
                      className="flex-1 px-3 py-1.5 font-mono text-xs pill-input bg-white dark:bg-black select-all"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(createdRawKey);
                        alert("API key copied to clipboard!");
                      }}
                      className="px-3 py-1.5 rounded-full btn-alabaster text-xs font-semibold"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {apiKeys.length === 0 ? (
                  <p className="text-xs text-stone-400">No active API keys created yet.</p>
                ) : (
                  apiKeys.map((k) => (
                    <div
                      key={k.id}
                      className="p-3.5 rounded-xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-stone-800 dark:text-stone-200">
                            {k.name}
                          </span>
                          <span className="font-mono text-stone-500">{k.keyPrefix}</span>
                          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-stone-200 dark:bg-white/10 text-stone-600 dark:text-stone-400">
                            {k.environment}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] text-stone-500">
                          <span>Cap: {k.requestsPerMinute ?? 30}/min</span>
                          <span>· Daily: {(k.dailyQuota ?? 5000).toLocaleString()}</span>
                          <span>· Scopes: {(k.scopes ?? ["bookings:read"]).join(", ")}</span>
                          {k.ipAllowlist && k.ipAllowlist.length > 0 && (
                            <span>· IP Allowlist: {k.ipAllowlist.join(", ")}</span>
                          )}
                          {k.expiresAt && (
                            <span>· Expires {new Date(k.expiresAt).toLocaleDateString()}</span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRevokeApiKey(k.id)}
                        className="text-stone-400 hover:text-red-500 transition text-xs font-semibold cursor-pointer"
                      >
                        Revoke
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Hardened API Key Builder */}
              <div className="p-4 rounded-2xl border border-stone-200 dark:border-white/10 bg-stone-50/70 dark:bg-white/[0.02] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  <input
                    type="text"
                    placeholder="Key label (e.g. POS Gateway)"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    className="px-3 py-2 pill-input"
                  />
                  <select
                    value={newKeyEnv}
                    onChange={(e) => setNewKeyEnv(e.target.value as "test" | "live")}
                    className="px-3 py-2 pill-input bg-white dark:bg-[#1A1918]"
                  >
                    <option value="test">Test Mode (cxvre_test_...)</option>
                    <option value="live">Live Production (cxvre_prod_...)</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={newKeyRpm}
                    onChange={(e) => setNewKeyRpm(Math.max(1, Math.min(30, Number(e.target.value) || 30)))}
                    placeholder="Req / Min (max 30)"
                    title="Max requests per minute (capped at 30)"
                    className="px-3 py-2 pill-input"
                  />
                  <input
                    type="number"
                    min={50}
                    max={100000}
                    value={newKeyDailyQuota}
                    onChange={(e) => setNewKeyDailyQuota(Math.max(50, Number(e.target.value) || 5000))}
                    placeholder="Daily Quota"
                    title="Daily UTC request quota"
                    className="px-3 py-2 pill-input"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    type="text"
                    placeholder="IP Allowlist (comma-separated, optional)"
                    value={newKeyIpAllowlist}
                    onChange={(e) => setNewKeyIpAllowlist(e.target.value)}
                    className="px-3 py-2 pill-input"
                  />
                  <select
                    value={newKeyExpiresDays}
                    onChange={(e) => setNewKeyExpiresDays(e.target.value)}
                    className="px-3 py-2 pill-input bg-white dark:bg-[#1A1918]"
                  >
                    <option value="7">Expires in 7 days</option>
                    <option value="30">Expires in 30 days</option>
                    <option value="90">Expires in 90 days</option>
                    <option value="0">Never expires (Manual revoke)</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {(["bookings:read", "availability:write", "catalog:read"] as const).map((scope) => {
                      const active = newKeyScopes.includes(scope);
                      return (
                        <button
                          key={scope}
                          type="button"
                          onClick={() => handleToggleKeyScope(scope)}
                          className={`px-2.5 py-1 rounded-full border font-mono transition cursor-pointer ${
                            active
                              ? "bg-stone-900 dark:bg-white text-white dark:text-stone-900 border-stone-900 dark:border-white font-semibold"
                              : "border-stone-300 dark:border-white/15 text-stone-500"
                          }`}
                        >
                          {scope}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleCreateApiKey}
                    className="px-4 py-2 rounded-full btn-alabaster text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Generate Scoped Key
                  </button>
                </div>
              </div>
            </div>

            {/* Webhooks Relay */}
            <div className="space-y-4 pt-4 border-t border-stone-200 dark:border-white/10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800 dark:text-stone-200">
                  <Webhook className="w-3.5 h-3.5 text-[#5B8266]" />
                  <span>Custom Server Webhook Relays</span>
                </div>
                {webhooks.length > 0 && (
                  <button
                    type="button"
                    onClick={handleTestWebhook}
                    className="text-xs font-semibold text-[#C26D53] hover:underline cursor-pointer"
                  >
                    {testWebhookStatus || "Test Webhook Ping"}
                  </button>
                )}
              </div>

              {createdWebhookSecret && (
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1.5">
                  <span className="font-bold text-emerald-800 dark:text-emerald-300 block">
                    HMAC SHA-256 Webhook Secret (Header: X-CXVRE-Signature):
                  </span>
                  <input
                    type="text"
                    readOnly
                    value={createdWebhookSecret}
                    className="w-full px-3 py-1.5 font-mono text-xs pill-input bg-white dark:bg-black select-all"
                  />
                </div>
              )}

              <div className="space-y-2">
                {webhooks.length === 0 ? (
                  <p className="text-xs text-stone-400">No webhooks registered.</p>
                ) : (
                  webhooks.map((w) => (
                    <div
                      key={w.id}
                      className="p-3 rounded-xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="truncate">
                        <span className="font-mono text-stone-800 dark:text-stone-200 truncate block">
                          {w.targetUrl}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteWebhook(w.id)}
                        className="text-stone-400 hover:text-red-500 transition text-xs font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                <input
                  type="url"
                  placeholder="https://yourserver.com/api/webhooks/cxvre"
                  value={newWebhookUrl}
                  onChange={(e) => setNewWebhookUrl(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs pill-input w-full"
                />
                <button
                  type="button"
                  onClick={handleCreateWebhook}
                  className="px-4 py-2 rounded-full btn-alabaster text-xs font-semibold shrink-0 w-full sm:w-auto cursor-pointer"
                >
                  Register Webhook
                </button>
              </div>
            </div>

            {/* POS / Terminal Developer Integration Reference */}
            <div className="space-y-4 pt-4 border-t border-stone-200 dark:border-white/10">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                    POS &amp; Terminal REST API Reference
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Paginated <code className="font-mono text-[#C26D53]">GET /api/v1/merchant/bookings</code> (max 50/page) &amp;{" "}
                    <code className="font-mono text-[#C26D53]">PATCH /api/v1/merchant/availability</code>. Sliding-window limit: 30 req/min, max 2 concurrent connections.
                  </p>
                </div>
                <div className="flex items-center gap-1 bg-stone-100 dark:bg-white/[0.04] p-1 rounded-full border border-stone-200 dark:border-white/10 self-start">
                  {(["curl", "node", "python"] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setApiSnippetLang(lang)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                        apiSnippetLang === lang
                          ? "bg-stone-900 text-white dark:bg-[#F5F3EF] dark:text-[#0F0F0E]"
                          : "text-stone-500 hover:text-stone-900 dark:hover:text-white"
                      }`}
                    >
                      {lang === "curl" ? "cURL" : lang === "node" ? "Node.js" : "Python"}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const snippetText =
                  apiSnippetLang === "curl"
                    ? `# 1. Fetch paginated bookings (limit max 50)\ncurl -X GET "https://cxvre.com/api/v1/merchant/bookings?status=PENDING&limit=25" \\\n  -H "Authorization: Bearer cxvre_live_YOUR_API_KEY"\n\n# 2. Update live availability from your POS terminal\ncurl -X PATCH "https://cxvre.com/api/v1/merchant/availability" \\\n  -H "Authorization: Bearer cxvre_live_YOUR_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"liveSeatingStatus":"AVAILABLE","reservationUnitLabel":"Tables Available"}'`
                    : apiSnippetLang === "node"
                    ? `const headers = {\n  Authorization: "Bearer cxvre_live_YOUR_API_KEY",\n  "Content-Type": "application/json",\n};\n\n// Fetch paginated bookings\nconst bookingsRes = await fetch("https://cxvre.com/api/v1/merchant/bookings?limit=25", { headers });\nconst { bookings, pagination } = await bookingsRes.json();\n\n// Sync live seating or slot status\nawait fetch("https://cxvre.com/api/v1/merchant/availability", {\n  method: "PATCH",\n  headers,\n  body: JSON.stringify({ liveSeatingStatus: "LIMITED", reservationUnitLabel: "Tables Available" }),\n});`
                    : `import requests\n\nheaders = {"Authorization": "Bearer cxvre_live_YOUR_API_KEY"}\n\n# Fetch paginated bookings\nbookings = requests.get("https://cxvre.com/api/v1/merchant/bookings?limit=25", headers=headers).json()\n\n# Update live availability\nrequests.patch(\n    "https://cxvre.com/api/v1/merchant/availability",\n    headers=headers,\n    json={"liveSeatingStatus": "AVAILABLE", "reservationUnitLabel": "Tables Available"},\n)`;

                return (
                  <div className="relative rounded-2xl bg-stone-900 dark:bg-black/70 border border-stone-800 dark:border-white/10 p-4 text-[11px] font-mono text-stone-200 overflow-x-auto enterprise-scroll">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(snippetText);
                        setCopiedSnippet(true);
                        setTimeout(() => setCopiedSnippet(false), 2000);
                      }}
                      className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-stone-200 text-[10px] font-sans font-semibold flex items-center gap-1 cursor-pointer transition"
                    >
                      {copiedSnippet ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedSnippet ? "Copied" : "Copy"}</span>
                    </button>
                    <pre className="leading-relaxed whitespace-pre pr-16">{snippetText}</pre>
                  </div>
                );
              })()}
            </div>
          </section>
        )}

        {/* TAB 5: STORE OWNERSHIP TRANSFER & UMBRELLA LINKING */}
        {activeTab === "ownership" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Parent / Umbrella Organization Configuration */}
            <section className="bento-card-static p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <Building2 className="w-4 h-4 text-[#C26D53]" />
                <div>
                  <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                    Parent / Umbrella Organization Structure
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Group multiple establishments under a unified hospitality brand or operate as a single-store entity.
                  </p>
                </div>
              </div>

              {umbrellaFeedback && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 text-xs text-emerald-800 dark:text-emerald-300">
                  {umbrellaFeedback}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center gap-3">
                <input
                  type="text"
                  value={parentGroupName}
                  onChange={(e) => setParentGroupName(e.target.value)}
                  placeholder="Parent Group Name (e.g. Abaca Baking Group, Wildflour Hospitality) — leave blank for Single Store"
                  className="flex-1 w-full px-3.5 py-2 text-xs pill-input"
                />
                <button
                  type="button"
                  onClick={handleSaveUmbrellaGroup}
                  disabled={isSavingUmbrella}
                  className="px-5 py-2 rounded-full btn-alabaster text-xs font-semibold shrink-0 w-full sm:w-auto cursor-pointer"
                >
                  {isSavingUmbrella ? "Saving..." : "Update Organization"}
                </button>
              </div>
            </section>

            {/* Dual-Path Store Ownership Transfer */}
            <section className="bento-card-static p-6 sm:p-8 space-y-6">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <ArrowRightLeft className="w-4 h-4 text-[#5B8266]" />
                <div>
                  <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                    Store Ownership Transfer &amp; Account Relinking
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Transfer or link existing verified listings to your umbrella account via mutual token handshake or Admin Console verification.
                  </p>
                </div>
              </div>

              {transferFeedback && (
                <div
                  className={`p-3.5 rounded-2xl border text-xs flex items-center gap-2 ${
                    transferFeedback.type === "success"
                      ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-300"
                      : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/40 text-rose-800 dark:text-rose-300"
                  }`}
                >
                  {transferFeedback.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[#5B8266]" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                  )}
                  <span>{transferFeedback.text}</span>
                </div>
              )}

              {/* Path 1: Mutual Merchant Handshake */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-5 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 space-y-3">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#C26D53]">
                      Path 1A • Outgoing Handshake
                    </span>
                    <h3 className="text-xs font-bold text-stone-900 dark:text-white">
                      Generate 24-Hour Transfer Token for {store?.name}
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      Create a single-use security token (<code className="font-mono">CXV-XFER-2026-...</code>) to hand over this store to another merchant account.
                    </p>
                  </div>

                  {generatedTransferToken ? (
                    <div className="p-3 rounded-xl bg-white dark:bg-black/40 border border-stone-200 dark:border-white/10 flex items-center justify-between gap-2">
                      <code className="text-xs font-mono font-bold text-stone-900 dark:text-white select-all">
                        {generatedTransferToken}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(generatedTransferToken);
                          setTransferTokenCopied(true);
                          setTimeout(() => setTransferTokenCopied(false), 2500);
                        }}
                        className="px-2.5 py-1 rounded-full bg-stone-100 dark:bg-white/10 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {transferTokenCopied ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={handleGenerateTransferToken}
                    disabled={isGeneratingToken}
                    className="w-full py-2 rounded-full btn-alabaster text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isGeneratingToken ? "Generating Token..." : "Generate 24-Hour Transfer Token"}
                  </button>
                </div>

                {/* Path 1B: Claim / Link Existing Store via Transfer Code */}
                <div className="p-5 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 space-y-3">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#5B8266]">
                      Path 1B • Incoming Handshake
                    </span>
                    <h3 className="text-xs font-bold text-stone-900 dark:text-white">
                      Claim / Link Existing Store via Transfer Code
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      Paste a 24-hour transfer code from another account to immediately attach that branch to your Store Switcher.
                    </p>
                  </div>

                  <input
                    type="text"
                    value={redeemTokenInput}
                    onChange={(e) => setRedeemTokenInput(e.target.value.toUpperCase())}
                    placeholder="CXV-XFER-2026-XXXXXX"
                    className="w-full px-3 py-2 text-xs font-mono uppercase pill-input"
                  />

                  <button
                    type="button"
                    onClick={handleRedeemTransferToken}
                    disabled={isRedeemingToken || !redeemTokenInput.trim()}
                    className="w-full py-2 rounded-full btn-alabaster text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isRedeemingToken ? "Verifying & Linking..." : "Redeem Transfer Code & Link Store"}
                  </button>
                </div>
              </div>

              {/* Path 2: Proof-of-Ownership Claim (Admin-Verified Switchout) */}
              <div className="pt-5 border-t border-stone-200 dark:border-white/10 space-y-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Path 2 • Proof-of-Ownership Claim (Admin-Verified Switchout)
                  </span>
                  <h3 className="text-xs font-bold text-stone-900 dark:text-white">
                    Request Administrative Ownership Relink (Lost Access / Acquisition)
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    If the previous account holder is unreachable, submit DNS/domain verification and business registration notes for 1-click approval in the Admin Console.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-semibold text-stone-700 dark:text-stone-300">
                      Target Store ID or Official Name *
                    </label>
                    <input
                      type="text"
                      value={claimStoreQuery}
                      onChange={(e) => setClaimStoreQuery(e.target.value)}
                      placeholder="e.g. store_mnl_yardstick_01 or Yardstick Coffee"
                      className="w-full px-3 py-2 pill-input"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-stone-700 dark:text-stone-300">
                      Verified Official Domain (Optional)
                    </label>
                    <input
                      type="text"
                      value={claimDomain}
                      onChange={(e) => setClaimDomain(e.target.value)}
                      placeholder="https://yourbrand.ph"
                      className="w-full px-3 py-2 pill-input"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-stone-700 dark:text-stone-300">
                      Proof of Ownership &amp; Verification Notes *
                    </label>
                    <textarea
                      rows={3}
                      value={claimProofNotes}
                      onChange={(e) => setClaimProofNotes(e.target.value)}
                      placeholder="Provide SEC/DTI business registration reference, official corporate email verification, or acquisition details..."
                      className="w-full px-3 py-2 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#1A1918] text-xs focus:outline-none focus:ring-2 focus:ring-[#C26D53]/40"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSubmitOwnershipClaim}
                    disabled={isSubmittingClaim}
                    className="px-5 py-2 rounded-full btn-alabaster text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingClaim ? "Submitting Claim..." : "Submit Ownership Claim for Admin Review"}
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 7: DASHBOARD PREFERENCES & SIGN OUT */}
        {activeTab === "preferences" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <section className="bento-card-static p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <Sliders className="w-4 h-4 text-purple-500" />
                <div>
                  <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                    Dashboard View &amp; Sound Preferences
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Customize reception audio alert tones and default timeline metrics.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Reception Alert Tone
                  </label>
                  <select
                    value={audioTone}
                    onChange={(e) => setAudioTone(e.target.value as "marimba" | "bell" | "harp" | "pulse")}
                    className="w-full px-3 py-2 text-xs pill-input bg-white dark:bg-[#1A1918]"
                  >
                    <option value="marimba">Warm Marimba</option>
                    <option value="bell">Reception Bell</option>
                    <option value="harp">Harp Chime</option>
                    <option value="pulse">Double Pulse</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Audio Alerts
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsAudioMuted(!isAudioMuted)}
                    className="w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between border border-stone-200 dark:border-white/10 bg-white dark:bg-[#1A1918] cursor-pointer"
                  >
                    <span>{isAudioMuted ? "Sound Muted" : "Sound Enabled"}</span>
                    {isAudioMuted ? (
                      <VolumeX className="w-4 h-4 text-rose-500" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-[#5B8266]" />
                    )}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Default Analytics Window
                  </label>
                  <select
                    value={defaultTimeframe}
                    onChange={(e) => setDefaultTimeframe(e.target.value as "24h" | "7d" | "30d")}
                    className="w-full px-3 py-2 text-xs pill-input bg-white dark:bg-[#1A1918]"
                  >
                    <option value="24h">24 Hours</option>
                    <option value="7d">7 Days</option>
                    <option value="30d">30 Days</option>
                  </select>
                </div>
              </div>
            </section>

            <section className="bento-card-static p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <Shield className="w-4 h-4 text-[#5B8266]" />
                <div>
                  <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                    Store Security Key Kit &amp; Session
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Private store credential records for {store?.name}.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-stone-100 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-stone-800 dark:text-stone-200">
                    Store Public Key (SPKI)
                  </span>
                  <span className="text-[10px] text-stone-400 font-mono">
                    {store?.publicKeySpki.slice(0, 24)}...
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 leading-relaxed">
                  Your private decryption key is derived solely from your master passphrase and remains 100% in local browser memory. CXVRE servers possess zero plaintext access to customer appointments.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-4 py-2 rounded-full border border-rose-300 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out of Merchant Session</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveAll}
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-full btn-alabaster text-xs font-semibold flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Settings</span>
                </button>
              </div>
            </section>

            {/* Store Lifecycle & Visibility State Machine */}
            <section className="bento-card-static p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-white/10 pb-4">
                <AlertCircle className="w-4 h-4 text-amber-500" />
                <div>
                  <h2 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                    Store Status &amp; Lifecycle
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Temporarily pause public search visibility, mark available for sale, or close this storefront permanently.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    Lifecycle State
                  </label>
                  <select
                    value={lifecycleStatus}
                    onChange={(e) => setLifecycleStatus(e.target.value as StoreLifecycleStatus)}
                    className="w-full px-3 py-2 pill-input bg-white dark:bg-[#1A1918]"
                  >
                    <option value="ACTIVE">Active (Visible &amp; Accepting Bookings)</option>
                    <option value="PAUSED">Paused Operations (Hidden from Public Search)</option>
                    <option value="FOR_SALE">For Sale / Transfer Ready</option>
                    <option value="PERMANENTLY_CLOSED">Permanently Closed (Archived Read-Only)</option>
                  </select>
                </div>

                {lifecycleStatus === "PAUSED" && (
                  <div className="space-y-1.5">
                    <label className="font-semibold text-stone-700 dark:text-stone-300">
                      Reopen Date (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. December 1, 2026"
                      value={reopenDate}
                      onChange={(e) => setReopenDate(e.target.value)}
                      className="w-full px-3 py-2 pill-input"
                    />
                  </div>
                )}

                {lifecycleStatus === "PERMANENTLY_CLOSED" && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="font-semibold text-stone-700 dark:text-stone-300">
                      Closure Notice Shown to Visitors
                    </label>
                    <input
                      type="text"
                      placeholder="Thank you for visiting us over the years."
                      value={closedNotice}
                      onChange={(e) => setClosedNotice(e.target.value)}
                      className="w-full px-3 py-2 pill-input"
                    />
                  </div>
                )}

                {lifecycleStatus === "PAUSED" && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="font-semibold text-stone-700 dark:text-stone-300">
                      Temporary Pause Reason Note
                    </label>
                    <input
                      type="text"
                      placeholder="Renovating dining room or seasonal holiday break"
                      value={pausedUntilNote}
                      onChange={(e) => setPausedUntilNote(e.target.value)}
                      className="w-full px-3 py-2 pill-input"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveAll}
                  disabled={isSaving}
                  className="px-5 py-2 rounded-full bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold cursor-pointer"
                >
                  Apply Lifecycle State
                </button>
              </div>
            </section>

            {/* Danger Zone: Permanent Store Deletion */}
            <section className="rounded-3xl border border-rose-300 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/15 p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-600" />
                <h2 className="text-base font-display font-semibold text-rose-800 dark:text-rose-300">
                  Danger Zone · Delete Store Permanently
                </h2>
              </div>
              <p className="text-xs text-rose-700/90 dark:text-rose-300/80 leading-relaxed">
                Permanently deletes <strong>{store?.name}</strong>, all active API keys, promotions, webhooks, and reservations from CXVRE. This action cannot be undone.
              </p>

              {deleteError && (
                <div className="p-3 rounded-xl bg-rose-100 dark:bg-rose-950/50 text-xs text-rose-800 dark:text-rose-200">
                  {deleteError}
                </div>
              )}

              <form onSubmit={handleDeleteStorePermanently} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  type="text"
                  required
                  placeholder={`Type "${store?.name || "Store Name"}" to confirm`}
                  value={deleteConfirmName}
                  onChange={(e) => setDeleteConfirmName(e.target.value)}
                  className="px-3 py-2 pill-input bg-white dark:bg-[#141413]"
                />
                <input
                  type="password"
                  required
                  placeholder="Enter master passphrase to authorize"
                  value={deletePassphrase}
                  onChange={(e) => setDeletePassphrase(e.target.value)}
                  className="px-3 py-2 pill-input bg-white dark:bg-[#141413]"
                />
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={isDeletingStore}
                    className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
                  >
                    {isDeletingStore ? "Deleting Permanently..." : "Delete Store Permanently"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
          </div>
        </div>
      </main>

      {store && (
        <BookingQrModal
          isOpen={showBookingQrModal}
          onClose={() => setShowBookingQrModal(false)}
          storeId={store.id}
          bookingCode={store.bookingCode}
          storeName={store.name}
          category={store.category}
          reservationUnitLabel={store.reservationUnitLabel}
        />
      )}
    </div>
  );
}
