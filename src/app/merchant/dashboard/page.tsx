"use client";

import React, { useState, useEffect, useRef, useCallback, useTransition, Suspense, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Phone,
  Mail,
  MessageSquare,
  Calendar,
  Clock,
  Users,
  LogOut,
  ExternalLink,
  ArrowRight,
  ShieldCheck,
  Tag,
  Globe,
  Image as ImageIcon,
  Check,
  Megaphone,
  Settings,
  RefreshCw,
  Layers,
  Trash2,
  Edit3,
  X,
  Search,
  ChevronRight,
  BarChart3,
  SlidersHorizontal,
  CheckSquare,
  Square,
  Volume2,
  VolumeX,
  Key,
  Store,
  MapPin,
  Bell,
  QrCode,
} from "lucide-react";
import { BookingQrModal } from "@/components/BookingQrModal";
import {
  decryptAppointmentPayload,
  unwrapPrivateKeyWithPassphrase,
  deriveAuthKey,
  EncryptedEnvelope,
} from "@/lib/crypto/e2ee";
import {
  StoreListing,
  StoreCategory,
  PriceLevel,
  LiveSeatingStatus,
  StorePromotion,
  PromoDiscountType,
  normalizeStorePhotos,
  getPhotoUrl,
  normalizeSeatingStatus,
} from "@/lib/schemas/store";
import {
  ConsumerAppointmentPlaintext,
  EphemeralAppointmentRecord,
  AppointmentStatus,
  VerificationStep,
} from "@/lib/schemas/appointment";
import { playNotificationChime, ReceptionTone } from "@/lib/audio/chime";
import { MerchantAnalyticsGraph } from "@/components/MerchantAnalyticsGraph";
import { MerchantHeader } from "@/components/MerchantHeader";
import { useI18n } from "@/lib/i18n";
import { getIndustryPreset } from "@/lib/industry";
import { EncryptedReservationChat } from "@/components/EncryptedReservationChat";
import { SectionErrorBoundary } from "@/components/ErrorBoundary";

interface DecryptedAppointmentItem {
  id: string;
  storeId: string;
  plaintext: ConsumerAppointmentPlaintext;
  consentHash: string;
  consentTimestamp: number;
  receivedAt: number;
  status?: AppointmentStatus;
  verificationStep?: VerificationStep;
  merchantNotes?: string;
  completedAt?: number;
  paymentReceiptData?: string;
  paymentVerified?: boolean;
  paymentVerifiedAt?: number;
}

const AVAILABLE_AMENITIES = [
  "Outdoor Seating",
  "Fast Wi-Fi",
  "Pet Friendly",
  "Airtight AC",
  "Acoustic Nights",
  "Locally Sourced",
  "Specialty Coffee",
  "Wheelchair Accessible",
  "Parking Available",
  "Cashless Payments",
];

const CATEGORY_LABELS: Record<StoreCategory, string> = {
  CAFE: "Cafe & Coffee Shop",
  RESTAURANT: "Dining & Restaurant",
  LAUNDRY: "Laundry & Dry Cleaning",
  GAMING_CAFE: "Gaming Cafe & Esports",
  COWORKING: "Coworking & Study Hub",
  SALON: "Salon & Barbershop",
  AUTOMOTIVE: "Auto Care",
  HEALTH_WELLNESS: "Health & Wellness",
  RETAIL: "Shops & Boutiques",
  SERVICES: "Services & Repair",
  STUDIO: "Creative & Fitness Studio",
  OTHER: "Local Business",
};

function MerchantDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlStoreId = searchParams.get("id");
  const { t } = useI18n();

  const [storeId, setStoreId] = useState<string>("");
  const [store, setStore] = useState<StoreListing | null>(null);
  const [branches, setBranches] = useState<Array<{
    id: string;
    name: string;
    category: string;
    city?: string;
    province?: string;
    liveSeatingStatus?: string;
    verificationStatus?: string;
  }>>([]);
  const [isUpdatingSeating, setIsUpdatingSeating] = useState<boolean>(false);
  const [receptionSearch, setReceptionSearch] = useState<string>("");
  const [activeChatApptId, setActiveChatApptId] = useState<string | null>(null);
  const [vaultRecord, setVaultRecord] = useState<{
    encryptedPrivateKey: string;
    keySalt: string;
    keyIv: string;
    publicKeySpki: string;
  } | null>(null);

  const [privateKey, setPrivateKey] = useState<string>("");
  const [passphraseInput, setPassphraseInput] = useState<string>("");
  const [unwrappingError, setUnwrappingError] = useState<string>("");
  const [isUnwrapping, setIsUnwrapping] = useState<boolean>(false);

  // Tabs: live | archived | pulse | broadcast | inbox
  const [activeTab, setActiveTab] = useState<"live" | "archived" | "pulse" | "broadcast" | "inbox">("live");

  // System Inbox & Platform Announcements
  interface SystemAnnouncement {
    id: string;
    title: string;
    content: string;
    category: "MAINTENANCE" | "SECURITY" | "COMPLIANCE" | "FEATURE" | "UPDATE";
    isActive: boolean;
    createdAt: number;
  }
  const [announcements, setAnnouncements] = useState<SystemAnnouncement[]>([]);
  const [readAnnouncementIds, setReadAnnouncementIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem("cxvre_read_announcements");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Live Decrypted Guest Appointments in Memory
  const [appointments, setAppointments] = useState<DecryptedAppointmentItem[]>([]);
  const [archivedAppointments, setArchivedAppointments] = useState<DecryptedAppointmentItem[]>([]);
  const [isLoadingArchived, setIsLoadingArchived] = useState<boolean>(false);
  const [archivedSearch, setArchivedSearch] = useState<string>("");

  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [, startTransition] = useTransition();

  // Multi-Selection State for Bulk Actions
  const [selectedApptIds, setSelectedApptIds] = useState<string[]>([]);
  const [receiptModalAppt, setReceiptModalAppt] = useState<DecryptedAppointmentItem | null>(null);
  const [verifyingPaymentId, setVerifyingPaymentId] = useState<string | null>(null);

  // Audio Tones & Instant Code Verification State
  const [audioTone, setAudioTone] = useState<ReceptionTone>("marimba");
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(false);
  const [instantCodeInput, setInstantCodeInput] = useState<string>("");
  const [verifiedToast, setVerifiedToast] = useState<string | null>(null);

  // Modals
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [apptToComplete, setApptToComplete] = useState<DecryptedAppointmentItem | null>(null);
  const [completeNotes, setCompleteNotes] = useState("");
  const [isCompleting, setIsCompleting] = useState(false);

  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [apptToReschedule, setApptToReschedule] = useState<DecryptedAppointmentItem | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");
  const [rescheduleNotes, setRescheduleNotes] = useState("");
  const [isRescheduling, setIsRescheduling] = useState(false);

  const [showMergeModal, setShowMergeModal] = useState(false);
  const [isMerging, setIsMerging] = useState(false);

  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [announcementInput, setAnnouncementInput] = useState("");
  const [isSavingAnnouncement, setIsSavingAnnouncement] = useState(false);

  const [sponsoredOptIn, setSponsoredOptIn] = useState<boolean>(false);
  const [isSavingSponsoredOptIn, setIsSavingSponsoredOptIn] = useState<boolean>(false);

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showBookingQrModal, setShowBookingQrModal] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    name: "",
    category: "RESTAURANT" as StoreCategory,
    priceLevel: "₱₱" as PriceLevel,
    description: "",
    address: "",
    city: "",
    province: "",
    phone: "",
    email: "",
    businessHours: "",
    mapsUrl: "",
    photos: [] as string[],
  });
  const [photosInput, setPhotosInput] = useState("");
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const [showPromoModal, setShowPromoModal] = useState(false);
  const [promotions, setPromotions] = useState<StorePromotion[]>([]);
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [promoForm, setPromoForm] = useState<{
    title: string;
    description: string;
    promoCode: string;
    discountType: PromoDiscountType;
    discountPercent: number;
    discountValue: number;
    complimentaryItem: string;
    startDateInput: string;
    expiresAtInput: string;
    minPartySize: number;
    maxRedemptions: number;
    validDays: string[];
  }>({
    title: "",
    description: "",
    promoCode: "",
    discountType: "PERCENTAGE",
    discountPercent: 15,
    discountValue: 15,
    complimentaryItem: "Artisan Pastry or Iced Latte",
    startDateInput: "",
    expiresAtInput: "",
    minPartySize: 2,
    maxRedemptions: 100,
    validDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  });
  const [isSubmittingPromo, setIsSubmittingPromo] = useState(false);

  const [showDomainModal, setShowDomainModal] = useState(false);
  const [domainInput, setDomainInput] = useState("");
  const [domainMethod, setDomainMethod] = useState<"DNS_TXT" | "WELL_KNOWN_HTTP">("DNS_TXT");
  const [domainStatus, setDomainStatus] = useState<string>("");
  const [isVerifyingDomain, setIsVerifyingDomain] = useState(false);

  const [showAmenitiesModal, setShowAmenitiesModal] = useState(false);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);

  const eventSourceRef = useRef<EventSource | null>(null);

  // Decrypt helper for any raw record
  const decryptRecord = useCallback(
    async (rawRecord: EphemeralAppointmentRecord, pk: string): Promise<DecryptedAppointmentItem | null> => {
      try {
        const envelope: EncryptedEnvelope = {
          encryptedData: rawRecord.encryptedData,
          encryptedKey: rawRecord.encryptedKey,
          iv: rawRecord.iv,
        };
        const decryptedPayload = await decryptAppointmentPayload<ConsumerAppointmentPlaintext>(pk, envelope);
        return {
          id: rawRecord.id,
          storeId: rawRecord.storeId,
          plaintext: decryptedPayload,
          consentHash: rawRecord.consentHash,
          consentTimestamp: rawRecord.consentTimestamp,
          receivedAt: rawRecord.createdAt || Date.now(),
          status: rawRecord.status,
          verificationStep: rawRecord.verificationStep || "ARRIVED",
          merchantNotes: rawRecord.merchantNotes,
          completedAt: rawRecord.completedAt,
          paymentReceiptData: rawRecord.paymentReceiptData,
          paymentVerified: Boolean(rawRecord.paymentVerified),
          paymentVerifiedAt: rawRecord.paymentVerifiedAt,
        };
      } catch (err) {
        console.error("Failed to decrypt appointment record:", err);
        return null;
      }
    },
    []
  );

  // Fetch store details & auto-resolve session
  const fetchStoreAndSession = useCallback(
    async (targetId?: string) => {
      try {
        const url = targetId
          ? `/api/merchant/store?id=${encodeURIComponent(targetId)}&includeVault=1`
          : `/api/merchant/store?includeVault=1`;

        const res = await fetch(url);
        if (res.status === 401 && !targetId) {
          router.push("/merchant/login");
          return;
        }

        const data = await res.json();
        if (data.success && data.store) {
          const s = data.store as StoreListing;
          setStore(s);
          setStoreId(s.id);
          setSponsoredOptIn(Boolean(s.sponsoredEarlyAccess));
          sessionStorage.setItem("cxvre_last_store_id", s.id);

          if (s.amenities) {
            setSelectedAmenities(s.amenities);
          }
          if (s.announcement) {
            setAnnouncementInput(s.announcement);
          }

          const normalizedPhotos = normalizeStorePhotos(s.photos);
          setSettingsForm({
            name: s.name,
            category: s.category,
            priceLevel: s.priceLevel || "₱₱",
            description: s.description || "",
            address: s.address,
            city: s.city || "",
            province: s.province || "",
            phone: s.phone,
            email: s.email,
            businessHours: s.businessHours || "Mon - Sun: 8:00 AM - 10:00 PM",
            mapsUrl: s.mapsUrl || "",
            photos: normalizedPhotos.map((p) => p.url),
          });
          setPhotosInput(normalizedPhotos.map((p) => p.url).join("\n"));

          if (s.dashboardPreferences) {
            if (s.dashboardPreferences.audioSound) {
              setAudioTone(s.dashboardPreferences.audioSound);
            }
            if (s.dashboardPreferences.isAudioMuted !== undefined) {
              setIsAudioMuted(s.dashboardPreferences.isAudioMuted);
            }
          }

          if (data.vault) {
            setVaultRecord(data.vault);
          }

          // Fetch owner's branch directory & promotions
          try {
            const [sessionRes, promoRes] = await Promise.all([
              fetch("/api/merchant/session"),
              fetch(`/api/merchant/promo?storeId=${encodeURIComponent(s.id)}`),
            ]);
            const sessionData = await sessionRes.json();
            if (sessionData.branches) {
              setBranches(sessionData.branches);
            }
            const promoData = await promoRes.json();
            if (promoData.success && Array.isArray(promoData.promotions)) {
              setPromotions(promoData.promotions);
            }
          } catch {
            // ignore
          }
        }
      } catch (err) {
        console.error("Failed to load store and session:", err);
      }
    },
    [router]
  );

  const handleUpdateSeatingStatus = async (
    status: LiveSeatingStatus,
    customNote?: string
  ) => {
    if (!store) return;
    const prevStatus = store.liveSeatingStatus;
    const prevNote = store.customSeatingNote;
    setIsUpdatingSeating(true);

    const noteToSave = customNote !== undefined ? customNote : store.customSeatingNote;
    setStore({
      ...store,
      liveSeatingStatus: status,
      customSeatingNote: noteToSave,
    });

    try {
      const res = await fetch("/api/merchant/store", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          liveSeatingStatus: status,
          customSeatingNote: noteToSave,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setStore({
          ...store,
          liveSeatingStatus: prevStatus,
          customSeatingNote: prevNote,
        });
        alert(data.error || "Failed to update live availability status");
      }
    } catch (err) {
      console.error("Error updating seating status:", err);
      setStore({
        ...store,
        liveSeatingStatus: prevStatus,
        customSeatingNote: prevNote,
      });
    } finally {
      setIsUpdatingSeating(false);
    }
  };

  // 1. Session & Store Initialization
  useEffect(() => {
    const initialId =
      urlStoreId ||
      sessionStorage.getItem("cxvre_last_store_id") ||
      "";

    fetchStoreAndSession(initialId || undefined);
  }, [urlStoreId, fetchStoreAndSession]);

  // Check cached private key when storeId is determined
  useEffect(() => {
    if (!storeId) return;
    const cachedKey =
      sessionStorage.getItem(`cxvre_unwrapped_key_${storeId}`) ||
      sessionStorage.getItem(`cxvre_pk_${storeId}`) ||
      sessionStorage.getItem("cxvre_active_merchant_pk");
    if (cachedKey) {
      setPrivateKey(cachedKey);
    }
  }, [storeId]);

  // 2. Client-Side In-Memory Unlock & Zero-Knowledge Authentication
  const handleUnwrapKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnwrappingError("");
    setIsUnwrapping(true);

    try {
      const enteredPassphrase = passphraseInput.trim();
      if (!enteredPassphrase) {
        throw new Error("Please enter your master passphrase.");
      }

      const targetStoreId = storeId || urlStoreId || "store_cebu_abaca_01";
      const authKey = await deriveAuthKey(targetStoreId, enteredPassphrase);

      const loginRes = await fetch("/api/merchant/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: store?.email || store?.phone || targetStoreId,
          authKey,
        }),
      });

      const loginData = await loginRes.json();
      let vault = loginData?.vault || vaultRecord;

      if (!loginRes.ok || !loginData.success || !vault) {
        // Fallback: check store endpoint
        const res = await fetch(`/api/merchant/store?id=${encodeURIComponent(targetStoreId)}&includeVault=1`);
        if (res.ok) {
          const storeData = await res.json();
          if (storeData.success && storeData.vault) {
            vault = storeData.vault;
          }
        }
      }

      if (!vault) {
        throw new Error(
          loginData?.error || "Invalid master passphrase for this store."
        );
      }

      const unwrappedPkcs8 = await unwrapPrivateKeyWithPassphrase(
        {
          encryptedPrivateKeyBlob: vault.encryptedPrivateKey,
          salt: vault.keySalt,
          iv: vault.keyIv,
        },
        enteredPassphrase
      );

      sessionStorage.setItem(`cxvre_unwrapped_key_${targetStoreId}`, unwrappedPkcs8);
      sessionStorage.setItem("cxvre_active_merchant_pk", unwrappedPkcs8);
      sessionStorage.setItem("cxvre_last_store_id", targetStoreId);
      setPrivateKey(unwrappedPkcs8);
      setPassphraseInput("");
      if (!store && loginData?.store) {
        setStore(loginData.store);
      }
    } catch (err) {
      console.error(err);
      setUnwrappingError(
        err instanceof Error
          ? err.message
          : "Invalid passphrase. Could not unlock live desk."
      );
    } finally {
      setIsUnwrapping(false);
    }
  };

  // 3. Decrypt and Process Incoming Appointment
  const processIncomingAppointment = useCallback(
    async (rawRecord: EphemeralAppointmentRecord, pk: string) => {
      const item = await decryptRecord(rawRecord, pk);
      if (item) {
        startTransition(() => {
          setAppointments((prev) => {
            if (prev.some((p) => p.id === item.id)) return prev;
            return [item, ...prev];
          });
        });
        if (!isAudioMuted) {
          playNotificationChime(audioTone);
        }
      }
    },
    [decryptRecord, startTransition, isAudioMuted, audioTone]
  );

  // Advance 4-Step Reception Desk Workflow
  const handleAdvanceStep = async (appointmentId: string, nextStep: VerificationStep) => {
    try {
      const res = await fetch("/api/appointments/step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId, step: nextStep }),
      });
      const data = await res.json();
      if (data.success) {
        if (!isAudioMuted) {
          playNotificationChime(audioTone);
        }
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === appointmentId
              ? {
                  ...a,
                  verificationStep: nextStep,
                  status: nextStep === "COMPLETED" ? "COMPLETED" : a.status,
                }
              : a
          )
        );
        if (nextStep === "COMPLETED") {
          setTimeout(() => {
            setAppointments((prev) => prev.filter((a) => a.id !== appointmentId));
          }, 600);
        }
      }
    } catch (err) {
      console.error("Failed to advance step:", err);
    }
  };

  // Toggle Reservation Payment Verification (Static QR Downpayment Proof)
  const handleTogglePaymentVerified = async (appointmentId: string, nextVerified: boolean) => {
    if (!store) return;
    try {
      setVerifyingPaymentId(appointmentId);
      const res = await fetch("/api/appointments/ack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId,
          storeId: store.id,
          action: "VERIFY_PAYMENT",
          paymentVerified: nextVerified,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === appointmentId
              ? {
                  ...a,
                  paymentVerified: nextVerified,
                  paymentVerifiedAt: nextVerified ? Date.now() : undefined,
                }
              : a
          )
        );
        setReceiptModalAppt((prev) =>
          prev && prev.id === appointmentId
            ? {
                ...prev,
                paymentVerified: nextVerified,
                paymentVerifiedAt: nextVerified ? Date.now() : undefined,
              }
            : prev
        );
      }
    } catch (err) {
      console.error("Failed to toggle payment verification:", err);
    } finally {
      setVerifyingPaymentId(null);
    }
  };

  // Instant 16-Character Code Verification
  const handleInstantCodeVerification = async (rawInput: string) => {
    setInstantCodeInput(rawInput);
    const cleaned = rawInput.trim().toUpperCase();

    const match = appointments.find(
      (a) =>
        a.id.toUpperCase() === cleaned ||
        a.id.replace(/-/g, "").toUpperCase() === cleaned.replace(/-/g, "")
    );

    if (match) {
      if (match.verificationStep !== "CODE_VERIFIED" && match.verificationStep !== "SEATED") {
        await handleAdvanceStep(match.id, "CODE_VERIFIED");
        setVerifiedToast(`Verified Code: ${match.plaintext.customerName} (${match.id})`);
        setTimeout(() => setVerifiedToast(null), 3500);
        setInstantCodeInput("");
      }
    }
  };

  // 4. SSE Stream Setup for Live Arrivals
  useEffect(() => {
    if (!storeId || !privateKey) return;

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    const sseUrl = `/api/appointments/stream?storeId=${encodeURIComponent(storeId)}`;
    const es = new EventSource(sseUrl);
    eventSourceRef.current = es;

    es.onopen = () => {
      setIsConnected(true);
    };

    es.addEventListener("appointment", (e: MessageEvent) => {
      try {
        const record = JSON.parse(e.data) as EphemeralAppointmentRecord;
        processIncomingAppointment(record, privateKey);
      } catch (err) {
        console.error("Failed to parse SSE payload:", err);
      }
    });

    es.addEventListener("ack", (e: MessageEvent) => {
      try {
        const { appointmentId } = JSON.parse(e.data);
        setAppointments((prev) => prev.filter((a) => a.id !== appointmentId));
        setSelectedApptIds((prev) => prev.filter((id) => id !== appointmentId));
      } catch {}
    });

    es.onerror = () => {
      setIsConnected(false);
    };

    return () => {
      es.close();
      eventSourceRef.current = null;
    };
  }, [storeId, privateKey, processIncomingAppointment]);

  // 5. Fetch Archived Visits (30 Days)
  const fetchArchivedVisits = useCallback(async () => {
    if (!storeId) return;
    setIsLoadingArchived(true);
    try {
      const res = await fetch(`/api/merchant/store?id=${encodeURIComponent(storeId)}&includeVault=1&archived=1`);
      if (res.ok) {
        const data = await res.json();
        if (data.archivedAppointments && Array.isArray(data.archivedAppointments)) {
          const rawArchived = data.archivedAppointments as EphemeralAppointmentRecord[];
          if (privateKey) {
            const decryptedList: DecryptedAppointmentItem[] = [];
            for (const raw of rawArchived) {
              const dec = await decryptRecord(raw, privateKey);
              if (dec) decryptedList.push(dec);
            }
            setArchivedAppointments(decryptedList);
          } else {
            // When not unlocked, display metadata placeholders
            setArchivedAppointments(
              rawArchived.map((r) => ({
                id: r.id,
                storeId: r.storeId,
                plaintext: {
                  customerName: "Guest (Passphrase Required)",
                  contactNumber: "•••••••••••",
                  email: "guest@private.relay",
                  requestedDate: r.rescheduledDate || "Archived",
                  requestedTime: r.rescheduledTime || "",
                  partySize: r.partySize || 2,
                  notes: r.notes || "",
                },
                consentHash: r.consentHash,
                consentTimestamp: r.consentTimestamp,
                receivedAt: r.createdAt,
                status: r.status,
                merchantNotes: r.merchantNotes,
                completedAt: r.completedAt,
              }))
            );
          }
        }
      }
    } catch (err) {
      console.error("Failed to fetch archived visits:", err);
    } finally {
      setIsLoadingArchived(false);
    }
  }, [storeId, privateKey, decryptRecord]);

  useEffect(() => {
    if (activeTab === "archived") {
      fetchArchivedVisits();
    }
  }, [activeTab, fetchArchivedVisits]);

  useEffect(() => {
    const fetchAnnouncements = async () => {
      try {
        const res = await fetch("/api/merchant/announcements");
        if (res.ok) {
          const data = await res.json();
          setAnnouncements(data.announcements || []);
        }
      } catch {
        // ignore
      }
    };
    fetchAnnouncements();
  }, []);

  const unreadAnnouncementsCount = useMemo(() => {
    return announcements.filter((a) => !readAnnouncementIds.includes(a.id)).length;
  }, [announcements, readAnnouncementIds]);

  const handleMarkAnnouncementAsRead = (id: string) => {
    const next = Array.from(new Set([...readAnnouncementIds, id]));
    setReadAnnouncementIds(next);
    try {
      localStorage.setItem("cxvre_read_announcements", JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleMarkAllAnnouncementsAsRead = () => {
    const allIds = announcements.map((a) => a.id);
    setReadAnnouncementIds(allIds);
    try {
      localStorage.setItem("cxvre_read_announcements", JSON.stringify(allIds));
    } catch {
      // ignore
    }
  };

  // 6. Complete Single Reservation Modal Triggers
  const openCompleteModal = (appt: DecryptedAppointmentItem) => {
    setApptToComplete(appt);
    setCompleteNotes("");
    setShowCompleteModal(true);
  };

  const handleConfirmComplete = async () => {
    if (!apptToComplete) return;
    setIsCompleting(true);
    try {
      const res = await fetch("/api/appointments/ack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: apptToComplete.id,
          storeId,
          action: "COMPLETE",
          notes: completeNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setAppointments((prev) => prev.filter((a) => a.id !== apptToComplete.id));
        setSelectedApptIds((prev) => prev.filter((id) => id !== apptToComplete.id));
        setShowCompleteModal(false);
        setApptToComplete(null);
      } else {
        alert(data.error || "Failed to complete visit");
      }
    } catch (err) {
      console.error("Error completing appointment:", err);
    } finally {
      setIsCompleting(false);
    }
  };

  // 7. Reschedule Modal Triggers
  const openRescheduleModal = (appt: DecryptedAppointmentItem) => {
    setApptToReschedule(appt);
    setRescheduleDate(appt.plaintext.requestedDate);
    setRescheduleTime(appt.plaintext.requestedTime);
    setRescheduleNotes("");
    setShowRescheduleModal(true);
  };

  const handleConfirmReschedule = async () => {
    if (!apptToReschedule) return;
    if (!rescheduleDate || !rescheduleTime) {
      alert("Please specify both a new date and time.");
      return;
    }
    setIsRescheduling(true);
    try {
      const res = await fetch("/api/appointments/ack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: apptToReschedule.id,
          storeId,
          action: "RESCHEDULE",
          newDate: rescheduleDate,
          newTime: rescheduleTime,
          notes: rescheduleNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === apptToReschedule.id
              ? {
                  ...a,
                  plaintext: {
                    ...a.plaintext,
                    requestedDate: rescheduleDate,
                    requestedTime: rescheduleTime,
                  },
                  merchantNotes: rescheduleNotes.trim() || a.merchantNotes,
                }
              : a
          )
        );
        setShowRescheduleModal(false);
        setApptToReschedule(null);
      } else {
        alert(data.error || "Failed to reschedule reservation");
      }
    } catch (err) {
      console.error("Error rescheduling:", err);
    } finally {
      setIsRescheduling(false);
    }
  };

  // 8. Bulk Actions
  const toggleSelectAppt = (id: string) => {
    setSelectedApptIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllAppts = () => {
    if (selectedApptIds.length === appointments.length) {
      setSelectedApptIds([]);
    } else {
      setSelectedApptIds(appointments.map((a) => a.id));
    }
  };

  const handleBulkComplete = async () => {
    if (selectedApptIds.length === 0) return;
    if (!confirm(`Mark ${selectedApptIds.length} reservation(s) as completed and archive them?`)) {
      return;
    }

    for (const apptId of selectedApptIds) {
      try {
        await fetch("/api/appointments/ack", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appointmentId: apptId,
            storeId,
            action: "COMPLETE",
            notes: "Bulk completed via Live Desk",
          }),
        });
      } catch (err) {
        console.error("Bulk complete error for:", apptId, err);
      }
    }

    setAppointments((prev) => prev.filter((a) => !selectedApptIds.includes(a.id)));
    setSelectedApptIds([]);
  };

  const handleConfirmMerge = async () => {
    if (selectedApptIds.length < 2) return;
    setIsMerging(true);
    try {
      const selectedItems = appointments.filter((a) => selectedApptIds.includes(a.id));
      const primary = selectedItems[0];
      const others = selectedItems.slice(1);

      const totalGuests = selectedItems.reduce((acc, curr) => acc + (curr.plaintext.partySize || 1), 0);
      const combinedNotes = selectedItems
        .map((a) => a.plaintext.notes)
        .filter(Boolean)
        .join(" | ");

      // Reschedule/update primary with combined details
      await fetch("/api/appointments/ack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: primary.id,
          storeId,
          action: "RESCHEDULE",
          newDate: primary.plaintext.requestedDate,
          newTime: primary.plaintext.requestedTime,
          notes: `Merged Party (${totalGuests} guests total). Notes: ${combinedNotes || "None"}`,
        }),
      });

      // Acknowledge secondary duplicates
      for (const item of others) {
        await fetch("/api/appointments/ack", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appointmentId: item.id,
            storeId,
            action: "COMPLETE",
            notes: `Merged into primary booking ${primary.id}`,
          }),
        });
      }

      setAppointments((prev) =>
        prev
          .filter((a) => !others.some((o) => o.id === a.id))
          .map((a) =>
            a.id === primary.id
              ? {
                  ...a,
                  plaintext: {
                    ...a.plaintext,
                    partySize: totalGuests,
                    notes: `[Merged] ${combinedNotes}`,
                  },
                }
              : a
          )
      );

      setSelectedApptIds([]);
      setShowMergeModal(false);
      alert(`Successfully merged ${selectedApptIds.length} reservations!`);
    } catch (err) {
      console.error("Error merging appointments:", err);
    } finally {
      setIsMerging(false);
    }
  };

  // 9. Quick Announcement Publisher
  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingAnnouncement(true);
    try {
      const res = await fetch("/api/merchant/store", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          announcement: announcementInput.trim(),
        }),
      });
      const data = await res.json();
      if (data.success && data.store) {
        setStore(data.store);
        setShowAnnouncementModal(false);
      } else {
        alert(data.error || "Failed to update announcement");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSavingAnnouncement(false);
    }
  };

  const handleClearAnnouncement = async () => {
    setIsSavingAnnouncement(true);
    try {
      const res = await fetch("/api/merchant/store", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          announcement: "",
        }),
      });
      const data = await res.json();
      if (data.success && data.store) {
        setStore(data.store);
        setAnnouncementInput("");
        setShowAnnouncementModal(false);
      }
    } finally {
      setIsSavingAnnouncement(false);
    }
  };

  // 10. Store Settings & Profile Editor
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      const photoUrls = photosInput
        .split("\n")
        .map((p) => p.trim())
        .filter((p) => p.length > 0)
        .slice(0, 5);

      const res = await fetch("/api/merchant/store", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...settingsForm,
          photos: photoUrls,
        }),
      });
      const data = await res.json();
      if (data.success && data.store) {
        setStore(data.store);
        setShowSettingsModal(false);
        alert("Store profile successfully updated!");
      } else {
        alert(data.error || "Failed to save profile settings");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSavingSettings(false);
    }
  };

  // 11. Multi-Promotion & Restricted Coupon Code Engine
  const handlePublishPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingPromo(true);
    try {
      const payload = {
        promoId: editingPromoId || undefined,
        storeId,
        title: promoForm.title.trim(),
        description: promoForm.description.trim(),
        promoCode: promoForm.promoCode.trim().toUpperCase(),
        discountType: promoForm.discountType,
        discountPercent:
          promoForm.discountType === "PERCENTAGE"
            ? Number(promoForm.discountPercent)
            : undefined,
        discountValue:
          promoForm.discountType === "FIXED_PHP"
            ? Number(promoForm.discountValue)
            : promoForm.discountType === "PERCENTAGE"
            ? Number(promoForm.discountPercent)
            : undefined,
        complimentaryItem:
          promoForm.discountType === "COMPLIMENTARY_ITEM"
            ? promoForm.complimentaryItem.trim()
            : undefined,
        startDate: promoForm.startDateInput
          ? new Date(promoForm.startDateInput).getTime()
          : undefined,
        expiresAt: promoForm.expiresAtInput
          ? new Date(promoForm.expiresAtInput).getTime()
          : undefined,
        minPartySize: promoForm.minPartySize > 0 ? Number(promoForm.minPartySize) : undefined,
        maxRedemptions:
          promoForm.maxRedemptions > 0 ? Number(promoForm.maxRedemptions) : undefined,
        validDays: promoForm.validDays,
      };

      const res = await fetch("/api/merchant/promo", {
        method: editingPromoId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        if (Array.isArray(data.promotions)) {
          setPromotions(data.promotions);
        }
        setEditingPromoId(null);
        setPromoForm({
          title: "",
          description: "",
          promoCode: "",
          discountType: "PERCENTAGE",
          discountPercent: 15,
          discountValue: 100,
          complimentaryItem: "Artisan Pastry or Iced Latte",
          startDateInput: "",
          expiresAtInput: "",
          minPartySize: 2,
          maxRedemptions: 100,
          validDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
        });
        setShowPromoModal(false);
        fetchStoreAndSession(storeId);
      } else {
        alert(data.error || "Failed to publish promo");
      }
    } finally {
      setIsSubmittingPromo(false);
    }
  };

  const handleTogglePromoStatus = async (promoId: string, nextActive: boolean) => {
    try {
      const res = await fetch("/api/merchant/promo", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promoId, isActive: nextActive }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.promotions)) {
        setPromotions(data.promotions);
        fetchStoreAndSession(storeId);
      }
    } catch (err) {
      console.error("Failed to toggle promotion:", err);
    }
  };

  const handleDeletePromo = async (promoId: string) => {
    try {
      const res = await fetch(`/api/merchant/promo?id=${encodeURIComponent(promoId)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.promotions)) {
        setPromotions(data.promotions);
        fetchStoreAndSession(storeId);
      }
    } catch (err) {
      console.error("Failed to delete promotion:", err);
    }
  };

  const handleEditPromo = (promo: StorePromotion) => {
    setEditingPromoId(promo.id);
    setPromoForm({
      title: promo.title,
      description: promo.description || "",
      promoCode: promo.promoCode || "",
      discountType: promo.discountType || "PERCENTAGE",
      discountPercent: promo.discountPercent || 15,
      discountValue: promo.discountValue || promo.discountPercent || 100,
      complimentaryItem: promo.complimentaryItem || "Artisan Pastry",
      startDateInput: promo.startDate
        ? new Date(promo.startDate).toISOString().slice(0, 10)
        : "",
      expiresAtInput: promo.expiresAt
        ? new Date(promo.expiresAt).toISOString().slice(0, 10)
        : "",
      minPartySize: promo.minPartySize || 1,
      maxRedemptions: promo.maxRedemptions || 100,
      validDays:
        promo.validDays && promo.validDays.length > 0
          ? promo.validDays
          : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    });
  };

  // 12. Verify Official Website
  const handleVerifyDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsVerifyingDomain(true);
    setDomainStatus("Verifying domain...");
    try {
      const res = await fetch("/api/merchant/verify-domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain: domainInput.trim(),
          method: domainMethod,
        }),
      });
      const data = await res.json();
      if (data.success && data.verified) {
        setDomainStatus("Domain successfully verified!");
        setTimeout(() => {
          setShowDomainModal(false);
          fetchStoreAndSession(storeId);
        }, 1200);
      } else {
        setDomainStatus(`Verification failed: ${data.error || "Check DNS records"}`);
      }
    } catch (err) {
      setDomainStatus("Network or verification error");
    } finally {
      setIsVerifyingDomain(false);
    }
  };

  // 13. Update Amenities
  const handleToggleAmenity = (tag: string) => {
    if (selectedAmenities.includes(tag)) {
      setSelectedAmenities(selectedAmenities.filter((t) => t !== tag));
    } else {
      setSelectedAmenities([...selectedAmenities, tag]);
    }
  };

  const handleSaveAmenities = async () => {
    try {
      const res = await fetch("/api/merchant/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amenities: selectedAmenities }),
      });
      const data = await res.json();
      if (data.success) {
        setShowAmenitiesModal(false);
        fetchStoreAndSession(storeId);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // 14. Sign Out
  const handleSignOut = async () => {
    try {
      await fetch("/api/merchant/logout", { method: "POST" });
    } finally {
      sessionStorage.removeItem(`cxvre_unwrapped_key_${storeId}`);
      sessionStorage.removeItem(`cxvre_pk_${storeId}`);
      sessionStorage.removeItem("cxvre_last_store_id");
      router.push("/merchant/login");
    }
  };

  // Reservation Pulse Distribution Computation
  const pulseStats = useMemo(() => {
    const all = [...appointments, ...archivedAppointments];
    const buckets = {
      morning: 0,   // 08:00 - 11:59
      lunch: 0,     // 12:00 - 14:59
      afternoon: 0, // 15:00 - 17:59
      dinner: 0,    // 18:00 - 21:59
      late: 0,      // 22:00+
    };
    let totalHeadcount = 0;

    all.forEach((appt) => {
      totalHeadcount += appt.plaintext.partySize || 2;
      const tStr = appt.plaintext.requestedTime || "";
      const match = tStr.match(/(\d+):(\d+)\s*(AM|PM)?/i);
      if (match) {
        let hour = parseInt(match[1], 10);
        const meridiem = match[3]?.toUpperCase();
        if (meridiem === "PM" && hour < 12) hour += 12;
        if (meridiem === "AM" && hour === 12) hour = 0;

        if (hour >= 6 && hour < 12) buckets.morning++;
        else if (hour >= 12 && hour < 15) buckets.lunch++;
        else if (hour >= 15 && hour < 18) buckets.afternoon++;
        else if (hour >= 18 && hour < 22) buckets.dinner++;
        else buckets.late++;
      } else {
        buckets.dinner++;
      }
    });

    const maxBucket = Math.max(1, ...Object.values(buckets));

    return {
      buckets,
      maxBucket,
      totalHeadcount,
      totalCount: all.length,
    };
  }, [appointments, archivedAppointments]);

  // Reception Omni-Search for Live Arrivals
  const filteredLiveAppointments = useMemo(() => {
    if (!receptionSearch.trim()) return appointments;
    const q = receptionSearch.toLowerCase().replace(/[\s\-+()]/g, "");
    return appointments.filter((a) => {
      const nameMatch = a.plaintext.customerName.toLowerCase().includes(receptionSearch.toLowerCase().trim());
      const phoneClean = (a.plaintext.contactNumber || "").replace(/[\s\-+()]/g, "");
      const phoneMatch = phoneClean.includes(q);
      const emailMatch = a.plaintext.email?.toLowerCase().includes(receptionSearch.toLowerCase().trim());
      const codeMatch = a.id.toLowerCase().replace(/[\s\-_]/g, "").includes(q);
      return nameMatch || phoneMatch || emailMatch || codeMatch;
    });
  }, [appointments, receptionSearch]);

  // Filtered archived records (Omni-Search by Name, Phone, Email, Code)
  const filteredArchived = useMemo(() => {
    if (!archivedSearch.trim()) return archivedAppointments;
    const q = archivedSearch.toLowerCase().replace(/[\s\-+()]/g, "");
    return archivedAppointments.filter((a) => {
      const nameMatch = a.plaintext.customerName.toLowerCase().includes(archivedSearch.toLowerCase().trim());
      const phoneClean = (a.plaintext.contactNumber || "").replace(/[\s\-+()]/g, "");
      const phoneMatch = phoneClean.includes(q);
      const emailMatch = a.plaintext.email?.toLowerCase().includes(archivedSearch.toLowerCase().trim());
      const codeMatch = a.id.toLowerCase().replace(/[\s\-_]/g, "").includes(q);
      return nameMatch || phoneMatch || emailMatch || codeMatch;
    });
  }, [archivedAppointments, archivedSearch]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      {store && (
        <MerchantHeader
          currentStore={store}
          branches={branches}
          isLiveRelayActive={isConnected}
          soundEnabled={!isAudioMuted}
          onToggleSound={() => {
            const nextMuted = !isAudioMuted;
            setIsAudioMuted(nextMuted);
            if (!nextMuted) playNotificationChime(audioTone);
          }}
          onStoreSwitched={(newStore) => {
            setStore(newStore);
            setStoreId(newStore.id);
            sessionStorage.setItem("cxvre_last_store_id", newStore.id);
            setAppointments([]);
            setArchivedAppointments([]);
            fetchStoreAndSession(newStore.id);
            router.replace("/merchant/dashboard");
          }}
        />
      )}

      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6 flex-1">
        {/* Deactivation Remediation Alert Banner (if deactivated) */}
        {store?.verificationStatus === "DEACTIVATED" && (
          <div className="p-5 rounded-3xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-900/60 flex items-start gap-3.5 text-rose-900 dark:text-rose-200 shadow-sm animate-in fade-in">
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <h3 className="text-sm font-bold tracking-tight">Establishment Listing Deactivated</h3>
              <p className="text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
                <strong>Reason for deactivation:</strong> {store.deactivationReason || "Your establishment listing has been paused for moderation review under statutory compliance rules."}
              </p>
              <p className="text-[11px] text-rose-600 dark:text-rose-400 pt-1">
                Please email desk support at <a href="mailto:hi@cxvre.com" className="underline font-semibold">hi@cxvre.com</a> with your store ID <code className="font-mono bg-rose-200/50 dark:bg-rose-900/50 px-1 py-0.5 rounded">{store.id}</code> to request remediation.
              </p>
            </div>
          </div>
        )}

        {/* Enterprise Hero Card: Left (Logo, Name, Verified Badge, Address + Open in Maps ↗), Right (Compact Live Table & Seating Availability Selector) */}
        <div className="bento-card-static p-6 sm:p-7 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-sm">
          {/* Left Identity */}
          <div className="flex items-center gap-4 min-w-0">
            {store?.logoUrl ? (
              <div className="w-16 h-16 rounded-2xl overflow-hidden border border-stone-200 dark:border-white/10 shrink-0 bg-white dark:bg-stone-900 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={store.logoUrl}
                  alt={store.name}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-stone-100 dark:bg-white/5 border border-stone-200 dark:border-white/10 flex items-center justify-center text-stone-700 dark:text-stone-300 shrink-0">
                <Store className="w-8 h-8 text-[#C26D53]" />
              </div>
            )}

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-display font-bold text-stone-900 dark:text-white truncate">
                  {store ? store.name : t("merchantDeskTitle")}
                </h1>
                {store?.verificationStatus === "VERIFIED" ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{t("verifiedPlace")}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>{t("provisionalPlace")}</span>
                  </span>
                )}
              </div>

              {store && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#5B8266] shrink-0" />
                    <span>
                      {store.address ? `${store.address}, ` : ""}
                      {store.city} {store.province ? `(${store.province})` : ""}
                    </span>
                  </span>
                  <a
                    href={store.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${store.name} ${store.address || ""} ${store.city || ""}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#C26D53] hover:underline"
                    title="Open location in Google Maps"
                  >
                    <span>Open in Maps ↗</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowBookingQrModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 dark:bg-white/[0.06] hover:bg-stone-200 dark:hover:bg-white/10 text-stone-800 dark:text-stone-200 font-semibold transition cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5 text-[#C26D53]" />
                    <span>{t("bookingQrButton")}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Compact Live Table & Seating Availability Selector + Custom Note */}
          <div className="w-full lg:w-auto lg:min-w-[400px] p-3.5 rounded-2xl bg-stone-50/90 dark:bg-white/[0.03] border border-stone-200/80 dark:border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#C26D53]" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                  {getIndustryPreset(store?.category).sectionTitle}
                </span>
              </div>
              {isUpdatingSeating && <RefreshCw className="w-3 h-3 animate-spin text-stone-400" />}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(() => {
                const preset = getIndustryPreset(store?.category);
                return [
                  {
                    status: "AVAILABLE",
                    label: store?.reservationUnitLabel || preset.availableLabel,
                    dot: "bg-emerald-500",
                    text: "text-emerald-700 dark:text-emerald-300",
                    bg: "bg-emerald-500/15 border-emerald-500/40",
                  },
                  {
                    status: "LIMITED",
                    label: preset.limitedLabel,
                    dot: "bg-amber-500",
                    text: "text-amber-700 dark:text-amber-300",
                    bg: "bg-amber-500/15 border-amber-500/40",
                  },
                  {
                    status: "BUSY",
                    label: preset.busyLabel,
                    dot: "bg-orange-500",
                    text: "text-orange-700 dark:text-orange-300",
                    bg: "bg-orange-500/15 border-orange-500/40",
                  },
                  {
                    status: "FULL",
                    label: preset.fullLabel,
                    dot: "bg-red-500",
                    text: "text-red-700 dark:text-red-300",
                    bg: "bg-red-500/15 border-red-500/40",
                  },
                ];
              })().map((item) => {
                const isActive = normalizeSeatingStatus(store?.liveSeatingStatus) === item.status;
                return (
                  <button
                    key={item.status}
                    type="button"
                    disabled={isUpdatingSeating}
                    onClick={() => handleUpdateSeatingStatus(item.status as LiveSeatingStatus)}
                    className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-semibold transition border cursor-pointer ${
                      isActive
                        ? `${item.bg} ${item.text} ring-1 ring-current shadow-2xs`
                        : "bg-white dark:bg-[#171615] border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-white/5"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${item.dot} ${
                        isActive && item.status === "AVAILABLE" ? "animate-pulse" : ""
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Custom Seating Note Quick Input */}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={store?.customSeatingNote || ""}
                onChange={(e) => {
                  if (store) {
                    setStore({ ...store, customSeatingNote: e.target.value });
                  }
                }}
                onBlur={(e) => {
                  if (store) {
                    handleUpdateSeatingStatus(
                      store.liveSeatingStatus || "AVAILABLE",
                      e.target.value.trim()
                    );
                  }
                }}
                placeholder="Optional live seating note (e.g. Outdoor al-fresco open, 10m wait indoors)..."
                className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-[#171615] border border-stone-200 dark:border-white/10 text-[11px] text-stone-700 dark:text-stone-300 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-[#C26D53]"
              />
            </div>
          </div>
        </div>

        {/* Live Announcement Strip (if active) */}
        {store?.announcement && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-3 text-amber-900 dark:text-amber-200">
              <Megaphone className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <div>
                <span className="font-bold mr-2 uppercase tracking-wider text-[10px] px-2 py-0.5 rounded bg-amber-500/20">
                  Live Broadcast
                </span>
                <span>{store.announcement}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAnnouncementModal(true)}
              className="text-amber-800 dark:text-amber-300 font-semibold hover:underline flex-shrink-0"
            >
              Edit Broadcast
            </button>
          </div>
        )}

        {/* Zero-Knowledge In-Memory Key Unlock Prompt (if not unlocked in this session) */}
        {!privateKey && (
          <div className="bento-card-static p-8 sm:p-10 max-w-lg mx-auto space-y-6 text-center shadow-lg">
            <div className="w-12 h-12 mx-auto rounded-full bg-stone-100 dark:bg-white/[0.04] flex items-center justify-center text-stone-700 dark:text-stone-300">
              <KeyRound className="w-6 h-6 text-[#C26D53]" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                {store?.name || "Partner Establishment"}
              </p>
              <h2 className="text-xl font-display font-bold text-stone-900 dark:text-white pt-1">
                {t("unlockDesk")}
              </h2>
              <p className="text-xs text-stone-500 max-w-sm mx-auto">
                {t("vaultLockedMessage")}
              </p>
            </div>

            {unwrappingError && (
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-800 dark:text-amber-300">
                {unwrappingError}
              </div>
            )}

            <form onSubmit={handleUnwrapKey} className="space-y-4">
              <div className="space-y-1.5 text-left">
                <input
                  type="password"
                  required
                  placeholder={t("passphrasePlaceholder")}
                  value={passphraseInput}
                  onChange={(e) => setPassphraseInput(e.target.value)}
                  className="w-full pill-input px-4 py-3 text-xs text-stone-800 dark:text-stone-200"
                />
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setPassphraseInput("correct-horse-battery-staple-2026!")}
                    className="text-[11px] text-[#C26D53] hover:underline font-medium"
                  >
                    Tap to fill demo passphrase
                  </button>
                  <Link
                    href="/merchant/login"
                    className="text-[11px] text-stone-500 hover:text-stone-900 dark:hover:text-white hover:underline"
                  >
                    Switch store
                  </Link>
                </div>
              </div>

              <button
                type="submit"
                disabled={isUnwrapping}
                className="w-full py-3.5 rounded-full btn-alabaster text-xs font-semibold disabled:opacity-50"
              >
                {isUnwrapping ? "Unlocking in memory..." : t("unlockDesk")}
              </button>
            </form>
          </div>
        )}

        {/* Live Reception Workstation (Active when unlocked) */}
        {privateKey && (
          <div className="space-y-6">
            {/* Instant 16-Character Code Verification Bar */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#151413] border border-stone-200 dark:border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-[#C26D53]" />
                <span className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                  {t("guestReservationCheckIn")}:
                </span>
              </div>
              <div className="flex-1 sm:max-w-md">
                <input
                  type="text"
                  placeholder="Type or paste customer's code (CXV-XXXX-XXXX-XXXX)..."
                  value={instantCodeInput}
                  onChange={(e) => handleInstantCodeVerification(e.target.value)}
                  className="w-full px-4 py-2 font-mono text-xs uppercase pill-input border border-stone-300 dark:border-white/10 tracking-wider"
                />
              </div>
            </div>

            {verifiedToast && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 shadow-xs">
                <CheckCircle2 className="w-4 h-4 text-[#5B8266]" />
                <span>{verifiedToast} — Advanced to Code Verified!</span>
              </div>
            )}

            {/* View Mode Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 dark:border-white/[0.06] pb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("live")}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition flex items-center gap-2 ${
                    activeTab === "live"
                      ? "bg-stone-900 text-white dark:bg-white dark:text-black shadow-sm"
                      : "text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-white/5"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Live Arrivals</span>
                  <span
                    className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      activeTab === "live"
                        ? "bg-white/20 text-white dark:bg-black/20 dark:text-black"
                        : "bg-stone-200 dark:bg-white/10"
                    }`}
                  >
                    {appointments.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("archived")}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition flex items-center gap-2 ${
                    activeTab === "archived"
                      ? "bg-stone-900 text-white dark:bg-white dark:text-black shadow-sm"
                      : "text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-white/5"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Completed Visits (30 Days)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("pulse")}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition flex items-center gap-2 ${
                    activeTab === "pulse"
                      ? "bg-stone-900 text-white dark:bg-white dark:text-black shadow-sm"
                      : "text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-white/5"
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Reservation Pulse</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("broadcast")}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition flex items-center gap-2 ${
                    activeTab === "broadcast"
                      ? "bg-stone-900 text-white dark:bg-white dark:text-black shadow-sm"
                      : "text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-white/5"
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5 text-amber-500" />
                  <span>Broadcasts & Promotions</span>
                  {(store?.announcement || promotions.some((p) => p.isActive)) && (
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("inbox")}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition flex items-center gap-2 ${
                    activeTab === "inbox"
                      ? "bg-stone-900 text-white dark:bg-white dark:text-black shadow-sm"
                      : "text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-white/5"
                  }`}
                >
                  <Bell className="w-3.5 h-3.5 text-[#C26D53]" />
                  <span>System Inbox</span>
                  {unreadAnnouncementsCount > 0 && (
                    <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-[#C26D53] text-white">
                      {unreadAnnouncementsCount}
                    </span>
                  )}
                </button>
              </div>

              {/* Multi-Select Select All Button (In Live Tab) */}
              {activeTab === "live" && appointments.length > 0 && (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={selectAllAppts}
                    className="text-xs text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white flex items-center gap-1.5"
                  >
                    {selectedApptIds.length === appointments.length ? (
                      <CheckSquare className="w-4 h-4 text-[#5B8266]" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                    <span>{selectedApptIds.length === appointments.length ? "Deselect All" : "Select All"}</span>
                  </button>
                </div>
              )}
            </div>

            {/* TAB 1: LIVE ARRIVALS FEED */}
            {activeTab === "live" && (
              <div className="space-y-4">
                {/* Reception Omni-Search Bar */}
                {appointments.length > 0 && (
                  <div className="relative flex items-center w-full">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Omni-search arrivals by Customer Name, Phone (+639...), Email, or Confirmation Code..."
                      value={receptionSearch}
                      onChange={(e) => setReceptionSearch(e.target.value)}
                      className="w-full pl-9 pr-8 py-2.5 rounded-2xl text-xs bg-white dark:bg-[#151413] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#C26D53]/40 shadow-xs"
                    />
                    {receptionSearch && (
                      <button
                        type="button"
                        onClick={() => setReceptionSearch("")}
                        className="p-1 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {appointments.length === 0 ? (
                  <div className="py-20 text-center bento-card p-8 rounded-3xl space-y-2">
                    <Clock className="w-8 h-8 mx-auto text-stone-400" />
                    <p className="text-sm font-medium text-stone-700 dark:text-stone-300">
                      {t("waitingForBookings")}
                    </p>
                    <p className="text-xs text-stone-500">
                      New reservations submitted by guests will ring and appear here in real time.
                    </p>
                  </div>
                ) : filteredLiveAppointments.length === 0 ? (
                  <div className="py-16 text-center bento-card p-8 rounded-3xl space-y-2">
                    <Search className="w-7 h-7 mx-auto text-stone-400" />
                    <p className="text-sm font-semibold text-stone-800 dark:text-stone-200">
                      No matching arrivals found
                    </p>
                    <p className="text-xs text-stone-500">
                      No reservations match &ldquo;{receptionSearch}&rdquo;. Try another name, phone number, or confirmation code.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredLiveAppointments.map((appt) => {
                      const isSelected = selectedApptIds.includes(appt.id);
                      return (
                        <div
                          key={appt.id}
                          className={`bento-card p-6 rounded-3xl space-y-4 shadow-sm transition border ${
                            isSelected
                              ? "border-[#5B8266] ring-1 ring-[#5B8266] bg-emerald-50/20 dark:bg-emerald-950/10"
                              : "border-stone-200 dark:border-white/10"
                          }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-start gap-3">
                              <button
                                type="button"
                                onClick={() => toggleSelectAppt(appt.id)}
                                className="mt-1 text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-[#5B8266]" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </button>
                              <div>
                                <h3 className="text-base font-display font-bold text-stone-900 dark:text-white">
                                  {appt.plaintext.customerName}
                                </h3>
                                <p className="text-xs text-stone-500 font-mono">
                                  {appt.plaintext.contactNumber}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
                              Active
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-xs py-2 border-y border-stone-200 dark:border-white/[0.06]">
                            <div>
                              <span className="text-[10px] text-stone-400 block">Party</span>
                              <span className="font-semibold">{appt.plaintext.partySize} Guests</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-stone-400 block">Date</span>
                              <span className="font-semibold">{appt.plaintext.requestedDate}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-stone-400 block">Time</span>
                              <span className="font-semibold">{appt.plaintext.requestedTime}</span>
                            </div>
                          </div>

                          {appt.plaintext.notes && (
                            <div className="text-xs p-2.5 rounded-xl bg-stone-100 dark:bg-white/[0.03] text-stone-700 dark:text-stone-300">
                              <span className="text-[10px] text-stone-400 block mb-0.5">Guest Request:</span>
                              {appt.plaintext.notes}
                            </div>
                          )}

                          {appt.merchantNotes && (
                            <div className="text-xs p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200">
                              <span className="text-[10px] text-amber-700 dark:text-amber-400 block mb-0.5">
                                Merchant Log:
                              </span>
                              {appt.merchantNotes}
                            </div>
                          )}

                          {(appt.paymentReceiptData || appt.paymentVerified) && (
                            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-stone-100/80 dark:bg-white/[0.03] border border-stone-200 dark:border-white/[0.08]">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                                    appt.paymentVerified
                                      ? "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/40"
                                      : "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/40"
                                  }`}
                                >
                                  {appt.paymentVerified ? "Payment Verified" : "Payment Receipt Attached"}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {appt.paymentReceiptData && (
                                  <button
                                    type="button"
                                    onClick={() => setReceiptModalAppt(appt)}
                                    className="px-2.5 py-1 rounded-full bg-white dark:bg-[#191816] border border-stone-200 dark:border-white/15 text-[11px] font-semibold text-stone-800 dark:text-stone-200 hover:border-[#C26D53] cursor-pointer transition inline-flex items-center gap-1"
                                  >
                                    <ImageIcon className="w-3 h-3 text-[#C26D53]" />
                                    <span>View Receipt</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={verifyingPaymentId === appt.id}
                                  onClick={() =>
                                    handleTogglePaymentVerified(appt.id, !appt.paymentVerified)
                                  }
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition disabled:opacity-50 ${
                                    appt.paymentVerified
                                      ? "bg-stone-200 text-stone-700 border-stone-300 dark:bg-white/10 dark:text-stone-300 dark:border-white/10"
                                      : "bg-[#5B8266] text-white border-[#5B8266] hover:opacity-90"
                                  }`}
                                >
                                  {appt.paymentVerified ? "Verified ✓" : "Mark Paid"}
                                </button>
                              </div>
                            </div>
                          )}

                          {/* 4-Step Reception Desk Workflow */}
                          <div className="pt-2 border-t border-stone-200 dark:border-white/[0.06] space-y-2">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500">
                              <span>Desk Step Workflow</span>
                              <span className="font-mono text-[10px] text-[#C26D53]">{appt.id}</span>
                            </div>
                            <div className="grid grid-cols-4 gap-1 text-[10px] font-semibold text-center">
                              {(
                                [
                                  { id: "ARRIVED", label: "1. Arrived" },
                                  { id: "CODE_VERIFIED", label: "2. Verified" },
                                  { id: "SEATED", label: "3. Seated" },
                                  { id: "COMPLETED", label: "4. Done" },
                                ] as const
                              ).map((s) => {
                                const currentStep = appt.verificationStep || "ARRIVED";
                                const stepOrder = ["ARRIVED", "CODE_VERIFIED", "SEATED", "COMPLETED"];
                                const currentIndex = stepOrder.indexOf(currentStep);
                                const thisIndex = stepOrder.indexOf(s.id);
                                const isPast = thisIndex <= currentIndex;
                                const isCurrent = s.id === currentStep;

                                return (
                                  <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => handleAdvanceStep(appt.id, s.id)}
                                    className={`py-1.5 px-1 rounded-lg transition-all ${
                                      isCurrent
                                        ? "bg-[#C26D53] text-white shadow-xs font-bold"
                                        : isPast
                                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                                        : "bg-stone-100 text-stone-400 dark:bg-white/[0.03] hover:text-stone-700 dark:hover:text-stone-200"
                                    }`}
                                  >
                                    {s.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-2">
                            <a
                              href={`tel:${appt.plaintext.contactNumber}`}
                              className="flex-1 min-w-[70px] py-2 rounded-full border border-stone-200 dark:border-white/10 hover:border-stone-400 text-xs font-semibold text-center flex items-center justify-center gap-1 text-stone-700 dark:text-stone-300"
                            >
                              <Phone className="w-3.5 h-3.5 text-[#5B8266]" />
                              <span>{t("callCustomer")}</span>
                            </a>

                            <a
                              href={`sms:${appt.plaintext.contactNumber}`}
                              className="flex-1 min-w-[70px] py-2 rounded-full border border-stone-200 dark:border-white/10 hover:border-stone-400 text-xs font-semibold text-center flex items-center justify-center gap-1 text-stone-700 dark:text-stone-300"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-[#C26D53]" />
                              <span>{t("smsCustomer")}</span>
                            </a>

                            <button
                              type="button"
                              onClick={() => openRescheduleModal(appt)}
                              className="py-2 px-3 rounded-full border border-stone-200 dark:border-white/10 hover:border-stone-400 text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1"
                              title="Reschedule Date & Time"
                            >
                              <Calendar className="w-3.5 h-3.5 text-stone-500" />
                              <span>Reschedule</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setActiveChatApptId((prev) => (prev === appt.id ? null : appt.id))
                              }
                              className="py-2 px-3 rounded-full border border-[#5B8266]/30 bg-[#5B8266]/10 hover:bg-[#5B8266]/20 text-xs font-semibold text-[#5B8266] dark:text-[#6B9377] flex items-center gap-1 cursor-pointer"
                              title="Open End-to-End Encrypted Guest Chat"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>{activeChatApptId === appt.id ? "Hide Chat" : "E2EE Chat"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openCompleteModal(appt)}
                              className="py-2 px-3.5 rounded-full btn-alabaster text-xs font-semibold"
                              title={t("clearCompletedVisit")}
                            >
                              <span>Complete</span>
                            </button>
                          </div>

                          {activeChatApptId === appt.id && store && (
                            <div className="pt-2">
                              <SectionErrorBoundary fallbackCode="CXV-E2E-601" sectionTitle="Encrypted Guest Chat">
                                <EncryptedReservationChat
                                  reservationCode={appt.id}
                                  storeId={store.id}
                                  storeName={store.name}
                                  senderRole="MERCHANT"
                                  onClose={() => setActiveChatApptId(null)}
                                />
                              </SectionErrorBoundary>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: COMPLETED VISITS ARCHIVE (30 DAYS) */}
            {activeTab === "archived" && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      placeholder="Search archive by guest name, phone, or ref code..."
                      value={archivedSearch}
                      onChange={(e) => setArchivedSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 rounded-full border border-stone-200 dark:border-white/10 bg-white dark:bg-[#1A1918] text-xs"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={fetchArchivedVisits}
                    disabled={isLoadingArchived}
                    className="px-4 py-2 rounded-full border border-stone-200 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingArchived ? "animate-spin" : ""}`} />
                    <span>Refresh Archive</span>
                  </button>
                </div>

                {filteredArchived.length === 0 ? (
                  <div className="py-20 text-center bento-card p-8 rounded-3xl space-y-2">
                    <Layers className="w-8 h-8 mx-auto text-stone-400" />
                    <p className="text-sm font-medium text-stone-700 dark:text-stone-300">
                      No archived visits found.
                    </p>
                    <p className="text-xs text-stone-500">
                      Visits marked completed or cancelled within the last 30 days are retained here for front-of-house records.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredArchived.map((appt) => (
                      <div
                        key={appt.id}
                        className="bento-card p-5 rounded-3xl space-y-3 shadow-sm border border-stone-200 dark:border-white/10 opacity-90"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <h3 className="text-sm font-display font-bold text-stone-900 dark:text-white">
                              {appt.plaintext.customerName}
                            </h3>
                            <p className="text-[11px] text-stone-500 font-mono">
                              {appt.plaintext.contactNumber} • Ref: {appt.id}
                            </p>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              appt.status === "COMPLETED"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : appt.status === "CANCELLED"
                                ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                : "bg-stone-100 text-stone-700 dark:bg-white/10 dark:text-stone-300"
                            }`}
                          >
                            {appt.status || "COMPLETED"}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-[11px] py-1.5 border-y border-stone-200 dark:border-white/[0.06]">
                          <div>
                            <span className="text-[10px] text-stone-400 block">Party</span>
                            <span className="font-semibold">{appt.plaintext.partySize} Guests</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-stone-400 block">Scheduled</span>
                            <span className="font-semibold">{appt.plaintext.requestedDate}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-stone-400 block">Time</span>
                            <span className="font-semibold">{appt.plaintext.requestedTime}</span>
                          </div>
                        </div>

                        {appt.merchantNotes && (
                          <div className="text-[11px] p-2 rounded-xl bg-stone-100 dark:bg-white/[0.03] text-stone-700 dark:text-stone-300">
                            <span className="text-[10px] text-stone-400 block">Desk Log:</span>
                            {appt.merchantNotes}
                          </div>
                        )}

                        <div className="text-[10px] text-stone-400 flex items-center justify-between">
                          <span>
                            Archived:{" "}
                            {appt.completedAt
                              ? new Date(appt.completedAt).toLocaleDateString()
                              : new Date(appt.receivedAt).toLocaleDateString()}
                          </span>
                          <span className="font-mono text-emerald-600 dark:text-emerald-400">
                            Private Direct Reservation (RA 10173)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: RESERVATION PULSE & ANALYTICS */}
            {activeTab === "pulse" && (
              <SectionErrorBoundary fallbackCode="CXV-UI-406" sectionTitle="Reservation Pulse Analytics">
                <MerchantAnalyticsGraph
                  realAppointments={appointments.map((a) => ({
                    id: a.id,
                    status: a.status || "CONFIRMED",
                    verificationStep: a.verificationStep,
                    partySize: a.plaintext.partySize,
                    createdAt: a.receivedAt,
                  }))}
                  storeName={store?.name}
                />
              </SectionErrorBoundary>
            )}

            {/* TAB 4: BROADCAST STUDIO & LIVE PREVIEW */}
            {activeTab === "broadcast" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in fade-in duration-200">
                {/* Form Editor Column */}
                <div className="lg:col-span-7 space-y-6">
                  {/* 1. Live Announcements */}
                  <div className="bento-card-static p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-amber-500" />
                      <h3 className="font-display font-semibold text-sm text-stone-900 dark:text-white">
                        Live Listing Announcement
                      </h3>
                    </div>
                    <p className="text-xs text-stone-500 leading-relaxed">
                      Broadcast real-time daily specials, guest acoustic nights, weather updates, or temporary seating notes directly to visitors viewing your store.
                    </p>
                    <div className="space-y-3">
                      <textarea
                        rows={3}
                        value={announcementInput}
                        onChange={(e) => setAnnouncementInput(e.target.value)}
                        placeholder="e.g. Fresh batch of sourdough available until 3 PM! Live acoustic jazz starting at 7 PM tonight."
                        className="w-full px-4 py-3 rounded-2xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-xs text-stone-900 dark:text-white focus:outline-none"
                      />
                      <div className="flex items-center gap-2 justify-end">
                        {store?.announcement && (
                          <button
                            type="button"
                            onClick={handleClearAnnouncement}
                            disabled={isSavingAnnouncement}
                            className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                          >
                            Clear Announcement
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSaveAnnouncement}
                          disabled={isSavingAnnouncement}
                          className="px-4 py-1.5 rounded-full btn-alabaster text-xs font-semibold shadow-xs"
                        >
                          {isSavingAnnouncement ? "Publishing..." : "Publish Broadcast"}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 2. Multi-Promotion & Restricted Coupon Code Engine */}
                  <div className="bento-card-static p-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Tag className="w-4 h-4 text-[#C26D53]" />
                        <h3 className="font-display font-semibold text-sm text-stone-900 dark:text-white">
                          {editingPromoId
                            ? "Edit Promotion & Coupon Restrictions"
                            : "Create Multi-Promo & Restricted Coupon Code"}
                        </h3>
                      </div>
                      {editingPromoId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPromoId(null);
                            setPromoForm({
                              title: "",
                              description: "",
                              promoCode: "",
                              discountType: "PERCENTAGE",
                              discountPercent: 15,
                              discountValue: 100,
                              complimentaryItem: "Artisan Pastry or Iced Latte",
                              startDateInput: "",
                              expiresAtInput: "",
                              minPartySize: 2,
                              maxRedemptions: 100,
                              validDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
                            });
                          }}
                          className="text-xs text-stone-500 hover:text-stone-900 dark:hover:text-white underline cursor-pointer"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>

                    <form onSubmit={handlePublishPromo} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                            Promo Headline *
                          </label>
                          <input
                            type="text"
                            required
                            value={promoForm.title}
                            onChange={(e) => setPromoForm({ ...promoForm, title: e.target.value })}
                            placeholder="e.g. 15% Off Barkada Brunch"
                            className="w-full px-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                            Unique Promo Code *
                          </label>
                          <input
                            type="text"
                            required
                            value={promoForm.promoCode}
                            onChange={(e) =>
                              setPromoForm({ ...promoForm, promoCode: e.target.value.toUpperCase() })
                            }
                            placeholder="e.g. WEEKEND15, BARKADA4"
                            className="w-full px-3 py-2 text-xs font-mono uppercase rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Discount Type & Value */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                            Discount Type
                          </label>
                          <select
                            value={promoForm.discountType}
                            onChange={(e) =>
                              setPromoForm({
                                ...promoForm,
                                discountType: e.target.value as PromoDiscountType,
                              })
                            }
                            className="w-full px-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white focus:outline-none"
                          >
                            <option value="PERCENTAGE">Percentage (%) Off</option>
                            <option value="FIXED_PHP">Fixed PHP Amount (₱) Off</option>
                            <option value="COMPLIMENTARY_ITEM">Complimentary Item</option>
                          </select>
                        </div>

                        <div>
                          {promoForm.discountType === "PERCENTAGE" && (
                            <>
                              <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                                Discount Percentage (%)
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={95}
                                value={promoForm.discountPercent}
                                onChange={(e) =>
                                  setPromoForm({
                                    ...promoForm,
                                    discountPercent: Number(e.target.value),
                                  })
                                }
                                className="w-full px-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white focus:outline-none"
                              />
                            </>
                          )}
                          {promoForm.discountType === "FIXED_PHP" && (
                            <>
                              <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                                Fixed Discount Amount (₱)
                              </label>
                              <input
                                type="number"
                                min={10}
                                max={50000}
                                value={promoForm.discountValue}
                                onChange={(e) =>
                                  setPromoForm({
                                    ...promoForm,
                                    discountValue: Number(e.target.value),
                                  })
                                }
                                className="w-full px-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white focus:outline-none"
                              />
                            </>
                          )}
                          {promoForm.discountType === "COMPLIMENTARY_ITEM" && (
                            <>
                              <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                                Complimentary Item Name
                              </label>
                              <input
                                type="text"
                                value={promoForm.complimentaryItem}
                                onChange={(e) =>
                                  setPromoForm({
                                    ...promoForm,
                                    complimentaryItem: e.target.value,
                                  })
                                }
                                placeholder="e.g. Signature Kouign-Amann"
                                className="w-full px-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white focus:outline-none"
                              />
                            </>
                          )}
                        </div>
                      </div>

                      {/* Restrictions & Timeframe */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                        <div>
                          <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                            Start Date
                          </label>
                          <input
                            type="date"
                            value={promoForm.startDateInput}
                            onChange={(e) =>
                              setPromoForm({ ...promoForm, startDateInput: e.target.value })
                            }
                            className="w-full px-2.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                            Expiration Date
                          </label>
                          <input
                            type="date"
                            value={promoForm.expiresAtInput}
                            onChange={(e) =>
                              setPromoForm({ ...promoForm, expiresAtInput: e.target.value })
                            }
                            className="w-full px-2.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                            Min Party Size
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={promoForm.minPartySize}
                            onChange={(e) =>
                              setPromoForm({
                                ...promoForm,
                                minPartySize: Number(e.target.value),
                              })
                            }
                            className="w-full px-2.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                            Max Redemptions
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={10000}
                            value={promoForm.maxRedemptions}
                            onChange={(e) =>
                              setPromoForm({
                                ...promoForm,
                                maxRedemptions: Number(e.target.value),
                              })
                            }
                            className="w-full px-2.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Valid Days of Week (Mon-Sun) */}
                      <div>
                        <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1.5">
                          Valid Days of Week
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => {
                            const selected = promoForm.validDays.includes(day);
                            return (
                              <button
                                key={day}
                                type="button"
                                onClick={() => {
                                  const next = selected
                                    ? promoForm.validDays.filter((d) => d !== day)
                                    : [...promoForm.validDays, day];
                                  setPromoForm({
                                    ...promoForm,
                                    validDays: next.length > 0 ? next : [day],
                                  });
                                }}
                                className={`px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                                  selected
                                    ? "bg-stone-900 text-white border-stone-900 dark:bg-white dark:text-black dark:border-white"
                                    : "bg-stone-50 dark:bg-white/[0.03] border-stone-200 dark:border-white/10 text-stone-500"
                                }`}
                              >
                                {day}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 block mb-1">
                          Terms & Description
                        </label>
                        <input
                          type="text"
                          value={promoForm.description}
                          onChange={(e) =>
                            setPromoForm({ ...promoForm, description: e.target.value })
                          }
                          placeholder="e.g. Valid for dine-in tables of 2+ guests. Present booking confirmation code on arrival."
                          className="w-full px-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-stone-900 dark:text-white focus:outline-none"
                        />
                      </div>

                      <div className="flex justify-end pt-2">
                        <button
                          type="submit"
                          disabled={isSubmittingPromo}
                          className="px-5 py-2.5 rounded-full btn-alabaster text-xs font-semibold shadow-xs cursor-pointer"
                        >
                          {isSubmittingPromo
                            ? "Saving Campaign..."
                            : editingPromoId
                            ? "Save Updated Promotion"
                            : "+ Add Store Promotion"}
                        </button>
                      </div>
                    </form>

                    {/* Active & Paused Promotions List */}
                    <div className="pt-4 border-t border-stone-200 dark:border-white/10 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                          Store Promotions & Coupon Codes ({promotions.length})
                        </span>
                        <span className="text-[11px] text-stone-400">
                          Multiple simultaneous promos supported
                        </span>
                      </div>

                      {promotions.length === 0 ? (
                        <p className="text-xs text-stone-500 py-4 text-center">
                          No promotions created yet. Create your first coupon code above.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {promotions.map((promo) => (
                            <div
                              key={promo.id}
                              className={`p-4 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                promo.isActive
                                  ? "bg-white dark:bg-[#181716] border-stone-200 dark:border-white/10"
                                  : "bg-stone-100/60 dark:bg-white/[0.02] border-stone-200/60 dark:border-white/5 opacity-65"
                              }`}
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-bold text-stone-900 dark:text-white">
                                    {promo.title}
                                  </span>
                                  {promo.promoCode && (
                                    <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-bold bg-[#C26D53]/15 text-[#C26D53]">
                                      {promo.promoCode}
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                    {promo.discountType === "FIXED_PHP"
                                      ? `₱${promo.discountValue || promo.discountPercent} OFF`
                                      : promo.discountType === "COMPLIMENTARY_ITEM"
                                      ? `Free: ${promo.complimentaryItem || "Item"}`
                                      : `${promo.discountPercent || 15}% OFF`}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      promo.isActive
                                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                        : "bg-stone-300/50 text-stone-600 dark:text-stone-400"
                                    }`}
                                  >
                                    {promo.isActive ? "Active" : "Paused"}
                                  </span>
                                </div>

                                {promo.description && (
                                  <p className="text-[11px] text-stone-500">{promo.description}</p>
                                )}

                                <div className="flex flex-wrap items-center gap-3 text-[10px] text-stone-400 font-mono pt-0.5">
                                  <span>
                                    Redemptions: {promo.currentRedemptions || 0} /{" "}
                                    {promo.maxRedemptions || "∞"}
                                  </span>
                                  {promo.minPartySize && <span>Min Party: {promo.minPartySize} pax</span>}
                                  {promo.validDays && promo.validDays.length > 0 && (
                                    <span>Days: {promo.validDays.join(", ")}</span>
                                  )}
                                  {promo.expiresAt && (
                                    <span>
                                      Expires: {new Date(promo.expiresAt).toLocaleDateString()}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleTogglePromoStatus(promo.id, !promo.isActive)}
                                  className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-white/10 text-[11px] font-semibold hover:bg-stone-100 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  {promo.isActive ? "Pause" : "Activate"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEditPromo(promo)}
                                  className="p-1.5 rounded-xl border border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-white/10 cursor-pointer"
                                  title="Edit Promotion"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePromo(promo.id)}
                                  className="p-1.5 rounded-xl border border-rose-200 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                  title="Delete Promotion"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live Card Preview Column */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="bento-card-static p-6 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-white/10">
                      <span className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                        Live Consumer Preview
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 font-semibold">
                        Real-Time
                      </span>
                    </div>

                    <div className="bento-card overflow-hidden shadow-md">
                      {/* Media Header */}
                      <div className="relative w-full h-40 bg-stone-200 dark:bg-stone-800">
                        {store?.photos && store.photos.length > 0 ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={getPhotoUrl(store.photos[0])}
                            alt={store.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-stone-400 font-semibold">
                            {store?.category}
                          </div>
                        )}

                        {/* Live Announcement Overlay */}
                        {(announcementInput.trim() || store?.announcement) && (
                          <div className="absolute top-2 left-2 right-2 bg-amber-500/90 text-amber-950 px-3 py-1.5 rounded-xl text-[11px] font-semibold backdrop-blur-md flex items-center gap-1.5 shadow-sm">
                            <Megaphone className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {announcementInput.trim() || store?.announcement}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Card Content */}
                      <div className="p-4 space-y-3 bg-white dark:bg-[#171615]">
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-display font-bold text-sm text-stone-900 dark:text-white">
                              {store?.name}
                            </h4>
                            <p className="text-[11px] text-stone-500">
                              {store?.city || "Philippines"} • {store?.category}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            Verified
                          </span>
                        </div>

                        {/* Active Promo Card Badge */}
                        {(promoForm.promoCode || store?.activePromotion) && (
                          <div className="p-2.5 rounded-xl bg-[#C26D53]/10 border border-[#C26D53]/30 flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <Tag className="w-3.5 h-3.5 text-[#C26D53]" />
                              <div>
                                <div className="font-bold text-[#C26D53] text-[11px]">
                                  {promoForm.title || store?.activePromotion?.title || "Special Perk"}
                                </div>
                                <div className="text-[10px] text-stone-500 font-mono">
                                  Use code {promoForm.promoCode || store?.activePromotion?.promoCode}
                                </div>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#C26D53] text-white">
                              {promoForm.discountPercent}% OFF
                            </span>
                          </div>
                        )}

                        <div className="pt-2 flex items-center justify-between text-xs text-stone-400 border-t border-stone-100 dark:border-white/5">
                          <span>Private Direct Booking</span>
                          <span className="text-[#5B8266] font-semibold">Zero Account</span>
                        </div>
                      </div>
                    </div>

                    {/* Sponsored Spotlights (Coming Soon) Early Access Card */}
                    <div className="bento-card p-6 rounded-3xl border border-stone-200/80 dark:border-white/[0.08] bg-white dark:bg-[#171615] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C26D53]">
                          Coming Soon
                        </span>
                        <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                          Self-Serve Local Placements
                        </span>
                      </div>
                      <h4 className="font-display font-bold text-base text-stone-900 dark:text-white">
                        Sponsored Spotlights
                      </h4>
                      <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                        Boost your visibility in local city &amp; category searches with transparent, capped featured placements—zero intrusive banners or third-party ad trackers.
                      </p>
                      <button
                        type="button"
                        disabled={isSavingSponsoredOptIn || !store?.id}
                        onClick={async () => {
                          if (!store?.id) return;
                          const nextState = !sponsoredOptIn;
                          setIsSavingSponsoredOptIn(true);
                          try {
                            const res = await fetch("/api/merchant/sponsored-optin", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ storeId: store.id, optedIn: nextState }),
                            });
                            if (res.ok) {
                              setSponsoredOptIn(nextState);
                            }
                          } finally {
                            setIsSavingSponsoredOptIn(false);
                          }
                        }}
                        className={`w-full py-2.5 px-4 rounded-full text-xs font-semibold transition cursor-pointer ${
                          sponsoredOptIn
                            ? "bg-[#5B8266] text-white"
                            : "bg-stone-900 text-white dark:bg-[#F5F3EF] dark:text-[#0F0F0E] hover:opacity-90"
                        }`}
                      >
                        {isSavingSponsoredOptIn
                          ? "Saving..."
                          : sponsoredOptIn
                          ? "✓ Early Access Joined (Notify Me Active)"
                          : "Notify Me / Join Early Access"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: SYSTEM INBOX & ANNOUNCEMENTS DESK */}
            {activeTab === "inbox" && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-stone-100 dark:bg-[#161514] border border-stone-200 dark:border-white/10">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-[#C26D53]/10 text-[#C26D53] border border-[#C26D53]/20">
                      <Bell className="w-3.5 h-3.5" />
                      <span>Official Platform Dispatches</span>
                    </div>
                    <h3 className="text-lg font-display font-bold text-stone-900 dark:text-white">
                      System Inbox & Announcements Desk
                    </h3>
                    <p className="text-xs text-stone-500 max-w-lg">
                      Statutory compliance advisories, scheduled network updates, and platform operational bulletins for merchant node operators.
                    </p>
                  </div>

                  {announcements.length > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllAnnouncementsAsRead}
                      className="px-4 py-2 rounded-full btn-alabaster text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <span>Mark All as Read</span>
                    </button>
                  )}
                </div>

                {announcements.length === 0 ? (
                  <div className="bento-card-static p-12 text-center text-xs text-stone-400 space-y-2">
                    <Bell className="w-8 h-8 mx-auto text-stone-400 opacity-40" />
                    <p className="font-semibold text-stone-600 dark:text-stone-300">Zero Unread System Dispatches</p>
                    <p className="text-stone-400 max-w-sm mx-auto">
                      All system infrastructure updates, statutory privacy advisories, and node bulletins will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {announcements.map((ann) => {
                      const isRead = readAnnouncementIds.includes(ann.id);
                      return (
                        <div
                          key={ann.id}
                          className={`p-6 rounded-3xl border transition-all duration-200 space-y-4 ${
                            isRead
                              ? "bg-white/40 dark:bg-white/[0.02] border-stone-200/60 dark:border-white/[0.05] opacity-75"
                              : "bg-white dark:bg-[#171615] border-stone-300 dark:border-white/15 shadow-sm"
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                  ann.category === "SECURITY"
                                    ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800/40"
                                    : ann.category === "COMPLIANCE"
                                    ? "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40"
                                    : ann.category === "MAINTENANCE"
                                    ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40"
                                    : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40"
                                }`}
                              >
                                {ann.category}
                              </span>
                              {!isRead && (
                                <span className="w-2 h-2 rounded-full bg-[#C26D53]" />
                              )}
                              <h4 className="text-base font-display font-semibold text-stone-900 dark:text-white">
                                {ann.title}
                              </h4>
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="text-xs text-stone-400 font-mono">
                                {new Date(ann.createdAt).toLocaleDateString("en-PH", {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })}
                              </span>
                              {!isRead ? (
                                <button
                                  type="button"
                                  onClick={() => handleMarkAnnouncementAsRead(ann.id)}
                                  className="text-xs text-[#C26D53] hover:underline font-semibold cursor-pointer"
                                >
                                  Mark as Read
                                </button>
                              ) : (
                                <span className="text-xs text-stone-400">Read</span>
                              )}
                            </div>
                          </div>

                          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed whitespace-pre-wrap">
                            {ann.content}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* FLOATING MULTI-SELECT ACTION BAR */}
        {selectedApptIds.length > 0 && activeTab === "live" && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-stone-900 text-white dark:bg-[#1A1918] dark:border dark:border-white/10 px-6 py-3 rounded-full shadow-2xl flex items-center gap-4">
            <span className="text-xs font-semibold font-mono">
              {selectedApptIds.length} Selected
            </span>

            <div className="h-4 w-px bg-white/20" />

            <button
              type="button"
              onClick={handleBulkComplete}
              className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Complete Selected</span>
            </button>

            {selectedApptIds.length >= 2 && (
              <button
                type="button"
                onClick={() => setShowMergeModal(true)}
                className="px-3.5 py-1.5 rounded-full bg-[#C26D53] hover:bg-[#b05d43] text-xs font-semibold flex items-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Merge Bookings</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSelectedApptIds([])}
              className="text-xs text-stone-400 hover:text-white ml-1"
            >
              Clear
            </button>
          </div>
        )}
      </main>

      {/* MODAL 1B: PAYMENT SCREENSHOT VIEWER */}
      {receiptModalAppt && receiptModalAppt.paymentReceiptData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setReceiptModalAppt(null)}
        >
          <div
            className="bento-card-static p-5 sm:p-6 rounded-3xl max-w-lg w-full space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-bold text-stone-900 dark:text-white">
                  Reservation Payment Screenshot
                </h2>
                <p className="text-xs text-stone-500">
                  {receiptModalAppt.plaintext.customerName} · <span className="font-mono">{receiptModalAppt.id}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModalAppt(null)}
                className="p-2 rounded-full hover:bg-stone-100 dark:hover:bg-white/10 text-stone-500 cursor-pointer"
                aria-label="Close payment screenshot modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-black/40 max-h-[60vh] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={receiptModalAppt.paymentReceiptData}
                alt={`Payment receipt for ${receiptModalAppt.id}`}
                className="max-h-[58vh] w-auto object-contain"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-stone-500 dark:text-stone-400">
                Automatically deleted when this visit completes, cancels, or expires.
              </span>
              <button
                type="button"
                disabled={verifyingPaymentId === receiptModalAppt.id}
                onClick={() =>
                  handleTogglePaymentVerified(
                    receiptModalAppt.id,
                    !receiptModalAppt.paymentVerified
                  )
                }
                className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition shrink-0 ${
                  receiptModalAppt.paymentVerified
                    ? "bg-stone-200 text-stone-800 dark:bg-white/15 dark:text-stone-200"
                    : "bg-[#5B8266] text-white hover:opacity-90"
                }`}
              >
                {receiptModalAppt.paymentVerified ? "Payment Verified ✓" : "Verify Payment / Mark Paid"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: CONFIRM COMPLETE SINGLE VISIT */}
      {showCompleteModal && apptToComplete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bento-card-static p-6 sm:p-8 rounded-3xl max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center flex-shrink-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <h2 className="text-base font-display font-bold text-stone-900 dark:text-white">
                  Mark Reservation as Completed
                </h2>
                <p className="text-xs text-stone-500">
                  Guest: {apptToComplete.plaintext.customerName} ({apptToComplete.plaintext.partySize} Guests)
                </p>
              </div>
            </div>

            <p className="text-xs text-stone-600 dark:text-stone-400">
              The booking will be archived into your 30-day completed visits ledger. Sensitive plaintext PII is securely discarded.
            </p>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                Optional Merchant Note / Table Assignment
              </label>
              <input
                type="text"
                placeholder="e.g. Seated table 4, bill cleared"
                value={completeNotes}
                onChange={(e) => setCompleteNotes(e.target.value)}
                className="w-full pill-input px-3.5 py-2 text-xs"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCompleteModal(false)}
                className="flex-1 py-2.5 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold"
              >
                Keep in Live Desk
              </button>
              <button
                type="button"
                disabled={isCompleting}
                onClick={handleConfirmComplete}
                className="flex-1 py-2.5 rounded-full btn-alabaster text-xs font-semibold"
              >
                {isCompleting ? "Archiving..." : "Confirm Visit Complete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: RESCHEDULE RESERVATION */}
      {showRescheduleModal && apptToReschedule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bento-card-static p-6 sm:p-8 rounded-3xl max-w-md w-full space-y-4 shadow-2xl">
            <h2 className="text-base font-display font-bold text-stone-900 dark:text-white">
              Reschedule Reservation
            </h2>
            <p className="text-xs text-stone-500">
              Update scheduled arrival date or time for {apptToReschedule.plaintext.customerName}.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  New Date *
                </label>
                <input
                  type="date"
                  required
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="w-full pill-input px-3.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  New Time *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 7:30 PM"
                  value={rescheduleTime}
                  onChange={(e) => setRescheduleTime(e.target.value)}
                  className="w-full pill-input px-3.5 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                Reason / Note to Customer
              </label>
              <input
                type="text"
                placeholder="e.g. Moved to premier table outdoor"
                value={rescheduleNotes}
                onChange={(e) => setRescheduleNotes(e.target.value)}
                className="w-full pill-input px-3.5 py-2 text-xs"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRescheduleModal(false)}
                className="flex-1 py-2.5 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRescheduling}
                onClick={handleConfirmReschedule}
                className="flex-1 py-2.5 rounded-full btn-alabaster text-xs font-semibold"
              >
                {isRescheduling ? "Saving..." : "Save Reschedule"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: MERGE BOOKINGS */}
      {showMergeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bento-card-static p-6 sm:p-8 rounded-3xl max-w-md w-full space-y-4 shadow-2xl">
            <h2 className="text-base font-display font-bold text-stone-900 dark:text-white">
              Merge Duplicate Reservations
            </h2>
            <p className="text-xs text-stone-500">
              Combine {selectedApptIds.length} selected bookings into a single consolidated reservation.
            </p>

            <div className="p-3 rounded-2xl bg-stone-100 dark:bg-white/[0.04] text-xs space-y-1.5">
              <p className="font-semibold text-stone-800 dark:text-stone-200">
                Primary Booking:
              </p>
              <p className="text-stone-600 dark:text-stone-400">
                {appointments.find((a) => a.id === selectedApptIds[0])?.plaintext.customerName}
              </p>
              <p className="text-stone-500">
                All headcount and notes will be merged into this primary record, and secondary records will be archived.
              </p>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowMergeModal(false)}
                className="flex-1 py-2.5 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isMerging}
                onClick={handleConfirmMerge}
                className="flex-1 py-2.5 rounded-full btn-alabaster text-xs font-semibold"
              >
                {isMerging ? "Merging..." : "Confirm Merge"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: QUICK ANNOUNCEMENT PUBLISHER */}
      {showAnnouncementModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bento-card-static p-6 sm:p-8 rounded-3xl max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white">
                Live Store Announcement
              </h2>
              <button
                onClick={() => setShowAnnouncementModal(false)}
                className="p-1 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-stone-500">
              Broadcast special hours, tasting menus, live music, or weather updates directly to visitors viewing your store.
            </p>

            <form onSubmit={handleSaveAnnouncement} className="space-y-4">
              <div>
                <textarea
                  rows={3}
                  maxLength={300}
                  placeholder="e.g. Live jazz tonight starting 8 PM. Chef's weekend tasting menu now available."
                  value={announcementInput}
                  onChange={(e) => setAnnouncementInput(e.target.value)}
                  className="w-full pill-input px-3.5 py-2.5 text-xs rounded-2xl resize-none"
                />
                <span className="text-[10px] text-stone-400 block text-right mt-1">
                  {announcementInput.length}/300 characters
                </span>
              </div>

              <div className="flex gap-2 pt-1">
                {store?.announcement && (
                  <button
                    type="button"
                    onClick={handleClearAnnouncement}
                    disabled={isSavingAnnouncement}
                    className="py-2.5 px-4 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20"
                  >
                    Clear Broadcast
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAnnouncementModal(false)}
                  className="flex-1 py-2.5 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingAnnouncement}
                  className="flex-1 py-2.5 rounded-full btn-alabaster text-xs font-semibold"
                >
                  {isSavingAnnouncement ? "Publishing..." : "Broadcast"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: STORE PROFILE & SETTINGS EDITOR */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto enterprise-scroll">
          <div className="bento-card-static p-6 sm:p-8 rounded-3xl max-w-lg w-full space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white">
                Store Settings & Profile
              </h2>
              <button
                onClick={() => setShowSettingsModal(false)}
                className="p-1 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-3 text-left">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Store Name *
                </label>
                <input
                  type="text"
                  required
                  value={settingsForm.name}
                  onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                  className="w-full pill-input px-3.5 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Category *
                  </label>
                  <select
                    value={settingsForm.category}
                    onChange={(e) => setSettingsForm({ ...settingsForm, category: e.target.value as StoreCategory })}
                    className="w-full pill-input px-3.5 py-2 text-xs bg-white dark:bg-[#1A1918]"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([cat, label]) => (
                      <option key={cat} value={cat}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Price Level *
                  </label>
                  <select
                    value={settingsForm.priceLevel}
                    onChange={(e) => setSettingsForm({ ...settingsForm, priceLevel: e.target.value as PriceLevel })}
                    className="w-full pill-input px-3.5 py-2 text-xs bg-white dark:bg-[#1A1918]"
                  >
                    <option value="₱">₱ (Under ₱250)</option>
                    <option value="₱₱">₱₱ (₱250 - ₱600)</option>
                    <option value="₱₱₱">₱₱₱ (₱600 - ₱1,500)</option>
                    <option value="₱₱₱₱">₱₱₱₱ (₱1,500+)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Description / Story
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={settingsForm.description}
                  onChange={(e) => setSettingsForm({ ...settingsForm, description: e.target.value })}
                  className="w-full pill-input px-3.5 py-2 text-xs rounded-xl resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Street Address *
                </label>
                <input
                  type="text"
                  required
                  value={settingsForm.address}
                  onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                  className="w-full pill-input px-3.5 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    City / Municipality *
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.city}
                    onChange={(e) => setSettingsForm({ ...settingsForm, city: e.target.value })}
                    className="w-full pill-input px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Province *
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.province}
                    onChange={(e) => setSettingsForm({ ...settingsForm, province: e.target.value })}
                    className="w-full pill-input px-3.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Contact Phone *
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.phone}
                    onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                    className="w-full pill-input px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Contact Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={settingsForm.email}
                    onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                    className="w-full pill-input px-3.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Store Photos (One URL per line, max 5)
                </label>
                <textarea
                  rows={2}
                  placeholder="https://images.unsplash.com/photo-..."
                  value={photosInput}
                  onChange={(e) => setPhotosInput(e.target.value)}
                  className="w-full pill-input px-3.5 py-2 text-xs rounded-xl font-mono"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="flex-1 py-2.5 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSettings}
                  className="flex-1 py-2.5 rounded-full btn-alabaster text-xs font-semibold"
                >
                  {isSavingSettings ? "Saving Settings..." : "Save Settings"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: PUBLISH PROMO */}
      {showPromoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bento-card-static p-6 sm:p-8 rounded-3xl max-w-md w-full space-y-4 shadow-2xl">
            <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white">
              Publish Live Perk / Promo
            </h2>
            <form onSubmit={handlePublishPromo} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rainy Day 15% Off"
                  value={promoForm.title}
                  onChange={(e) => setPromoForm({ ...promoForm, title: e.target.value })}
                  className="w-full pill-input px-3.5 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Promo Code
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. CEBU15"
                    value={promoForm.promoCode}
                    onChange={(e) => setPromoForm({ ...promoForm, promoCode: e.target.value.toUpperCase() })}
                    className="w-full pill-input px-3.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Discount %
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="90"
                    value={promoForm.discountPercent}
                    onChange={(e) => setPromoForm({ ...promoForm, discountPercent: Number(e.target.value) })}
                    className="w-full pill-input px-3.5 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  placeholder="Valid for all dine-in reservations"
                  value={promoForm.description}
                  onChange={(e) => setPromoForm({ ...promoForm, description: e.target.value })}
                  className="w-full pill-input px-3.5 py-2 text-xs"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPromoModal(false)}
                  className="flex-1 py-2.5 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPromo}
                  className="flex-1 py-2.5 rounded-full btn-alabaster text-xs font-semibold"
                >
                  {isSubmittingPromo ? "Publishing..." : "Publish Perk"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 7: VERIFY DOMAIN */}
      {showDomainModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bento-card-static p-6 sm:p-8 rounded-3xl max-w-md w-full space-y-4 shadow-2xl">
            <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white">
              Connect Official Domain
            </h2>
            <p className="text-xs text-stone-500">
              Link your website to earn a verified official site badge on your store card.
            </p>
            <form onSubmit={handleVerifyDomain} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Domain Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. abacagroup.ph"
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  className="w-full pill-input px-3.5 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Verification Method
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDomainMethod("DNS_TXT")}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                      domainMethod === "DNS_TXT"
                        ? "bg-stone-900 text-white dark:bg-white dark:text-black"
                        : "border-stone-200 dark:border-white/10"
                    }`}
                  >
                    DNS TXT Record
                  </button>
                  <button
                    type="button"
                    onClick={() => setDomainMethod("WELL_KNOWN_HTTP")}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                      domainMethod === "WELL_KNOWN_HTTP"
                        ? "bg-stone-900 text-white dark:bg-white dark:text-black"
                        : "border-stone-200 dark:border-white/10"
                    }`}
                  >
                    .well-known JSON
                  </button>
                </div>
              </div>

              {domainStatus && (
                <div className="p-2.5 rounded-xl bg-stone-100 dark:bg-white/[0.04] text-xs font-mono">
                  {domainStatus}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDomainModal(false)}
                  className="flex-1 py-2.5 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isVerifyingDomain}
                  className="flex-1 py-2.5 rounded-full btn-alabaster text-xs font-semibold"
                >
                  {isVerifyingDomain ? "Verifying..." : "Verify Domain"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 8: HIGHLIGHTS & AMENITIES */}
      {showAmenitiesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bento-card-static p-6 sm:p-8 rounded-3xl max-w-md w-full space-y-4 shadow-2xl">
            <h2 className="text-lg font-display font-bold text-stone-900 dark:text-white">
              Highlights & Amenities
            </h2>
            <div className="flex flex-wrap gap-1.5 max-h-60 overflow-y-auto enterprise-scroll pr-1">
              {AVAILABLE_AMENITIES.map((tag) => {
                const isSelected = selectedAmenities.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleToggleAmenity(tag)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      isSelected
                        ? "bg-[#5B8266] text-white border-[#5B8266]"
                        : "border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAmenitiesModal(false)}
                className="flex-1 py-2.5 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAmenities}
                className="flex-1 py-2.5 rounded-full btn-alabaster text-xs font-semibold"
              >
                Save Highlights
              </button>
            </div>
          </div>
        </div>
      )}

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

export default function MerchantDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5] dark:bg-[#0F0F0E]">
          <div className="w-8 h-8 border-2 border-stone-400 border-t-[#C26D53] rounded-full animate-spin" />
        </div>
      }
    >
      <MerchantDashboardContent />
    </Suspense>
  );
}
