import "@/lib/streamexec-return";
import { useState, useEffect, useRef, useCallback } from "react";
import { lazyPage } from "@/components/lazy-page";
import { flushSync } from "react-dom";
import { GlobalSocketProvider, useGlobalSocket } from "@/contexts/global-socket-context";
import { Switch, Route, Router, useLocation } from "wouter";
import { queryClient, apiRequest } from "./lib/queryClient";
import { QueryClientProvider, useQuery, useMutation } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { useToast } from "@/hooks/use-toast";
import { serverActionErrorMessage } from "@/lib/server-error";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/lib/theme-provider";
import { AuthProvider, useAuth } from "@/lib/auth";
import { SplashScreen } from "@/components/splash-screen";
import { AppErrorBoundary } from "@/components/error-boundary";
import { OfflineBanner } from "@/components/offline-banner";
import { useScrollRestore } from "@/hooks/use-scroll-restore";
import { onlineManager } from "@tanstack/react-query";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { BottomNav } from "@/components/bottom-nav";
import { useIsMobile, usePhonePortraitPreference } from "@/hooks/use-mobile";
import { useKeyboardOpen } from "@/hooks/use-keyboard-open";
import { Link } from "wouter";

import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Smartphone, BellRing, Settings, CheckCircle, Activity, Megaphone, ArrowRightLeft, Home, PackagePlus } from "lucide-react";
import DOMPurify from "dompurify";
import type { Announcement } from "@shared/schema";
import { NotificationCenter } from "@/components/notification-center";
import { CommandPalette } from "@/components/command-palette";
import { Search } from "lucide-react";
import { OnboardingTour } from "@/components/onboarding-tour";
import { WhmcsLinkDialog } from "@/components/whmcs-link-dialog";
import { format } from "date-fns";
import { subscribeToPush, isPushSupported, isSubscribedToPush, syncPushSubscription } from "@/lib/push-notifications";
import { BrandLogo } from "@/components/brand-logo";
import { PullToRefresh } from "@/components/pull-to-refresh";
import { PwaInstallBanner } from "@/components/pwa-install-banner";
import { useAppBadge } from "@/hooks/use-app-badge";
import { useViewportUnpan } from "@/hooks/use-viewport-unpan";
import NotFound from "@/pages/not-found";
import AuthPage from "@/pages/auth-page";
import Dashboard from "@/pages/dashboard";
import ServicesPage from "@/pages/services-page";
import AlertsPage from "@/pages/alerts-page";
const AlertDetail = lazyPage(() => import("@/pages/alert-detail"));
const NewsPage = lazyPage(() => import("@/pages/news-page"));
const NewsDetail = lazyPage(() => import("@/pages/news-detail"));
const PromotionsPage = lazyPage(() => import("@/pages/promotions"));
const TicketsPage = lazyPage(() => import("@/pages/tickets-page"));
const TicketDetail = lazyPage(() => import("@/pages/ticket-detail"));
const WhmcsTicketDetail = lazyPage(() => import("@/pages/whmcs-ticket-detail"));
const SettingsPage = lazyPage(() => import("@/pages/settings-page"));
const BillingPage = lazyPage(() => import("@/pages/billing-page"));
const MyServicesPage = lazyPage(() => import("@/pages/my-services-page"));
const AdminPortal = lazyPage(() => import("@/pages/admin-portal"));
const MessagesPage = lazyPage(() => import("@/pages/messages-page"));
const ReportRequestPage = lazyPage(() => import("@/pages/report-request-page"));
const ServiceUpdatesPage = lazyPage(() => import("@/pages/service-updates-page"));
const ServiceDetail = lazyPage(() => import("@/pages/service-detail"));
const DownloadsPage = lazyPage(() => import("@/pages/downloads-page"));
const ForgotPasswordPage = lazyPage(() => import("@/pages/forgot-password-page"));
const ResetPasswordPage = lazyPage(() => import("@/pages/reset-password-page"));
const PublicStatusPage = lazyPage(() => import("@/pages/public-status-page"));
const PublicIncidentPage = lazyPage(() => import("@/pages/public-incident-page"));
const CommunityChatPage = lazyPage(() => import("@/pages/community-chat-page"));
const KnowledgePage = lazyPage(() => import("@/pages/knowledge-page"));
const WhatsNewPage = lazyPage(() => import("@/pages/whats-new-page"));
import { ServicesPickerWizard } from "@/pages/services-picker-wizard";
import { ChangelogPublishPrompt } from "@/components/changelog-publish-prompt";
import { WelcomeV7Dialog } from "@/components/welcome-v7-dialog";
import { SetupReminderDialog } from "@/components/setup-reminder-dialog";
import { StreamexecAnnouncement } from "@/components/streamexec-announcement";
import { StreamexecReturnHandler } from "@/components/streamexec-return-handler";
import { PrivateMessagePopup } from "@/components/private-message-popup";
import { useModalSlot } from "@/lib/modal-queue";

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => unknown;
};

