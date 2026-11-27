"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, Download, Printer, QrCode, X } from "lucide-react";
import { generateQrMatrix } from "@/lib/crypto/qrMatrix";
import { useI18n } from "@/lib/i18n";

interface BookingQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeId: string;
  bookingCode?: string;
  storeName: string;
  category?: string;
  reservationUnitLabel?: string | null;
}

const CATEGORY_SCAN_PROMPTS: Record<string, { en: string; fil: string }> = {
  RESTAURANT: { en: "Scan to Reserve a Table", fil: "I-scan para Mag-reserve ng Table" },
  CAFE: { en: "Scan to Reserve a Seat", fil: "I-scan para Mag-reserve ng Upuan" },
  GAMING_CAFE: { en: "Scan to Book a PC Station", fil: "I-scan para Mag-book ng PC Station" },
  SALON: { en: "Scan to Book an Appointment", fil: "I-scan para Mag-book ng Appointment" },
  CLINIC: { en: "Scan to Book a Clinic Slot", fil: "I-scan para Mag-book ng Clinic Slot" },
  LAUNDRY: { en: "Scan to Book a Laundry Slot", fil: "I-scan para Mag-book ng Laundry Slot" },
  HOTEL: { en: "Scan to Reserve a Room", fil: "I-scan para Mag-reserve ng Kwarto" },
  COWORKING: { en: "Scan to Book a Study Desk", fil: "I-scan para Mag-book ng Study Desk" },
};

const CATEGORY_DISPLAY_LABELS: Record<string, string> = {
  RESTAURANT: "Dining & Table Booking",
  CAFE: "Cafe & Seat Booking",
  GAMING_CAFE: "Gaming & PC Booking",
  SALON: "Salon & Grooming",
  CLINIC: "Clinic & Wellness",
  LAUNDRY: "Laundry & Services",
  HOTEL: "Stay & Room Booking",
  COWORKING: "Study & Coworking",
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 2);
}

