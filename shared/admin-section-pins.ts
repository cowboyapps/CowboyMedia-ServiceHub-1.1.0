import { z } from "zod";

export const MAX_ADMIN_SECTION_PINS = 6;
export const adminSectionIdSchema = z.enum([
  "overview", "users", "services", "alerts", "news", "promotions", "messages",
  "quick-responses", "service-updates", "reports-requests", "email-templates",
  "notification-templates", "downloads", "support-tickets", "admin-chat",
  "chat-admin", "monitoring", "logs", "error-log", "telegram", "discord",
  "whmcs", "billing-dashboard", "business-hours", "support-away",
  "ticket-auto-close", "announcements", "knowledge-base", "online-users",
  "admin-management", "deploy", "changelog",
]);

// No arbitrary account IDs, labels, navigation URLs, or permissions are accepted.
export const adminSectionPinsSchema = z.object({
  enabled: z.boolean(),
  pins: z.array(adminSectionIdSchema).max(MAX_ADMIN_SECTION_PINS)
    .refine(pins => new Set(pins).size === pins.length, "Shortcuts must be unique"),
}).strict();
export type AdminSectionPins = z.infer<typeof adminSectionPinsSchema>;
