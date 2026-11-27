"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Bookmark, X, ArrowRight, Trash2, MapPin } from "lucide-react";
import { StoreListing, StorePhoto } from "@/lib/schemas/store";
import { useI18n } from "@/lib/i18n";

interface SavedPlacesDrawerProps {
  stores: StoreListing[];
  onSelectStoreToBook?: (store: StoreListing) => void;
}

const SAVED_STORAGE_KEY = "cxvre_saved_places";
const SAVED_DATA_KEY = "cxvre_saved_places_data";

export interface SavedStoreSnapshot {
  id: string;
  name: string;
  category: string;
  city?: string;
  address?: string;
  photos?: StorePhoto[] | string[];
  activePromotion?: {
    title: string;
    discountPercent?: number;
    promoCode?: string;
  };
}

export function getSavedStoreIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function getSavedStoreData(): Record<string, SavedStoreSnapshot> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(SAVED_DATA_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function toggleSaveStore(store: StoreListing): boolean {
  if (typeof window === "undefined") return false;
  try {
    const ids = getSavedStoreIds();
    const dataMap = getSavedStoreData();
    const exists = ids.includes(store.id);
    let updatedIds: string[];

    if (exists) {
      updatedIds = ids.filter((item) => item !== store.id);
      delete dataMap[store.id];
    } else {
      updatedIds = [store.id, ...ids];
      dataMap[store.id] = {
        id: store.id,
        name: store.name,
        category: store.category,
        city: store.city,
        address: store.address,
        photos: store.photos,
        activePromotion: store.activePromotion,
      };
    }

    localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(updatedIds));
    localStorage.setItem(SAVED_DATA_KEY, JSON.stringify(dataMap));
    window.dispatchEvent(new Event("cxvre_saved_updated"));
    return !exists;
  } catch {
    return false;
  }
}

export function toggleSaveStoreId(id: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const ids = getSavedStoreIds();
    const dataMap = getSavedStoreData();
    const exists = ids.includes(id);
    let updated: string[];
    if (exists) {
      updated = ids.filter((item) => item !== id);
      delete dataMap[id];
    } else {
      updated = [id, ...ids];
    }
    localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(updated));
    localStorage.setItem(SAVED_DATA_KEY, JSON.stringify(dataMap));
    window.dispatchEvent(new Event("cxvre_saved_updated"));
    return !exists;
  } catch {
    return false;
  }
}

