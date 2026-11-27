import { z } from "zod";

/**
 * Admin Moderation Actions
 */
export const AdminActionEnum = z.enum(["APPROVE", "DEACTIVATE", "REVERT_PENDING"]);
export type AdminAction = z.infer<typeof AdminActionEnum>;

/**
 * Admin Moderation Action Request
 */
export const AdminModerationActionSchema = z.object({
  storeId: z.string().trim().min(1, "Store ID is required"),
  action: AdminActionEnum,
  reason: z.string().trim().max(300).optional().default(""),
  timestamp: z.number().int().positive(),
  signature: z.string().regex(/^[a-f0-9]{64}$/i, "Must be valid HMAC-SHA256 signature"),
});

export type AdminModerationActionInput = z.infer<typeof AdminModerationActionSchema>;

/**
 * Dynamic IP Self-Updater Request
 * Authenticated admin can add their current ISP / CGNAT IP
 */
export const AdminIpAllowlistSchema = z.object({
  ip: z.string().trim().min(7).max(45), // IPv4 or IPv6
  label: z.string().trim().max(100).optional().default("Dynamic Admin ISP"),
  recoveryToken: z.string().min(1, "Emergency Recovery Token or active session required"),
});

export type AdminIpAllowlistInput = z.infer<typeof AdminIpAllowlistSchema>;

