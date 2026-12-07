import "./_group.css";
import "./_QuickBriefing.css";
import { useEffect, useState } from "react";
import {
  Activity, AlertTriangle, ArrowUpRight, Bell, Check, ChevronRight, Clock3,
  Gift, LifeBuoy, MessageSquare, Newspaper, Ticket, X,
} from "lucide-react";
import { format, formatDistance } from "date-fns";
import { Chrome } from "./_Chrome";
import {
  CUSTOMER, DEMO_CLOCK, INCIDENT, NEWS, PROMOTIONS, SERVICES, SERVICE_UPDATES,
  TICKETS, UNREAD_NEWS_IDS, UNREAD_SUPPORT_NOTIFICATIONS, UNREAD_UPDATE_IDS,
} from "./_data";

const relative = (value: string | Date) => formatDistance(new Date(value), DEMO_CLOCK, { addSuffix: true });
const serviceNames = new Map<string, string>(SERVICES.map((service) => [service.id, service.name] as const));

function SectionTitle({ icon: Icon, title, action, href }: {
  icon: typeof Bell; title: string; action: string; href: string;
}) {
  return (
    <div className="qb-section-head">
      <h2><Icon size={16} aria-hidden="true" />{title}</h2>
      <a href={href}>{action}<ArrowUpRight size={14} aria-hidden="true" /></a>
    </div>
  );
}

function NewLabel() {
  return <span className="qb-new">New to you</span>;
}