/**
 * Wraps the routed page area and crossfades between routes using the browser's
 * View Transitions API — the outgoing page eases out while the incoming page
 * eases in. Crucially there is NO second React tree and NO remount: the route
 * swaps exactly once (identical to a plain navigation), so no page's mount
 * effects run twice and behavior is unchanged. The rendered content is pinned
 * to `renderedLocation` and only advanced inside the transition callback (via
 * `flushSync`) so the browser can snapshot the old frame before the DOM
 * updates. Navigation still flows through the real browser location hook, so
 * in-page links keep working normally. Falls back to an instant swap when the
 * API is unavailable or the user prefers reduced motion — nothing can ever get
 * stuck and interaction is never delayed.
 */
function PageTransition({ children }: { children: React.ReactNode }) {
  const [location, navigate] = useLocation();
  const prefersReduced = usePrefersReducedMotion();
  const [renderedLocation, setRenderedLocation] = useState(location);

  useEffect(() => {
    if (location === renderedLocation) return;
    const swap = () => setRenderedLocation(location);
    const doc = typeof document !== "undefined" ? (document as ViewTransitionDocument) : undefined;
    if (prefersReduced || !doc || typeof doc.startViewTransition !== "function") {
      swap();
      return;
    }
    doc.startViewTransition(() => flushSync(swap));
  }, [location, renderedLocation, prefersReduced]);

  const routerHook = useCallback(
    () => [renderedLocation, navigate] as [string, typeof navigate],
    [renderedLocation, navigate]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <Router hook={routerHook}>{children}</Router>
    </div>
  );
}

function AppRouter() {
  return (
    <PageTransition>
      <Switch>
        <Route path="/login" component={AuthPage} />
        <Route path="/" component={Dashboard} />
        <Route path="/services" component={ServicesPage} />
        <Route path="/services/:id" component={ServiceDetail} />
        <Route path="/alerts" component={AlertsPage} />
        <Route path="/alerts/:id" component={AlertDetail} />
        <Route path="/news" component={NewsPage} />
        <Route path="/news/:id" component={NewsDetail} />
        <Route path="/promotions" component={PromotionsPage} />
        <Route path="/tickets" component={TicketsPage} />
        <Route path="/tickets/:id" component={TicketDetail} />
        <Route path="/whmcs-tickets/:id" component={WhmcsTicketDetail} />
        <Route path="/settings" component={SettingsPage} />
        <Route path="/my-services" component={MyServicesPage} />
        <Route path="/billing" component={BillingPage} />
        <Route path="/messages" component={MessagesPage} />
        <Route path="/messages/:id" component={MessagesPage} />
        <Route path="/service-updates" component={ServiceUpdatesPage} />
        <Route path="/report-request" component={ReportRequestPage} />
        <Route path="/downloads" component={DownloadsPage} />
        <Route path="/community" component={CommunityChatPage} />
        <Route path="/knowledge" component={KnowledgePage} />
        <Route path="/knowledge/:slug" component={KnowledgePage} />
        <Route path="/whats-new" component={WhatsNewPage} />
        <Route path="/admin" component={AdminPortal} />
        <Route component={NotFound} />
      </Switch>
    </PageTransition>
  );
}

type AdminAwayStatus = {
  enabled: boolean;
  isActive: boolean;
  startAt: string | null;
  endAt: string | null;
  message: string;
};

