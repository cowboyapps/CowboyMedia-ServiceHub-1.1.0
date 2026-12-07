import "./_group.css";
import "./_LatestFirst.css";
import { useState } from "react";
import {
  AlertTriangle, ArrowRight, Bell, ChevronDown, ChevronRight,
  Clock3, Gift, LifeBuoy, MessageSquare, Newspaper, Ticket, X,
} from "lucide-react";
import { formatDistance } from "date-fns";
import { Chrome } from "./_Chrome";
import {
  CUSTOMER, DEMO_CLOCK, DEMO_CLOCK_LABEL, INCIDENT, NEWS, PROMOTIONS, SERVICES,
  SERVICE_UPDATES, TICKETS, UNREAD_NEWS_IDS, UNREAD_SUPPORT_NOTIFICATIONS, UNREAD_UPDATE_IDS,
} from "./_data";

const relative = (value: string | Date) => formatDistance(new Date(value), DEMO_CLOCK, { addSuffix: true });
const serviceNames = new Map<string, string>(SERVICES.map((service) => [service.id, service.name] as const));
const easternTime = (value: string | Date, options?: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
    ...options,
  }).format(new Date(value));

function NewBadge() {
  return <span className="lf-new">New to you</span>;
}

function TimelineItem({ kind, title, meta, body, unread, onClick }: {
  kind: "incident" | "service" | "news";
  title: string;
  meta: string;
  body?: string;
  unread?: boolean;
  onClick: () => void;
}) {
  const Icon = kind === "incident" ? AlertTriangle : kind === "service" ? Bell : Newspaper;
  return (
    <button className={`lf-event lf-event-${kind}`} onClick={onClick}>
      <span className="lf-event-mark"><Icon size={15} aria-hidden="true" /></span>
      <span className="lf-event-copy">
        <span className="lf-event-meta">{kind === "incident" ? "Incident update" : kind === "service" ? "Service update" : "ServiceHub news"}<span>·</span>{meta}</span>
        <span className="lf-event-title">{title}{unread && <NewBadge />}</span>
        {body && <span className="lf-event-body">{body}</span>}
      </span>
      <ChevronRight className="lf-event-arrow" size={16} aria-hidden="true" />
    </button>
  );
}

