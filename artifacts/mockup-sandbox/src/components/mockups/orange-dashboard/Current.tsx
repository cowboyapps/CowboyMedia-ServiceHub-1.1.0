import "./_group.css";
import { useState, type ReactNode } from "react";
import {
  Activity, AlertTriangle, ArrowRight, Bell, ChevronRight, Clock3, Gift,
  LifeBuoy, MessageSquare, Newspaper, Ticket, X,
} from "lucide-react";
import { format, formatDistance } from "date-fns";
import { Chrome } from "./_Chrome";
import {
  CUSTOMER, DEMO_CLOCK, INCIDENT, NEWS, PROMOTIONS, SERVICES, SERVICE_UPDATES,
  TICKETS, UNREAD_NEWS_IDS, UNREAD_SUPPORT_NOTIFICATIONS, UNREAD_UPDATE_IDS,
} from "./_data";

const relative = (value: string | Date) => formatDistance(new Date(value), DEMO_CLOCK, { addSuffix: true });
const serviceNames = new Map<string, string>(SERVICES.map((service) => [service.id, service.name] as const));

function Section({ title, icon: Icon, href, action = "View all", children, testId }: {
  title: string; icon: typeof Bell; href: string; action?: string; children: ReactNode; testId?: string;
}) {
  return (
    <section className="af-card">
      <div className="af-section-head">
        <h2 className="af-section-heading"><Icon size={15} aria-hidden="true" />{title}</h2>
        <a className="af-small-link" href={href} data-testid={testId}>{action}</a>
      </div>
      {children}
    </section>
  );
}

function NewBadge() {
  return <span className="rounded-full bg-status-busy px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white shrink-0">New to you</span>;
}

function IncidentInformation() {
  return (
    <div className="space-y-2 break-words text-sm orange-incident-information" data-testid="incident-information">
      <p><strong>Customer summary: </strong>{INCIDENT.customerSummary}</p>
      <p><strong>Customer action: </strong>No action needed.</p>
      <p>{INCIDENT.customerActionDetail}</p>
      <p><strong>Next update estimated: </strong><time dateTime={INCIDENT.nextUpdateAt}>Dec 7, 2026, 2:45 PM ET</time></p>
    </div>
  );
}