function useSupportAwayStatus() {
  const { user } = useAuth();
  return useQuery<AdminAwayStatus>({
    queryKey: ["/api/support-away/status"],
    enabled: !!user,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}

function AdminAwayBanner() {
  const { user } = useAuth();
  const { data } = useSupportAwayStatus();
  if (!user || (user.role !== "admin" && user.role !== "master_admin")) return null;
  if (!data?.isActive) return null;
  const endLabel = data.endAt
    ? new Date(data.endAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : null;
  return (
    <div
      className="flex items-start gap-2 px-3 py-2 border-b bg-orange-500/15 dark:bg-orange-500/20 text-xs"
      data-testid="banner-admin-away-active"
    >
      <span className="inline-flex items-center rounded-sm bg-orange-500 text-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide flex-shrink-0 mt-0.5">
        Away
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-orange-900 dark:text-orange-100">
          <span className="font-medium">Support away message is active.</span>{" "}
          New tickets receive the away auto-reply{endLabel ? ` until ${endLabel}` : ""}.
        </p>
      </div>
      <Link
        href="/admin?tab=support-away"
        className="text-orange-900 dark:text-orange-100 underline whitespace-nowrap"
        data-testid="link-admin-away-manage"
      >
        Manage
      </Link>
    </div>
  );
}

function AuthenticatedLayout() {
  usePhonePortraitPreference();
  const [location] = useLocation();
  const isMobile = useIsMobile();
  const keyboardOpen = useKeyboardOpen();
  const { user } = useAuth();

  useEffect(() => {
    if (!user?.id) return;
    syncPushSubscription();
  }, [user?.id]);

  const isTicketDetail = /^\/tickets\/[^/?]+/.test(location);
  const isMessageChat = /^\/messages\/[^/?]+/.test(location);
  const isCommunityChat = /^\/community(\/|$)/.test(location);
  const isFullHeightChat = isTicketDetail || isMessageChat || isCommunityChat;
  const isNewsPage = /^\/news(\/|$)/.test(location);
  const isAdminPortal = /^\/admin/.test(location);
  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollRestore(scrollRef);
  useAppBadge();
  useViewportUnpan();

  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div
        className="sh-v11-app flex w-full overflow-hidden"
        style={{
          height:
            "calc(100dvh - var(--sat, env(safe-area-inset-top, 0px)) - var(--sab, env(safe-area-inset-bottom, 0px)))",
        }}
      >
        <AppSidebar />
        <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
          <OfflineBanner />
          <AdminAwayBanner />
          <header className="sh-app-header relative flex items-center flex-shrink-0 px-3 py-2.5 border-b bg-muted min-h-[3rem]">
            <div className="z-10">
              {isMobile ? (
                <Link href="/" aria-label="Dashboard" aria-current={location === "/" ? "page" : undefined} className="sh-home-control flex items-center gap-1.5 no-underline tap-interactive rounded-lg px-2.5 py-1.5 border border-border bg-background/60 hover-elevate transition-colors" data-testid="link-header-dashboard">
                  <Home className="w-4 h-4 text-primary" />
                  <span className="sr-only">Dashboard</span>
                </Link>
              ) : (
                <SidebarTrigger className="h-10 w-10 min-h-[40px] min-w-[40px] [&_svg]:!h-5 [&_svg]:!w-5" data-testid="button-sidebar-toggle" />
              )}
            </div>
            <div className="sh-header-brand">
              <Link href="/" aria-label="CowboyMedia ServiceHub dashboard" data-testid="link-header-home">
                <BrandLogo className={`${isMobile ? "h-9" : "h-8"} cursor-pointer`} />
              </Link>
            </div>
            <div className="z-10 ml-auto flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="sh-search-control h-11 min-w-11 gap-2 px-2 sm:px-3 text-muted-foreground hover:text-foreground"
                onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
                data-testid="button-open-command-palette"
                aria-label="Open search"
              >
                <Search className="w-4 h-4" />
                <span className={`${isMobile ? "hidden" : "inline"} text-xs`}>Search</span>
                <kbd className={`${isMobile ? "hidden" : "inline"} ml-1 pointer-events-none h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100`}>
                  ⌘K
                </kbd>
              </Button>
              <NotificationCenter />
            </div>
          </header>
          <PullToRefresh ref={scrollRef} id="app-scroll-container" className={`flex-1 min-h-0 ${isFullHeightChat ? 'flex flex-col overflow-hidden' : 'overflow-auto'} ${isMobile && !keyboardOpen ? 'pb-[calc(3.5rem+var(--sab,env(safe-area-inset-bottom,0px)))]' : ''}`} disabled={isFullHeightChat || isNewsPage || isAdminPortal}>
            <main className={isFullHeightChat ? "flex-1 flex flex-col min-h-0" : "p-3 sm:p-6"}>
              <AppRouter />
            </main>
          </PullToRefresh>
          <BottomNav />
        </div>
      </div>
    </SidebarProvider>
  );
}

interface BroadcastMsg {
  id: string;
  title: string;
  message: string;
  senderId: string;
  createdAt: string;
}

function BroadcastAlertPopup() {
  const { user } = useAuth();
  const { subscribe } = useGlobalSocket();
  const [queue, setQueue] = useState<BroadcastMsg[]>([]);
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<string>>(new Set());

  const { data: unreadBroadcasts } = useQuery<BroadcastMsg[]>({
    queryKey: ["/api/broadcasts/unread"],
    enabled: !!user,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!unreadBroadcasts) return;
    setQueue(prev => {
      const existingIds = new Set(prev.map(b => b.id));
      const newFromApi = unreadBroadcasts.filter(b => !existingIds.has(b.id) && !acknowledgedIds.has(b.id));
      const stillUnread = prev.filter(b => unreadBroadcasts.some(u => u.id === b.id) || !acknowledgedIds.has(b.id));
      const merged = [...stillUnread];
      for (const b of newFromApi) {
        if (!merged.some(m => m.id === b.id)) merged.push(b);
      }
      return merged.filter(b => !acknowledgedIds.has(b.id));
    });
  }, [unreadBroadcasts, acknowledgedIds]);

  useEffect(() => {
    if (!user) return;
    const handleWs = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "broadcast_alert" && data.recipientIds?.includes(user.id)) {
          const newBroadcast = { id: data.broadcastId, title: data.title, message: data.message, senderId: "", createdAt: new Date().toISOString() };
          setQueue(prev => prev.some(b => b.id === newBroadcast.id) ? prev : [...prev, newBroadcast]);
        }
      } catch {}
    };
    return subscribe(handleWs);
  }, [user, subscribe]);

  const acknowledgeMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("POST", `/api/broadcasts/${id}/acknowledge`);
      return id;
    },
    onSuccess: (id: string) => {
      setAcknowledgedIds(prev => new Set([...prev, id]));
      setQueue(prev => prev.filter(b => b.id !== id));
      queryClient.invalidateQueries({ queryKey: ["/api/broadcasts/unread"] });
    },
  });

  const current = queue[0];
  if (!current) return null;

  return (
    <Dialog open={true} onOpenChange={() => {}}>
      <DialogContent
        className="w-[calc(100vw-2rem)] sm:max-w-md [&>button]:hidden"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        data-testid="dialog-broadcast-alert"
      >
        <DialogHeader>
          <div className="flex justify-center mb-2">
            <div className="w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center">
              <Megaphone className="w-7 h-7 text-destructive" />
            </div>
          </div>
          <DialogTitle className="text-center text-xl" data-testid="text-broadcast-title">
            Urgent Admin Alert
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-2 py-2">
          <p className="font-semibold text-center" data-testid="text-broadcast-subtitle">{current.title}</p>
          <div className="text-sm text-muted-foreground whitespace-pre-wrap text-center" data-testid="text-broadcast-message">
            {current.message}
          </div>
        </div>
        {queue.length > 1 && (
          <p className="text-xs text-muted-foreground text-center">
            {queue.length - 1} more alert{queue.length - 1 > 1 ? "s" : ""} remaining
          </p>
        )}
        <DialogFooter className="flex flex-col sm:flex-col">
          <Button
            className="w-full"
            onClick={() => acknowledgeMutation.mutate(current.id)}
            disabled={acknowledgeMutation.isPending}
            data-testid="button-broadcast-acknowledge"
          >
            {acknowledgeMutation.isPending ? "Acknowledging..." : "Acknowledge"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface WhmcsLinkStatus {
  configured: boolean;
  enabled: boolean;
  linked: boolean;
  dismissed: boolean;
}

// One-time auto-popup that invites an unlinked customer to connect their
// billing account. Shown before the onboarding tour (modal-slot priority 75 >
// tour's 70) so a brand-new signup is offered linking first. Closing it — by
// linking OR by choosing "not now" — records a server-side dismissal so it
// never auto-fires again. The Settings entry point stays available regardless.
function WhmcsLinkPrompt() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const [resolved, setResolved] = useState(false);

  const { data: status } = useQuery<WhmcsLinkStatus>({
    queryKey: ["/api/whmcs/link/status"],
    enabled: !!user && user.role === "customer",
  });

  useEffect(() => {
    if (resolved) return;
    if (status && status.configured && status.enabled && !status.linked && !status.dismissed) {
      setOpen(true);
      setResolved(true);
    }
  }, [status, resolved]);

  const isMine = useModalSlot("whmcs-link", 75, open);

  const dismissMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/whmcs/link/dismiss");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/whmcs/link/status"] });
    },
  });

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    // Whether they linked or backed out, don't auto-pester again.
    if (!next) dismissMutation.mutate();
  };

  // "Do this later" — dismiss the prompt and land the customer on the
  // Settings link card (the #link-account hash triggers scroll + flash).
  const handleGoToSettings = () => {
    handleOpenChange(false);
    navigate("/settings#link-account");
  };

  if (!open || !isMine) return null;
  return (
    <WhmcsLinkDialog
      open={open}
      onOpenChange={handleOpenChange}
      onGoToSettings={handleGoToSettings}
    />
  );
}

