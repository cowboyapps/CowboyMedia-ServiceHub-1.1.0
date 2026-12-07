import { RichTextContent } from "@/components/rich-text-content";
import type { IncidentFields } from "./incident-information-fields";
import { publishingFeedback, type PublishingResult } from "@/lib/publishing";

export function PublishingPreview({ kind, title, message, services, silent, sendPush = true, sendEmail = true, attachment, information, status }: {
  kind: string; title?: string; message: string; services: string[]; silent?: boolean; sendPush?: boolean; sendEmail?: boolean; attachment?: string; information?: IncidentFields; status?: string;
}) {
  return <details className="rounded-md border p-3" data-testid="publishing-preview">
    <summary className="cursor-pointer text-sm font-medium">Review before publishing</summary>
    <div className="mt-3 space-y-2 break-words text-sm">
      <p><strong>{kind}</strong>{title ? `: ${title}` : ""}</p>
      <p>Affected services: {services.join(", ") || "Select a service"}</p>
      {status && <p>Status: {status}</p>}
      <RichTextContent content={message || "A status-only timeline note will be recorded."} />
      {information && <div className="space-y-2">
        {information.customerSummary && <p>Customer summary: {information.customerSummary}</p>}
        <p>Customer action: {information.customerAction === "none" ? "No action needed" : information.customerAction === "required" ? information.customerActionDetail : "No specific action has been provided."}</p>
        {information.nextUpdateAt && <p>Next-update estimate: {new Date(information.nextUpdateAt).toLocaleString(undefined, { timeZoneName: "short" })}{new Date(information.nextUpdateAt).getTime() <= Date.now() ? " — estimate elapsed" : ""}</p>}
      </div>}
      {attachment && <p>Attachment: {attachment}</p>}
      <p>{silent ? "Silent: content is saved publicly. No push, email, in-app, Discord or Telegram notifications are requested." : `Notifications requested: ${[sendPush && "push", sendEmail && "email", "in-app and configured Discord / Telegram channels"].filter(Boolean).join(", ")}.`}</p>
      {!silent && <p className="text-muted-foreground">Subscriptions, recipient preferences, quiet hours, actor exclusions and channel settings still apply. A request is not proof of delivery.</p>}
    </div>
  </details>;
}

export function PublishingOutcome({ result }: { result: PublishingResult | null }) {
  if (!result) return null;
  return <div role="status" className="rounded-md border p-3 text-sm space-y-1" data-testid="publishing-outcome">
    <p className="font-semibold">Content saved</p>
    <p>{publishingFeedback(result, result.publishing?.notifications === "suppressed")}</p>
    {result.publishing?.warnings?.length ? <p>Do not publish the same content again. The saved post remains in its history.</p> : null}
  </div>;
}
