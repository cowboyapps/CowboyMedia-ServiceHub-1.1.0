import type { ReactNode } from "react";
import { Activity, AlertTriangle, Bell, Home, Menu, MessageSquare, Newspaper, Search } from "lucide-react";

/** Static customer chrome around the extracted page content. */
export function CurrentChrome({ children, page }: { children: ReactNode; page: string }) {
  const tabs = [
    { title: "Services", icon: Activity },
    { title: "Tickets", icon: MessageSquare },
    { title: "Alerts", icon: AlertTriangle },
    { title: "News", icon: Newspaper },
    { title: "More", icon: Menu },
  ];
  return (
    <div className="dark current-mockup min-h-screen bg-background text-foreground">
      <div className="sticky top-0 z-30">
        <div className="border-b border-border bg-background px-3 py-1.5 text-center text-[10px] tracking-wide text-muted-foreground">
          {page} · sample data
        </div>
        <header className="sh-app-header relative flex min-h-[3rem] items-center border-b border-border bg-muted px-3 py-2.5">
          <button aria-label="Dashboard" className="z-10 flex items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2.5 py-1.5">
            <Home className="h-4 w-4 text-primary" />
            <span className="text-xs font-semibold max-[360px]:hidden">Dashboard</span>
          </button>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <img src="/__mockup/images/servicehub-preview-logo.png" className="h-9 max-w-[42%] object-contain" alt="CowboyMedia ServiceHub" />
          </div>
          <div className="z-10 ml-auto flex gap-1">
            <button aria-label="Search" className="flex h-9 w-9 items-center justify-center text-muted-foreground"><Search className="h-4 w-4" /></button>
            <button aria-label="Notifications" className="flex h-9 w-9 items-center justify-center text-muted-foreground"><Bell className="h-[18px] w-[18px]" /></button>
          </div>
        </header>
      </div>
      <main
        className="flex min-h-[calc(100vh-3.1rem)] flex-col p-3 pb-24 sm:p-6"
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) event.preventDefault();
        }}
      >{children}</main>
      <nav aria-label="Main navigation" className="sh-bottom-nav fixed bottom-0 inset-x-0 z-40 flex justify-around border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur">
        {tabs.map(({ title, icon: Icon }) => (
          <button key={title} className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-muted-foreground">
            <Icon className="h-5 w-5" /><span className="text-[10px]">{title}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
