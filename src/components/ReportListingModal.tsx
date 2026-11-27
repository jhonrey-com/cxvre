"use client";

import React, { useState } from "react";
import { X, Flag, AlertTriangle, CheckCircle2, ImagePlus, Trash2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface ReportModalProps {
  storeId: string;
  storeName: string;
  isOpen: boolean;
  onClose: () => void;
}

export function ReportListingModal({ storeId, storeName, isOpen, onClose }: ReportModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState<
    "DOES_NOT_EXIST" | "FRAUD_MISREPRESENTATION" | "INAPPROPRIATE_CONTENT" | "OTHER"
  >("DOES_NOT_EXIST");
  const [details, setDetails] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const availableSlots = 3 - images.length;
    if (availableSlots <= 0) {
      setError("Maximum 3 images allowed.");
      return;
    }

    const filesToProcess = Array.from(files).slice(0, availableSlots);

    filesToProcess.forEach((file) => {
      if (file.size > 2 * 1024 * 1024) {
        setError("Image size exceeds 2MB limit before compression.");
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const maxDim = 800;
          let width = img.width;
          let height = img.height;

          if (width > height && width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.75);
            setImages((prev) => [...prev.slice(0, 2), compressedDataUrl]);
          }
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRemoveImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      setIsSubmitting(true);
      const res = await fetch("/api/stores/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId,
          reporterName: name,
          reporterEmail: email,
          reason,
          details,
          images,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to submit report");
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to report listing.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bento-card p-8 rounded-3xl shadow-2xl border border-white/[0.08] bg-[#FAF8F5] dark:bg-[#141413] max-h-[90vh] overflow-y-auto enterprise-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-6 right-6 p-2 rounded-full bg-stone-100 hover:bg-stone-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white transition"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {submitted ? (
          <div className="py-6 space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/60 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-display font-semibold text-stone-900 dark:text-[#F5F3EF]">
              {t("reportSuccess")}
            </h3>
            <p className="text-xs text-stone-600 dark:text-stone-400 max-w-sm mx-auto leading-relaxed">
              Your claim has been logged under Republic Act 11967 (Internet Transactions Act) Notice & Takedown Safe Harbor framework.
            </p>
            <button
              onClick={onClose}
              className="mt-4 px-6 py-2.5 rounded-full btn-alabaster text-xs font-semibold"
            >
              {t("closeButton")}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
              <Flag className="w-4 h-4 text-[#C26D53]" />
              <h3 className="text-lg font-display font-bold text-stone-900 dark:text-[#F5F3EF]">
                {t("reportTitle")}
              </h3>
            </div>
            <p className="text-xs text-stone-500">
              Listing: <span className="text-stone-800 dark:text-stone-200 font-semibold">{storeName}</span>
            </p>

            {error && (
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-amber-900 dark:text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5 text-xs">
              <label className="text-stone-700 dark:text-stone-300 font-semibold block">
                {t("reporterName")} *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Juan Dela Cruz"
                className="w-full pill-input px-4 py-2.5 text-xs"
              />
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="text-stone-700 dark:text-stone-300 font-semibold block">
                {t("reporterEmail")} *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="reporter@example.ph"
                className="w-full pill-input px-4 py-2.5 text-xs"
              />
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="text-stone-700 dark:text-stone-300 font-semibold block">
                {t("reportReason")} *
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as typeof reason)}
                className="w-full pill-input px-4 py-2.5 text-xs bg-white dark:bg-[#171615]"
              >
                <option value="DOES_NOT_EXIST">{t("reportReasonFake")}</option>
                <option value="FRAUD_MISREPRESENTATION">{t("reportReasonImpersonation")}</option>
                <option value="INAPPROPRIATE_CONTENT">{t("reportReasonClosed")}</option>
                <option value="OTHER">{t("reportReasonMisleading")}</option>
              </select>
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="text-stone-700 dark:text-stone-300 font-semibold block">
                {t("reportDetails")}
              </label>
              <textarea
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Provide any details or maps verification context..."
                className="w-full bg-white dark:bg-[#1A1917] border border-stone-200 dark:border-white/[0.08] rounded-2xl p-3 text-xs focus:outline-none focus:border-stone-500"
              />
            </div>

            {/* Evidence Image Attachments */}
            <div className="space-y-2 text-xs">
              <label className="text-stone-700 dark:text-stone-300 font-semibold block">
                {t("attachPhotos")}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {images.map((imgUrl, i) => (
                  <div
                    key={i}
                    className="relative w-16 h-16 rounded-xl overflow-hidden border border-stone-200 dark:border-white/10 group"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imgUrl} alt={`Evidence ${i + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(i)}
                      className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white"
                      title="Remove image"
                    >
                      <Trash2 className="w-4 h-4 text-rose-400" />
                    </button>
                  </div>
                ))}

                {images.length < 3 && (
                  <label className="w-16 h-16 rounded-xl border-2 border-dashed border-stone-300 dark:border-white/20 flex flex-col items-center justify-center cursor-pointer hover:border-[#C26D53] text-stone-400 hover:text-[#C26D53] transition">
                    <ImagePlus className="w-5 h-5 mb-0.5" />
                    <span className="text-[9px] font-bold">Add</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 rounded-full btn-alabaster text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 shadow-sm"
            >
              <span>{isSubmitting ? t("submittingReport") : t("submitReport")}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