function DashboardContent() {
  const [offerVisible, setOfferVisible] = useState(true);
  return (
    <div className="af-page" data-testid="dashboard-alert-first">
      <div className="af-greeting">
        <div>
          <div className="af-kicker">Your ServiceHub</div>
          <h1 data-testid="text-dashboard-title">Good afternoon, {CUSTOMER.firstName}</h1>
          <p>A quick look at your services</p>
        </div>
      </div>

      <section className="af-incident" aria-label="Service health">
        <div className="af-incident-head">
          <span className="af-state-icon"><AlertTriangle size={16} /></span>
          <span className="af-state-title">Active service issue</span>
        </div>
        <a href={`/alerts/${INCIDENT.id}`} className="af-hero-title" data-testid="hero-status">
          <h2>{INCIDENT.title}</h2>
        </a>
        <p className="af-subtitle">identified · Reported {relative(INCIDENT.reportedAt)} · Dec 7, 2026, 1:55 PM ET</p>
        <div className="af-affected">
          <span className="af-affected-label">Affected service</span>
          <span className="af-chip">Live TV</span>
        </div>
        <div className="af-update" data-testid="dashboard-latest-alert-update">
          <div className="af-update-top">
            <strong>Latest update</strong>
            <time dateTime={INCIDENT.latestAt}>5 minutes ago · Dec 7, 2:25 PM ET</time>
          </div>
          <p>{INCIDENT.latestMessage}</p>
        </div>
        <IncidentInformation />
        <div className="af-actions">
          <a href={`/alerts/${INCIDENT.id}?latest=1`} className="af-button" data-testid="link-dashboard-status-details">
            View latest update<ArrowRight size={15} />
          </a>
        </div>
        <span className="af-health-count" data-testid="text-active-alerts-count">1 active alert</span>
      </section>
      <a href="/alerts" className="af-row orange-view-all-alerts" data-testid="link-view-all-alerts">
        <span className="af-row-title">View all alerts<span className="af-row-meta">Your followed services are prioritized above. Browse incidents for every service.</span></span>
        <ChevronRight size={16} />
      </a>

      <div className="af-dashboard-grid">
        <Section title="Your services" icon={Activity} href="/services" action="See all">
          {SERVICES.map((service) => {
            const degraded = service.status === "degraded";
            const tone = degraded ? "warn" : "ok";
            return (
              <a href={`/services/${service.id}`} className="af-row" key={service.id} data-testid={`service-row-${service.id}`}>
                <span className={`af-dot ${tone}`} />
                <span className="af-row-title">{service.name}</span>
                <span className={`af-pill ${tone}`}>{degraded ? "Degraded" : "Operational"}</span>
                <ChevronRight size={15} />
              </a>
            );
          })}
        </Section>

        <Section title="Support" icon={LifeBuoy} href="/tickets" action="View tickets">
          {UNREAD_SUPPORT_NOTIFICATIONS > 0 && (
            <a href="/tickets" className="af-unread-notice" data-testid="link-dashboard-unread-tickets">
              <MessageSquare size={17} aria-hidden="true" />
              <span>{UNREAD_SUPPORT_NOTIFICATIONS} unread support notifications<small>View your ticket updates</small></span>
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          )}
          {TICKETS.map((ticket) => (
            <a href={`/tickets/${ticket.id}`} className="af-row" key={ticket.id} data-testid={`ticket-row-${ticket.id}`}>
              <span className="af-support-icon"><MessageSquare size={16} /></span>
              <span className="af-support-copy">{ticket.subject}<small>Updated {relative(ticket.updatedAt)}</small></span>
              <span className="af-pill watch">{ticket.status}</span>
              <ChevronRight size={15} />
            </a>
          ))}
          <p className="af-content" data-testid="text-open-tickets-count">{TICKETS.length} open tickets</p>
          <div className="af-support">
            <span className="af-support-icon"><Ticket size={16} /></span>
            <span className="af-support-copy">Need a hand?<small>Browse help or start a support request.</small></span>
            <a href="/tickets" className="af-small-link" data-testid="button-open-ticket">Contact</a>
          </div>
        </Section>

        <Section title="Recent service updates" icon={Bell} href="/service-updates" testId="link-view-all-service-updates">
          {SERVICE_UPDATES.map((update) => (
            <a href={`/service-updates?highlight=${update.id}`} className="af-row" key={update.id} data-testid={`update-row-${update.id}`}>
              <span className="af-dot info" />
              <span className="af-row-title">{update.title} {UNREAD_UPDATE_IDS.has(update.id) && <NewBadge />}
                <span className="af-row-meta">{serviceNames.get(update.serviceId)} · {relative(update.createdAt)}</span>
                <span className="af-update-excerpt">{update.description}</span>
              </span>
              <ChevronRight size={15} />
            </a>
          ))}
        </Section>
        <Section title="News" icon={Newspaper} href="/news" testId="link-view-all-news">
          {NEWS.map((story) => (
            <a href={`/news/${story.id}`} className="af-row" key={story.id} data-testid={`news-row-${story.id}`}>
              <span className="af-row-title">{story.title} {UNREAD_NEWS_IDS.has(story.id) && <NewBadge />}
                <span className="af-row-meta">{format(new Date(story.createdAt), "MMM d")}</span>
                <span className="af-update-excerpt">{story.content}</span>
              </span>
              <ChevronRight size={15} />
            </a>
          ))}
        </Section>
        {offerVisible && (
          <Section title="Customer offers" icon={Gift} href="/promotions" action="See offers">
            {PROMOTIONS.map((promotion) => (
              <div className="af-offer" key={promotion.id}>
                <a href="/promotions" className="af-row" data-testid="banner-promotion">
                  <Gift size={16} className="text-primary shrink-0" />
                  <span className="af-row-title">{promotion.title}<span className="af-row-meta">Customer offer · Terms apply</span></span>
                  <ChevronRight size={15} />
                </a>
                <button aria-label="Dismiss promotion banner" data-testid="button-dismiss-promo-banner" className="af-dismiss" onClick={() => setOfferVisible(false)}>
                  <X size={16} />
                </button>
              </div>
            ))}
          </Section>
        )}
      </div>
      <div className="af-footer"><Clock3 size={10} aria-hidden="true" />Status checked just now · Dec 7, 2026, 2:30 PM ET</div>
    </div>
  );
}

export function Current() {
  const [detail, setDetail] = useState<string | null>(null);
  return (
    <Chrome onDetail={setDetail}>
      <DashboardContent />
      {detail && (
        <div className="orange-detail-backdrop" role="presentation" onClick={() => setDetail(null)}>
          <section className="orange-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="orange-detail-title" onClick={(event) => event.stopPropagation()}>
            <button className="orange-detail-close" aria-label="Close preview detail" onClick={() => setDetail(null)}><X size={18} /></button>
            <span className="af-kicker">Local preview</span>
            <h2 id="orange-detail-title">{detail}</h2>
            <p>This is a fixed demo dashboard. Navigation and account actions are disabled in the preview.</p>
            <button className="af-button orange-detail-done" onClick={() => setDetail(null)}>Close</button>
          </section>
        </div>
      )}
    </Chrome>
  );
}