function Content({ onDetail }: { onDetail: (title: string) => void }) {
  const [offerVisible, setOfferVisible] = useState(true);
  const [incidentOpen, setIncidentOpen] = useState(false);
  const [olderOpen, setOlderOpen] = useState(false);

  const timeline = [
    {
      key: "incident",
      kind: "incident" as const,
      createdAt: INCIDENT.latestAt,
      title: INCIDENT.latestMessage,
      meta: easternTime(INCIDENT.latestAt),
      body: undefined,
      onClick: () => onDetail("Latest incident update"),
    },
    ...SERVICE_UPDATES.map((update) => ({
      key: update.id,
      kind: "service" as const,
      createdAt: update.createdAt,
      title: update.title,
      meta: `${serviceNames.get(update.serviceId)} · ${easternTime(update.createdAt)}`,
      body: update.description,
      unread: UNREAD_UPDATE_IDS.has(update.id),
      onClick: () => onDetail(update.title),
    })),
    ...NEWS.map((story) => ({
      key: story.id,
      kind: "news" as const,
      createdAt: story.createdAt,
      title: story.title,
      meta: easternTime(story.createdAt),
      body: story.content,
      unread: UNREAD_NEWS_IDS.has(story.id),
      onClick: () => onDetail(story.title),
    })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const recent = timeline.slice(0, 4);
  const older = timeline.slice(4);

  return (
    <div className="lf-page">
      <header className="lf-greeting">
        <div><div className="af-kicker">Your ServiceHub</div><h1>Good afternoon, {CUSTOMER.firstName}</h1><p>Here’s what’s changed since your last visit.</p></div>
        <span className="lf-checked"><Clock3 size={13} />Checked {DEMO_CLOCK_LABEL}</span>
      </header>

      <section className="lf-incident" aria-label="Active service issue">
        <div className="lf-incident-top">
          <span className="lf-alert-icon"><AlertTriangle size={16} /></span>
          <div className="lf-incident-status"><strong>Active service issue · Identified</strong><span>Current status for your followed service</span></div>
          <button className="lf-disclosure" aria-label={incidentOpen ? "Collapse incident details" : "Expand incident details"} aria-expanded={incidentOpen} onClick={() => setIncidentOpen(!incidentOpen)}>
            <ChevronDown size={17} />
          </button>
        </div>
        <h2>{INCIDENT.title}</h2>
        <div className="lf-affected"><span>Affected service</span><b>{serviceNames.get(INCIDENT.serviceIds[0])}</b></div>
        <div className="lf-incident-quickfacts">
          <p><strong>Customer action</strong><span>No action needed.</span></p>
          <p className="lf-next"><strong>Next update estimated</strong><time dateTime={INCIDENT.nextUpdateAt}>{easternTime(INCIDENT.nextUpdateAt, { year: "numeric" })}</time></p>
        </div>
        {incidentOpen && <div className="lf-incident-detail">
          <p><strong>Customer summary</strong>{INCIDENT.customerSummary}</p>
          <p><strong>Reported</strong>{easternTime(INCIDENT.reportedAt, { year: "numeric" })}</p>
          <p><strong>Action detail</strong>{INCIDENT.customerActionDetail}</p>
        </div>}
        <div className="lf-incident-footer">
          <button onClick={() => onDetail(INCIDENT.title)}>Open full incident details <ArrowRight size={15} /></button>
          <span>1 active alert</span>
        </div>
      </section>
      <button className="lf-all-alerts" onClick={() => onDetail("All alerts")}>View all alerts <ChevronRight size={16} /></button>

      <section className="lf-stream" aria-label="Latest activity">
        <div className="lf-stream-head">
          <div><span className="lf-stream-eyebrow">A running record</span><h2>Latest activity</h2></div>
          <span className="lf-stream-count">{timeline.length} updates</span>
        </div>
        <div className="lf-timeline">
          <span className="lf-timeline-rail" aria-hidden="true" />
          {recent.map((item) => <TimelineItem key={item.key} kind={item.kind} title={item.title} meta={item.meta} body={item.body} unread={"unread" in item ? item.unread : false} onClick={item.onClick} />)}
          {olderOpen && older.map((item) => <TimelineItem key={item.key} kind={item.kind} title={item.title} meta={item.meta} body={item.body} unread={"unread" in item ? item.unread : false} onClick={item.onClick} />)}
        </div>
        {older.length > 0 && <button className="lf-older" aria-expanded={olderOpen} onClick={() => setOlderOpen(!olderOpen)}>
          {olderOpen ? "Show less" : `Earlier activity · ${older.length}`}<ChevronDown size={15} />
        </button>}
        <button className="lf-stream-link" onClick={() => onDetail("All service updates and news")}>Browse all updates and news <ArrowRight size={15} /></button>
      </section>

      <section className="lf-services">
        <div className="lf-section-heading"><div><span className="lf-stream-eyebrow">Service health</span><h2>Your services</h2></div><button onClick={() => onDetail("All services")}>See all <ArrowRight size={14} /></button></div>
        <div className="lf-service-list">
          {SERVICES.map((service) => {
            const degraded = service.status === "degraded";
            return <button className="lf-service" key={service.id} onClick={() => onDetail(service.name)}>
              <span className={`lf-status-dot ${degraded ? "is-warn" : "is-ok"}`} />
              <span>{service.name}</span>
              <b className={degraded ? "is-warn-text" : "is-ok-text"}>{degraded ? "Degraded" : "Operational"}</b>
              <ChevronRight size={15} />
            </button>;
          })}
        </div>
      </section>

      <section className="lf-support">
        <div className="lf-section-heading"><div><span className="lf-stream-eyebrow">When you need us</span><h2>Support</h2></div><button onClick={() => onDetail("Your support tickets")}>View tickets <ArrowRight size={14} /></button></div>
        <button className="lf-unread" onClick={() => onDetail("Unread support notifications")}>
          <span className="lf-support-mark"><MessageSquare size={16} /></span>
          <span><b>{UNREAD_SUPPORT_NOTIFICATIONS} unread support notifications</b><small>View your ticket updates</small></span>
          <ArrowRight size={15} />
        </button>
        {TICKETS.map((ticket) => <button className="lf-ticket" key={ticket.id} onClick={() => onDetail(ticket.subject)}>
          <span className="lf-ticket-mark"><Ticket size={15} /></span>
          <span className="lf-ticket-copy"><b>{ticket.subject}</b><small>{ticket.status} · Updated {easternTime(ticket.updatedAt)} · {relative(ticket.updatedAt)}</small></span>
          <ChevronRight size={15} />
        </button>)}
        <div className="lf-support-bottom"><LifeBuoy size={16} /><span>Need a hand?<small>Browse help or start a support request.</small></span><button onClick={() => onDetail("Contact support")}>Contact</button></div>
        <p className="lf-open-count">{TICKETS.length} open tickets</p>
      </section>

      {offerVisible && <section className="lf-offer">
        <span className="lf-offer-icon"><Gift size={17} /></span>
        <button className="lf-offer-copy" onClick={() => onDetail(PROMOTIONS[0].title)}>
          <span>Customer offer</span><b>{PROMOTIONS[0].title}</b><small>{PROMOTIONS[0].detail}</small>
        </button>
        <button className="lf-dismiss" aria-label="Dismiss customer offer" onClick={() => setOfferVisible(false)}><X size={17} /></button>
      </section>}

    </div>
  );
}

export function LatestFirst() {
  const [detail, setDetail] = useState<string | null>(null);
  return (
    <Chrome onDetail={setDetail}>
      <Content onDetail={setDetail} />
      {detail && <div className="orange-detail-backdrop" role="presentation" onClick={() => setDetail(null)}>
        <section className="orange-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="lf-detail-title" onClick={(event) => event.stopPropagation()}>
          <button className="orange-detail-close" aria-label="Close preview detail" onClick={() => setDetail(null)}><X size={18} /></button>
          <span className="af-kicker">Local preview</span>
          <h2 id="lf-detail-title">{detail}</h2>
          <p>This is a fixed demo dashboard. Navigation and account actions are disabled in the preview.</p>
          <button className="af-button orange-detail-done" onClick={() => setDetail(null)}>Close</button>
        </section>
      </div>}
    </Chrome>
  );
}
