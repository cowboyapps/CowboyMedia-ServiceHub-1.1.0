import "./_group.css";
import "./_v11.css";
import { useRef } from "react";
import { Activity, AlertTriangle, ArrowDown, ArrowLeft, CheckCircle2, ChevronDown, Clock3, Info } from "lucide-react";
import { format } from "date-fns";
import { V11Chrome } from "./_V11Chrome";

// Sample data annotation: fictional alert and response-shaped timeline for a VOD playback issue.
const alert = {
  title: "VOD playback buffering on some titles",
  severity: "warning",
  status: "investigating",
  createdAt: new Date("2025-06-18T14:18:00"),
  description: "Some customers may notice buffering or slower starts on a selection of on-demand titles. Live TV and account services are operating normally. We’re investigating and will share what we learn here.",
  services: ["VOD playback", "Streaming"],
};
const updates = [
  { id: "au-3", status: "investigating", createdAt: new Date("2025-06-18T15:06:00"), title: "We’ve narrowed down the playback delay", message: "We’ve identified elevated response times affecting some VOD playback requests. Our team is reviewing the affected delivery path and working on a mitigation. Live TV continues to work normally." },
  { id: "au-2", status: "identified", createdAt: new Date("2025-06-18T14:42:00"), title: "We’re seeing slower starts on some titles", message: "We’ve confirmed reports of buffering on a selection of on-demand titles. The issue is limited to VOD playback; Live TV remains available." },
  { id: "au-1", status: "investigating", createdAt: new Date("2025-06-18T14:18:00"), title: "We’re investigating playback reports", message: "We’re looking into reports that some on-demand titles are taking longer to start." },
];

function AlertContent() {
  const latestRef = useRef<HTMLElement>(null);
  const older = updates.slice(1);
  return (
    <div className="v11-page sh-page">
      <a className="v11-back" href="/__mockup/preview/servicehub-v11/Dashboard"><ArrowLeft size={15} />Dashboard</a>
      <header className="v11-alert-heading">
        <div className="v11-eyebrow">Service incident <span className="v11-mono">· #{482}</span></div>
        <h1 data-testid="text-alert-title">{alert.title}</h1>
        <div className="v11-alert-tags">
          <span className="v11-chip warn"><AlertTriangle size={12} />Warning</span>
          <span className="v11-chip warn" data-testid="badge-alert-status">Investigating</span>
          {alert.services.map((service) => <span className="v11-chip live" key={service}>{service}</span>)}
        </div>
      </header>

      <details className="v11-disclosure" style={{ marginTop: 2 }}>
        <summary>Original report <span>Started {format(alert.createdAt, "MMM d")} <ChevronDown size={14} /></span></summary>
        <div className="v11-alert-summary">
          <p>{alert.description}</p>
          <footer><Clock3 size={12} style={{ verticalAlign: "middle" }} /> &nbsp;Reported {format(alert.createdAt, "MMM d, yyyy 'at' h:mm a")}</footer>
        </div>
      </details>

      <button type="button" className="v11-action-row" style={{ width: "100%", padding: "0 1px", border: 0, color: "hsl(var(--primary))", background: "transparent", fontSize: 11, fontWeight: 800, cursor: "pointer" }}
        data-testid="button-view-latest-update" onClick={() => latestRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
        <ArrowDown size={15} /> Jump to latest update <ChevronDown size={14} />
      </button>

      <section className="v11-panel" aria-label="Latest incident update">
        <h2 className="v11-panel-title"><span style={{ display: "flex", alignItems: "center", gap: 8 }}><Activity size={15} color="hsl(var(--primary))" />Incident updates</span><span className="v11-chip live">3 updates</span></h2>
        <article className="v11-latest-box" ref={latestRef} data-testid="alert-update-au-3">
          <div className="v11-latest-top">
            <span className="v11-chip live"><CheckCircle2 size={12} />Latest update</span>
            <span className="v11-chip warn">Investigating</span>
          </div>
          <h2>{updates[0].title}</h2>
          <p data-testid="text-alert-update-message-au-3">{updates[0].message}</p>
          <time>{format(updates[0].createdAt, "MMM d 'at' h:mm a")}</time>
        </article>

        <details className="v11-disclosure">
          <summary>Earlier updates <span>{older.length} updates <ChevronDown size={14} /></span></summary>
          <div>
            {older.map((update, index) => (
              <article className="v11-secondary-update" key={update.id} data-testid={`alert-update-${update.id}`}>
                <span className="v11-timeline-dot" style={index === 0 ? { borderColor: "hsl(var(--sh-warning-text))" } : undefined} />
                <div style={{ minWidth: 0 }}>
                  <span className={`v11-chip ${update.status === "identified" ? "warn" : "live"}`}>{update.status === "identified" ? <Info size={11} /> : <AlertTriangle size={11} />}{update.status === "identified" ? "Identified" : "Investigating"}</span>
                  <time>{format(update.createdAt, "MMM d, yyyy 'at' h:mm a")}</time>
                  <strong style={{ display: "block", marginTop: 7, fontSize: 11 }}>{update.title}</strong>
                  <p>{update.message}</p>
                </div>
              </article>
            ))}
          </div>
        </details>
      </section>
      <div className="v11-support-note" style={{ marginTop: 12 }}><CheckCircle2 size={14} /> There’s nothing you need to change in your account. We’ll update this page as we learn more.</div>
      <div className="v11-footer-note">Status information is current as of {format(updates[0].createdAt, "h:mm a")}.</div>
    </div>
  );
}

export function Alert() {
  return <V11Chrome page="Alert"><AlertContent /></V11Chrome>;
}
