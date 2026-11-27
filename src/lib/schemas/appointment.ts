import { z } from "zod";
import { phoneSchema } from "./store";
import { RECEIPT_IMAGE_LIMITS, validateImageDataUrl } from "@/lib/security/imageValidation";

/**
 * Plaintext Consumer Appointment Model (Validated in customer browser before E2EE encryption)
 */
export const ConsumerAppointmentPlaintextSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name cannot exceed 100 characters")
    .transform((val) => val.replace(/<[^>]*>/g, "")),
  contactNumber: phoneSchema,
  email: z.string().trim().email("Please provide a valid email").toLowerCase(),
  requestedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be formatted as YYYY-MM-DD"),
  requestedTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Time must be formatted as HH:mm"),
  partySize: z.coerce.number().int().min(1, "Party size must be at least 1").max(50, "Max party size is 50").default(1),
  notes: z
    .string()
    .trim()
    .max(500, "Notes cannot exceed 500 characters")
    .transform((val) => val.replace(/<[^>]*>/g, ""))
    .optional()
    .default(""),
});

export type ConsumerAppointmentPlaintext = z.infer<typeof ConsumerAppointmentPlaintextSchema>;

/**
 * Encrypted Appointment Submission Model (Relayed to CXVRE reservation endpoint)
 * Contains zero unencrypted consumer PII.
 */
export const EncryptedAppointmentSubmissionSchema = z.object({
  storeId: z.string().trim().min(1, "Store ID is required"),
  encryptedData: z.string().trim().min(10, "Valid ciphertext required"),
  encryptedKey: z.string().trim().min(50, "Valid encrypted key envelope required"),
  iv: z.string().trim().min(8, "Valid IV required"),
  consentHash: z.string().regex(/^[a-f0-9]{64}$/i, "Must be a 64-char SHA-256 consent hash"),
  consentTimestamp: z.number().int().positive(),
  clickwrapConsented: z.literal(true, {
    message: "You must consent to direct transmission under RA 8792/10173/11967",
  }),
  customerEmail: z.string().trim().email().toLowerCase().optional(),
  partySize: z.coerce.number().int().min(1).max(50).optional(),
  notes: z.string().trim().max(500).optional(),
  requestedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  requestedTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).optional(),
  turnstileToken: z.string().optional(),
  reservationCode: z.string().optional(),
  reserveeEncryptedData: z.string().optional(),
  reserveeIv: z.string().optional(),
  reserveeSalt: z.string().optional(),
  paymentReceiptData: z
    .string()
    .trim()
    .max(5_800_000)
    .optional()
    .or(z.literal(""))
    .superRefine((val, ctx) => {
      if (!val) return;
      const checked = validateImageDataUrl(val, RECEIPT_IMAGE_LIMITS);
      if (!checked.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: checked.error || "Invalid payment screenshot image.",
        });
      }
    }),
});

export type EncryptedAppointmentSubmission = z.infer<typeof EncryptedAppointmentSubmissionSchema>;

export type AppointmentStatus =
  | "PENDING"
  | "CONFIRMED"
  | "RESCHEDULED"
  | "CANCELLED"
  | "COMPLETED";

export type VerificationStep =
  | "ARRIVED"
  | "CODE_VERIFIED"
  | "SEATED"
  | "COMPLETED";

/**
 * Generates a high-entropy, human-readable 16-character alphanumeric Reservation Code
 * Format: CXV-XXXX-XXXX-XXXX using unambiguous characters
 */
export function generate16CharReservationCode(): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let randomBytes: Uint8Array;
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    randomBytes = crypto.getRandomValues(new Uint8Array(12));
  } else {
    // Fallback for non-browser environments if crypto.getRandomValues is unavailable
    const nodeCrypto = require("crypto");
    randomBytes = nodeCrypto.randomBytes(12);
  }

  let p1 = "";
  let p2 = "";
  let p3 = "";
  for (let i = 0; i < 4; i++) p1 += chars[randomBytes[i] % chars.length];
  for (let i = 4; i < 8; i++) p2 += chars[randomBytes[i] % chars.length];
  for (let i = 8; i < 12; i++) p3 += chars[randomBytes[i] % chars.length];

  return `CXV-${p1}-${p2}-${p3}`;
}

/**
 * Ephemeral Appointment Record in Transient Buffer
 */
export interface EphemeralAppointmentRecord {
  id: string;
  storeId: string;
  encryptedData: string;
  encryptedKey: string;
  iv: string;
  consentHash: string;
  consentTimestamp: number;
  isAcknowledged: boolean;
  createdAt: number;
  expiresAt: number; // Max 72-hour hard TTL
  status?: AppointmentStatus;
  verificationStep?: VerificationStep;
  rescheduledDate?: string;
  rescheduledTime?: string;
  partySize?: number;
  notes?: string;
  merchantNotes?: string;
  customerEmail?: string;
  completedAt?: number;
  // Dual-Party Reservee Decryption Envelope
  reserveeEncryptedData?: string;
  reserveeIv?: string;
  reserveeSalt?: string;
  // Direct QR Reservation Fee Payment Proof (auto-purged after visit completes/cancels/expires)
  paymentReceiptData?: string;
  paymentVerified?: boolean;
  paymentVerifiedAt?: number;
}

/**
 * Customer Self-Service Appointment Action Schema
 */
export const CustomerManageAppointmentSchema = z.object({
  referenceCode: z
    .string()
    .trim()
    .min(5, "Reference code is required")
    .max(50),
  action: z.enum(["LOOKUP", "CANCEL", "UPDATE_DETAILS"]),
  cancellationReason: z.string().trim().max(300).optional(),
  requestedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be formatted as YYYY-MM-DD")
    .optional(),
  requestedTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Time must be formatted as HH:mm")
    .optional(),
  partySize: z.coerce.number().int().min(1).max(50).optional(),
  notes: z.string().trim().max(500).optional(),
});
export type CustomerManageAppointmentInput = z.infer<typeof CustomerManageAppointmentSchema>;