function WelcomeDialog() {
  const [showWelcome, setShowWelcome] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);

  useEffect(() => {
    const shouldShow = sessionStorage.getItem("showWelcome");
    if (shouldShow === "true") {
      setShowWelcome(true);
      sessionStorage.removeItem("showWelcome");
    }
    isPushSupported().then((supported) => {
      setPushSupported(supported);
      if (supported) {
        isSubscribedToPush().then(setPushEnabled);
      }
    });
  }, []);

  // Coordinated through the modal queue so the post-registration welcome
  // doesn't render its Radix Dialog on top of the tour / announcement —
  // two open Radix Dialogs collide on focus trapping and a dismissal can
  // swallow the dialog underneath. Order on a brand-new signup:
  // tour (70) → announcement (60) → this welcome (55).
  const isMineWelcome = useModalSlot("welcome", 55, showWelcome);
  if (showWelcome && !isMineWelcome) return null;

  const handleEnablePush = async () => {
    setPushLoading(true);
    try {
      const result = await subscribeToPush();
      setPushEnabled(result.ok);
    } finally {
      setPushLoading(false);
    }
  };

  return (
    <Dialog open={showWelcome} onOpenChange={setShowWelcome}>
      <DialogContent className="sh-v11-app sh-signup-welcome w-[calc(100vw-2rem)] sm:max-w-md" data-testid="dialog-welcome">
        <DialogHeader>
          <div className="flex justify-center mb-2">
            <BrandLogo className="h-16" />
          </div>
          <DialogTitle className="text-center text-xl" data-testid="text-welcome-title">Welcome to CowboyMedia Service Hub!</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-sm text-muted-foreground">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
              <Smartphone className="w-4 h-4 text-primary" />
            </div>
            <p>
              If you are on <strong className="text-foreground">Android and Google Chrome</strong>, be sure to go to settings and click <strong className="text-foreground">"Add To Home Screen"</strong>. If on <strong className="text-foreground">iPhone and Safari</strong>, click the share button and then <strong className="text-foreground">"Add To Home Screen"</strong>. This installs the web app on your phone.
            </p>
          </div>
          {pushSupported && (
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                <BellRing className="w-4 h-4 text-primary" />
              </div>
              <div className="flex-1 space-y-2">
                <p>
                  Stay informed with <strong className="text-foreground">push notifications</strong> for service alerts, ticket updates, and more.
                </p>
                {pushEnabled ? (
                  <div className="flex items-center gap-2 text-green-500 font-medium" data-testid="text-push-enabled">
                    <CheckCircle className="w-4 h-4" />
                    Notifications Enabled!
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-2"
                    disabled={pushLoading}
                    onClick={handleEnablePush}
                    data-testid="button-welcome-enable-push"
                  >
                    <BellRing className="w-4 h-4" />
                    {pushLoading ? "Enabling..." : "Turn on Push Notifications"}
                  </Button>
                )}
              </div>
            </div>
          )}
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
              <Activity className="w-4 h-4 text-primary" />
            </div>
            <p>
              Head over to <strong className="text-foreground">"Settings"</strong> and select the <strong className="text-foreground">services you subscribe to</strong> so you receive the right notifications for your services.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
              <Settings className="w-4 h-4 text-primary" />
            </div>
            <p className="font-medium text-foreground">Enjoy ServiceHub!</p>
          </div>
        </div>
        <DialogFooter>
          <Button className="w-full" data-testid="button-welcome-dismiss" onClick={() => setShowWelcome(false)}>
            Get Started
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface TransferData {
  id: number;
  ticketId: string;
  fromAdminId: number;
  toAdminId: number;
  reason: string;
  status: string;
  createdAt: string;
  ticket: {
    id: number;
    subject: string;
    description: string;
    priority: string;
    serviceName?: string;
    categoryName?: string;
    createdAt: string;
  };
  customer: {
    fullName: string;
    email: string;
    username: string;
  };
  fromAdmin: {
    fullName: string;
  };
}

function TicketTransferPopup() {
  const { user } = useAuth();
  const { subscribe } = useGlobalSocket();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [queue, setQueue] = useState<TransferData[]>([]);
  const [open, setOpen] = useState(true);

  const { data: pendingTransfers } = useQuery<TransferData[]>({
    queryKey: ["/api/ticket-transfers/pending"],
    enabled: !!user,
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!pendingTransfers) return;
    setQueue(prev => {
      const existingIds = new Set(prev.map(t => t.id));
      const newFromApi = pendingTransfers.filter(t => !existingIds.has(t.id));
      const merged = [...prev];
      for (const t of newFromApi) {
        if (!merged.some(m => m.id === t.id)) merged.push(t);
      }
      return merged.filter(t => pendingTransfers.some(p => p.id === t.id));
    });
  }, [pendingTransfers]);

  useEffect(() => {
    if (!user) return;
    const handleWs = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "ticket_transfer" && data.transfer?.toAdminId === user.id) {
          const newTransfer: TransferData = {
            id: data.transfer.id,
            ticketId: data.transfer.ticketId,
            fromAdminId: data.transfer.fromAdminId,
            toAdminId: data.transfer.toAdminId,
            reason: data.transfer.reason,
            status: data.transfer.status,
            createdAt: data.transfer.createdAt,
            ticket: data.ticket,
            customer: data.customer,
            fromAdmin: data.fromAdmin,
          };
          setQueue(prev => prev.some(t => t.id === newTransfer.id) ? prev : [...prev, newTransfer]);
          setOpen(true);
          queryClient.invalidateQueries({ queryKey: ["/api/ticket-transfers/pending"] });
        }
      } catch {}
    };
    return subscribe(handleWs);
  }, [user, subscribe]);

  useEffect(() => {
    if (queue.length > 0) setOpen(true);
  }, [queue.length]);

  const claimMutation = useMutation({
    mutationFn: async (ticketId: string) => {
      await apiRequest("POST", `/api/tickets/${ticketId}/claim`);
    },
    onSuccess: (_data, ticketId) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/ticket-transfers/pending"] });
      setQueue(prev => prev.filter(t => t.ticketId !== ticketId));
      setOpen(false);
      setLocation(`/tickets/${ticketId}`);
    },
    onError: (e: Error) => {
      toast({ title: "Failed to claim ticket", description: serverActionErrorMessage(e, "Couldn't claim this ticket. Please try again."), variant: "destructive" });
    },
  });

  const current = queue[0];
  if (!current || !open || !current.ticket || !current.customer || !current.fromAdmin) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-md" data-testid="dialog-ticket-transfer">
        <DialogHeader>
          <div className="flex justify-center mb-2">
            <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
              <ArrowRightLeft className="w-7 h-7 text-primary" />
            </div>
          </div>
          <DialogTitle className="text-center text-xl">Ticket Transfer Request</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <p className="text-sm text-muted-foreground text-center">
            From: <span className="font-semibold text-foreground">{current.fromAdmin.fullName}</span>
          </p>
          <div className="bg-muted rounded-md p-3 text-sm">
            <span className="font-medium">Reason:</span> {current.reason}
          </div>
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-foreground">Customer Info</p>
            <p className="text-muted-foreground">Full Name: {current.customer.fullName}</p>
            <p className="text-muted-foreground">Email: {current.customer.email}</p>
            <p className="text-muted-foreground">Username: {current.customer.username}</p>
          </div>
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-foreground">Ticket Info</p>
            <p className="text-muted-foreground">Subject: {current.ticket.subject}</p>
            <p className="text-muted-foreground">Description: {(current.ticket.description || "").length > 100 ? current.ticket.description.slice(0, 100) + "..." : current.ticket.description || "N/A"}</p>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-muted-foreground">Priority:</span>
              <Badge variant="outline" className="text-xs">{current.ticket.priority}</Badge>
            </div>
            {current.ticket.serviceName && (
              <p className="text-muted-foreground">Service: {current.ticket.serviceName}</p>
            )}
            {current.ticket.categoryName && (
              <p className="text-muted-foreground">Category: {current.ticket.categoryName}</p>
            )}
            <p className="text-muted-foreground">Created: {format(new Date(current.ticket.createdAt), "MMM d, yyyy h:mm a")}</p>
          </div>
        </div>
        {queue.length > 1 && (
          <p className="text-xs text-muted-foreground text-center">
            ({queue.length - 1} more pending)
          </p>
        )}
        <DialogFooter className="flex flex-col gap-2 sm:flex-col">
          <Button
            className="w-full"
            data-testid="button-accept-claim"
            disabled={claimMutation.isPending}
            onClick={() => claimMutation.mutate(current.ticketId)}
          >
            {claimMutation.isPending ? "Claiming..." : "Accept & Claim"}
          </Button>
          <Button
            variant="outline"
            className="w-full"
            data-testid="button-view-ticket"
            onClick={() => {
              setOpen(false);
              setQueue(prev => prev.filter(t => t.id !== current.id));
              setLocation(`/tickets/${current.ticketId}`);
            }}
          >
            View Ticket
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setOpen(false)}>
            Dismiss
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type ActiveAnnouncement = Announcement & { alreadySeen: boolean };

