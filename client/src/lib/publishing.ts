export type PublishingResult = { publishing?: { saved: boolean; notifications: string; warnings: string[] }; id?: string };
export class UncertainPublishingError extends Error {}
class PublishingRejectedError extends Error {}

// Never automatically repeat a write. A read-only outcome check may recover a
// response lost after saving, using the same persisted server idempotency key.
export async function publishOnce(method: string, path: string, body: FormData | string, key: string): Promise<PublishingResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(path, {
      method, body, credentials: "include", signal: controller.signal,
      headers: { "Idempotency-Key": key, ...(typeof body === "string" ? { "Content-Type": "application/json" } : {}) },
    });
    const result = await res.json();
    if (!res.ok) {
      if (res.status >= 500 || res.status === 409) throw new UncertainPublishingError(result.message);
      throw new PublishingRejectedError(result.message || "Publication was rejected");
    }
    if (typeof result?.id !== "string") throw new UncertainPublishingError("The publishing response could not be confirmed");
    return result;
  } catch (error) {
    if (error instanceof PublishingRejectedError) throw error;
    const checkController = new AbortController();
    const checkTimer = setTimeout(() => checkController.abort(), 10_000);
    try {
      const check = await fetch(`/api/admin/publishing/${encodeURIComponent(key)}`, { credentials: "include", signal: checkController.signal }).catch(() => null);
      const outcome = check?.ok ? await check.json().catch(() => null) : null;
      if (outcome?.state === "done" && outcome.status >= 200 && outcome.status < 300 && typeof outcome.body?.id === "string") return outcome.body;
    } finally { clearTimeout(checkTimer); }
    throw new UncertainPublishingError("The saved result could not yet be confirmed. Publishing is locked to prevent a duplicate. Check the alert history before starting another post.");
  } finally { clearTimeout(timer); }
}

export function publishingFeedback(result: PublishingResult, silent?: boolean) {
  const notifications = result.publishing?.notifications;
  return result.publishing?.warnings?.length ? result.publishing.warnings.join(" ")
    : notifications === "incomplete" ? "Content saved. Some follow-up work could not be confirmed. Check its history; do not publish a duplicate."
    : (notifications ? notifications === "suppressed" : silent) ? "Content saved publicly. Notifications suppressed."
    : "Content saved. Eligible notifications requested; delivery is not confirmed.";
}
