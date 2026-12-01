import "./_group.css";
import "./_v11.css";
import { Activity, ArrowRight, Bell, Check, ChevronRight, Clock3, LifeBuoy, Newspaper, Ticket } from "lucide-react";
import { format, formatDistance } from "date-fns";
import { V11Chrome } from "./_V11Chrome";

// Sample data annotation: fictional subscriber account and service health state.
const now = new Date("2025-06-18T15:30:00");
const relative = (date: string) => formatDistance(new Date(date), now, { addSuffix: true });
const services = [
  { id: "vod", name: "VOD playback", buckets: ["up","up","up","up","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial","partial"], status: "Degraded" },
  { id: "live", name: "Live TV", buckets: Array(30).fill("up"), status: "Operational" },
  { id: "account", name: "Account & billing", buckets: Array(30).fill("up"), status: "Operational" },
];
const updates = [
  { title: "Playback buffering on some on-demand titles", date: "2025-06-18T15:06:00", description: "We’ve identified a delay affecting VOD playback on some devices. Our team is working on a fix; Live TV remains available." },
  { title: "June viewing guide is here", date: "2025-06-16T10:00:00", description: "A hand-picked list of new arrivals and returning favorites, ready for your next night in." },
];
const previewBase = "/__mockup/preview/servicehub-v11";

function DashboardContent() {
  return (
    <div className="v11-page" data-testid="dashboard-alert-first">
      <div style={{ padding: "1px 1px 0" }}>
        <div className="v11-eyebrow">Your ServiceHub</div>
        <h1 className="v11-page-title" data-testid="text-dashboard-title">Good afternoon, Jordan</h1>
        <div className="v11-subtle" style={{ marginTop: 5, fontSize: 11 }}>Here’s what’s happening with your account.</div>
      </div>

      <section className="v11-hero" aria-label="Active service alert">
        <div className="v11-hero-label"><Activity size={14} aria-hidden="true" /> Service alert <span className="v11-chip warn">Investigating</span></div>
        <a href={`${previewBase}/Alert`} data-testid="hero-status">
          <h2>Some on-demand titles may buffer</h2>
        </a>
        <p>We’re looking into slower VOD playback on some devices. Live TV is working normally.</p>
        <a className="v11-hero-meta" href={`${previewBase}/Alert`} data-testid="link-dashboard-status-details">
          <span>Latest update {relative("2025-06-18T15:06:00")}</span><span style={{ marginLeft: "auto", color: "hsl(var(--primary))", fontWeight: 800 }}>Read update <ArrowRight size={13} style={{ verticalAlign: "middle" }} /></span>
        </a>
      </section>

      <a href={`${previewBase}/Alert`} className="v11-update" data-testid="update-row-vod">
        <div className="v11-update-top"><span>Latest update</span><span className="v11-mono" style={{ marginLeft: "auto", fontSize: 9, letterSpacing: 0, textTransform: "none" }}>3:06 PM</span></div>
        <h2>We’ve narrowed down the playback delay</h2>
        <p>Our team is reviewing a VOD playback issue. We’ll post here when we know more.</p>
        <span style={{ display: "block", marginTop: 9, color: "hsl(var(--primary))", fontSize: 10, fontWeight: 800 }}>Full incident details <ArrowRight size={12} style={{ verticalAlign: "middle" }} /></span>
      </a>

      <section className="v11-panel" style={{ marginTop: 14 }}>
        <h2 className="v11-panel-title"><span style={{ display: "flex", alignItems: "center", gap: 8 }}><Activity size={15} color="hsl(var(--primary))" />Service status</span><a className="v11-link" href={`${previewBase}/Alert`}>View alert</a></h2>
        {services.map((service) => (
          <div className="v11-service-row" key={service.id}>
            <div className="v11-service-line">
              <span className="v11-service-dot" style={service.status === "Degraded" ? { background: "hsl(var(--sh-warning-text))", boxShadow: "0 0 0 4px hsl(38 88% 68% / .11)" } : undefined} />
              <span className="v11-service-name">{service.name}</span>
              <span className={`v11-chip ${service.status === "Degraded" ? "warn" : "ok"}`}>{service.status}</span>
            </div>
          </div>
        ))}
        <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 0 12px", color: "hsl(var(--muted-foreground))", fontSize: 9 }}>
          <Clock3 size={12} /> Status checked {relative("2025-06-18T15:27:00")}
        </div>
      </section>

      <section className="v11-panel">
        <h2 className="v11-panel-title"><span style={{ display: "flex", alignItems: "center", gap: 8 }}><Ticket size={15} color="hsl(var(--primary))" />Your support</span><a className="v11-link" href={`${previewBase}/Ticket`}>Open ticket</a></h2>
        <a href={`${previewBase}/Ticket`} className="v11-action-row" data-testid="ticket-row-T-2056">
          <span style={{ display: "grid", placeItems: "center", width: 29, height: 29, borderRadius: 9, color: "hsl(var(--primary))", background: "hsl(var(--primary) / .12)" }}><LifeBuoy size={15} /></span>
          <span style={{ minWidth: 0, flex: 1, fontSize: 11, fontWeight: 750 }}>Fire TV keeps returning to the home screen<small style={{ display: "block", marginTop: 3, color: "hsl(var(--muted-foreground))", fontSize: 9, fontWeight: 500 }}>Ticket T-2056 · Updated {relative("2025-06-18T14:22:00")}</small></span>
          <span className="v11-chip live">Open</span><ChevronRight size={15} />
        </a>
        <div className="v11-support-note"><Check size={14} /> A support specialist is following up on your Fire TV issue.</div>
      </section>

      <section className="v11-panel">
        <h2 className="v11-panel-title"><span style={{ display: "flex", alignItems: "center", gap: 8 }}><Bell size={15} color="hsl(var(--primary))" />Service updates</span><a className="v11-link" href={`${previewBase}/Alert`}>All updates</a></h2>
        {updates.map((item) => <a href={`${previewBase}/Alert`} className="v11-news-row" key={item.title}>
          <h3>{item.title}<ChevronRight size={13} style={{ float: "right", color: "hsl(var(--muted-foreground))" }} /></h3>
          <p>{item.description}</p>
          <span className="v11-subtle" style={{ display: "block", marginTop: 5, fontSize: 9 }}>{format(new Date(item.date), "MMM d")} · VOD playback</span>
        </a>)}
      </section>

      <section className="v11-panel">
        <h2 className="v11-panel-title"><span style={{ display: "flex", alignItems: "center", gap: 8 }}><Newspaper size={15} color="hsl(var(--primary))" />From CowboyMedia</span><span className="v11-eyebrow" style={{ fontSize: 8 }}>For you</span></h2>
        <div className="v11-news-row"><h3>June viewing guide: stories worth staying in for</h3><p>Fresh premieres, returning favorites, and a few picks you may have missed.</p><span className="v11-subtle" style={{ display: "block", marginTop: 5, fontSize: 9 }}>June 16 · 4 min read</span></div>
        <div className="v11-news-row"><h3>New this month on CowboyMedia</h3><p>See what’s arriving across movies, series, and live events.</p></div>
      </section>
      <div className="v11-footer-note"><Clock3 size={11} style={{ verticalAlign: "middle" }} /> &nbsp;Service status checked {relative("2025-06-18T15:27:00")}</div>
    </div>
  );
}

export function Dashboard() {
  return <V11Chrome page="Dashboard"><DashboardContent /></V11Chrome>;
}