// Per-user suppression set for the current "app open". Lives in module state
// so it persists across in-app navigation but resets on a true new app open
// (full reload, PWA cold start, or warm resume after >5 min in background).
const shownThisAppOpen = new Map<string, Set<string>>();

// Threshold (ms) for treating a visibility resume as a fresh "app open"
// rather than a brief tab/window refocus. 5 minutes is long enough to ignore
// quick app switches but short enough that "open it the next morning" works.
const APP_RESUME_THRESHOLD_MS = 5 * 60 * 1000;

function AnnouncementPopup() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<ActiveAnnouncement | null>(null);

  // Lightweight check on app open / login. Refetch only when we explicitly
  // invalidate (warm-resume below) — never on every tab focus.
  const { data } = useQuery<ActiveAnnouncement | null>({
    queryKey: ["/api/announcements/active"],
    enabled: !!user && user.role === "customer",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    staleTime: Infinity,
  });

  // Reset open/current state when the logged-in user changes.
  useEffect(() => {
    setOpen(false);
    setCurrent(null);
  }, [user?.id]);

  // Warm-resume detector: when the PWA/tab becomes visible after being
  // hidden for longer than APP_RESUME_THRESHOLD_MS, treat it as a fresh
  // app open — clear suppression for this user and refetch.
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!user || user.role !== "customer") return;
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (document.visibilityState !== "visible") return;
      const hiddenFor = hiddenAt == null ? 0 : Date.now() - hiddenAt;
      hiddenAt = null;
      if (hiddenFor < APP_RESUME_THRESHOLD_MS) return;
      shownThisAppOpen.delete(user.id);
      queryClient.invalidateQueries({ queryKey: ["/api/announcements/active"] });
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  // Keep: the effect only reads `user.id` and `user.role`, both already listed.
  // Depending on the whole `user` object would re-register the visibility
  // listener on every auth refetch (new object identity) with no benefit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);

  useEffect(() => {
    if (!user || user.role !== "customer") return;
    if (!data || !data.id) return;
    if (!data.active) return;
    if (data.frequency === "once" && data.alreadySeen) return;
    const shownSet = shownThisAppOpen.get(user.id) ?? new Set<string>();
    if (shownSet.has(data.id)) return;
    shownSet.add(data.id);
    shownThisAppOpen.set(user.id, shownSet);
    setCurrent(data);
    setOpen(true);
  }, [data, user]);

  const dismissMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("POST", `/api/announcements/${id}/dismiss`);
    },
  });

  const handleClose = () => {
    if (current) {
      dismissMutation.mutate(current.id);
    }
    setOpen(false);
  };

  const handleLink = () => {
    if (current?.linkPath) {
      setLocation(current.linkPath);
    }
    handleClose();
  };

  // Coordinated through the modal queue so a brand-new customer doesn't see
  // this stacked on top of the onboarding tour. Tour (priority 70) shows
  // first; this announcement (priority 60) takes its turn after tour ends.
  const isMine = useModalSlot("announcement", 60, open && !!current);

  if (!current || !isMine) return null;

  const safeHtml = DOMPurify.sanitize(current.bodyHtml, {
    ALLOWED_TAGS: ["p", "br", "strong", "em", "u", "span", "img", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "a"],
    ALLOWED_ATTR: ["style", "src", "alt", "width", "height", "href", "target"],
  });

  const buttonLabel = current.linkLabel?.trim() || "View";

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overflow-x-hidden" data-testid="dialog-announcement">
        <DialogHeader className="min-w-0">
          <div className="flex justify-center mb-2">
            <BrandLogo className="h-16" />
          </div>
          <DialogTitle className="text-center text-xl break-words" data-testid="text-announcement-title">Announcement</DialogTitle>
        </DialogHeader>
        <div
          className="prose prose-sm dark:prose-invert max-w-none min-w-0 break-words [overflow-wrap:anywhere] [&_*]:max-w-full"
          dangerouslySetInnerHTML={{ __html: safeHtml }}
          data-testid="text-announcement-body"
        />
        <DialogFooter className="flex flex-col gap-2 sm:flex-col min-w-0">
          {current.linkPath && (
            <Button className="w-full whitespace-normal h-auto py-2 text-center" onClick={handleLink} data-testid="button-announcement-link">
              {buttonLabel}
            </Button>
          )}
          <Button
            variant={current.linkPath ? "outline" : "default"}
            className="w-full whitespace-normal h-auto py-2"
            onClick={handleClose}
            data-testid="button-announcement-close"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type ServiceAnnouncement = { id: string; serviceId: number; serviceName: string; title: string; body: string };

