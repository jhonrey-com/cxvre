"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  CheckCircle2,
  Lock,
  ChevronDown,
  ChevronUp,
  MapPin,
  Calendar,
  Clock,
  Tag,
  Share2,
  QrCode,
  Download,
  Upload,
} from "lucide-react";
import { StoreListing, getPhotoUrl } from "@/lib/schemas/store";
import { RECEIPT_IMAGE_LIMITS, validateImageDataUrl } from "@/lib/security/imageValidation";
import { encryptAppointmentPayload, encryptPayloadForReservee } from "@/lib/crypto/e2ee";
import { generate16CharReservationCode } from "@/lib/schemas/appointment";
import {
  createConsumerConsentRecord,
  CONSUMER_CLICKWRAP_TEMPLATE,
} from "@/lib/legal/clickwrap";
import { useI18n } from "@/lib/i18n";
import { formatReferenceError } from "@/lib/errors/codes";
import { useAntiBotProtection } from "@/lib/security/clientAntiBot";
import { HumanCheckFallbackCard } from "@/components/HumanCheckFallbackCard";

interface BookingModalProps {
  store: StoreListing;
  isOpen: boolean;
  onClose: () => void;
  initialPromoCode?: string;
  originRect?: DOMRect | null;
}

const PARTY_SIZES = [1, 2, 3, 4];

