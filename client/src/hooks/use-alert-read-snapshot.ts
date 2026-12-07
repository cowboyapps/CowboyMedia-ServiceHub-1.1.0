import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient, liveQueryOptions } from "@/lib/queryClient";

export function useAlertReadSnapshot(alertId: string | undefined, updateId: string | null, loaded: boolean) {
  const { data: events } = useQuery<{ id: string; referenceId: string | null }[]>({
    queryKey: ["/api/content-notifications/unread-events", "alerts"], ...liveQueryOptions,
  });
  useEffect(() => {
    if (!loaded || !alertId || !events) return;
    const notificationIds = events.filter(event => event.referenceId === alertId).map(event => event.id);
    if (!notificationIds.length) return;
    void apiRequest("POST", "/api/content-notifications/mark-read", { category: "alerts", referenceId: alertId, observedUpdateId: updateId, notificationIds }).then(() => {
      queryClient.setQueryData<typeof events>(["/api/content-notifications/unread-events", "alerts"], current => current?.filter(event => !notificationIds.includes(event.id)));
      for (const key of ["/api/content-notifications/counts", "/api/content-notifications/unread-references", "/api/notifications/unread-count"]) void queryClient.invalidateQueries({ queryKey: [key] });
    }).catch(() => { /* Failed loads or a newer update leave unread state intact. */ });
  }, [alertId, updateId, loaded, events]);
}
