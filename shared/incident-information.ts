import { z } from "zod";

// Guidance is always authored, never inferred from incident status.
export const incidentInformationSchema = z.object({
  customerSummary: z.string().trim().max(280).nullable().optional(),
  customerAction: z.enum(["unspecified", "none", "required"]).nullable().optional(),
  customerActionDetail: z.string().trim().max(500).nullable().optional(),
  nextUpdateAt: z.string().datetime({ offset: true }).nullable().optional(),
}).superRefine((value, ctx) => {
  if (value.customerAction === "required" && !value.customerActionDetail?.trim()) {
    ctx.addIssue({ code: "custom", path: ["customerActionDetail"], message: "Explain the required customer action" });
  }
});

type Information = {
  customerSummary?: string | null;
  customerAction?: string | null;
  customerActionDetail?: string | null;
  nextUpdateAt?: Date | string | null;
};

export function recordedIncidentInformation(source: Information) {
  return {
    summary: source.customerSummary || null,
    action: source.customerAction || "unspecified",
    actionDetail: source.customerActionDetail || null,
    nextUpdateAt: source.nextUpdateAt || null,
  };
}

export function currentIncidentInformation(original: Information & { status?: string }, latest?: Information | null) {
  // Never destroy authored history to suppress stale current instructions.
  // A later event supersedes ALL original guidance, even when it has none.
  return recordedIncidentInformation(original.status === "resolved" ? {} : latest ?? original);
}

export const INCIDENT_STARTERS = [
  { label: "Investigation continues", message: "<p>We are continuing to investigate this issue.</p>" },
  { label: "Work continues", message: "<p>Work on this issue is continuing. Please see the current status above.</p>" },
  { label: "Monitoring", message: "<p>We are monitoring service performance.</p>" },
] as const;
