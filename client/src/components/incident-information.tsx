import { currentIncidentInformation, recordedIncidentInformation } from "@shared/incident-information";
import type { AlertUpdate, ServiceAlertWithServices } from "@shared/schema";
import { useEffect, useState } from "react";

export function IncidentInformation({ alert, latest }: { alert: ServiceAlertWithServices; latest?: AlertUpdate }) {
  const info = currentIncidentInformation(alert, latest);
  const [, refreshEstimate] = useState(0);
  useEffect(() => {
    if (!info.nextUpdateAt) return;
    const delay = new Date(info.nextUpdateAt).getTime() - Date.now();
    if (!Number.isFinite(delay) || delay <= 0 || delay > 2_147_483_000) return;
    const timer = setTimeout(() => refreshEstimate(value => value + 1), delay + 10);
    return () => clearTimeout(timer);
  }, [info.nextUpdateAt]);
  const next = info.nextUpdateAt ? new Date(info.nextUpdateAt) : null;
  return <div className="space-y-2 break-words text-sm" data-testid="incident-information">
    {info.summary && <p><strong>Customer summary: </strong>{info.summary}</p>}
    <p><strong>Customer action: </strong>{info.action === "none" ? "No action needed." : info.action === "required" ? info.actionDetail : "No specific action has been provided."}</p>
    {info.action === "none" && info.actionDetail && <p>{info.actionDetail}</p>}
    {alert.status !== "resolved" && next && Number.isFinite(next.getTime()) && <p>
      <strong>{next.getTime() <= Date.now() ? "Next-update estimate elapsed: " : "Next update estimated: "}</strong>
      <time dateTime={next.toISOString()}>{next.toLocaleString(undefined, { timeZoneName: "short" })}</time>
      {next.getTime() <= Date.now() && " — a newer estimate has not been provided."}
    </p>}
  </div>;
}

export function HistoricalIncidentInformation({ record }: { record: ServiceAlertWithServices | AlertUpdate }) {
  const info = recordedIncidentInformation(record);
  if (!info.summary && info.action === "unspecified" && !info.actionDetail && !info.nextUpdateAt) return null;
  const estimate = info.nextUpdateAt ? new Date(info.nextUpdateAt) : null;
  return <aside className="space-y-1 rounded-md border p-3 text-xs text-muted-foreground break-words" data-testid="historical-incident-information" aria-label="Historical customer explanation">
    <p className="font-medium">Historical customer explanation — not current instructions</p>
    {info.summary && <p><strong>Recorded summary: </strong>{info.summary}</p>}
    {info.action !== "unspecified" && <p><strong>Recorded action: </strong>{info.action === "none" ? "No action was needed." : "Action was required."}</p>}
    {info.actionDetail && <p><strong>Recorded action details: </strong>{info.actionDetail}</p>}
    {estimate && Number.isFinite(estimate.getTime()) && <p><strong>Recorded estimate: </strong><time dateTime={estimate.toISOString()}>{estimate.toLocaleString(undefined, { timeZoneName: "short" })}</time></p>}
  </aside>;
}
