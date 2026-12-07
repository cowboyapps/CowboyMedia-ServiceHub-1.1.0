import { z } from "zod";

export const createAlertSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().min(1, "Description is required").refine(
    val => val.replace(/<[^>]*>/g, "").trim().length > 0, "Description is required"),
  severity: z.string().default("warning"),
  status: z.string().default("investigating"),
  serviceImpact: z.string().default("degraded"),
  serviceIds: z.array(z.string()).min(1, "Select at least one service"),
  sendPush: z.boolean().default(true),
  sendEmail: z.boolean().default(true),
  silent: z.boolean().default(false),
});

export const addUpdateSchema = z.object({
  // Silent status-only updates receive a status note at submit time.
  message: z.string().default(""),
  status: z.string().min(1, "Status is required"),
  severity: z.string().default("no_change"),
  serviceImpact: z.string().default("no_change"),
  sendPush: z.boolean().default(true),
  sendEmail: z.boolean().default(true),
  silent: z.boolean().default(false),
}).superRefine((data, context) => {
  if (!data.silent && data.message.replace(/<[^>]*>/g, "").trim().length === 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["message"], message: "Message is required (or enable 'Send silently' for a status-only change)" });
  }
});

// Resolution remains a separate, explicitly confirmed action.
export const ALERT_ACTIVE_STATUSES = ["investigating", "identified", "monitoring"] as const;
export const ALERT_STATUS_LABELS: Record<string, string> = {
  investigating: "Investigating", identified: "Identified", monitoring: "Monitoring", resolved: "Resolved",
};
export const ALERT_SEVERITY_LABELS: Record<string, string> = { info: "Info", warning: "Warning", critical: "Critical" };
export const ALERT_STATUS_COLORS: Record<string, string> = {
  investigating: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20",
  identified: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
  monitoring: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
  resolved: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
};
