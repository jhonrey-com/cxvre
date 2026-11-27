"use client";

import React, { useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { X, ChevronLeft, ChevronRight, Camera } from "lucide-react";
import { StorePhoto, getPhotoUrl, getPhotoAlt } from "@/lib/schemas/store";

interface PhotoLightboxProps {
  photos: StorePhoto[];
  initialIndex?: number;
  isOpen: boolean;
  onClose: () => void;
  storeName?: string;
}

export function PhotoLightbox({
  photos,
  initialIndex = 0,
  isOpen,
  onClose,
  storeName = "Store",
}: PhotoLightboxProps) {
  const [currentIndex, setCurrentIndex] = React.useState(initialIndex);
  const [mounted, setMounted] = React.useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(initialIndex);
    }
  }, [isOpen, initialIndex]);

  const handleNext = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (photos.length > 1) {
        setCurrentIndex((prev) => (prev + 1) % photos.length);
      }
    },
    [photos.length]
  );

  const handlePrev = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (photos.length > 1) {
        setCurrentIndex((prev) => (prev - 1 + photos.length) % photos.length);
      }
    },
    [photos.length]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight") {
        handleNext();
      } else if (e.key === "ArrowLeft") {
        handlePrev();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, handleNext, handlePrev]);

  if (!isOpen || !mounted || photos.length === 0) return null;

  const currentPhoto = photos[currentIndex];
  const url = getPhotoUrl(currentPhoto);
  const alt = getPhotoAlt(currentPhoto, `${storeName} Highlight Photo`);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${storeName} photos`}
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/90 backdrop-blur-md animate-in fade-in duration-200 select-none"
      onClick={onClose}
    >
      {/* Top Bar with Store Name and Close Button */}
      <div
        className="absolute top-0 inset-x-0 p-4 sm:p-6 flex items-center justify-between z-10 bg-gradient-to-b from-black/80 to-transparent"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 text-white">
          <Camera className="w-4 h-4 text-amber-400" />
          <span className="text-sm sm:text-base font-semibold tracking-wide truncate max-w-[200px] sm:max-w-md">
            {storeName}
          </span>
          <span className="text-xs text-white/60 ml-2">
            {currentIndex + 1} / {photos.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition backdrop-blur-sm cursor-pointer"
          aria-label="Close photo preview"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Image Frame */}
      <div
        className="relative max-w-5xl max-h-[80vh] w-full mx-4 flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={alt}
          className="max-h-[75vh] max-w-full object-contain rounded-2xl shadow-2xl transition-all duration-300"
        />

        {/* Flanking Left & Right Nav Controls */}
        {photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="absolute left-2 sm:-left-12 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition border border-white/20 backdrop-blur-md shadow-lg z-20 cursor-pointer"
              aria-label="Previous photo"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="absolute right-2 sm:-right-12 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition border border-white/20 backdrop-blur-md shadow-lg z-20 cursor-pointer"
              aria-label="Next photo"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}
      </div>

      {/* Bottom Caption Bar */}
      <div
        className="absolute bottom-0 inset-x-0 p-4 sm:p-6 text-center z-10 bg-gradient-to-t from-black/80 to-transparent pointer-events-none"
      >
        <p className="text-xs sm:text-sm text-white/90 max-w-xl mx-auto tracking-wide line-clamp-2">
          {alt}
        </p>
      </div>
    </div>,
    document.body
  );
}

