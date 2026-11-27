"use client";

import React, { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Search,
  Calendar,
  Clock,
  Users,
  MapPin,
  CheckCircle2,
  AlertCircle,
  FileText,
  RotateCcw,
  Lock,
  MessageSquare,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { decryptPayloadForReservee } from "@/lib/crypto/e2ee";
import { EncryptedReservationChat } from "./EncryptedReservationChat";
import { formatReferenceError } from "@/lib/errors/codes";
import { SectionErrorBoundary } from "@/components/ErrorBoundary";

interface CustomerReservationModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialRef?: string;
}

interface ReservationDetails {
  id: string;
  storeId: string;
  storeName: string;
  storeAddress: string;
  storePhone?: string;
  status: "PENDING" | "CONFIRMED" | "RESCHEDULED" | "CANCELLED" | "COMPLETED";
  rescheduledDate?: string;
  rescheduledTime?: string;
  partySize?: number;
  notes?: string;
  merchantNotes?: string;
  createdAt: number;
  reserveeEncryptedData?: string;
  reserveeIv?: string;
  reserveeSalt?: string;
}

export function CustomerReservationModal({
  isOpen,
  onClose,
  initialRef = "",
}: CustomerReservationModalProps) {
  const { t } = useI18n();
  const [refInput, setRefInput] = useState(initialRef);
  const [loading, setLoading] = useState(false);
  const [reservation, setReservation] = useState<ReservationDetails | null>(null);
  const [decryptedCustomer, setDecryptedCustomer] = useState<{
    customerName?: string;
    contactNumber?: string;
    email?: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Editing state
  const [isEditing, setIsEditing] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const [newPartySize, setNewPartySize] = useState(2);
  const [newNotes, setNewNotes] = useState("");

  const handleLookup = useCallback(async (codeToLookup?: string) => {
    const code = (codeToLookup || refInput).trim();
    if (!code) return;

    setLoading(true);
    setErrorMessage("");
    setSuccessMessage("");
    setDecryptedCustomer(null);

    try {
      const res = await fetch(`/api/appointments/manage?ref=${encodeURIComponent(code)}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        setErrorMessage(data.error || "Reservation not found. Please verify the code.");
        setReservation(null);
        return;
      }

      setReservation(data.reservation);
      setNewDate(data.reservation.rescheduledDate || "");
      setNewTime(data.reservation.rescheduledTime || "");
      setNewPartySize(data.reservation.partySize || 2);
      setNewNotes(data.reservation.notes || "");

      // Client-Side Zero-Knowledge Reservee Envelope Decryption
      if (
        data.reservation.reserveeEncryptedData &&
        data.reservation.reserveeIv &&
        data.reservation.reserveeSalt
      ) {
        try {
          const decrypted = await decryptPayloadForReservee<{
            customerName?: string;
            contactNumber?: string;
            email?: string;
          }>(code, {
            encryptedData: data.reservation.reserveeEncryptedData,
            iv: data.reservation.reserveeIv,
            salt: data.reservation.reserveeSalt,
          });
          if (decrypted) {
            setDecryptedCustomer(decrypted);
          }
        } catch (decryptErr) {
          console.warn("[ReserveeCrypto] Client-side envelope unlock failed:", decryptErr);
        }
      }
    } catch (err) {
      const formatted = formatReferenceError(err, {
        fallback: "CXV-NET-101",
        context: "CustomerReservationModal.lookup",
      });
      setErrorMessage(formatted.displayText);
      setReservation(null);
    } finally {
      setLoading(false);
    }
  }, [refInput]);

  useEffect(() => {
    if (initialRef && isOpen) {
      setRefInput(initialRef);
      handleLookup(initialRef);
    }
  }, [initialRef, isOpen, handleLookup]);

  if (!isOpen) return null;

  const handleCancelBooking = async () => {
    if (!reservation) return;
    if (!confirm("Are you sure you want to cancel this reservation?")) return;

    setLoading(true);
    setErrorMessage("");
    try {
      const res = await fetch("/api/appointments/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referenceCode: reservation.id,
          action: "CANCEL",
          cancellationReason: "Cancelled directly by customer",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to cancel.");
      }

      setSuccessMessage("Your reservation has been cancelled.");
      setReservation({ ...reservation, status: "CANCELLED" });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Error cancelling reservation");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reservation) return;

    setLoading(true);
    setErrorMessage("");
    try {
      const res = await fetch("/api/appointments/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referenceCode: reservation.id,
          action: "UPDATE_DETAILS",
          requestedDate: newDate || undefined,
          requestedTime: newTime || undefined,
          partySize: newPartySize,
          notes: newNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update details.");
      }

      setSuccessMessage("Your reservation changes have been saved.");
      setIsEditing(false);
      setReservation({
        ...reservation,
        rescheduledDate: newDate || reservation.rescheduledDate,
        rescheduledTime: newTime || reservation.rescheduledTime,
        partySize: newPartySize,
        notes: newNotes,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Error updating reservation");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88vh] bg-[#FAF8F5] dark:bg-[#171615] rounded-3xl border border-stone-200 dark:border-white/10 flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 sm:p-6 pb-4 border-b border-stone-200 dark:border-white/10 shrink-0 flex items-center justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-display font-semibold text-stone-900 dark:text-white leading-tight">
              Reception &amp; Reservations Desk
            </h2>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              Look up, reschedule, or cancel your private booking
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-stone-200 dark:hover:bg-white/10 text-stone-500 dark:text-stone-400 transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto enterprise-scroll flex-1 space-y-5">
          {/* Lookup Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLookup();
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="CXVRE-XXXX-XXXX"
                value={refInput}
                onChange={(e) => setRefInput(e.target.value.toUpperCase())}
                className="w-full pl-10 pr-4 py-2.5 text-xs font-mono pill-input uppercase tracking-wider"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !refInput.trim()}
              className="px-5 py-2.5 rounded-full btn-alabaster text-xs font-semibold shrink-0 disabled:opacity-50"
            >
              {loading ? "Searching..." : "Look Up"}
            </button>
          </form>

          {errorMessage && (
            <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 dark:text-rose-400 dark:bg-rose-950/40 dark:border-rose-900/40 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 dark:text-emerald-400 dark:bg-emerald-950/40 dark:border-emerald-900/40 rounded-xl flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Reservation Card */}
          {reservation && (
            <div className="p-5 rounded-2xl bg-white dark:bg-[#1D1C1A] border border-stone-200 dark:border-white/10 space-y-4 shadow-xs">
              <div className="flex items-start justify-between gap-2 border-b border-stone-200 dark:border-white/10 pb-3">
                <div>
                  <span className="text-[10px] font-mono font-bold text-[#C26D53]">
                    {reservation.id}
                  </span>
                  <h3 className="text-base font-display font-bold text-stone-900 dark:text-white mt-0.5">
                    {reservation.storeName}
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-[#5B8266] shrink-0" />
                    <span>{reservation.storeAddress}</span>
                  </p>
                </div>

                {/* Status Badge */}
                <span
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                    reservation.status === "CONFIRMED"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50"
                      : reservation.status === "RESCHEDULED"
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50"
                      : reservation.status === "CANCELLED"
                      ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50"
                      : reservation.status === "COMPLETED"
                      ? "bg-stone-200 text-stone-800 dark:bg-stone-800 dark:text-stone-300"
                      : "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50"
                  }`}
                >
                  {reservation.status}
                </span>
              </div>

              {/* Details Display */}
              {!isEditing ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
                      <Calendar className="w-3.5 h-3.5 text-stone-400" />
                      <span>{reservation.rescheduledDate || "Confirmed with Store"}</span>
                    </div>
                    <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
                      <Clock className="w-3.5 h-3.5 text-stone-400" />
                      <span>{reservation.rescheduledTime || "Standard Hours"}</span>
                    </div>
                    {reservation.partySize && (
                      <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
                        <Users className="w-3.5 h-3.5 text-stone-400" />
                        <span>{reservation.partySize} Guest(s)</span>
                      </div>
                    )}
                  </div>

                  {decryptedCustomer && (
                    <div className="p-3 rounded-xl bg-stone-100 dark:bg-white/[0.03] border border-stone-200 dark:border-white/10 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-stone-900 dark:text-white">
                        <Lock className="w-3.5 h-3.5 text-[#5B8266]" />
                        <span>Decrypted Private Guest Details</span>
                      </div>
                      <p className="text-stone-600 dark:text-stone-300">
                        Guest: <span className="font-medium">{decryptedCustomer.customerName || "Anonymous"}</span> • Contact: <span className="font-medium font-mono">{decryptedCustomer.contactNumber || "N/A"}</span>
                      </p>
                    </div>
                  )}

                  {reservation.merchantNotes && (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-900 dark:text-amber-200">
                      <span className="font-semibold block mb-0.5">Note from Store:</span>
                      <p>{reservation.merchantNotes}</p>
                    </div>
                  )}

                  {reservation.notes && (
                    <div className="text-xs text-stone-500 dark:text-stone-400">
                      <span className="font-medium">Special Requests:</span> {reservation.notes}
                    </div>
                  )}

                  {/* Actions */}
                  {reservation.status !== "CANCELLED" && reservation.status !== "COMPLETED" && (
                    <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-white/10">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setIsChatOpen((prev) => !prev)}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#5B8266]/10 text-[#5B8266] dark:text-[#6B9377] border border-[#5B8266]/25 hover:bg-[#5B8266]/20 transition flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>{isChatOpen ? "Hide Chat" : "Message Store"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditing(true)}
                          className="flex-1 py-2 rounded-xl text-xs font-semibold btn-stone flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reschedule / Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelBooking}
                          disabled={loading}
                          className="px-4 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition cursor-pointer"
                        >
                          Cancel Booking
                        </button>
                      </div>

                      {isChatOpen && (
                        <SectionErrorBoundary fallbackCode="CXV-E2E-601" sectionTitle="Encrypted Store Chat">
                          <EncryptedReservationChat
                            reservationCode={refInput.trim()}
                            storeId={reservation.storeId}
                            storeName={reservation.storeName}
                            senderRole="CUSTOMER"
                            onClose={() => setIsChatOpen(false)}
                          />
                        </SectionErrorBoundary>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* Edit Form */
                <form onSubmit={handleSaveEdits} className="space-y-3 pt-1">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                        New Date
                      </label>
                      <input
                        type="date"
                        value={newDate}
                        onChange={(e) => setNewDate(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs pill-input"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                        New Time
                      </label>
                      <input
                        type="time"
                        value={newTime}
                        onChange={(e) => setNewTime(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs pill-input font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                      Party Size
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={newPartySize}
                      onChange={(e) => setNewPartySize(parseInt(e.target.value, 10) || 1)}
                      className="w-24 px-3 py-1.5 text-xs pill-input text-center font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                      Notes
                    </label>
                    <input
                      type="text"
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                      placeholder="Special requests..."
                      className="w-full px-3 py-1.5 text-xs pill-input"
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="flex-1 py-2 rounded-xl text-xs font-semibold btn-stone"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 py-2 rounded-xl text-xs font-semibold btn-alabaster"
                    >
                      {loading ? "Saving..." : "Save Changes"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-stone-200 dark:border-white/10 shrink-0 bg-stone-50 dark:bg-white/[0.02] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 text-xs font-semibold rounded-full btn-stone"
          >
            {t("closeButton")}
          </button>
        </div>
      </div>
    </div>
  );
}

