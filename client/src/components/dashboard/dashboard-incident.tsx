import { useEffect, useId, useState } from "react";
import { Link } from "wouter";
import { Activity, AlertTriangle, ArrowRight, Check, ChevronDown } from "lucide-react";
import type { AlertUpdate } from "@shared/schema";
import { currentIncidentInformation } from "@shared/incident-information";
import { dashboardDate, type dashboardHealth } from "@/lib/dashboard-health";
import { alertStatusLabel } from "@/lib/status-meta";

type Props = {
  health: ReturnType<typeof dashboardHealth>;
  affectedNames: string[];
  latest?: AlertUpdate;
  guidanceAvailable: boolean;
  href: string;
  actionHref: string;
  canViewLatest: boolean;
  checkedAt: number;
  canPost: boolean;
};

export function DashboardIncident({
  health, affectedNames, latest, guidanceAvailable, href, actionHref, canViewLatest, checkedAt, canPost,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const [, refreshEstimate] = useState(0);
  const primary = health.primary;
  const issue = health.mode === "issue" || health.mode === "outage";
  const info = primary && guidanceAvailable ? currentIncidentInformation(primary, latest) : null;
  const nextAt = dashboardDate(info?.nextUpdateAt)?.getTime();
  const next = nextAt == null ? undefined : new Date(nextAt);
  useEffect(() => {
    if (nextAt == null) return;
    const delay = nextAt - Date.now();
    if (delay <= 0 || delay > 2_147_483_000) return;
    const timer = setTimeout(() => refreshEstimate(n => n + 1), delay + 10);
    return () => clearTimeout(timer);
  }, [nextAt]);
  const expired = !!next && next.getTime() <= Date.now();
  const title = issue ? primary?.title ?? "One or more services is affected"
    : health.mode === "monitoring" ? "Services are back; we’re keeping watch"
    : health.mode === "empty" ? "No services to display" : "Your services are running normally";
  const label = health.mode === "healthy" ? "Service health"
    : health.mode === "monitoring" ? "Monitoring after a fix"
    : health.mode === "outage" ? "Service outage" : health.mode === "empty" ? "No services available" : "Active service issue";
  const tone = health.mode === "healthy" ? "is-healthy" : health.mode === "outage" ? "is-critical" : health.mode === "empty" ? "is-unknown" : "";

  return <section className={`lf-incident ${tone}`} aria-label="Service health">
    <div className="lf-incident-top">
      <span className="lf-alert-icon">{issue ? <AlertTriangle size={16} /> : health.mode === "healthy" ? <Check size={17} /> : <Activity size={16} />}</span>
      <div className="lf-incident-status"><strong>{label}{primary ? ` · ${alertStatusLabel(primary.status)}` : ""}</strong>
        <span>{primary ? "Current service information" : health.mode === "empty" ? "Your available services will appear here." : `Checked ${new Date(checkedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`}</span>
      </div>
      {primary && <button type="button" className="lf-disclosure" aria-expanded={expanded} aria-controls={detailsId}
        aria-label={expanded ? "Collapse incident details" : "Expand incident details"} onClick={() => setExpanded(value => !value)}><ChevronDown size={17} /></button>}
    </div>
    <Link href={href} className="lf-hero-title" data-testid="hero-status"><h2>{title}</h2></Link>
    {health.mode === "monitoring" && <p className="lf-monitor-note" data-testid="text-monitoring-note">
      We’re monitoring: {primary?.title}{health.monitoring.length > 1 ? ` (+${health.monitoring.length - 1} more)` : ""}
    </p>}
    {affectedNames.length > 0 && (issue || health.mode === "monitoring") && <div className="lf-affected">
      <span>Affected {affectedNames.length === 1 ? "service" : "services"}</span>
      {affectedNames.map((name, index) => <b key={`${name}-${index}`}>{name}</b>)}
    </div>}
    {primary && <div className="lf-incident-quickfacts" data-testid="incident-information">
      <p><strong>Customer action</strong><span>{!info ? "Current guidance unavailable. Open the alert for details."
        : info.action === "none" ? "No action needed."
        : info.action === "required" ? info.actionDetail : "No specific action has been provided."}</span></p>
      {next && <p className="lf-next"><strong>{expired ? "Next-update estimate elapsed" : "Next update estimated"}</strong>
        <time dateTime={next.toISOString()}>{next.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" })}</time>
        {expired && <span>A newer estimate has not been provided.</span>}
      </p>}
    </div>}
    {primary && <div className="lf-incident-detail" id={detailsId} hidden={!expanded}>
      {info?.summary && <p><strong>Customer summary</strong>{info.summary}</p>}
      <p><strong>Reported</strong>{dashboardDate(primary.createdAt)?.toLocaleString(undefined, { timeZoneName: "short" }) ?? "Date unavailable"}</p>
      {info?.actionDetail && <p><strong>Action detail</strong>{info.actionDetail}</p>}
    </div>}
    <div className="lf-incident-footer">
      <Link href={actionHref} data-testid="link-dashboard-status-details">{canViewLatest ? "View latest update" : primary ? "View alert" : issue ? "View alerts" : "View service details"}<ArrowRight size={15} /></Link>
      <span data-testid="text-active-alerts-count">{health.mode === "monitoring" ? "Monitoring" : `${health.problems.length} active ${health.problems.length === 1 ? "alert" : "alerts"}`}</span>
    </div>
    {primary && canPost && <Link href={`/admin?tab=alerts&compose=update&alert=${encodeURIComponent(primary.id)}`}
      className="lf-admin-post" data-testid="link-dashboard-post-update">Post update</Link>}
  </section>;
}
