import type { ReactNode } from "react";
import { Link } from "wouter";
import { AlertTriangle, Bell, ChevronDown, ChevronRight, Newspaper } from "lucide-react";
import type { AlertUpdate, NewsStory, Service, ServiceAlertWithServices, ServiceUpdate } from "@shared/schema";
import { GENERAL_SERVICE_UPDATE_LABEL, isGeneralServiceUpdate } from "@shared/service-updates";
import { dashboardDate } from "@/lib/dashboard-health";
import { stripHtml } from "@/lib/rich-text";
import type { dashboardResolutions } from "@/lib/dashboard-activity";

type Props = {
  primary?: ServiceAlertWithServices;
  latest?: AlertUpdate;
  incidentState: "hidden" | "loading" | "error" | "ready";
  updates: ServiceUpdate[];
  news: NewsStory[];
  services: Service[];
  unreadUpdates: Set<string>;
  unreadNews: Set<string>;
  updatesFeedback?: ReactNode;
  newsFeedback?: ReactNode;
  resolutions?: ReturnType<typeof dashboardResolutions>;
  resolutionsFeedback?: ReactNode;
};

type Entry = {
  key: string;
  kind: "incident" | "service" | "news";
  label: string;
  title: string;
  body?: string;
  date: Date | undefined;
  href: string;
  testId: string;
  unread?: boolean;
};

function excerpt(value: string) {
  const text = stripHtml(value);
  return text.length > 240 ? `${text.slice(0, 240)}…` : text;
}

function ActivityRow({ entry }: { entry: Entry }) {
  const Icon = entry.kind === "incident" ? AlertTriangle : entry.kind === "service" ? Bell : Newspaper;
  return <Link href={entry.href} className={`lf-event lf-event-${entry.kind}`} data-testid={entry.testId}>
    <span className="lf-event-mark"><Icon size={15} aria-hidden="true" /></span>
    <span className="lf-event-copy">
      <span className="lf-event-meta">{entry.label}<span aria-hidden="true">·</span>
        {entry.date ? <time dateTime={entry.date.toISOString()}>{entry.date.toLocaleString(undefined, {
          month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
        })}</time> : "Date unavailable"}
      </span>
      <span className="lf-event-title">{entry.title}{entry.unread && <span className="lf-new">New to you</span>}</span>
      {entry.body && <span className="lf-event-body">{entry.body}</span>}
    </span>
    <ChevronRight className="lf-event-arrow" size={16} aria-hidden="true" />
  </Link>;
}

/** A read-only projection of existing queries. Rendering never marks content read. */
export function DashboardActivity({
  primary, latest, incidentState, updates, news, services,
  unreadUpdates, unreadNews, updatesFeedback, newsFeedback,
  resolutions = [], resolutionsFeedback,
}: Props) {
  const names = new Map(services.map(service => [service.id, service.name]));
  const entries: Entry[] = [
    ...resolutions.map(({ alert, resolution, date }) => ({
      key: `incident:${alert.id}`, kind: "incident" as const,
      label: "Resolved", title: excerpt(alert.title),
      body: resolution?.message ? excerpt(resolution.message) : "Resolution message unavailable. Open the alert for details.",
      date, href: `/alerts/${alert.id}${resolution?.updateId ? "?latest=1" : ""}`,
      testId: `dashboard-resolved-alert-${alert.id}`,
    })),
    ...(primary && primary.status !== "resolved" && incidentState === "ready" ? [{
      key: `incident:${primary.id}:${latest?.id ?? "original"}`,
      kind: "incident" as const,
      label: latest ? "Latest update" : "Original report",
      title: excerpt(latest?.message ?? primary.description ?? "") || primary.title,
      date: dashboardDate(latest?.createdAt ?? primary.createdAt),
      href: `/alerts/${primary.id}${latest ? "?latest=1" : ""}`,
      testId: "dashboard-latest-alert-update",
    }] : []),
    ...updates.map(update => ({
      key: `service:${update.id}`, kind: "service" as const,
      label: isGeneralServiceUpdate(update.serviceId)
        ? GENERAL_SERVICE_UPDATE_LABEL
        : `Service update · ${names.get(update.serviceId) ?? "Service"}`,
      title: update.title, body: excerpt(update.description ?? ""),
      date: dashboardDate(update.createdAt),
      href: `/service-updates?highlight=${encodeURIComponent(update.id)}`,
      testId: `update-row-${update.id}`, unread: unreadUpdates.has(update.id),
    })),
    ...news.map(story => ({
      key: `news:${story.id}`, kind: "news" as const,
      label: "ServiceHub news", title: story.title, body: excerpt(story.content),
      date: dashboardDate(story.createdAt), href: `/news/${story.id}`,
      testId: `news-row-${story.id}`, unread: unreadNews.has(story.id),
    })),
  ].sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0) || a.key.localeCompare(b.key));

  return <section className="lf-stream" aria-labelledby="dashboard-activity-title">
    <div className="lf-stream-head">
      <div><span className="lf-stream-eyebrow">A running record</span><h2 id="dashboard-activity-title">Latest activity</h2></div>
      <span className="lf-stream-count">{entries.length} {entries.length === 1 ? "update" : "updates"}</span>
    </div>
    {incidentState === "loading" && <p className="lf-feed-feedback" role="status" data-testid="dashboard-latest-alert-update">Loading latest update…</p>}
    {incidentState === "error" && primary && <div className="lf-feed-feedback" data-testid="dashboard-latest-alert-update">
      <strong>Latest update unavailable</strong>
      <p>We couldn’t load this incident’s newest update. <Link href={`/alerts/${primary.id}`}>Open the alert for its report and updates.</Link></p>
    </div>}
    {resolutionsFeedback}{updatesFeedback}{newsFeedback}
    <div className="lf-timeline">
      <span className="lf-timeline-rail" aria-hidden="true" />
      {entries.slice(0, 4).map(entry => <ActivityRow key={entry.key} entry={entry} />)}
    </div>
    {entries.length > 4 && <details className="lf-earlier">
      <summary className="lf-older">Earlier activity ({entries.length - 4})<ChevronDown size={14} aria-hidden="true" /></summary>
      <div className="lf-timeline">{entries.slice(4).map(entry => <ActivityRow key={entry.key} entry={entry} />)}</div>
    </details>}
    {!entries.length && !resolutionsFeedback && !updatesFeedback && !newsFeedback && incidentState !== "loading" && incidentState !== "error" &&
      <p className="lf-feed-feedback">No recent activity to display.</p>}
    <div className="lf-stream-links">
      <Link href="/service-updates" data-testid="link-view-all-service-updates">All service updates<ChevronRight size={14} aria-hidden="true" /></Link>
      <Link href="/news" data-testid="link-view-all-news">All news<ChevronRight size={14} aria-hidden="true" /></Link>
    </div>
  </section>;
}
