/**
 * Shared image validation utilities for CXVRE uploads
 * (Merchant payment QR codes, reservation payment receipts, and platform feedback screenshots).
 * Validates MIME declarations and binary magic bytes to prevent disguised payloads.
 */

export type AllowedImageMime =
  | "image/png"
  | "image/jpeg"
  | "image/webp"
  | "image/gif";

export interface ImageValidationOptions {
  allowedMimes: readonly AllowedImageMime[];
  maxBytes: number;
  label?: string;
}

export interface ValidatedImageResult {
  valid: boolean;
  mime?: AllowedImageMime;
  byteLength?: number;
  dataUrl?: string;
  error?: string;
}

const DATA_URL_REGEX = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i;

/**
 * Inspects binary header magic bytes to determine the real image format.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): AllowedImageMime | null {
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }

  // WEBP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

function decodeBase64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(base64, "base64"));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Validates a base64 Data URL image against MIME whitelist, magic bytes, and size limits.
 */
export function validateImageDataUrl(
  rawDataUrl: string,
  options: ImageValidationOptions
): ValidatedImageResult {
  const label = options.label ?? "Image";
  const trimmed = rawDataUrl.trim();
  const match = DATA_URL_REGEX.exec(trimmed);
  if (!match) {
    return {
      valid: false,
      error: `${label} must be a valid base64-encoded image file.`,
    };
  }

  const rawDeclared = match[1].toLowerCase();
  const declaredMime: AllowedImageMime =
    rawDeclared === "image/jpg" ? "image/jpeg" : (rawDeclared as AllowedImageMime);
  const base64Body = match[2];

  if (!options.allowedMimes.includes(declaredMime)) {
    return {
      valid: false,
      error: `${label} format (${declaredMime}) is not allowed.`,
    };
  }

  // Fast pre-check before decoding full buffer (base64 expands bytes by ~4/3)
  const estimatedBytes = Math.floor((base64Body.length * 3) / 4);
  if (estimatedBytes > options.maxBytes + 64) {
    const maxMb = (options.maxBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "");
    return {
      valid: false,
      error: `${label} exceeds the ${maxMb}MB size limit.`,
    };
  }

  let bytes: Uint8Array;
  try {
    bytes = decodeBase64ToBytes(base64Body);
  } catch {
    return {
      valid: false,
      error: `${label} contains corrupted image data.`,
    };
  }

  if (bytes.byteLength === 0 || bytes.byteLength > options.maxBytes) {
    const maxMb = (options.maxBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "");
    return {
      valid: false,
      error:
        bytes.byteLength === 0
          ? `${label} file is empty.`
          : `${label} exceeds the ${maxMb}MB size limit.`,
    };
  }

  const detectedMime = detectImageMimeFromBytes(bytes);
  if (!detectedMime || !options.allowedMimes.includes(detectedMime)) {
    return {
      valid: false,
      error: `${label} failed binary image inspection. Upload a genuine PNG, JPG, or WEBP file.`,
    };
  }

  if (detectedMime !== declaredMime) {
    return {
      valid: false,
      error: `${label} file extension does not match its actual image content.`,
    };
  }

  const normalizedDataUrl = `data:${detectedMime};base64,${base64Body}`;
  return {
    valid: true,
    mime: detectedMime,
    byteLength: bytes.byteLength,
    dataUrl: normalizedDataUrl,
  };
}

export const QR_IMAGE_LIMITS: ImageValidationOptions = {
  allowedMimes: ["image/png", "image/jpeg", "image/webp"],
  maxBytes: 2 * 1024 * 1024, // 2MB
  label: "Payment QR image",
};

export const RECEIPT_IMAGE_LIMITS: ImageValidationOptions = {
  allowedMimes: ["image/png", "image/jpeg", "image/webp"],
  maxBytes: 4 * 1024 * 1024, // 4MB
  label: "Payment screenshot",
};

export const FEEDBACK_IMAGE_LIMITS: ImageValidationOptions = {
  allowedMimes: ["image/png", "image/jpeg", "image/webp", "image/gif"],
  maxBytes: 3 * 1024 * 1024, // 3MB each (9MB total across up to 3 files)
  label: "Feedback screenshot",
};
