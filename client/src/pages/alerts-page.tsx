import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Link } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { AlertTriangle, CheckCircle2, ChevronRight, Bell } from "lucide-react";
import { liveQueryOptions } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { stripHtml } from "@/lib/rich-text";
import { QueryErrorState } from "@/components/query-error-state";
import type { ServiceAlertWithServices, Service } from "@shared/schema";

import { alertSeverityMeta, incidentStatusPill as statusPill, alertStatusLabel, alertSeverityLabel } from "@/lib/status-meta";

function SectionIcon({ icon: Icon, tone }: { icon: typeof Bell; tone: string }) {
  return (
    <span className={`inline-flex h-9 w-9 items-center justify-center rounded-md ${tone}`}>
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

function SeverityPill({ severity }: { severity: string }) {
  const meta = alertSeverityMeta(severity);
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.pill}`}>
      {alertSeverityLabel(severity)}
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusPill[status] || "bg-muted text-muted-foreground"}`} data-testid="badge-alert-status-pill">
      {alertStatusLabel(status)}
    </span>
  );
}

function ServicePill({ name }: { name: string }) {
  return (
    <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
      {name}
    </span>
  );
}

function RowSkeletons({ rows = 3 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-5 py-3.5">
          <Skeleton className="h-2.5 w-2.5 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export default function AlertsPage() {
  const { user } = useAuth();
  const [followedOnly, setFollowedOnly] = useState(false);
  const { data: alerts, isLoading: alertsLoading, isError: alertsError, error: alertsErrorObj, refetch: refetchAlerts, isFetching: alertsFetching } = useQuery<ServiceAlertWithServices[]>({
    queryKey: ["/api/alerts"],
  });
  const { data: services } = useQuery<Service[]>({
    queryKey: ["/api/services"],
  });

  const unread = useQuery<string[]>({ queryKey: ["/api/content-notifications/unread-references", "alerts"], ...liveQueryOptions });
  const followed = new Set(user?.subscribedServices ?? []);
  const related = (alert: ServiceAlertWithServices) => alert.serviceIds.some(id => followed.has(id));
  const visible = [...(alerts ?? [])].filter(alert => !followedOnly || !followed.size || related(alert)).sort((a, b) => Number(related(b)) - Number(related(a)));

  const serviceMap = new Map(services?.map((s) => [s.id, s.name]) || []);
  const activeAlerts = visible.filter((a) => a.status !== "resolved");
  const resolvedAlerts = visible.filter((a) => a.status === "resolved");

  return (
    <div className="sh-page sh-v11-alerts-list-page space-y-6">
      <PageHeader title="Service alerts" subtitle="Clear updates when a service needs attention." testId="text-alerts-title" />
      <div className="flex flex-wrap gap-3 text-sm">
        <button className="min-h-11 rounded-md border px-3" aria-pressed={!followedOnly} onClick={() => setFollowedOnly(false)}>View all alerts</button>
        {followed.size > 0 && <button className="min-h-11 rounded-md border px-3" aria-pressed={followedOnly} onClick={() => setFollowedOnly(true)}>Followed services</button>}
        <p className="self-center text-muted-foreground">{followed.size ? "Followed services are listed first." : "Showing every service. Follow services in Settings to personalize this view."}</p>
      </div>

      {alertsError ? (
        <QueryErrorState
          error={alertsErrorObj}
          onRetry={() => refetchAlerts()}
          isRetrying={alertsFetching}
          resourceName="alerts"
          data-testid="error-alerts"
        />
      ) : (
      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active" data-testid="tab-active-alerts">
            Active ({activeAlerts.length})
          </TabsTrigger>
          <TabsTrigger value="resolved" data-testid="tab-resolved-alerts">
            Resolved ({resolvedAlerts.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="mt-4">
          <section className="sh-panel sh-v11-alert-list-panel rounded-xl border border-card-border bg-card overflow-hidden">
            <div className="sh-section-head sh-v11-list-section-head flex items-center justify-between px-5 py-4 border-b border-border">
              <h2 className="text-sm font-semibold flex items-center gap-3">
                <SectionIcon icon={AlertTriangle} tone="bg-status-away/10 text-status-away" />
                Active incidents
              </h2>
              {activeAlerts.length > 0 && (
                <span className="rounded-full bg-status-away/15 px-2.5 py-0.5 text-xs font-medium text-status-away">
                  {activeAlerts.length} active
                </span>
              )}
            </div>
            {alertsLoading ? (
              <RowSkeletons />
            ) : activeAlerts.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <CheckCircle2 className="w-10 h-10 mx-auto mb-3 text-status-online animate-status-glow" />
                <p className="font-medium">{followedOnly && followed.size ? "No active alerts for followed services" : "All Clear"}</p>
                <p className="text-sm text-muted-foreground mt-1">{followedOnly && followed.size ? "Choose View all alerts to see other services." : "No active incidents at this time"}</p>
              </div>
            ) : (
              <ul className="sh-v11-alert-list divide-y divide-border">
                {activeAlerts.map((alert) => {
                  const meta = alertSeverityMeta(alert.severity);
                  return (
                    <li key={alert.id}>
                      <Link
                        href={`/alerts/${alert.id}`}
                        className="sh-row sh-v11-alert-list-row flex items-start gap-3 px-4 py-3 hover-elevate"
                        data-testid={`card-alert-${alert.id}`}
                      >
                        <span className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${meta.dot}`} />
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <p className="sh-v11-list-title break-words text-sm font-semibold">{alert.title} {unread.data?.includes(alert.id) && <span className="text-xs text-primary">New to you</span>}</p>
                          <p className="sh-v11-list-excerpt text-xs text-muted-foreground line-clamp-1">{stripHtml(alert.description)}</p>
                          <div className="flex items-center gap-2 flex-wrap">
                            <SeverityPill severity={alert.severity} />
                            <StatusPill status={alert.status} />
                            {alert.serviceIds?.map((sid) => serviceMap.get(sid) && (
                              <ServicePill key={sid} name={serviceMap.get(sid)!} />
                            ))}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </TabsContent>

        <TabsContent value="resolved" className="mt-4">
          <section className="sh-panel sh-v11-alert-list-panel rounded-xl border border-card-border bg-card overflow-hidden">
            <div className="sh-section-head sh-v11-list-section-head flex items-center justify-between px-5 py-4 border-b border-border">
              <h2 className="text-sm font-semibold flex items-center gap-3">
                <SectionIcon icon={CheckCircle2} tone="bg-status-online/10 text-status-online" />
                Resolved incidents
              </h2>
            </div>
            {alertsLoading ? (
              <RowSkeletons />
            ) : resolvedAlerts.length === 0 ? (
              <EmptyState icon={CheckCircle2} title="No resolved incidents yet" hint="Resolved incidents will be archived here." />
            ) : (
              <ul className="sh-v11-alert-list divide-y divide-border">
                {resolvedAlerts.map((alert) => (
                  <li key={alert.id}>
                    <Link
                      href={`/alerts/${alert.id}`}
                      className="sh-row sh-v11-alert-list-row flex items-start gap-3 px-4 py-3 hover-elevate"
                      data-testid={`card-alert-resolved-${alert.id}`}
                    >
                      <span className="mt-1.5 h-2.5 w-2.5 rounded-full bg-status-online shrink-0" />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <p className="sh-v11-list-title break-words text-sm font-semibold">{alert.title}</p>
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusPill status="resolved" />
                          {alert.serviceIds?.map((sid) => serviceMap.get(sid) && (
                            <ServicePill key={sid} name={serviceMap.get(sid)!} />
                          ))}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Resolved {alert.resolvedAt ? formatDistanceToNow(new Date(alert.resolvedAt), { addSuffix: true }) : ""}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </TabsContent>
      </Tabs>
      )}
    </div>
  );
}
