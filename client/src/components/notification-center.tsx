import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Bell, X, Mail, MessageSquare, AlertTriangle, Newspaper, Activity, FileText, RefreshCw, CheckCheck, UserPlus, MonitorX, MonitorCheck, ChevronDown, CheckCircle2 } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { hapticLight, hapticMedium } from "@/lib/haptics";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { formatDistanceToNow, isToday, isYesterday, format } from "date-fns";
import { groupNotifications, type UserNotification, type GroupedNotification } from "@/lib/notification-grouping";

const typeIcons: Record<string, typeof Bell> = {
  message: Mail,
  ticket_update: MessageSquare,
  alert: AlertTriangle,
  news: Newspaper,
  service_status: Activity,
  service_update: RefreshCw,
  report_update: FileText,
  new_signup: UserPlus,
  new_ticket: MessageSquare,
  new_report: FileText,
  monitor_down: MonitorX,
  monitor_up: MonitorCheck,
};

function getIcon(type: string) {
  return typeIcons[type] || Bell;
}

const typeTones: Record<string, string> = {
  message: "bg-primary/10 dark:bg-primary/20 text-primary",
  ticket_update: "bg-primary/10 dark:bg-primary/20 text-primary",
  new_ticket: "bg-primary/10 dark:bg-primary/20 text-primary",
  alert: "bg-destructive/10 text-destructive",
  monitor_down: "bg-destructive/10 text-destructive",
  news: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  service_status: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  service_update: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  report_update: "bg-primary/10 dark:bg-primary/20 text-primary",
  new_report: "bg-primary/10 dark:bg-primary/20 text-primary",
  new_signup: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  monitor_up: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
};

function getTone(type: string) {
  return typeTones[type] || "bg-muted text-muted-foreground";
}

