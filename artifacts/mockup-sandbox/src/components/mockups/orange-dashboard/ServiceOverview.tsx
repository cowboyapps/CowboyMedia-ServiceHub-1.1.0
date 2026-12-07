import "./_group.css";
import "./_ServiceOverview.css";
import { useState, type ReactNode } from "react";
import {
  Activity, AlertTriangle, ArrowRight, Bell, Check, ChevronDown, ChevronRight,
  Clock3, Gift, LifeBuoy, MessageSquare, Newspaper, Ticket, X,
} from "lucide-react";
import { Chrome } from "./_Chrome";
import {
  CUSTOMER, DEMO_CLOCK, INCIDENT, NEWS, PROMOTIONS, SERVICES, SERVICE_UPDATES,
  TICKETS, UNREAD_NEWS_IDS, UNREAD_SUPPORT_NOTIFICATIONS, UNREAD_UPDATE_IDS,
} from "./_data";

const formatEtDateTime = (value: string | Date) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
const formatEtDate = (value: string | Date) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
function NewBadge() {
  return <span className="so-new">New to you</span>;
}

function AppSection({
  icon: Icon, title, action, onAction, children, className = "",
}: {
  icon: typeof Activity; title: string; action?: string; onAction?: () => void;
  children: ReactNode; className?: string;
}) {
  return (
    <section className={`so-section ${className}`}>
      <header className="so-section-head">
        <h2><Icon size={16} aria-hidden="true" />{title}</h2>
        {action && <button className="so-text-action" onClick={onAction}>{action}<ChevronRight size={14} /></button>}
      </header>
      {children}
    </section>
  );
}

