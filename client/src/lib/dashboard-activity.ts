import type { ServiceAlertWithServices } from "@shared/schema";
import { DASHBOARD_RESOLUTION_LIMIT, type AlertResolution } from "@shared/dashboard-activity";
import { dashboardDate } from "./dashboard-health";
import type { QueryClient } from "@tanstack/react-query";

export function dashboardResolutions(alerts: ServiceAlertWithServices[], resolutions?: AlertResolution[]) {
  const byId = new Map(resolutions?.map(resolution => [resolution.alertId, resolution]));
  return [...new Map(alerts.filter(alert => alert.status === "resolved" && (!resolutions || byId.has(alert.id))).map(alert => [alert.id, alert])).values()]
    .map(alert => {
      const resolution = byId.get(alert.id);
      return {
        alert,
        resolution,
        // Never substitute the original report date or investigating text.
        date: dashboardDate(resolution?.resolvedAt) ?? dashboardDate(alert.resolvedAt),
      };
    })
    .sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0) || b.alert.id.localeCompare(a.alert.id))
    .slice(0, DASHBOARD_RESOLUTION_LIMIT);
}

/** Share the existing lifecycle broadcasts; silent writes emit these too. */
export function refreshDashboardActivity(client: QueryClient, event: { type?: string }) {
  if (!["new_alert", "alert_update", "alert_updated", "alert_resolved", "alert_deleted", "service_updated"].includes(event.type ?? "")) return;
  void client.invalidateQueries({ queryKey: ["/api/alerts"] });
  void client.invalidateQueries({ queryKey: ["/api/services"] });
}
