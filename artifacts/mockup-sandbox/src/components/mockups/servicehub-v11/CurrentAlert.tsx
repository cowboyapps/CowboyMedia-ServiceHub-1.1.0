import "./_group.css";
import { Activity, AlertTriangle, ArrowDown, ArrowLeft, CheckCircle, Clock, Info } from "lucide-react";
import { format } from "date-fns";
import { CurrentChrome } from "./_CurrentChrome";

// Sample data annotation: fictional response-shaped service alert and timeline updates.
const alert = {
  id: "alert-482", title: "Elevated latency on customer portal", severity: "warning", status: "investigating",
  description: "Some customers may experience slower page loads or intermittent timeouts when accessing the Customer Portal. Our engineering team is investigating the cause and will post another update as soon as we have more information.",
  createdAt: new Date("2025-06-18T14:18:00"), services: ["Customer Portal", "Account Services"],
};
const updates = [
  { id: "au-3", status: "investigating", createdAt: new Date("2025-06-18T15:06:00"), message: "We have identified elevated database response times affecting a portion of portal requests. The team is reviewing the affected queries and applying mitigations." },
  { id: "au-2", status: "identified", createdAt: new Date("2025-06-18T14:42:00"), message: "We are seeing increased response times in the portal. Other services remain operational while we investigate." },
  { id: "au-1", status: "investigating", createdAt: new Date("2025-06-18T14:18:00"), message: "We are investigating reports of slower portal page loads." },
];
const statusPill: Record<string, string> = {
  investigating: "bg-status-away/15 text-status-away", identified: "bg-status-away/15 text-status-away",
  monitoring: "bg-primary/15 text-primary", resolved: "bg-status-online/15 text-status-online",
};
const statusLabel: Record<string, string> = { investigating: "Investigating", identified: "Identified", monitoring: "Monitoring", resolved: "Resolved" };
function StatusIcon({ status }: { status: string }) {
  if (status === "resolved") return <CheckCircle className="w-5 h-5 text-status-online" />;
  if (status === "investigating") return <AlertTriangle className="w-5 h-5 text-status-away" />;
  if (status === "identified") return <Info className="w-5 h-5 text-primary" />;
  return <Clock className="w-5 h-5 text-muted-foreground" />;
}

function AlertContent() {
  const severityPillCls = "bg-status-away/15 text-status-away";
  const severityLabel = alert.severity === "warning" ? "Warning" : alert.severity === "critical" ? "Critical" : "Info";
  const latestUpdate = updates[0];
  return (
    <div className="sh-page flex-1 space-y-6">
      <a href="/alerts" className="inline-flex items-center text-sm text-muted-foreground"><span className="mr-2 inline-flex h-8 items-center gap-1 rounded-md px-3 hover:bg-accent"><ArrowLeft className="w-4 h-4" />Back to Alerts</span></a>
      <section className="sh-panel rounded-xl border border-card-border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-card/50">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-1.5">
              <h1 className="sh-page-title text-xl font-bold" data-testid="text-alert-title">{alert.title}</h1>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${severityPillCls}`}>{severityLabel}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusPill[alert.status]}`} data-testid="badge-alert-status">{statusLabel[alert.status]}</span>
                {alert.services.map((name, index) => <span key={index} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground" data-testid={`badge-alert-service-${index}`}>{name}</span>)}
              </div>
            </div>
            <button type="button" className="min-h-11 sm:min-h-8 inline-flex items-center gap-2 rounded-md px-3 text-primary hover:bg-accent" data-testid="button-view-latest-update"><ArrowDown className="h-4 w-4" aria-hidden="true" />View latest update</button>
          </div>
        </div>
        <div className="px-4 py-4 space-y-4">
          <div className="text-sm leading-relaxed" data-testid="text-alert-description"><p>{alert.description}</p></div>
          <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap pt-2">
            <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" />Created {format(alert.createdAt, "MMM d, yyyy 'at' h:mm a")}</span>
          </div>
        </div>
      </section>
      <section className="sh-panel rounded-xl border border-card-border bg-card overflow-hidden">
        <div className="sh-section-head flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-sm font-semibold flex items-center gap-3"><span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary"><Activity className="h-[18px] w-[18px]" /></span>Updates Timeline</h2>
        </div>
        <ul className="divide-y divide-border">
          {updates.map((update) => (
            <li key={update.id} className="px-4 py-4 flex gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" data-testid={`alert-update-${update.id}`}>
              <div className="mt-0.5 shrink-0"><StatusIcon status={update.status} /></div>
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusPill[update.status]}`} data-testid={`badge-alert-update-status-${update.id}`}>{statusLabel[update.status]}</span>
                  {update.id === latestUpdate.id && <span className="inline-flex shrink-0 items-center rounded-full bg-status-online/15 px-2.5 py-0.5 text-xs font-semibold text-status-online" data-testid="badge-alert-latest">Latest</span>}
                  <span className="text-xs text-muted-foreground">{format(update.createdAt, "MMM d, yyyy 'at' h:mm a")}</span>
                </div>
                <p className="text-sm leading-relaxed" data-testid={`text-alert-update-message-${update.id}`}>{update.message}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function CurrentAlert() {
  return <CurrentChrome page="Current alert detail"><AlertContent /></CurrentChrome>;
}
