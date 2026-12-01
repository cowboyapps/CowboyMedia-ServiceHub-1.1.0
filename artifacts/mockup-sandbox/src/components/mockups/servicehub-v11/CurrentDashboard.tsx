import "./_group.css";
import type { ReactNode } from "react";
import { Activity, ArrowRight, Bell, Check, ChevronRight, Clock3, Gift, LifeBuoy, MessageSquare, Newspaper, Ticket } from "lucide-react";
import { format, formatDistance } from "date-fns";
import { CurrentChrome } from "./_CurrentChrome";

// Sample data annotation: fictional but response-shaped customer data, captured as a loaded dashboard state.
const now = new Date("2025-06-18T15:30:00");
const services = [
  { id: "svc-portal", name: "Customer Portal", status: "operational", buckets: ["up", "up", "up", "partial", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up", "up"] },
  { id: "svc-billing", name: "Billing & Invoices", status: "operational", buckets: Array(30).fill("up") },
  { id: "svc-mail", name: "Email Delivery", status: "operational", buckets: Array(30).fill("up") },
];
const tickets = [
  { id: "T-2048", subject: "Invoice download link expired", status: "open", updated: "2025-06-18T13:42:00" },
  { id: "T-2031", subject: "Help updating account contact", status: "open", updated: "2025-06-17T16:10:00" },
];
const updates = [
  { id: "upd-13", title: "Scheduled billing maintenance complete", service: "Billing & Invoices", date: "2025-06-18T12:05:00", description: "The planned maintenance has finished and invoice downloads are operating normally." },
  { id: "upd-12", title: "Email delivery latency resolved", service: "Email Delivery", date: "2025-06-17T09:20:00", description: "Email processing times have returned to normal." },
];
const news = [
  { id: "news-7", title: "A simpler way to manage your invoices", date: "2025-06-16T10:00:00", content: "You can now download receipts and update billing contacts from one place." },
  { id: "news-6", title: "June customer service hours", date: "2025-06-12T10:00:00", content: "Our support team is available Monday through Friday." },
];
const relative = (date: string) => formatDistance(new Date(date), now, { addSuffix: true });
const statusMeta: Record<string, { label: string; tone: string }> = {
  operational: { label: "Operational", tone: "ok" }, degraded: { label: "Degraded", tone: "warn" },
  outage: { label: "Outage", tone: "danger" }, maintenance: { label: "Maintenance", tone: "neutral" },
};

function Section({ title, icon: Icon, href, action = "View all", children, testId }: {
  title: string; icon: typeof Bell; href: string; action?: string; children: ReactNode; testId?: string;
}) {
  return <section className="af-card">
    <div className="af-section-head"><h2 className="af-section-heading"><Icon size={15} aria-hidden="true" />{title}</h2><a className="af-small-link" href={href} data-testid={testId}>{action}</a></div>
    {children}
  </section>;
}
function NewBadge() {
  return <span className="rounded-full bg-status-busy px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white shrink-0">New</span>;
}

function DashboardContent() {
  return (
    <div className="af-page flex-1" data-testid="dashboard-alert-first">
      <div className="af-greeting"><div><div className="af-kicker">Your ServiceHub</div><h1 data-testid="text-dashboard-title">Good afternoon, Jordan</h1><p>A quick look at your services</p></div></div>

      <section className="af-incident af-calm" aria-label="Service health">
        <div className="af-incident-head"><span className="af-state-icon"><Check size={17} /></span><span className="af-state-title">Service health</span></div>
        <a href="/services" className="af-hero-title" data-testid="hero-status"><h2>Your services are running normally</h2></a>
        <p className="af-subtitle">Checked {relative("2025-06-18T15:27:00")}</p>
        <div className="af-actions"><a href="/services" className="af-button" data-testid="link-dashboard-status-details">View service details<ArrowRight size={15} /></a></div>
        <span className="af-health-count" data-testid="text-active-alerts-count">0 active alerts</span>
      </section>

      <Section title="Your services" icon={Activity} href="/services" action="See all">
        {services.map((service) => {
          const meta = statusMeta[service.status];
          return <a href={`/services/${service.id}`} className="af-row" key={service.id} data-testid={`service-row-${service.id}`}>
            <span className={`af-dot ${meta.tone}`} /><span className="af-row-title">{service.name}</span>
            <span className="hidden sm:flex gap-px shrink-0" data-testid={`sparkline-service-${service.id}`} aria-label="30-day service history">
              {service.buckets.map((bucket, index) => <span key={index} title={`Day ${index + 1}: ${bucket}`} className={`w-[3px] h-3 rounded-sm ${bucket === "up" ? "bg-status-online" : bucket === "down" ? "bg-status-busy" : bucket === "partial" ? "bg-status-away" : "bg-muted"}`} />)}
            </span>
            <span className={`af-pill ${meta.tone}`}>{meta.label}</span><ChevronRight size={15} />
          </a>;
        })}
      </Section>

      <Section title="Support" icon={LifeBuoy} href="/tickets" action="Get help">
        {tickets.map((ticket) => <a href={`/tickets/${ticket.id}`} className="af-row" key={ticket.id} data-testid={`ticket-row-${ticket.id}`}>
          <span className="af-support-icon"><MessageSquare size={16} /></span>
          <span className="af-support-copy">{ticket.subject}<small>Updated {relative(ticket.updated)}</small></span>
          <span className="af-pill watch">{ticket.status}</span><ChevronRight size={15} />
        </a>)}
        <p className="af-content" data-testid="text-open-tickets-count">{tickets.length} open tickets</p>
        <div className="af-support"><span className="af-support-icon"><Ticket size={16} /></span><span className="af-support-copy">Need a hand?<small>Browse help or start a support request.</small></span><a href="/tickets" className="af-small-link" data-testid="button-open-ticket">Contact</a></div>
      </Section>

      <Section title="Recent service updates" icon={Bell} href="/service-updates" testId="link-view-all-service-updates">
        {updates.map((update) => <a href={`/service-updates?highlight=${update.id}`} className="af-row" key={update.id} data-testid={`update-row-${update.id}`}>
          <span className="af-dot info" /><span className="af-row-title">{update.title} <NewBadge /><span className="af-row-meta">{update.service} · {relative(update.date)}</span><span className="af-update-excerpt line-clamp-2">{update.description}</span></span><ChevronRight size={15} />
        </a>)}
      </Section>
      <Section title="News" icon={Newspaper} href="/news" testId="link-view-all-news">
        {news.map((story) => <a href={`/news/${story.id}`} className="af-row" key={story.id} data-testid={`news-row-${story.id}`}>
          <span className="af-row-title">{story.title}<span className="af-row-meta">{format(new Date(story.date), "MMM d")}</span><span className="af-update-excerpt line-clamp-2">{story.content}</span></span><ChevronRight size={15} />
        </a>)}
      </Section>
      <Section title="Customer offers" icon={Gift} href="/promotions" action="See offers">
        <a href="/promotions" className="af-row" data-testid="banner-promotion"><Gift size={16} className="text-primary shrink-0" /><span className="af-row-title">Summer account offer<span className="af-row-meta">Customer offer · Terms apply</span></span><ChevronRight size={15} /></a>
      </Section>
      <div className="af-footer"><Clock3 size={10} aria-hidden="true" />Status checked {relative("2025-06-18T15:27:00")}</div>
    </div>
  );
}

export function CurrentDashboard() {
  return <CurrentChrome page="Current dashboard"><DashboardContent /></CurrentChrome>;
}