// One-time "a new service was added to your account" popup (Task #567). Fires
// for a service ordered directly in WHMCS (outside the ServiceHub store) that
// the next poll detects. Mirrors the bell + push the notifier already sends.
// Queued through the modal slot (priority 65) so it never stacks on top of the
// onboarding tour (70) / whmcs-link (75); it takes its turn ahead of the
// announcement (60) / welcome (55) dialogs.
function NewServicePopup() {
  const { user } = useAuth();
  const { subscribe } = useGlobalSocket();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);

  const { data } = useQuery<ServiceAnnouncement[]>({
    queryKey: ["/api/whmcs/service-announcements"],
    enabled: !!user && user.role === "customer",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  // Real-time nudge: the notifier broadcasts to the customer's tabs the moment
  // it records an announcement, so refetch the queue without waiting for a
  // reload.
  useEffect(() => {
    if (!user || user.role !== "customer") return;
    const handleWs = (event: MessageEvent) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "whmcs_service_added") {
          queryClient.invalidateQueries({ queryKey: ["/api/whmcs/service-announcements"] });
        }
      } catch {}
    };
    return subscribe(handleWs);
  }, [user, subscribe]);

  const current = data && data.length > 0 ? data[0] : null;
  const currentId = current?.id ?? null;

  // Surface the popup whenever there's an undismissed announcement to show.
  useEffect(() => {
    setOpen(!!currentId);
  }, [currentId]);

  const dismissMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("POST", `/api/whmcs/service-announcements/${id}/dismiss`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/whmcs/service-announcements"] });
    },
  });

  const isMine = useModalSlot("whmcs-service-added", 65, open && !!current);

  if (!current || !isMine) return null;

  const handleClose = () => {
    setOpen(false);
    dismissMutation.mutate(current.id);
  };

  const handleView = () => {
    setOpen(false);
    dismissMutation.mutate(current.id);
    setLocation(`/my-services?service=${current.serviceId}`);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-md" data-testid="dialog-new-service">
        <DialogHeader>
          <div className="flex justify-center mb-2">
            <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
              <PackagePlus className="w-7 h-7 text-primary" />
            </div>
          </div>
          <DialogTitle className="text-center text-xl" data-testid="text-new-service-title">
            {current.title}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-2 py-2 text-center">
          <p className="text-base font-semibold text-foreground" data-testid="text-new-service-name">
            {current.body}
          </p>
        </div>
        <DialogFooter className="flex flex-col gap-2 sm:flex-col">
          <Button className="w-full" onClick={handleView} data-testid="button-new-service-view">
            View service
          </Button>
          <Button variant="outline" className="w-full" onClick={handleClose} data-testid="button-new-service-close">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AppContent() {
  const { user, isLoading, isAdmin } = useAuth();
  const [location] = useLocation();

  useEffect(() => {
    if (!user) return;
    const reRegisterPush = async () => {
      try {
        if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          const subJson = subscription.toJSON();
          await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              endpoint: subJson.endpoint,
              keys: { p256dh: subJson.keys?.p256dh, auth: subJson.keys?.auth },
            }),
          });
        }
      } catch {}
    };
    reRegisterPush();
  }, [user]);

  return (
    <AppContentInner user={user} isLoading={isLoading} isAdmin={isAdmin} location={location} />
  );
}