function TypeIconCircle({ type }: { type: string }) {
  const Icon = getIcon(type);
  return (
    <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${getTone(type)}`}>
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

function SectionIcon({ icon: Icon, tone }: { icon: typeof Bell; tone: string }) {
  return (
    <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${tone}`}>
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

function NewBadge() {
  return (
    <span className="rounded-full bg-status-busy px-1.5 py-0.5 text-[10px] font-semibold uppercase text-background shrink-0">
      New
    </span>
  );
}

function RowSkeletons({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-start gap-3 px-5 py-3.5">
          <Skeleton className="h-9 w-9 rounded-md shrink-0 mt-0.5" />
          <div className="flex-1 space-y-2 py-1">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

type DayGroup = {
  label: string;
  groups: GroupedNotification[];
};

function groupByDay(groups: GroupedNotification[]): DayGroup[] {
  const result: DayGroup[] = [];
  let currentLabel = "";
  let currentGroups: GroupedNotification[] = [];
  
  for (const g of groups) {
    const d = new Date(g.latest.createdAt);
    let label = "";
    if (isToday(d)) {
      label = "Today";
    } else if (isYesterday(d)) {
      label = "Yesterday";
    } else {
      label = format(d, "MMMM d, yyyy");
    }
    
    if (label !== currentLabel) {
      if (currentGroups.length > 0) {
        result.push({ label: currentLabel, groups: currentGroups });
      }
      currentLabel = label;
      currentGroups = [g];
    } else {
      currentGroups.push(g);
    }
  }
  if (currentGroups.length > 0) {
    result.push({ label: currentLabel, groups: currentGroups });
  }
  return result;
}

const RELATED_BADGE_KEYS = [
  "/api/notifications/unread-count",
  "/api/ticket-notifications/unread-count",
  "/api/message-threads/unread-count",
  "/api/report-notifications/unread-count",
  "/api/content-notifications/counts",
];

function badgeKeysForType(type: string): string[] {
  const keys: string[] = [];
  if (type === "ticket_update" || type === "new_ticket") keys.push("/api/ticket-notifications/unread-count");
  if (type === "message") keys.push("/api/message-threads/unread-count");
  if (type === "report_update" || type === "new_report") keys.push("/api/report-notifications/unread-count");
  if (["alert", "news", "service_status", "service_update", "new_signup"].includes(type)) keys.push("/api/content-notifications/counts");
  return keys;
}

// Invalidate the always-on notifications badge plus every category badge touched
// by any notification in the group — a collapsed row can span multiple types, so
// keying off only the latest one would leave sibling badges stale.
function invalidateBadgesForTypes(types: Iterable<string>) {
  const keys = new Set<string>(["/api/notifications/unread-count"]);
  for (const type of types) {
    for (const key of badgeKeysForType(type)) keys.add(key);
  }
  for (const key of keys) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
}

export function NotificationList({ onNavigate }: { onNavigate: (url: string) => void }) {
  const [hasSyncedBadges, setHasSyncedBadges] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const { toast } = useToast();
  const { data: notifications = [], isLoading } = useQuery<UserNotification[]>({
    queryKey: ["/api/notifications"],
    refetchInterval: 30000,
  });

  // Per-area unread counters (shared cache with useAppBadge). The app badge is
  // their sum, so "Clear all" must be reachable whenever any of them is
  // non-zero — even if the visible notification list is empty (phantom badge).
  const { data: ticketCount } = useQuery<{ count: number }>({ queryKey: ["/api/ticket-notifications/unread-count"] });
  const { data: messageCount } = useQuery<{ count: number }>({ queryKey: ["/api/message-threads/unread-count"] });
  const { data: reportCount } = useQuery<{ count: number }>({ queryKey: ["/api/report-notifications/unread-count"] });
  const { data: contentCounts } = useQuery<Record<string, number>>({ queryKey: ["/api/content-notifications/counts"] });
  const badgeTotal =
    (ticketCount?.count ?? 0) +
    (messageCount?.count ?? 0) +
    (reportCount?.count ?? 0) +
    Object.values(contentCounts ?? {}).reduce((sum, c) => sum + c, 0);

  const dismissMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(
        ids.map((id) => apiRequest("PATCH", `/api/notifications/${id}/dismiss`)),
      );
    },
    onMutate: async (ids: string[]) => {
      await queryClient.cancelQueries({ queryKey: ["/api/notifications"] });
      await queryClient.cancelQueries({ queryKey: ["/api/notifications/unread-count"] });
      const prevList = queryClient.getQueryData<UserNotification[]>(["/api/notifications"]);
      const prevCount = queryClient.getQueryData<{ count: number }>(["/api/notifications/unread-count"]);
      const idSet = new Set(ids);
      const removedUnread = (prevList ?? []).filter((n) => idSet.has(n.id) && !n.readAt).length;
      queryClient.setQueryData<UserNotification[]>(["/api/notifications"], (old) =>
        (old ?? []).filter((n) => !idSet.has(n.id)),
      );
      if (removedUnread > 0) {
        queryClient.setQueryData<{ count: number }>(["/api/notifications/unread-count"], (old) => ({
          count: Math.max(0, (old?.count ?? 0) - removedUnread),
        }));
      }
      return { prevList, prevCount };
    },
    onError: (_err, _ids, ctx) => {
      if (ctx?.prevList) queryClient.setQueryData(["/api/notifications"], ctx.prevList);
      if (ctx?.prevCount) queryClient.setQueryData(["/api/notifications/unread-count"], ctx.prevCount);
      toast({ title: "Couldn't dismiss notification", description: "We'll put it back. Try again in a moment.", variant: "destructive" });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/notifications/mark-all-read");
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["/api/notifications"] });
      await queryClient.cancelQueries({ queryKey: ["/api/notifications/unread-count"] });
      const prevList = queryClient.getQueryData<UserNotification[]>(["/api/notifications"]);
      const prevCount = queryClient.getQueryData<{ count: number }>(["/api/notifications/unread-count"]);
      const now = new Date().toISOString();
      queryClient.setQueryData<UserNotification[]>(["/api/notifications"], (old) =>
        (old ?? []).map((n) => (n.readAt ? n : { ...n, readAt: now })),
      );
      queryClient.setQueryData<{ count: number }>(["/api/notifications/unread-count"], { count: 0 });
      return { prevList, prevCount };
    },
    onError: (_err, _v, ctx) => {
      if (ctx?.prevList) queryClient.setQueryData(["/api/notifications"], ctx.prevList);
      if (ctx?.prevCount) queryClient.setQueryData(["/api/notifications/unread-count"], ctx.prevCount);
      toast({ title: "Couldn't clear notifications", description: "Please try again.", variant: "destructive" });
    },
    onSettled: () => {
      for (const key of RELATED_BADGE_KEYS) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const handleMarkAllRead = () => {
    hapticMedium();
    markAllReadMutation.mutate();
  };

  useEffect(() => {
    if (!isLoading && notifications.length === 0 && !hasSyncedBadges) {
      setHasSyncedBadges(true);
      apiRequest("POST", "/api/notifications/mark-all-read")
        .then(() => {
          for (const key of RELATED_BADGE_KEYS) {
            queryClient.invalidateQueries({ queryKey: [key] });
          }
        })
        .catch(() => {});
    }
  }, [isLoading, notifications.length, hasSyncedBadges]);

  if (isLoading) {
    return (
      <div className="p-4 space-y-3">
        {[1, 2, 3].map(i => (
          <div key={i} className="flex gap-3 animate-pulse">
            <div className="w-9 h-9 rounded-full bg-muted shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3 bg-muted rounded w-3/4" />
              <div className="h-3 bg-muted rounded w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const groupedNotifications: GroupedNotification[] = groupNotifications(notifications);

  const handleDismissGroup = (e: React.MouseEvent, group: GroupedNotification) => {
    e.stopPropagation();
    hapticLight();
    const ids = group.notifications.map((n) => n.id);
    dismissMutation.mutate(ids);
    invalidateBadgesForTypes(group.notifications.map((n) => n.type));
  };

  const openNotification = (notif: UserNotification) => {
    dismissMutation.mutate([notif.id]);
    invalidateBadgesForTypes([notif.type]);
    if (notif.url) {
      onNavigate(notif.url);
    }
  };

  const handleTapGroup = (group: GroupedNotification) => {
    hapticLight();
    if (group.count > 1) {
      setExpandedKeys((prev) => {
        const next = new Set(prev);
        if (next.has(group.key)) next.delete(group.key);
        else next.add(group.key);
        return next;
      });
      return;
    }
    openNotification(group.latest);
  };

  const handleOpenItem = (notif: UserNotification) => {
    hapticLight();
    openNotification(notif);
  };

  const handleDismissItem = (e: React.MouseEvent, notif: UserNotification) => {
    e.stopPropagation();
    hapticLight();
    dismissMutation.mutate([notif.id]);
    invalidateBadgesForTypes([notif.type]);
  };

  return (
    <div className="sh-v11-app sh-notification-panel flex flex-col bg-card h-full rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-border sticky top-0 bg-card z-10">
        <h3 className="text-sm font-semibold flex items-center gap-3" data-testid="text-notifications-title">
          <SectionIcon icon={Bell} tone="bg-status-online/10 text-status-online" />
          Notifications
        </h3>
        {!isLoading && (notifications.length > 0 || badgeTotal > 0) && (
          <Button
            variant="ghost"
            size="sm"
            className="text-xs h-8 gap-1.5 px-2"
            onClick={handleMarkAllRead}
            data-testid="button-mark-all-read"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Clear all
          </Button>
        )}
      </div>
      <ScrollArea className="flex-1 max-h-[60vh] md:max-h-[450px]">
        {groupedNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-5 text-center">
            <CheckCircle2 className="w-10 h-10 mb-3 text-status-online animate-status-glow" />
            <p className="font-medium">All caught up</p>
            <p className="text-sm text-muted-foreground mt-1">You have no unread notifications</p>
          </div>
        ) : (
          <div className="pb-2">
            {groupByDay(groupedNotifications).map((day) => (
              <div key={day.label} className="mt-2 first:mt-0">
                <div className="sticky top-0 z-10 bg-muted/40 backdrop-blur-md px-5 py-1.5 border-y border-border/50 first:border-t-0">
                  <span className="text-[11px] font-semibold tracking-wide uppercase text-muted-foreground">
                    {day.label}
                  </span>
                </div>
                <div className="divide-y divide-border">
                  <AnimatePresence initial={false}>
                    {day.groups.map((group) => {
                      const notif = group.latest;
                      const Icon = getIcon(notif.type);
                      const isUnread = group.notifications.some(n => !n.readAt);
                      const isExpandable = group.count > 1;
                      const isExpanded = isExpandable && expandedKeys.has(group.key);
                      return (
                        <motion.div
                          key={group.key}
                          layout
                          initial={false}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
                          style={{ overflow: "hidden" }}
                          className="stagger-item"
                        >
                          <div
                            role="button"
                            tabIndex={0}
                            aria-expanded={isExpandable ? isExpanded : undefined}
                            onClick={() => handleTapGroup(group)}
                            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleTapGroup(group); } }}
                            className={`flex items-start gap-3 w-full px-5 py-3.5 text-left transition-colors tap-interactive hover:bg-muted/50 cursor-pointer hover-elevate ${isUnread ? "" : "opacity-80"}`}
                            data-testid={`notification-item-${notif.id}`}
                          >
                            <div className="relative shrink-0">
                              <TypeIconCircle type={notif.type} />
                              {isUnread && (
                                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-status-busy ring-2 ring-card animate-status-pulse" />
                              )}
                            </div>
                            
                            <div className="flex-1 min-w-0 space-y-1">
                              <p className={`text-sm flex items-center gap-2 ${isUnread ? "font-medium" : "font-normal text-muted-foreground"}`}>
                                <span className="truncate">{notif.title}</span>
                                {group.count > 1 && (
                                  <span className="flex-shrink-0 text-[10px] font-medium bg-muted text-foreground px-1.5 py-0.5 rounded-full">
                                    {group.count}
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-muted-foreground line-clamp-2">
                                {group.count > 1
                                  ? notif.type === "message"
                                    ? `${group.count} new messages`
                                    : `${group.count} updates`
                                  : notif.body}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true })}
                              </p>
                            </div>
                            
                            {isExpandable && (
                              <ChevronDown
                                className={`flex-shrink-0 w-4 h-4 text-muted-foreground mt-1 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}
                                data-testid={`chevron-group-${group.key}`}
                              />
                            )}
                            <button
                              onClick={(e) => handleDismissGroup(e, group)}
                              className="flex-shrink-0 p-1.5 -mr-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors mt-0.5"
                              data-testid={`button-dismiss-${group.key}`}
                              aria-label="Dismiss all"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                key={`${group.key}-items`}
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
                                style={{ overflow: "hidden" }}
                                className="bg-muted/10 border-t border-border/50"
                              >
                                <div className="divide-y divide-border/50">
                                  {group.notifications.map(item => {
                                    const itemUnread = !item.readAt;
                                    return (
                                      <div
                                        key={item.id}
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => handleOpenItem(item)}
                                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleOpenItem(item); } }}
                                        className={`flex items-start gap-3 w-full pl-11 pr-5 py-3 text-left transition-colors tap-interactive hover:bg-muted/50 cursor-pointer ${itemUnread ? "" : "opacity-80"}`}
                                        data-testid={`notification-subitem-${item.id}`}
                                      >
                                        <div className="flex-1 min-w-0 space-y-1">
                                          <p className={`text-xs ${itemUnread ? "font-medium" : "text-muted-foreground"}`}>{item.title}</p>
                                          <p className="text-xs text-muted-foreground line-clamp-2">{item.body}</p>
                                          <p className="text-[10px] text-muted-foreground">
                                            {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                                          </p>
                                        </div>
                                        <button
                                          onClick={(e) => handleDismissItem(e, item)}
                                          className="flex-shrink-0 p-1 -mr-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                          data-testid={`button-dismiss-item-${item.id}`}
                                          aria-label="Dismiss notification"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const [, navigate] = useLocation();

  const { data: unreadData } = useQuery<{ count: number }>({
    queryKey: ["/api/notifications/unread-count"],
    refetchInterval: 15000,
    enabled: !!user,
  });
  const unreadCount = unreadData?.count ?? 0;

  const handleNavigate = (url: string) => {
    setOpen(false);
    navigate(url);
  };

  const bellButton = (
    <button
      onClick={() => { hapticLight(); setOpen(true); }}
      className="sh-notification-trigger relative p-2 rounded-md hover:bg-muted/80 tap-interactive transition-colors"
      data-testid="button-notification-bell"
    >
      <Bell className="w-5 h-5 text-foreground" />
      {unreadCount > 0 && (
        <span
          className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-destructive text-destructive-foreground text-[10px] font-bold rounded-full flex items-center justify-center px-1"
          data-testid="badge-notification-count"
        >
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </button>
  );

  if (isMobile) {
    return (
      <>
        {bellButton}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent
            side="bottom"
            className="rounded-t-2xl px-0 pt-3 pb-4 max-h-[80vh] data-[state=open]:duration-200 data-[state=closed]:duration-150"
          >
            <VisuallyHidden>
              <SheetTitle>Notifications</SheetTitle>
            </VisuallyHidden>
            <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-2" />
            <NotificationList onNavigate={handleNavigate} />
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {bellButton}
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0" align="end" sideOffset={8}>
        <NotificationList onNavigate={handleNavigate} />
      </PopoverContent>
    </Popover>
  );
}