export function BookingQrModal({
  isOpen,
  onClose,
  storeId,
  bookingCode,
  storeName,
  category,
  reservationUnitLabel,
}: BookingQrModalProps) {
  const { t, locale } = useI18n();
  const [copied, setCopied] = useState(false);

  const effectiveCode = (bookingCode || storeId || "").trim();
  const bookingUrl = `https://book.cxvre.com/${effectiveCode}`;
  const shortUrl = `book.cxvre.com/${effectiveCode}`;
  const categoryLabel =
    (category && CATEGORY_DISPLAY_LABELS[category]) ||
    (category ? category.replace(/_/g, " ") : "Direct Booking");

  const scanPrompt = useMemo(() => {
    if (reservationUnitLabel && reservationUnitLabel.trim().length > 0) {
      return locale === "fil"
        ? `I-scan para Mag-book ng ${reservationUnitLabel.trim()}`
        : `Scan to Book a ${reservationUnitLabel.trim()}`;
    }
    const mapped = category ? CATEGORY_SCAN_PROMPTS[category] : undefined;
    if (mapped) {
      return locale === "fil" ? mapped.fil : mapped.en;
    }
    return locale === "fil"
      ? "I-scan para Mag-book ng Slot"
      : "Scan to Book a Slot";
  }, [category, locale, reservationUnitLabel]);

  const matrix = useMemo(() => {
    if (!effectiveCode) return [];
    return generateQrMatrix(bookingUrl, "H");
  }, [bookingUrl, effectiveCode]);

  if (!isOpen || !storeId) return null;

  const matrixSize = matrix.length;
  const quietZone = 4;
  const svgSize = matrixSize + quietZone * 2;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(bookingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures on restricted contexts
    }
  };

  const handleDownloadPng = () => {
    if (matrixSize === 0) return;

    // 5x7 inch portrait standee at 300 DPI (1500 x 2100 px)
    const width = 1500;
    const height = 2100;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Crisp white print sheet
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);

    // Subtle corner trim marks for cutting 5x7 / A5 standees
    ctx.strokeStyle = "#A8A29E";
    ctx.lineWidth = 3;
    const trim = 36;
    const markLen = 40;
    const corners: Array<[number, number, number, number]> = [
      [trim, trim, 1, 1],
      [width - trim, trim, -1, 1],
      [trim, height - trim, 1, -1],
      [width - trim, height - trim, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * markLen);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * markLen, cy);
      ctx.stroke();
    }

    // Inner standee card frame
    const cardPad = 84;
    ctx.fillStyle = "#FAF8F5";
    ctx.strokeStyle = "#D6D3D1";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(cardPad, cardPad, width - cardPad * 2, height - cardPad * 2, 48);
    ctx.fill();
    ctx.stroke();

    // Top brand + category strip
    ctx.fillStyle = "#1C1917";
    ctx.fillRect(cardPad, cardPad, width - cardPad * 2, 132);
    ctx.fillStyle = "#FAF8F5";
    ctx.fillRect(cardPad, cardPad + 124, width - cardPad * 2, 16);

    ctx.fillStyle = "#E89278";
    ctx.font = "bold 46px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("CXVRE", cardPad + 64, cardPad + 86);

    ctx.fillStyle = "#E7E5E4";
    ctx.font = "600 30px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(categoryLabel.toUpperCase(), width - cardPad - 64, cardPad + 82);

    // Store Name
    ctx.textAlign = "center";
    ctx.fillStyle = "#1C1917";
    ctx.font = "bold 70px sans-serif";
    const nameLines = wrapCanvasText(ctx, storeName || "CXVRE Partner", width - 280);
    nameLines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, 360 + idx * 84);
    });

    // Scan Instruction
    const promptY = nameLines.length > 1 ? 525 : 460;
    ctx.fillStyle = "#C26D53";
    ctx.font = "bold 42px sans-serif";
    ctx.fillText(scanPrompt, width / 2, promptY);

    // Level-H QR Code with generous white quiet-zone container
    const qrFrameSize = 940;
    const qrBoxSize = 820;
    const qrFrameX = (width - qrFrameSize) / 2;
    const qrFrameY = promptY + 72;
    const qrX = qrFrameX + (qrFrameSize - qrBoxSize) / 2;
    const qrY = qrFrameY + (qrFrameSize - qrBoxSize) / 2;

    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#E7E5E4";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 40);
    ctx.fill();
    ctx.stroke();

    const cellSize = qrBoxSize / svgSize;
    ctx.fillStyle = "#1C1917";
    for (let r = 0; r < matrixSize; r++) {
      for (let c = 0; c < matrixSize; c++) {
        if (matrix[r][c]) {
          ctx.fillRect(
            Math.floor(qrX + (c + quietZone) * cellSize),
            Math.floor(qrY + (r + quietZone) * cellSize),
            Math.ceil(cellSize),
            Math.ceil(cellSize)
          );
        }
      }
    }

    // Fallback Short URL pill
    const urlY = qrFrameY + qrFrameSize + 105;
    ctx.fillStyle = "#1C1917";
    ctx.font = "bold 40px monospace";
    ctx.fillText(shortUrl, width / 2, urlY);

    // Footer line
    ctx.fillStyle = "#57534E";
    ctx.font = "600 32px sans-serif";
    ctx.fillText("No app or account needed", width / 2, height - cardPad - 78);

    const link = document.createElement("a");
    link.download = `cxvre-standee-${effectiveCode}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("bookingQrTitle")}
    >
      <style>{`
        @media print {
          @page {
            size: 5in 7in;
            margin: 0;
          }
          body * {
            visibility: hidden !important;
          }
          #cxvre-standee-print-root,
          #cxvre-standee-print-root * {
            visibility: visible !important;
          }
          #cxvre-standee-print-root {
            position: fixed !important;
            inset: 0 !important;
            margin: auto !important;
            width: 5in !important;
            height: 7in !important;
            padding: 0.28in !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      <div className="w-full max-w-md rounded-3xl bg-[#FAF8F5] dark:bg-[#171615] border border-stone-200 dark:border-white/10 shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200/80 dark:border-white/10">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#C26D53]" />
            <h2 className="text-sm font-display font-bold text-stone-900 dark:text-white">
              {t("bookingQrTitle")}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-stone-200/70 dark:hover:bg-white/10 text-stone-500 transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Standee Preview & Print Target (5x7 Portrait Table Tent) */}
        <div className="p-5 sm:p-6 space-y-4 text-center">
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {t("bookingQrSubtitle")}
          </p>

          <div
            id="cxvre-standee-print-root"
            className="mx-auto w-full max-w-[330px] aspect-[5/7] relative bg-white p-3 rounded-2xl border border-stone-200 shadow-xs flex flex-col"
          >
            {/* Corner Print Trim Marks */}
            <span aria-hidden="true" className="hidden print:block absolute top-1.5 left-1.5 w-3 h-3 border-t border-l border-stone-400" />
            <span aria-hidden="true" className="hidden print:block absolute top-1.5 right-1.5 w-3 h-3 border-t border-r border-stone-400" />
            <span aria-hidden="true" className="hidden print:block absolute bottom-1.5 left-1.5 w-3 h-3 border-b border-l border-stone-400" />
            <span aria-hidden="true" className="hidden print:block absolute bottom-1.5 right-1.5 w-3 h-3 border-b border-r border-stone-400" />

            {/* Standee Card */}
            <div className="flex-1 rounded-2xl bg-[#FAF8F5] border border-stone-200 overflow-hidden flex flex-col justify-between text-stone-900">
              {/* Header Bar */}
              <div className="bg-stone-900 text-white px-4 py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-display font-extrabold tracking-widest uppercase text-[#E89278]">
                  CXVRE
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-300 truncate">
                  {categoryLabel}
                </span>
              </div>

              {/* Store Name & Scan Prompt */}
              <div className="px-4 pt-3 pb-1 space-y-1">
                <h3 className="text-lg font-display font-bold text-stone-900 leading-tight line-clamp-2">
                  {storeName}
                </h3>
                <p className="text-xs font-bold text-[#C26D53]">
                  {scanPrompt}
                </p>
              </div>

              {/* Level-H QR Code */}
              {matrixSize > 0 && (
                <div className="mx-auto w-48 h-48 p-2.5 rounded-2xl bg-white border border-stone-200 flex items-center justify-center shadow-2xs">
                  <svg
                    viewBox={`0 0 ${svgSize} ${svgSize}`}
                    className="w-full h-full"
                    role="img"
                    aria-label={`QR code for ${bookingUrl}`}
                  >
                    <rect width={svgSize} height={svgSize} fill="#FFFFFF" />
                    {matrix.map((row, r) =>
                      row.map((cell, c) =>
                        cell ? (
                          <rect
                            key={`${r}-${c}`}
                            x={c + quietZone}
                            y={r + quietZone}
                            width={1}
                            height={1}
                            fill="#1C1917"
                          />
                        ) : null
                      )
                    )}
                  </svg>
                </div>
              )}

              {/* Fallback Link & Footer */}
              <div className="px-4 pb-3 pt-1 space-y-1">
                <p className="text-xs font-mono font-bold text-stone-900 break-all">
                  {shortUrl}
                </p>
                <p className="text-[11px] font-medium text-stone-600">
                  No app or account needed
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="px-4 py-2.5 rounded-full bg-[#C26D53] hover:bg-[#B05B42] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t("bookingQrDownloadPng")}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2.5 rounded-full bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t("bookingQrPrintStandee")}</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="px-4 py-2.5 rounded-full border border-stone-200 dark:border-white/15 hover:bg-stone-100 dark:hover:bg-white/[0.06] text-xs font-semibold text-stone-700 dark:text-stone-200 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? t("bookingQrCopied") : t("bookingQrCopyLink")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