export function BookingModal({ store, isOpen, onClose, initialPromoCode, originRect }: BookingModalProps) {
  const { t } = useI18n();
  const antiBot = useAntiBotProtection("booking", isOpen);

  const [formData, setFormData] = useState({
    customerName: "",
    contactNumber: "",
    email: "",
    requestedDate: new Date().toISOString().split("T")[0],
    requestedTime: "18:00",
    partySize: 2,
    notes: initialPromoCode ? `Promo Code: ${initialPromoCode}` : "",
    promoCode: initialPromoCode || "",
    clickwrapConsented: false,
  });

  const [isCustomParty, setIsCustomParty] = useState(false);
  const [customPartyInput, setCustomPartyInput] = useState("5");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [showPrivacyDetails, setShowPrivacyDetails] = useState(false);
  const [copiedCodeToast, setCopiedCodeToast] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [paymentReceiptData, setPaymentReceiptData] = useState("");
  const [paymentReceiptName, setPaymentReceiptName] = useState("");
  const [successReceipt, setSuccessReceipt] = useState<{
    appointmentId: string;
    consentHash: string;
  } | null>(null);

  const requiresReservationFee = Boolean(
    store.reservationFeeEnabled &&
      (store.reservationFeeAmount ?? 0) > 0 &&
      store.reservationFeeQrUrl
  );

  const isDirty =
    (Boolean(formData.customerName.trim()) ||
      Boolean(formData.contactNumber.trim()) ||
      Boolean(formData.email.trim())) &&
    !successReceipt;

  const handleRequestClose = () => {
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  };

  const handleShareReceipt = async () => {
    const storeUrl = typeof window !== "undefined" ? `${window.location.origin}/store/${store.id}` : "";
    const shareData = {
      title: `Reservation at ${store.name} | CXVRE`,
      text: `I just reserved a visit at ${store.name} in ${store.city || "Philippines"} via CXVRE!`,
      url: storeUrl,
    };

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // Fallback
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(storeUrl);
    }
  };

  useEffect(() => {
    if (initialPromoCode) {
      setFormData((prev) => ({
        ...prev,
        promoCode: initialPromoCode,
        notes: prev.notes ? prev.notes : `Promo Code: ${initialPromoCode}`,
      }));
    }
  }, [initialPromoCode]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!formData.customerName.trim() || !formData.contactNumber.trim()) {
      setErrorMessage("Please provide your name and contact number.");
      return;
    }

    if (!formData.clickwrapConsented) {
      setErrorMessage("Please confirm the statutory consent notice to send your reservation.");
      return;
    }

    if (requiresReservationFee && !paymentReceiptData) {
      setErrorMessage("Please upload your payment screenshot before confirming this reservation.");
      return;
    }

    try {
      setIsSubmitting(true);

      // 1. Generate Irrevocable Proof-of-Consent SHA-256 Hash
      const consentRecord = await createConsumerConsentRecord(store.name);

      // 2. Generate 16-character alphanumeric Reservation Code (CXV-XXXX-XXXX-XXXX)
      const reservationCode = generate16CharReservationCode();

      // Format notes with promo code if present
      let finalNotes = formData.notes.trim();
      if (formData.promoCode.trim() && !finalNotes.includes(formData.promoCode.trim())) {
        finalNotes = finalNotes
          ? `${finalNotes} | Promo: ${formData.promoCode.trim()}`
          : `Promo: ${formData.promoCode.trim()}`;
      }

      // 3. Client-Side Dual Hybrid Encryption:
      const plaintextPayload = {
        customerName: formData.customerName.trim(),
        contactNumber: formData.contactNumber.trim(),
        email: formData.email.trim(),
        requestedDate: formData.requestedDate,
        requestedTime: formData.requestedTime,
        partySize: Number(formData.partySize),
        notes: finalNotes,
      };

      // (a) Merchant Envelope (RSA-OAEP + AES-256-GCM)
      const merchantEnvelope = await encryptAppointmentPayload(
        store.publicKeySpki,
        plaintextPayload
      );

      // (b) Reservee Envelope (PBKDF2-SHA256 + AES-256-GCM)
      const reserveeEnvelope = await encryptPayloadForReservee(
        reservationCode,
        plaintextPayload
      );

      const sec = await antiBot.getSubmissionSecurity();

      // 4. Transmit Encrypted Envelopes to Host Relay
      const res = await fetch("/api/appointments/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(sec.powHeader ? { "X-CXV-PoW": sec.powHeader } : {}),
        },
        body: JSON.stringify({
          storeId: store.id,
          reservationCode,
          encryptedData: merchantEnvelope.encryptedData,
          encryptedKey: merchantEnvelope.encryptedKey,
          iv: merchantEnvelope.iv,
          consentHash: consentRecord.consentHash,
          consentTimestamp: consentRecord.timestamp,
          clickwrapConsented: true,
          customerEmail: formData.email.trim() || undefined,
          partySize: Number(formData.partySize),
          notes: finalNotes || undefined,
          requestedDate: formData.requestedDate,
          requestedTime: formData.requestedTime,
          reserveeEncryptedData: reserveeEnvelope.encryptedData,
          reserveeIv: reserveeEnvelope.iv,
          reserveeSalt: reserveeEnvelope.salt,
          paymentReceiptData: paymentReceiptData || undefined,
          _hpWebsite: sec.honeypot,
          _fallbackToken: sec.fallbackToken,
          _fallbackAnswer: sec.fallbackAnswer,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        antiBot.handleChallengeResponse(data);
        throw new Error(data.error || "Could not transmit reservation.");
      }
      antiBot.resetChallenge();

      setSuccessReceipt({
        appointmentId: data.appointmentId || reservationCode,
        consentHash: data.consentHash,
      });
    } catch (err) {
      const formatted = formatReferenceError(err, {
        fallback: "CXV-NET-101",
        context: "BookingModal.submit",
      });
      setErrorMessage(
        err instanceof Error && err.message && !err.message.includes("Failed to fetch")
          ? `${err.message} (Ref: ${formatted.code})`
          : formatted.displayText
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(code);
        setCopiedCodeToast(true);
        setTimeout(() => setCopiedCodeToast(false), 2000);
      }
    } catch (e) {
      console.warn("Failed to copy code", e);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
      onClick={handleRequestClose}
    >
      <div
        className="relative w-full sm:max-w-xl md:max-w-4xl max-h-[92vh] sm:max-h-[90vh] bg-[#FAF8F5] dark:bg-[#141413] rounded-t-3xl sm:rounded-3xl border border-stone-200 dark:border-white/10 shadow-2xl flex flex-col md:flex-row overflow-hidden animate-in slide-in-from-bottom sm:zoom-in-95 duration-250 text-stone-900 dark:text-[#F5F3EF]"
        style={
          originRect
            ? {
                transformOrigin: `${originRect.left + originRect.width / 2}px ${
                  originRect.top + originRect.height / 2
                }px`,
              }
            : undefined
        }
        onClick={(e) => e.stopPropagation()}
      >
        {/* Dirty input guard confirmation dialog */}
        {showDiscardConfirm && (
          <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-white dark:bg-[#1C1B19] p-6 rounded-3xl border border-stone-200 dark:border-white/10 shadow-2xl text-center space-y-4 animate-in zoom-in-95 duration-150">
              <h4 className="font-display font-bold text-base text-stone-900 dark:text-white">
                {t("discardReservation")}
              </h4>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                {t("discardReservationConfirm")}
              </p>
              <div className="flex items-center gap-2 justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setShowDiscardConfirm(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-full border border-stone-200 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5 cursor-pointer"
                >
                  {t("keepEditing")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDiscardConfirm(false);
                    onClose();
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-full bg-rose-600 text-white hover:bg-rose-700 shadow-sm cursor-pointer"
                >
                  {t("discardAction")}
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Left Editorial Visual Column (Desktop Only) */}
        <div className="hidden md:flex md:w-5/12 bg-stone-100/80 dark:bg-[#181716] p-8 flex-col justify-between border-r border-stone-200 dark:border-white/10 shrink-0">
          <div className="space-y-4">
            {store.photos && store.photos.length > 0 ? (
              <div className="w-full h-44 rounded-2xl overflow-hidden shadow-inner">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getPhotoUrl(store.photos[0])}
                  alt={store.name}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="w-full h-36 rounded-2xl bg-stone-200/60 dark:bg-white/5 flex items-center justify-center text-xs font-bold uppercase tracking-wider text-stone-400">
                {store.category}
              </div>
            )}

            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-stone-200 dark:bg-white/10 text-stone-700 dark:text-stone-300">
                  {store.category}
                </span>
                {store.priceLevel && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-200 dark:bg-white/10 text-stone-700 dark:text-stone-300">
                    {store.priceLevel}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-display font-bold text-stone-900 dark:text-white leading-tight">
                {store.name}
              </h2>
            </div>

            <div className="space-y-2 text-xs text-stone-600 dark:text-stone-400">
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#5B8266] shrink-0 mt-0.5" />
                <span className="line-clamp-2">{store.address}</span>
              </div>
              {store.businessHours && (
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  <span>{store.businessHours}</span>
                </div>
              )}
            </div>

            {store.amenities && store.amenities.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {store.amenities.slice(0, 4).map((a, i) => (
                  <span
                    key={i}
                    className="text-[10px] px-2 py-0.5 rounded-full bg-stone-200/60 dark:bg-white/5 text-stone-600 dark:text-stone-400"
                  >
                    {a}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="pt-6 border-t border-stone-200 dark:border-white/5 text-[11px] text-stone-400 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-[#5B8266]" />
            <span>Private Direct Reservation (RA 10173 / 8792 / 11967)</span>
          </div>
        </div>

        {/* Right Form & Receipt Column */}
        <div className="w-full md:w-7/12 p-6 sm:p-8 overflow-y-auto enterprise-scroll max-h-[92vh] sm:max-h-[90vh] flex flex-col justify-between relative">
          {/* Close Button */}
          <button
            onClick={handleRequestClose}
            className="absolute top-5 right-5 p-2 rounded-full bg-stone-100 hover:bg-stone-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition z-10 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>

          {successReceipt ? (
            /* Perforated "Reservation Ticket" Receipt Screen */
            <div className="py-2 space-y-6">
              <div className="text-center space-y-2">
                <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800/60 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-6 h-6" />
                </div>

                <div className="space-y-1">
                  <h2 className="text-2xl font-display font-semibold tracking-tight text-stone-900 dark:text-white">
                    {t("bookingSuccessTitle")}
                  </h2>
                  <p className="text-xs text-stone-600 dark:text-stone-400 max-w-sm mx-auto">
                    {t("bookingSuccessSubtitle")}
                  </p>
                </div>
              </div>

              {/* Perforated Concierge Ticket */}
              <div className="perforated-ticket rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-stone-200 dark:border-white/[0.06] pb-3">
                  <div>
                    <span className="text-[10px] text-stone-500 uppercase tracking-wider block font-medium">
                      {t("ticketStore")}
                    </span>
                    <span className="text-base font-display font-bold text-stone-900 dark:text-white">
                      {store.name}
                    </span>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                    {t("ticketStatus")}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-stone-500 block">{t("fullNameLabel")}</span>
                    <span className="text-stone-900 dark:text-white font-medium text-sm">
                      {formData.customerName}
                    </span>
                  </div>
                  <div>
                    <span className="text-stone-500 block">{t("partySizeLabel")}</span>
                    <span className="text-stone-900 dark:text-white font-medium text-sm">
                      {formData.partySize} {formData.partySize === 1 ? t("guestCount") : t("guestsCount")}
                    </span>
                  </div>
                  <div>
                    <span className="text-stone-500 block">{t("dateLabel")}</span>
                    <span className="text-stone-900 dark:text-white font-medium text-sm">
                      {formData.requestedDate}
                    </span>
                  </div>
                  <div>
                    <span className="text-stone-500 block">{t("timeLabel")}</span>
                    <span className="text-stone-900 dark:text-white font-medium text-sm">
                      {formData.requestedTime}
                    </span>
                  </div>
                </div>

                {formData.promoCode && (
                  <div className="pt-2 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                    <Tag className="w-3.5 h-3.5" />
                    <span>Applied: <strong>{formData.promoCode}</strong></span>
                  </div>
                )}

                <div className="perforated-line" />

                {/* Reference Code Box with 1-Click Copy */}
                <div className="space-y-1.5">
                  <span className="text-[11px] text-stone-500 font-medium block">
                    Your Tracking Reference Code
                  </span>
                  <div className="p-3 bg-white dark:bg-[#1A1918] border border-stone-200 dark:border-white/10 rounded-2xl flex items-center justify-between">
                    <span className="font-mono font-bold text-sm text-[#C26D53]">
                      {successReceipt.appointmentId}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(successReceipt.appointmentId)}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-white/10 dark:hover:bg-white/20 text-stone-700 dark:text-stone-200 transition"
                    >
                      {copiedCodeToast ? "Copied!" : "Copy Code"}
                    </button>
                  </div>
                  <p className="text-[10px] text-stone-400">
                    Save this reference code to check your visit status, reschedule date/time, or cancel your booking.
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleShareReceipt}
                  className="flex-1 py-3 rounded-full border border-stone-300 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5 text-stone-800 dark:text-stone-200 text-xs font-semibold tracking-wide flex items-center justify-center gap-2 transition"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{t("share")}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 btn-alabaster text-xs font-semibold tracking-wide"
                >
                  {t("closeButton")}
                </button>
              </div>
            </div>
          ) : (
          /* Concierge Reservation Form */
          <form onSubmit={handleSubmit} className="space-y-6 pt-2">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wider bg-stone-200 dark:bg-white/10 text-stone-700 dark:text-stone-300">
                  {store.category}
                </span>
                <span className="text-xs text-stone-500 dark:text-stone-400">
                  {store.city || store.address}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
                {store.name}
              </h1>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                Reserving: <span className="font-semibold text-stone-700 dark:text-stone-200">{store.reservationUnitLabel || "Table"}</span> • {t("bookingSubtitle")}
              </p>
            </div>

            {/* Live Promo Banner if available */}
            {store.activePromotion && (
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div>
                    <span className="font-semibold">{store.activePromotion.title}</span>
                    {store.activePromotion.promoCode && (
                      <span className="ml-1 text-[11px] font-mono px-1.5 py-0.5 rounded bg-amber-200/50 dark:bg-amber-900/50 font-bold">
                        {store.activePromotion.promoCode}
                      </span>
                    )}
                  </div>
                </div>
                {store.activePromotion.discountPercent && (
                  <span className="font-bold text-amber-700 dark:text-amber-400">
                    {store.activePromotion.discountPercent}% OFF
                  </span>
                )}
              </div>
            )}

            {errorMessage && (
              <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 dark:text-rose-400 dark:bg-rose-950/40 dark:border-rose-900/40 rounded-xl">
                {errorMessage}
              </div>
            )}

            <div className="space-y-4">
              {/* Full Name */}
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                  {t("fullNameLabel")} *
                </label>
                <input
                  type="text"
                  required
                  placeholder={t("fullNamePlaceholder")}
                  value={formData.customerName}
                  onChange={(e) =>
                    setFormData({ ...formData, customerName: e.target.value })
                  }
                  className="w-full px-4 py-2.5 text-sm pill-input"
                />
              </div>

              {/* Contact Phone & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                    {t("contactLabel")} *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder={t("contactPlaceholder")}
                    value={formData.contactNumber}
                    onChange={(e) =>
                      setFormData({ ...formData, contactNumber: e.target.value })
                    }
                    className="w-full px-4 py-2.5 text-sm pill-input font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    placeholder="maria@example.com"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData({ ...formData, email: e.target.value })
                    }
                    className="w-full px-4 py-2.5 text-sm pill-input"
                  />
                </div>
              </div>

              {/* Party Size Pills & Custom Input */}
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2">
                  {t("partySizeLabel")}
                </label>
                <div className="flex gap-2">
                  {PARTY_SIZES.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        setIsCustomParty(false);
                        setFormData({ ...formData, partySize: size });
                      }}
                      className={`flex-1 py-2 rounded-xl text-xs font-semibold transition border ${
                        !isCustomParty && formData.partySize === size
                          ? "bg-stone-900 text-white border-stone-900 dark:bg-[#F5F3EF] dark:text-[#0F0F0E] dark:border-white shadow-sm"
                          : "bg-white text-stone-700 border-stone-200 dark:bg-white/[0.04] dark:text-stone-300 dark:border-white/10 hover:border-stone-400"
                      }`}
                    >
                      {size} {size === 1 ? t("guestCount") : t("guestsCount")}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomParty(true);
                      const customVal = Math.max(5, parseInt(customPartyInput, 10) || 5);
                      setFormData({ ...formData, partySize: customVal });
                    }}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold transition border ${
                      isCustomParty
                        ? "bg-stone-900 text-white border-stone-900 dark:bg-[#F5F3EF] dark:text-[#0F0F0E] dark:border-white shadow-sm"
                        : "bg-white text-stone-700 border-stone-200 dark:bg-white/[0.04] dark:text-stone-300 dark:border-white/10 hover:border-stone-400"
                    }`}
                  >
                    {t("customGuests")}
                  </button>
                </div>
                {isCustomParty && (
                  <div className="mt-2.5 flex items-center gap-2 animate-in fade-in slide-in-from-top-1">
                    <span className="text-xs text-stone-500">Exact Guest Count:</span>
                    <input
                      type="number"
                      min={5}
                      max={60}
                      value={customPartyInput}
                      onChange={(e) => {
                        setCustomPartyInput(e.target.value);
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val) && val >= 5) {
                          setFormData({ ...formData, partySize: val });
                        }
                      }}
                      className="w-24 px-3 py-1.5 text-xs pill-input font-bold text-center"
                    />
                    <span className="text-xs text-stone-500">{t("guestsCount")}</span>
                  </div>
                )}
              </div>

              {/* Date & Time with Glassmorphic Styling */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                    {t("dateLabel")}
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.requestedDate}
                    onChange={(e) =>
                      setFormData({ ...formData, requestedDate: e.target.value })
                    }
                    className="w-full px-4 py-2.5 text-sm pill-input btn-glass cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                    {t("timeLabel")}
                  </label>
                  <input
                    type="time"
                    required
                    value={formData.requestedTime}
                    onChange={(e) =>
                      setFormData({ ...formData, requestedTime: e.target.value })
                    }
                    className="w-full px-4 py-2.5 text-sm pill-input font-mono btn-glass cursor-pointer"
                  />
                </div>
              </div>

              {/* Promo Code & Special Requests */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                      {t("promoCodeLabel")}
                    </label>
                    {store.activePromotion?.promoCode && formData.promoCode !== store.activePromotion.promoCode && (
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, promoCode: store.activePromotion?.promoCode || "" })}
                        className="text-[10px] text-[#C26D53] hover:underline font-semibold"
                      >
                        Use {store.activePromotion.promoCode}
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="e.g. VISITOR10"
                    value={formData.promoCode}
                    onChange={(e) =>
                      setFormData({ ...formData, promoCode: e.target.value })
                    }
                    className="w-full px-4 py-2.5 text-sm pill-input font-mono uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                    {t("notesLabel")}
                  </label>
                  <input
                    type="text"
                    placeholder={t("notesPlaceholder")}
                    value={formData.notes}
                    onChange={(e) =>
                      setFormData({ ...formData, notes: e.target.value })
                    }
                    className="w-full px-4 py-2.5 text-sm pill-input"
                  />
                </div>
              </div>

              {/* Direct Static QR Reservation Fee Payment Proof */}
              {requiresReservationFee && (
                <div className="p-4 rounded-2xl border border-[#C26D53]/30 bg-[#C26D53]/5 dark:bg-[#C26D53]/10 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900 dark:text-white">
                        <QrCode className="w-4 h-4 text-[#C26D53]" />
                        <span>Reservation Fee Required: ₱{Number(store.reservationFeeAmount).toLocaleString()}</span>
                      </div>
                      {store.reservationFeeLabel && (
                        <p className="text-[11px] font-medium text-stone-700 dark:text-stone-300">
                          {store.reservationFeeLabel}
                        </p>
                      )}
                    </div>
                    <a
                      href={store.reservationFeeQrUrl}
                      download={`${store.name.replace(/[^a-z0-9]+/gi, "_").toLowerCase()}_payment_qr.png`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-[#191816] border border-stone-200 dark:border-white/15 text-[11px] font-semibold text-stone-800 dark:text-stone-200 hover:border-[#C26D53] shrink-0 transition"
                    >
                      <Download className="w-3 h-3" />
                      <span>Save QR</span>
                    </a>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={store.reservationFeeQrUrl}
                      alt={`Payment QR for ${store.name}`}
                      className="w-36 h-36 rounded-2xl object-contain bg-white border border-stone-200 dark:border-white/15 p-2 shrink-0"
                    />
                    <div className="flex-1 space-y-2 text-[11px] text-stone-600 dark:text-stone-400">
                      <p>
                        Scan or save the QR code above and pay directly using your wallet or banking app, then attach your payment screenshot below.
                      </p>
                      {store.reservationFeePolicy && (
                        <p className="font-medium text-stone-700 dark:text-stone-300">
                          Policy: {store.reservationFeePolicy}
                        </p>
                      )}
                      <p className="text-[10px] text-stone-500 dark:text-stone-400">
                        Direct transfer to the store&apos;s own account. CXVRE does not collect or hold funds, and uploaded screenshots are automatically deleted once your visit ends, cancels, or expires.
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-stone-200/70 dark:border-white/10 space-y-2">
                    <label className="block text-xs font-semibold text-stone-800 dark:text-stone-200">
                      Upload Payment Screenshot (PNG, JPG, WEBP — max 4MB) <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-stone-900 text-white dark:bg-white dark:text-black text-xs font-semibold cursor-pointer hover:opacity-90 transition">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{paymentReceiptData ? "Change Screenshot" : "Attach Screenshot"}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            setErrorMessage("");
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            if (file.size > RECEIPT_IMAGE_LIMITS.maxBytes) {
                              setErrorMessage("Payment screenshot must be 4MB or smaller.");
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () => {
                              const raw = typeof reader.result === "string" ? reader.result : "";
                              const check = validateImageDataUrl(raw, RECEIPT_IMAGE_LIMITS);
                              if (!check.valid || !check.dataUrl) {
                                setErrorMessage(check.error || "Invalid payment screenshot.");
                                return;
                              }
                              setPaymentReceiptData(check.dataUrl);
                              setPaymentReceiptName(file.name);
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      {paymentReceiptData && (
                        <div className="flex items-center gap-2.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={paymentReceiptData}
                            alt="Uploaded payment receipt preview"
                            className="w-12 h-12 rounded-xl object-cover border border-stone-200 dark:border-white/15"
                          />
                          <div className="text-[11px]">
                            <p className="font-semibold text-emerald-700 dark:text-emerald-300 truncate max-w-[140px]">
                              {paymentReceiptName || "Screenshot attached"}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentReceiptData("");
                                setPaymentReceiptName("");
                              }}
                              className="text-rose-600 hover:underline font-medium cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Clickwrap Statutory Consent */}
              <div className="pt-2">
                <label className="flex items-start gap-3 p-3 rounded-2xl bg-stone-100/70 dark:bg-white/[0.03] border border-stone-200 dark:border-white/[0.06] cursor-pointer hover:border-stone-300 dark:hover:border-white/10 transition">
                  <input
                    type="checkbox"
                    checked={formData.clickwrapConsented}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        clickwrapConsented: e.target.checked,
                      })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:checked:bg-white"
                  />
                  <span className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    {CONSUMER_CLICKWRAP_TEMPLATE(store.name)}
                  </span>
                </label>
              </div>

              {/* Privacy Notice Accordion */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowPrivacyDetails(!showPrivacyDetails)}
                  className="flex items-center gap-1.5 text-[11px] text-stone-500 hover:text-stone-700 dark:hover:text-stone-300 transition"
                >
                  <Lock className="w-3 h-3 text-[#5B8266]" />
                  <span>How your reservation is protected</span>
                  {showPrivacyDetails ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>

                {showPrivacyDetails && (
                  <div className="mt-2 p-3 rounded-xl bg-stone-100 dark:bg-white/[0.02] border border-stone-200 dark:border-white/[0.05] text-[11px] text-stone-500 leading-relaxed space-y-1">
                    <p>{t("privacyNotice")}</p>
                    <p className="text-[10px] text-stone-400 font-mono">
                      Statutory Protection: Republic Acts 10173, 8792, & 11967
                    </p>
                  </div>
                )}
              </div>
            </div>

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
              <HumanCheckFallbackCard
                challenge={antiBot.humanChallenge}
                answer={antiBot.humanAnswer}
                onAnswerChange={antiBot.setHumanAnswer}
              />
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 btn-alabaster font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-stone-400 border-t-white rounded-full animate-spin" />
                  <span>{t("sendingBooking")}</span>
                </>
              ) : (
                <span>{t("confirmBooking")}</span>
              )}
            </button>
          </form>
        )}
        </div>
      </div>
    </div>
  );
}