export function SavedPlacesDrawer({ stores, onSelectStoreToBook }: SavedPlacesDrawerProps) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [savedData, setSavedData] = useState<Record<string, SavedStoreSnapshot>>({});

  useEffect(() => {
    setMounted(true);
  }, []);

  const reloadData = () => {
    setSavedIds(getSavedStoreIds());
    setSavedData(getSavedStoreData());
  };

  useEffect(() => {
    reloadData();

    const handleUpdate = () => {
      reloadData();
    };

    window.addEventListener("cxvre_saved_updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("cxvre_saved_updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, []);

  // Sync any live full store objects that are in the active props
  const resolvedStores = savedIds.map((id) => {
    const fromProps = stores.find((s) => s.id === id);
    if (fromProps) return fromProps;
    const fromCache = savedData[id];
    if (fromCache) {
      return ({
        ...fromCache,
        address: fromCache.address || "",
        mapsUrl: "",
        phone: "",
        email: "",
        publicKeySpki: "",
        encryptedPrivateKey: "",
        keySalt: "",
        keyIv: "",
        latitude: 0,
        longitude: 0,
        verificationStatus: "VERIFIED",
        createdAt: "",
      } as unknown) as StoreListing;
    }
    return ({
      id,
      name: `Store #${id.slice(0, 8)}`,
      category: "OTHER",
      address: "",
      mapsUrl: "",
      phone: "",
      email: "",
      publicKeySpki: "",
      encryptedPrivateKey: "",
      keySalt: "",
      keyIv: "",
      verificationStatus: "VERIFIED",
      latitude: 0,
      longitude: 0,
      createdAt: "",
    } as unknown) as StoreListing;
  });

  const handleRemove = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    toggleSaveStoreId(id);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="relative flex items-center justify-center w-9 h-9 rounded-full border transition-all duration-200 bg-stone-100 hover:bg-stone-200 border-stone-200 text-stone-700 dark:bg-[#1C1B19] dark:hover:bg-[#252421] dark:border-white/10 dark:text-stone-300 cursor-pointer shadow-xs"
        title={t("savedPlaces")}
        aria-label="Saved Places"
      >
        <Bookmark className="w-4 h-4 text-[#C26D53]" />
        {savedIds.length > 0 && (
          <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[17px] h-[17px] px-1 text-[10px] font-bold rounded-full bg-[#C26D53] text-white ring-2 ring-[#FAF8F5] dark:ring-[#0F0F0E]">
            {savedIds.length}
          </span>
        )}
      </button>

      {isOpen && mounted && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] bg-[#FAF8F5] dark:bg-[#171615] rounded-3xl border border-stone-200 dark:border-white/10 flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 sm:p-6 pb-4 border-b border-stone-200 dark:border-white/10 shrink-0 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-amber-500/10 flex items-center justify-center text-[#C26D53]">
                  <Bookmark className="w-4 h-4 fill-current" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-display font-semibold text-stone-900 dark:text-white leading-tight">
                    {t("savedDrawerTitle")}
                  </h2>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Stored locally in your browser
                  </p>
                </div>
                <span className="text-xs px-2 py-0.5 rounded-full bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 ml-1">
                  {savedIds.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-full hover:bg-stone-200 dark:hover:bg-white/10 text-stone-500 dark:text-stone-400 transition"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto enterprise-scroll p-5 sm:p-6 py-3 divide-y divide-stone-200 dark:divide-white/5">
              {resolvedStores.length === 0 ? (
                <div className="py-16 text-center">
                  <div className="w-12 h-12 rounded-full mx-auto flex items-center justify-center bg-stone-200/60 dark:bg-white/5 mb-3">
                    <Bookmark className="w-6 h-6 text-stone-400" />
                  </div>
                  <p className="text-sm font-medium text-stone-800 dark:text-stone-200 mb-1">
                    {t("noSavedPlaces")}
                  </p>
                  <p className="text-xs text-stone-500 max-w-xs mx-auto">
                    {t("noSavedPlacesSub")}
                  </p>
                </div>
              ) : (
                resolvedStores.map((store) => (
                  <div
                    key={store.id}
                    className="py-3.5 flex items-start justify-between gap-3 group"
                  >
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-display font-semibold text-stone-900 dark:text-white truncate">
                        {store.name}
                      </h3>
                      <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-[#5B8266] shrink-0" />
                        <span className="truncate">{store.city || store.address || "Philippines"}</span>
                      </p>
                      {store.activePromotion && (
                        <span className="inline-block mt-1 text-[10px] font-semibold tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                          {store.activePromotion.title}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          if (onSelectStoreToBook) {
                            onSelectStoreToBook(store);
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-semibold rounded-full bg-stone-900 text-white dark:bg-[#F5F3EF] dark:text-[#0F0F0E] hover:opacity-90 transition-opacity flex items-center gap-1 shadow-xs"
                      >
                        <span>{t("bookVisit")}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleRemove(store.id, e)}
                        title="Remove"
                        className="p-1.5 rounded-full text-stone-400 hover:text-red-500 hover:bg-stone-200/50 dark:hover:bg-white/5 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-5 border-t border-stone-200 dark:border-white/10 shrink-0 bg-stone-50 dark:bg-white/[0.02]">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-full py-2.5 text-xs font-semibold rounded-full border border-stone-300 dark:border-white/10 text-stone-700 dark:text-stone-300 hover:bg-stone-200/50 dark:hover:bg-white/5 transition-colors"
              >
                {t("closeButton")}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
