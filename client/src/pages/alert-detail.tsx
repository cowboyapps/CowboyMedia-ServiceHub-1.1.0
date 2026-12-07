import { useCallback, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAnalyticsView } from "@/hooks/use-analytics-view";
import { useParams, useSearch, Link } from "wouter";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { ArrowDown, ArrowLeft, AlertTriangle, CheckCircle, Clock, Info, Activity } from "lucide-react";
import { ClickableImage } from "@/components/image-lightbox";
import { RichTextContent } from "@/components/rich-text-content";
import { QueryErrorState } from "@/components/query-error-state";
import { TimeoutError } from "@/lib/queryClient";
import type { ServiceAlertWithServices, AlertUpdate, Service } from "@shared/schema";
import { alertStatusLabel, alertSeverityLabel, alertSeverityMeta } from "@/lib/status-meta";
import { useAuth } from "@/lib/auth";
import { IncidentInformation, HistoricalIncidentInformation } from "@/components/incident-information";
import { useAlertReadSnapshot } from "@/hooks/use-alert-read-snapshot";

const statusPill: Record<string, string> = {
  investigating: "bg-status-away/15 text-status-away",
  identified: "bg-status-away/15 text-status-away",
  monitoring: "bg-primary/15 text-primary",
  resolved: "bg-status-online/15 text-status-online",
};

function SectionIcon({ icon: Icon, tone }: { icon: any; tone: string }) {
  return (
    <span className={`inline-flex h-9 w-9 items-center justify-center rounded-md ${tone}`}>
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

function StatusIcon({ status }: { status: string }) {
  switch (status) {
    case "resolved":
      return <CheckCircle className="w-5 h-5 text-status-online animate-status-glow" />;
    case "investigating":
      return <AlertTriangle className="w-5 h-5 text-status-away" />;
    case "identified":
      return <Info className="w-5 h-5 text-primary" />;
    default:
      return <Clock className="w-5 h-5 text-muted-foreground" />;
  }
}

function LatestPill() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-status-online/15 px-2.5 py-0.5 text-xs font-semibold text-status-online" data-testid="badge-alert-latest">
      Latest
    </span>
  );
}