function LocationPresenceSync({ location }: { location: string }) {
  const { sendMessage } = useGlobalSocket();
  useEffect(() => {
    sendMessage({ type: "current_page", page: location });
  }, [location, sendMessage]);
  return null;
}

function AppContentInner({ user, isLoading, isAdmin, location }: { user: any; isLoading: boolean; isAdmin: boolean; location: string }) {

  if (location.startsWith("/status/incidents/")) {
    return (
      <Switch>
        <Route path="/status/incidents/:id" component={PublicIncidentPage} />
      </Switch>
    );
  }

  if (location === "/status" || location.startsWith("/status/")) {
    return <PublicStatusPage />;
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-dvh">
        <div className="space-y-4 w-64">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <OfflineBanner />
        <Switch>
          <Route path="/forgot-password" component={ForgotPasswordPage} />
          <Route path="/reset-password" component={ResetPasswordPage} />
          <Route path="/status" component={PublicStatusPage} />
          <Route path="/status/incidents/:id" component={PublicIncidentPage} />
          <Route>
            <AuthPage />
          </Route>
        </Switch>
      </>
    );
  }

  const needsServicesPicker =
    !!user &&
    user.role === "customer" &&
    (user.subscribedServices?.length ?? 0) === 0 &&
    !user.servicesPickerDismissed &&
    !location.startsWith("/status");

  if (needsServicesPicker) {
    return <ServicesPickerWizard onDone={() => { /* user prefs cache refetch triggers re-render */ }} />;
  }

  return (
    <GlobalSocketProvider userId={user.id}>
      <LocationPresenceSync location={location} />
      <BroadcastAlertPopup />
      <CommandPalette />
      {isAdmin && <TicketTransferPopup />}
      <StreamexecReturnHandler />
      <StreamexecAnnouncement />
      <WelcomeV7Dialog />
      <WelcomeDialog />
      <ChangelogPublishPrompt />
      <SetupReminderDialog />
      <PwaInstallBanner />
      <PrivateMessagePopup />
      <AnnouncementPopup />
      <OnboardingTour />
      <AuthenticatedLayout />
    </GlobalSocketProvider>
  );
}

