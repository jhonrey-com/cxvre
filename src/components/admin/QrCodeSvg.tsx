"use client";

import React, { useMemo } from "react";
import { generateQrMatrix } from "@/lib/crypto/qrMatrix";

interface QrCodeSvgProps {
  value: string;
  size?: number;
  className?: string;
}

/**
 * Pure-SVG QR Code renderer powered by dependency-free ISO/IEC 18004 matrix encoding.
 */
export function QrCodeSvg({ value, size = 180, className = "" }: QrCodeSvgProps) {
  const matrix = useMemo(() => {
    try {
      return generateQrMatrix(value);
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-900 text-xs text-stone-500 p-4 ${className}`}
        style={{ width: size, height: size }}
      >
        QR payload too long — use manual secret below.
      </div>
    );
  }

  const modules = matrix.length;
  const quietZone = 4;
  const total = modules + quietZone * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      role="img"
      aria-label="Authenticator 2FA QR Code"
      className={`rounded-xl bg-white p-2 border border-stone-200 dark:border-stone-700 shadow-sm ${className}`}
      shapeRendering="crispEdges"
    >
      <rect x={0} y={0} width={total} height={total} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect
              key={`${r}-${c}`}
              x={c + quietZone}
              y={r + quietZone}
              width={1}
              height={1}
              fill="#111111"
            />
          ) : null
        )
      )}
    </svg>
  );
}