export default function AlertDetail() {
  const { hasPermission } = useAuth();
  const params = useParams<{ id: string }>();
  const search = useSearch();
  const latestUpdateRef = useRef<HTMLLIElement>(null);
  const handledJumpRef = useRef<string | null>(null);

  const { data: alert, isLoading, isError, error, refetch, isFetching } = useQuery<ServiceAlertWithServices>({
    queryKey: ["/api/alerts", params.id],
  });
  useAnalyticsView("service_alert_viewed", !isError ? alert?.id : undefined);

  const { data: updates, isLoading: updatesLoading, isSuccess: updatesLoaded, isError: updatesFailed, error: updatesError, refetch: refetchUpdates, isFetching: updatesFetching } = useQuery<AlertUpdate[]>({
    queryKey: ["/api/alerts", params.id, "updates"],
  });

  const latestUpdate = updates?.reduce<AlertUpdate | undefined>(
    (latest, update) => !latest || new Date(update.createdAt).getTime() > new Date(latest.createdAt).getTime()
      ? update
      : latest,
    undefined,
  );
  useAlertReadSnapshot(alert?.id, latestUpdate?.id ?? null, !!alert && !isError && updatesLoaded && !updatesFailed);

  const viewLatestUpdate = useCallback(() => {
    const target = latestUpdateRef.current;
    if (!target?.isConnected) return;

    target.focus({ preventScroll: true });
    target.scrollIntoView({
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
      inline: "nearest",
    });
  }, []);

  // Dashboard links opt in explicitly. Wait for data and the real DOM target,
  // then let the app's route scroll restoration settle before taking focus.
  // Consume once per navigation, not once per update, so background refreshes
  // never pull someone away from the history they are reading.
  const jumpRequest = new URLSearchParams(search).get("latest") === "1";
  const jumpKey = `${params.id ?? ""}?${search}`;
  useEffect(() => {
    if (!jumpRequest) {
      handledJumpRef.current = null;
      return;
    }
    if (isLoading || isError || !alert || !updatesLoaded || !latestUpdate || handledJumpRef.current === jumpKey) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (!latestUpdateRef.current?.isConnected) return;
        handledJumpRef.current = jumpKey;
        viewLatestUpdate();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [jumpRequest, jumpKey, isLoading, isError, alert, updatesLoaded, latestUpdate, viewLatestUpdate]);

  const { data: services } = useQuery<Service[]>({
    queryKey: ["/api/services"],
  });

  const alertServiceNames = (alert?.serviceIds || [])
    .map((sid) => services?.find((s) => s.id === sid)?.name)
    .filter((n): n is string => Boolean(n));

  if (isLoading) {
    return (
      <div className="sh-page sh-v11-alert-page space-y-6">
        <Skeleton className="h-8 w-48" />
        <section className="sh-panel rounded-xl border border-card-border bg-card overflow-hidden">
          <div className="p-5 space-y-4">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-20" />
          </div>
        </section>
        <section className="sh-panel rounded-xl border border-card-border bg-card overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <Skeleton className="h-5 w-40" />
          </div>
          <div className="divide-y divide-border">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="px-5 py-3.5 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-full max-w-lg" />
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (isError) {
    const isNotFound =
      !(error instanceof TimeoutError) && /^(4\d\d):/.test((error as Error)?.message ?? "");
    if (!isNotFound) {
      return (
        <div className="sh-page sh-v11-alert-page space-y-4">
          <QueryErrorState
            error={error}
            onRetry={() => refetch()}
            isRetrying={isFetching}
            resourceName="this alert"
            data-testid="error-alert-detail"
          />
          <div className="text-center">
            <Link href="/alerts" className="sh-v11-alert-back">Back to alerts</Link>
          </div>
        </div>
      );
    }
  }

  if (!alert) {
    return (
      <div className="sh-page sh-v11-alert-page text-center py-12">
        <AlertTriangle className="w-10 h-10 mx-auto mb-3 text-muted-foreground" />
        <p className="text-muted-foreground">Alert not found</p>
        <Link href="/alerts" className="sh-v11-alert-back">Back to alerts</Link>
      </div>
    );
  }

  const severityPillCls = alertSeverityMeta(alert.severity).pill;

  return (
    <div className="sh-page sh-v11-alert-page space-y-5">
      <Link href="/alerts" className="sh-v11-alert-back" data-testid="button-back-alerts">
        <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to alerts
      </Link>

      <section className={`sh-v11-alert-hero sh-v11-alert-${alert.status}`} aria-labelledby="text-alert-title">
        <div className="sh-v11-alert-heading">
          <p className="sh-v11-alert-eyebrow">Service incident</p>
          <h1 id="text-alert-title" className="sh-page-title" data-testid="text-alert-title">{alert.title}</h1>
          <div className="sh-v11-alert-tags">
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${severityPillCls}`}>
              {alertSeverityLabel(alert.severity)}
            </span>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusPill[alert.status] || "bg-muted text-muted-foreground"}`} data-testid="badge-alert-status">
              {alertStatusLabel(alert.status)}
            </span>
            {updatesLoaded && updates?.length === 0 && <LatestPill />}
            {alertServiceNames.map((name, i) => (
              <span key={i} className="rounded-full px-2.5 py-1 text-xs font-medium bg-muted text-muted-foreground" data-testid={`badge-alert-service-${i}`}>
                {name}
              </span>
            ))}
          </div>
          {updatesLoaded && latestUpdate && (
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11 sh-v11-view-latest"
              onClick={viewLatestUpdate}
              data-testid="button-view-latest-update"
            >
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
              View latest update
            </Button>
          )}
        </div>

        {alert.status !== "resolved" && hasPermission("alerts.view") && hasPermission("alerts.manage") && <Link className="inline-flex min-h-11 items-center rounded-md border px-3 text-sm font-medium" href={`/admin?tab=alerts&compose=update&alert=${encodeURIComponent(alert.id)}`} data-testid="link-alert-post-update">Post update</Link>}
        {updatesLoaded && <div className="space-y-3 p-4" data-testid="alert-current-information">
          <h2 className="font-semibold">{latestUpdate ? "Latest update" : "Original report"}</h2>
          <time dateTime={new Date(latestUpdate?.createdAt ?? alert.createdAt).toISOString()} className="text-sm text-muted-foreground">{new Date(latestUpdate?.createdAt ?? alert.createdAt).toLocaleString(undefined, { timeZoneName: "short" })}</time>
          {latestUpdate && <RichTextContent content={latestUpdate.message} className="text-sm" />}
          <IncidentInformation alert={alert} latest={latestUpdate} />
        </div>}
        <details className="sh-v11-original-report" open={!latestUpdate}>
          <summary>
            <span>Original report</span>
            <span className="sh-v11-report-meta">Started {format(new Date(alert.createdAt), "MMM d")}</span>
          </summary>
          <div className="sh-v11-report-content">
            <RichTextContent content={alert.description} className="text-sm" testId="text-alert-description" />
            <HistoricalIncidentInformation record={alert} />
            {alert.imageUrl && (
              <ClickableImage src={alert.imageUrl} alt="Alert attachment" className="max-h-48 rounded-md" />
            )}
            <div className="sh-v11-alert-times">
              <span><Clock className="w-3.5 h-3.5" /> Reported {format(new Date(alert.createdAt), "MMM d, yyyy 'at' h:mm a")}</span>
              {alert.resolvedAt && (
                <span><CheckCircle className="w-3.5 h-3.5" /> Resolved {format(new Date(alert.resolvedAt), "MMM d, yyyy 'at' h:mm a")}</span>
              )}
            </div>
          </div>
        </details>
      </section>

      <section className="sh-v11-timeline" aria-label="Incident updates">
        <div className="sh-v11-timeline-head">
          <h2><SectionIcon icon={Activity} tone="bg-primary/10 text-primary" /> Incident updates</h2>
          {updatesLoaded && updates && <span className="sh-v11-update-count">{updates.length} {updates.length === 1 ? "update" : "updates"}</span>}
        </div>
        
        {updatesLoading ? (
          <div className="sh-v11-update-list">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="px-5 py-3.5 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-full max-w-lg" />
              </div>
            ))}
          </div>
        ) : updatesFailed ? (
          <QueryErrorState
            error={updatesError}
            onRetry={() => void refetchUpdates()}
            isRetrying={updatesFetching}
            resourceName="alert updates"
            data-testid="error-alert-updates"
          />
        ) : !updates || updates.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <Clock className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">No updates posted yet</p>
          </div>
        ) : (
          <ul className="sh-v11-update-list">
            {updates.map((update) => (
              <li
                key={update.id}
                ref={update.id === latestUpdate?.id ? latestUpdateRef : undefined}
                tabIndex={-1}
                className={`sh-v11-update-row ${update.id === latestUpdate?.id ? "is-latest" : ""}`}
                // The app header sits outside the scroll container. Leave a
                // top gap there and clearance for the fixed phone navigation.
                style={{
                  scrollMarginTop: "1rem",
                  scrollMarginBottom: "calc(4.5rem + var(--sab, env(safe-area-inset-bottom, 0px)))",
                }}
                data-testid={`alert-update-${update.id}`}
              >
                <div className="sh-v11-timeline-marker" aria-hidden="true"><StatusIcon status={update.status} /></div>
                <div className="sh-v11-update-body">
                  <div className="sh-v11-update-meta flex-wrap">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusPill[update.status] || "bg-muted text-muted-foreground"}`} data-testid={`badge-alert-update-status-${update.id}`}>
                      {alertStatusLabel(update.status)}
                    </span>
                    {update.id === latestUpdate?.id && <LatestPill />}
                    <span className="sh-v11-update-date">
                      {format(new Date(update.createdAt), "MMM d, yyyy 'at' h:mm a")}
                    </span>
                  </div>
                  <RichTextContent content={update.message} className="text-sm sh-v11-rich-text" testId={`text-alert-update-message-${update.id}`} />
                  <HistoricalIncidentInformation record={update} />
                  {update.imageUrl && (
                    <ClickableImage src={update.imageUrl} alt="Update attachment" className="max-h-32 rounded-md mt-2" />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {alert.postmortemHtml && alert.postmortemPublishedAt && <section className="rounded-md border p-4 space-y-3">
        <h2 className="font-semibold">Postmortem</h2><RichTextContent content={alert.postmortemHtml} />
      </section>}
      <Link href="/tickets" className="text-sm text-muted-foreground underline">Support tickets</Link>
    </div>
  );
}