export default function App() {
  useEffect(() => {
    const handleOnline = () => {
      onlineManager.setOnline(true);
      queryClient.invalidateQueries();
    };
    const handleOffline = () => {
      onlineManager.setOnline(false);
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const [showSplash, setShowSplash] = useState(() => {
    if (sessionStorage.getItem("splashShown")) return false;
    // Skip the splash on non-phone viewports (desktop, large tablets,
    // foldable inner screens). We require a small max-width AND portrait
    // orientation so typical smartphones get the splash and everything
    // else falls through to the normal first screen.
    try {
      const isPhone =
        window.matchMedia("(max-width: 767px)").matches &&
        window.matchMedia("(orientation: portrait)").matches;
      if (!isPhone) {
        sessionStorage.setItem("splashShown", "1");
        return false;
      }
    } catch {
      // If matchMedia is unavailable for any reason, fall back to showing
      // the splash — the existing hard timeout still protects the user.
    }
    return true;
  });

  const handleSplashComplete = useCallback(() => {
    sessionStorage.setItem("splashShown", "1");
    setShowSplash(false);
  }, []);

  return (
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <TooltipProvider>
            <AuthProvider>
              {showSplash && <SplashScreen onComplete={handleSplashComplete} />}
              <AppContent />
            </AuthProvider>
            <Toaster />
          </TooltipProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </AppErrorBoundary>
  );
}