function ServiceOverviewContent({ onDetail }: { onDetail: (title: string) => void }) {
  const [offerVisible, setOfferVisible] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const affectedService = SERVICES.find((service) => service.id === INCIDENT.serviceIds[0]);

  return (
    <div className="so-page">
      <div className="so-greeting">
        <div>
          <span className="so-eyebrow">Your ServiceHub</span>
          <h1>Good afternoon, {CUSTOMER.firstName}</h1>
          <p>A quick look at your services</p>
        </div>
        <div className="so-checked"><Clock3 size={13} /><span>Checked just now<small>{formatEtDateTime(DEMO_CLOCK)}</small></span></div>
      </div>

      <section className="so-alert-notice" aria-label="Active service issue">
        <div className="so-incident-top">
          <span className="so-alert-icon"><AlertTriangle size={17} /></span>
          <span className="so-alert-label">Active service issue</span>
          <span className="so-status">Identified</span>
        </div>
        <div className="so-alert-notice-body">
          <div>
            <h2>{INCIDENT.title}</h2>
            <p><span className="so-service-tag"><Activity size={13} />{affectedService?.name}</span><span>Reported {formatEtDateTime(INCIDENT.reportedAt)}</span></p>
            <strong className="so-action-brief">No action needed right now.</strong>
          </div>
          <button className="so-notice-detail" aria-label="Open Live TV issue details" onClick={() => setExpanded(true)}><ChevronRight size={17} /></button>
        </div>
      </section>
      <button className="so-all-alerts" onClick={() => onDetail("View all alerts")}>
        <span><strong>View all alerts</strong><small>Browse incidents for every service</small></span>
        <span className="so-alert-count">1 active</span><ChevronRight size={16} />
      </button>

      <AppSection icon={Activity} title="Your services" action="All services" onAction={() => onDetail("All services")} className="so-services-section">
        <div className="so-service-list">
          {SERVICES.map((service) => {
            const affected = service.status === "degraded";
            const updates = SERVICE_UPDATES.filter((update) => update.serviceId === service.id);
            return <article className={`so-service ${affected ? "is-affected" : ""}`} key={service.id}>
              <div className="so-service-line">
                <span className={`so-health-dot ${affected ? "warn" : "good"}`} />
                <strong>{service.name}</strong>
                <span className={`so-health-label ${affected ? "warn" : "good"}`}>{affected ? "Degraded" : "Operational"}</span>
                {affected && <span className="so-affected-label">1 alert</span>}
              </div>
              {affected && <button className="so-service-incident" onClick={() => setExpanded(true)}>
                <AlertTriangle size={14} /><span>{INCIDENT.title}<small>Active issue · Latest update {formatEtDateTime(INCIDENT.latestAt)}</small></span><ChevronRight size={14} />
              </button>}
              {updates.map((update) => <button className="so-service-update" key={update.id} onClick={() => onDetail(update.title)}>
                <Bell size={13} /><span>{update.title}<small>{formatEtDateTime(update.createdAt)}{UNREAD_UPDATE_IDS.has(update.id) ? <> · <NewBadge /></> : null}</small></span><ChevronRight size={14} />
              </button>)}
              {!affected && updates.length === 0 && <p className="so-clear-note"><Check size={13} />No current service notices</p>}
            </article>;
          })}
        </div>
        <button className="so-all-updates" onClick={() => onDetail("All service updates")}>All service updates<ArrowRight size={14} /></button>
      </AppSection>

      <AppSection icon={AlertTriangle} title="Live TV issue details" action={expanded ? "Hide details" : "Full incident update"} onAction={() => setExpanded(!expanded)} className="so-incident-details-section">
        <button className="so-disclosure" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <span>{INCIDENT.title}</span><ChevronDown size={16} className={expanded ? "is-open" : ""} />
        </button>
        {expanded && <>
          <div className="so-incident-meta"><span className="so-service-tag"><Activity size={13} />Live TV</span><span>{INCIDENT.status} · Reported {formatEtDateTime(INCIDENT.reportedAt)}</span></div>
          <div className="so-latest">
            <div className="so-latest-heading"><span>Latest update</span><time dateTime={INCIDENT.latestAt}>{formatEtDateTime(INCIDENT.latestAt)}</time></div>
            <p>{INCIDENT.latestMessage}</p>
          </div>
          <div className="so-incident-detail">
            <p><strong>Customer summary</strong>{INCIDENT.customerSummary}</p>
            <p><strong>Customer action</strong>No action needed. {INCIDENT.customerActionDetail}</p>
            <p><strong>Next update estimated</strong><time dateTime={INCIDENT.nextUpdateAt}>{formatEtDateTime(INCIDENT.nextUpdateAt)}</time></p>
          </div>
          <div className="so-incident-bottom"><span>1 active alert</span><button onClick={() => onDetail("View latest update")} className="so-primary-link">View latest update<ArrowRight size={15} /></button></div>
        </>}
      </AppSection>

      <div className="so-lower-grid">
        <AppSection icon={LifeBuoy} title="Support" action="View tickets" onAction={() => onDetail("Support tickets")}>
          <button className="so-unread" onClick={() => onDetail("Unread support notifications")}>
            <MessageSquare size={17} /><span><strong>{UNREAD_SUPPORT_NOTIFICATIONS} unread support notifications</strong><small>View your ticket updates</small></span><ArrowRight size={15} />
          </button>
          {TICKETS.map((ticket) => <button className="so-row" key={ticket.id} onClick={() => onDetail(ticket.subject)}>
            <span className="so-row-copy"><strong>{ticket.subject}</strong><small>Updated {formatEtDateTime(ticket.updatedAt)}</small></span>
            <span className="so-ticket-status">{ticket.status}</span><ChevronRight size={15} />
          </button>)}
          <div className="so-support-foot"><span><Ticket size={15} /><span><strong>{TICKETS.length} open tickets</strong><small>Need a hand? Browse help or start a support request.</small></span></span><button onClick={() => onDetail("Contact support")}>Contact</button></div>
        </AppSection>

        <AppSection icon={Newspaper} title="News" action="All news" onAction={() => onDetail("All news")}>
          {NEWS.map((story) => <button className="so-row so-news-row" key={story.id} onClick={() => onDetail(story.title)}>
            <span className="so-row-copy"><strong>{story.title} {UNREAD_NEWS_IDS.has(story.id) && <NewBadge />}</strong><small>{formatEtDate(story.createdAt)}</small><span className="so-copy">{story.content}</span></span><ChevronRight size={15} />
          </button>)}
        </AppSection>
      </div>

      {offerVisible && <AppSection icon={Gift} title="Customer offer" action="Terms apply" onAction={() => onDetail("Offer terms")} className="so-offer-section">
        {PROMOTIONS.map((promotion) => <div className="so-offer" key={promotion.id}>
          <button className="so-offer-main" onClick={() => onDetail(promotion.title)}>
            <span className="so-gift-icon"><Gift size={17} /></span>
            <span><strong>{promotion.title}</strong><small>Customer offer · Terms apply</small></span><ChevronRight size={16} />
          </button>
          <button className="so-dismiss" aria-label="Dismiss offer" onClick={() => setOfferVisible(false)}><X size={17} /></button>
        </div>)}
      </AppSection>}
      <footer className="so-footer"><span>Service status checked just now</span><span>{formatEtDateTime(DEMO_CLOCK)}</span></footer>
    </div>
  );
}

export function ServiceOverview() {
  const [detail, setDetail] = useState<string | null>(null);
  return <Chrome onDetail={setDetail}>
    <ServiceOverviewContent onDetail={setDetail} />
    {detail && <div className="orange-detail-backdrop" role="presentation" onClick={() => setDetail(null)}>
      <section className="orange-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="so-detail-title" onClick={(event) => event.stopPropagation()}>
        <button className="orange-detail-close" aria-label="Close preview detail" onClick={() => setDetail(null)}><X size={18} /></button>
        <span className="so-eyebrow">Local preview</span>
        <h2 id="so-detail-title">{detail}</h2>
        <p>This is a fixed demo dashboard. Navigation and account actions are disabled in the preview.</p>
        <button className="af-button orange-detail-done" onClick={() => setDetail(null)}>Close</button>
      </section>
    </div>}
  </Chrome>;
}