function DashboardBrief() {
  const [offerVisible, setOfferVisible] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <div className="qb-page" data-testid="dashboard-quick-briefing">
      <header className="qb-greeting">
        <div>
          <div className="qb-eyebrow">Your ServiceHub <span>·</span> Daily briefing</div>
          <h1>Good afternoon, {CUSTOMER.firstName}</h1>
          <p>Here’s what’s happening with your services.</p>
        </div>
      </header>

      <section className="qb-brief" aria-labelledby="qb-incident-title">
        <div className="qb-brief-top">
          <div className="qb-status-label"><span className="qb-status-mark"><AlertTriangle size={15} /></span>Active service issue</div>
          <span className="qb-identified"><span />Identified</span>
        </div>
        <a href={`/alerts/${INCIDENT.id}`} className="qb-incident-link" data-testid="hero-status">
          <h2 id="qb-incident-title">{INCIDENT.title}</h2>
        </a>
        <p className="qb-reported">Reported {relative(INCIDENT.reportedAt)} <span>·</span> Dec 7, 2026, 1:55 PM ET</p>

        <div className="qb-latest">
          <div className="qb-latest-heading">
            <span>Latest update</span>
            <time dateTime={INCIDENT.latestAt}>Dec 7, 2026 · 2:25 PM ET</time>
          </div>
          <p>{INCIDENT.latestMessage}</p>
        </div>

        <div className="qb-guidance">
          <div className="qb-guidance-item">
            <span className="qb-guidance-label">What’s affected</span>
            <strong>Live TV</strong>
            <p>{INCIDENT.customerSummary}</p>
          </div>
          <div className="qb-guidance-item qb-action-item">
            <span className="qb-guidance-label">What to do</span>
            <strong><Check size={15} aria-hidden="true" /> No action needed</strong>
            <p>{INCIDENT.customerActionDetail}</p>
          </div>
          <div className="qb-next-update">
            <Clock3 size={15} aria-hidden="true" />
            <span>Next update estimated</span>
            <time dateTime={INCIDENT.nextUpdateAt}>Dec 7, 2026 · 2:45 PM ET</time>
          </div>
        </div>
        <div className="qb-brief-footer">
          <a href={`/alerts/${INCIDENT.id}?latest=1`} className="qb-primary-link" data-testid="link-dashboard-status-details">
            View latest update <ChevronRight size={16} aria-hidden="true" />
          </a>
          <span>1 active alert</span>
        </div>
      </section>
      <a href="/alerts" className="qb-all-alerts" data-testid="link-view-all-alerts">
        <span>View all alerts <small>Your followed services are prioritized above. Browse incidents for every service.</small></span>
        <ChevronRight size={17} aria-hidden="true" />
      </a>

      <section className="qb-section qb-service-section">
        <SectionTitle icon={Activity} title="Service status" action="All services" href="/services" />
        <div className="qb-service-list">
          {SERVICES.map((service) => {
            const degraded = service.status === "degraded";
            return (
              <a href={`/services/${service.id}`} className="qb-service-row" key={service.id} data-testid={`service-row-${service.id}`}>
                <span className={`qb-service-indicator ${degraded ? "is-warn" : "is-ok"}`} />
                <span>{service.name}</span>
                <strong className={degraded ? "is-warn-text" : "is-ok-text"}>{degraded ? "Degraded" : "Operational"}</strong>
                <ChevronRight size={15} aria-hidden="true" />
              </a>
            );
          })}
        </div>
      </section>

      <section className="qb-section qb-updates-section">
        <SectionTitle icon={Bell} title="Recent service updates" action="All updates" href="/service-updates" />
        <div className="qb-feed">
          {SERVICE_UPDATES.map((update) => (
            <a href={`/service-updates?highlight=${update.id}`} className="qb-feed-row" key={update.id} data-testid={`update-row-${update.id}`}>
              <span className="qb-feed-dot" />
              <span className="qb-feed-copy">
                <span className="qb-feed-title">{update.title} {UNREAD_UPDATE_IDS.has(update.id) && <NewLabel />}</span>
                <span className="qb-feed-meta">{serviceNames.get(update.serviceId)} <span>·</span> {relative(update.createdAt)}</span>
                <span className="qb-feed-description">{update.description}</span>
              </span>
              <ChevronRight size={15} aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>

      <section className="qb-section qb-news-section">
        <SectionTitle icon={Newspaper} title="News" action="All news" href="/news" />
        <div className="qb-feed">
          {NEWS.map((story) => (
            <a href={`/news/${story.id}`} className="qb-feed-row" key={story.id} data-testid={`news-row-${story.id}`}>
              <span className="qb-feed-copy">
                <span className="qb-feed-title">{story.title} {UNREAD_NEWS_IDS.has(story.id) && <NewLabel />}</span>
                <span className="qb-feed-meta">{format(new Date(story.createdAt), "MMM d")}</span>
                <span className="qb-feed-description">{story.content}</span>
              </span>
              <ChevronRight size={15} aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>

      <section className="qb-section qb-support-section">
        <SectionTitle icon={LifeBuoy} title="Support" action="View tickets" href="/tickets" />
        <a href="/tickets" className="qb-unread" data-testid="link-dashboard-unread-tickets">
          <MessageSquare size={17} aria-hidden="true" />
          <span><strong>{UNREAD_SUPPORT_NOTIFICATIONS} unread support notifications</strong><small>View your ticket updates</small></span>
          <ChevronRight size={16} aria-hidden="true" />
        </a>
        <div className="qb-ticket-list">
          {TICKETS.map((ticket) => (
            <a href={`/tickets/${ticket.id}`} className="qb-ticket-row" key={ticket.id} data-testid={`ticket-row-${ticket.id}`}>
              <span className="qb-ticket-icon"><Ticket size={15} aria-hidden="true" /></span>
              <span className="qb-ticket-copy"><strong>{ticket.subject}</strong><small>Updated {relative(ticket.updatedAt)}</small></span>
              <span className="qb-ticket-status">{ticket.status}</span>
              <ChevronRight size={15} aria-hidden="true" />
            </a>
          ))}
        </div>
        <div className="qb-support-foot">
          <span>Need a hand? <small>Browse help or start a support request.</small></span>
          <a href="/tickets" data-testid="button-open-ticket">Contact</a>
        </div>
        <p className="qb-ticket-count">{TICKETS.length} open tickets</p>
      </section>

      {offerVisible && (
        <section className="qb-offer" aria-label="Customer offer">
          <div className="qb-offer-icon"><Gift size={17} aria-hidden="true" /></div>
          <div className="qb-offer-copy">
            <span className="qb-offer-label">Customer offer</span>
            {PROMOTIONS.map((promotion) => (
              <a href="/promotions" key={promotion.id} data-testid="banner-promotion">
                <strong>{promotion.title}</strong>
                <small>Terms apply</small>
              </a>
            ))}
          </div>
          <a className="qb-offer-link" href="/promotions" aria-label="See customer offers"><ChevronRight size={17} /></a>
          <button aria-label="Dismiss promotion banner" data-testid="button-dismiss-promo-banner" onClick={() => setOfferVisible(false)}><X size={16} /></button>
        </section>
      )}

      <button className="qb-detail-toggle" type="button" aria-expanded={detailsOpen} onClick={() => setDetailsOpen((open) => !open)}>
        <span><Clock3 size={13} aria-hidden="true" />Status checked just now · Dec 7, 2026, 2:30 PM ET</span>
        <span>{detailsOpen ? "Hide check details" : "About this check"}<ChevronRight size={14} className={detailsOpen ? "is-open" : ""} /></span>
      </button>
      {detailsOpen && <p className="qb-check-note">This is a fixed preview of the latest information available in your ServiceHub account.</p>}
    </div>
  );
}

export function QuickBriefing() {
  const [detail, setDetail] = useState<string | null>(null);

  useEffect(() => {
    if (!detail) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDetail(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detail]);

  return (
    <Chrome onDetail={setDetail}>
      <DashboardBrief />
      {detail && (
        <div className="orange-detail-backdrop" role="presentation" onClick={() => setDetail(null)}>
          <section className="orange-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="qb-detail-title" onClick={(event) => event.stopPropagation()}>
            <button className="orange-detail-close" aria-label="Close preview detail" onClick={() => setDetail(null)}><X size={18} /></button>
            <span className="af-kicker">Local preview</span>
            <h2 id="qb-detail-title">{detail}</h2>
            <p>This is a fixed demo dashboard. Navigation and account actions are disabled in the preview.</p>
            <button className="af-button orange-detail-done" onClick={() => setDetail(null)}>Close</button>
          </section>
        </div>
      )}
    </Chrome>
  );
}
