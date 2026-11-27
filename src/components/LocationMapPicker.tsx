"use client";

import React, { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker as LeafletMarker, LeafletMouseEvent } from "leaflet";
import { MapPin, Navigation, Compass, AlertCircle, Lock, Unlock, RefreshCw } from "lucide-react";

interface LocationMapPickerProps {
  initialLat?: number;
  initialLng?: number;
  onLocationChange: (lat: number, lng: number) => void;
  onReverseGeocode?: (info: { address?: string; city?: string; province?: string }) => void;
  className?: string;
}

export function LocationMapPicker({
  initialLat = 14.5995, // Default Manila
  initialLng = 120.9842,
  onLocationChange,
  onReverseGeocode,
  className = "",
}: LocationMapPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<LeafletMarker | null>(null);

  const [lat, setLat] = useState<number>(initialLat);
  const [lng, setLng] = useState<number>(initialLng);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState<boolean>(false);
  const [isPinLocked, setIsPinLocked] = useState<boolean>(true);
  const [mapError, setMapError] = useState<string | null>(null);
  const [isLeafletReady, setIsLeafletReady] = useState<boolean>(false);

  useEffect(() => {
    let isCancelled = false;

    async function initLeaflet() {
      try {
        const L = (await import("leaflet")).default;

        if (!document.getElementById("leaflet-css")) {
          const link = document.createElement("link");
          link.id = "leaflet-css";
          link.rel = "stylesheet";
          link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
          document.head.appendChild(link);
        }

        if (isCancelled || !mapContainerRef.current) return;

        const customPinIcon = L.divIcon({
          className: "custom-map-pin",
          html: `
            <div style="transform: translate(-50%, -100%);">
              <div style="background-color: #C26D53; color: white; width: 36px; height: 36px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(0,0,0,0.3); border: 2px solid white;">
                <div style="transform: rotate(45deg); width: 10px; height: 10px; background-color: white; border-radius: 50%;"></div>
              </div>
            </div>
          `,
          iconSize: [36, 36],
          iconAnchor: [18, 36],
        });

        const container = mapContainerRef.current as HTMLElement & { _leaflet_id?: number };
        if (container._leaflet_id) {
          delete container._leaflet_id;
        }

        if (!mapInstanceRef.current && mapContainerRef.current) {
          const map = L.map(mapContainerRef.current, {
            center: [lat, lng],
            zoom: 14,
            zoomControl: false,
          });

          L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
            maxZoom: 19,
          }).addTo(map);

          L.control.zoom({ position: "topright" }).addTo(map);

          const marker = L.marker([lat, lng], {
            draggable: !isPinLocked,
            icon: customPinIcon,
          }).addTo(map);

          marker.on("dragend", () => {
            const pos = marker.getLatLng();
            const roundedLat = Number(pos.lat.toFixed(6));
            const roundedLng = Number(pos.lng.toFixed(6));
            setLat(roundedLat);
            setLng(roundedLng);
            onLocationChange(roundedLat, roundedLng);
          });

          map.on("click", (e: LeafletMouseEvent) => {
            if (markerRef.current && markerRef.current.dragging?.enabled()) {
              const roundedLat = Number(e.latlng.lat.toFixed(6));
              const roundedLng = Number(e.latlng.lng.toFixed(6));
              markerRef.current.setLatLng([roundedLat, roundedLng]);
              setLat(roundedLat);
              setLng(roundedLng);
              onLocationChange(roundedLat, roundedLng);
            }
          });

          mapInstanceRef.current = map;
          markerRef.current = marker;
          setIsLeafletReady(true);

          requestAnimationFrame(() => {
            if (mapInstanceRef.current) {
              mapInstanceRef.current.invalidateSize();
            }
          });
        }
      } catch (err) {
        console.error("Leaflet initialization failed:", err);
        setMapError("Could not initialize map. Please enter coordinates manually.");
      }
    }

    initLeaflet();

    return () => {
      isCancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync dragging state when isPinLocked changes
  useEffect(() => {
    if (markerRef.current) {
      if (isPinLocked) {
        markerRef.current.dragging?.disable();
      } else {
        markerRef.current.dragging?.enable();
      }
    }
  }, [isPinLocked]);

  // Update marker if initial props change
  useEffect(() => {
    if (markerRef.current && mapInstanceRef.current && isLeafletReady) {
      if (Math.abs(lat - initialLat) > 0.0001 || Math.abs(lng - initialLng) > 0.0001) {
        markerRef.current.setLatLng([initialLat, initialLng]);
        mapInstanceRef.current.panTo([initialLat, initialLng]);
        setLat(initialLat);
        setLng(initialLng);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLat, initialLng, isLeafletReady]);

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      alert("Geolocation is not supported by your browser.");
      return;
    }

    setIsLocating(true);
    setMapError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const userLat = Number(pos.coords.latitude.toFixed(6));
        const userLng = Number(pos.coords.longitude.toFixed(6));

        setLat(userLat);
        setLng(userLng);
        onLocationChange(userLat, userLng);

        if (mapInstanceRef.current && markerRef.current) {
          markerRef.current.setLatLng([userLat, userLng]);
          mapInstanceRef.current.setView([userLat, userLng], 16, { animate: true });
        }
      },
      (err) => {
        setIsLocating(false);
        console.warn("GPS lookup error:", err);
        setMapError("Could not retrieve GPS location. Please check browser permissions.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const handleReverseGeocode = async () => {
    if (!onReverseGeocode) return;
    try {
      setIsReverseGeocoding(true);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`
      );
      const data = await res.json();
      if (data && data.address) {
        const road = data.address.road || data.address.suburb || data.address.neighbourhood || "";
        const city = data.address.city || data.address.town || data.address.municipality || "";
        const province = data.address.state || data.address.province || data.address.region || "";
        onReverseGeocode({ address: road, city, province });
      }
    } catch (err) {
      console.warn("Reverse geocode error:", err);
    } finally {
      setIsReverseGeocoding(false);
    }
  };

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-stone-700 dark:text-stone-300">
          <MapPin className="w-3.5 h-3.5 text-[#C26D53]" />
          <span>Interactive Map Pin</span>
        </div>

        <div className="flex items-center gap-2">
          {/* Sensitivity Lock Toggle */}
          <button
            type="button"
            onClick={() => setIsPinLocked(!isPinLocked)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition border cursor-pointer ${
              isPinLocked
                ? "bg-stone-100 hover:bg-stone-200 dark:bg-white/[0.04] dark:hover:bg-white/10 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-white/10"
                : "bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700/60 shadow-xs"
            }`}
          >
            {isPinLocked ? (
              <>
                <Lock className="w-3 h-3 text-stone-400" />
                <span>🔓 Unlock Pin to Reposition</span>
              </>
            ) : (
              <>
                <Unlock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                <span>🔒 Lock Pin Position</span>
              </>
            )}
          </button>

          {/* Reverse Geocode Button */}
          {onReverseGeocode && (
            <button
              type="button"
              onClick={handleReverseGeocode}
              disabled={isReverseGeocoding}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-stone-100 hover:bg-stone-200 dark:bg-white/[0.04] dark:hover:bg-white/10 text-stone-800 dark:text-stone-200 transition border border-stone-200 dark:border-white/10 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 text-[#C26D53] ${isReverseGeocoding ? "animate-spin" : ""}`} />
              <span>Detect Address</span>
            </button>
          )}

          {/* GPS Button */}
          <button
            type="button"
            onClick={handleUseGps}
            disabled={isLocating}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-stone-100 hover:bg-stone-200 dark:bg-white/[0.04] dark:hover:bg-white/10 text-stone-800 dark:text-stone-200 transition border border-stone-200 dark:border-white/10 cursor-pointer"
          >
            <Navigation className={`w-3 h-3 text-[#5B8266] ${isLocating ? "animate-spin" : ""}`} />
            <span>{isLocating ? "Locating..." : "Use My GPS"}</span>
          </button>
        </div>
      </div>

      {mapError && (
        <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 dark:text-rose-400 dark:bg-rose-950/40 dark:border-rose-900/40 rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{mapError}</span>
        </div>
      )}

      {/* Map Container */}
      <div className="relative w-full h-64 sm:h-80 rounded-2xl overflow-hidden border border-stone-200 dark:border-white/10 shadow-inner bg-stone-100 dark:bg-stone-900">
        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {/* Lock overlay banner if locked */}
        {isPinLocked && (
          <div className="absolute top-3 left-3 z-[1000] px-3 py-1 rounded-full bg-black/75 backdrop-blur-md text-[11px] text-white/90 shadow-md flex items-center gap-1.5 pointer-events-none">
            <Lock className="w-3 h-3 text-amber-400" />
            <span>Pin locked (Unlock above to reposition)</span>
          </div>
        )}

        {/* Floating coordinates indicator badge */}
        <div className="absolute bottom-3 left-3 z-[1000] px-3 py-1.5 rounded-full bg-white/90 dark:bg-black/90 backdrop-blur-md border border-stone-200 dark:border-white/10 text-[11px] font-mono text-stone-700 dark:text-stone-300 shadow-md flex items-center gap-2 pointer-events-none">
          <Compass className="w-3.5 h-3.5 text-[#C26D53]" />
          <span>{lat.toFixed(6)}, {lng.toFixed(6)}</span>
        </div>
      </div>
    </div>
  );
}
