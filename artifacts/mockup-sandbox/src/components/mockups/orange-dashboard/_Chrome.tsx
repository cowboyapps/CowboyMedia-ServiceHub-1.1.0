import type { ReactNode } from "react";
import { Activity, AlertTriangle, Bell, Home, Menu, MessageSquare, Newspaper, Search } from "lucide-react";

const navigation = [
  { label: "Services", icon: Activity },
  { label: "Tickets", icon: MessageSquare, badge: 2 },
  { label: "Alerts", icon: AlertTriangle },
  { label: "News", icon: Newspaper },
  { label: "More", icon: Menu, badge: 3 },
];

export function Chrome({
  children,
  onDetail,
}: {
  children: ReactNode;
  onDetail: (title: string) => void;
}) {
  return (
    <div className="dark sh-v11-app orange-dashboard-shell">
      <div className="orange-dashboard-demo-note">Sample account · Fixed preview data</div>
      <header className="sh-app-header">
        <button className="sh-home-control" aria-label="Dashboard" aria-current="page" onClick={() => onDetail("Dashboard")}>
          <Home size={17} aria-hidden="true" />
        </button>
        <div className="sh-header-brand">
          <button aria-label="CowboyMedia ServiceHub dashboard" onClick={() => onDetail("ServiceHub dashboard")}>
            <img src="/__mockup/images/servicehub-preview-logo.png" alt="CowboyMedia ServiceHub" />
          </button>
        </div>
        <div className="orange-dashboard-header-actions">
          <button aria-label="Search" onClick={() => onDetail("Search preview")}><Search size={17} /></button>
          <button aria-label="Notifications" onClick={() => onDetail("Notifications preview")}><Bell size={18} /><span className="orange-notification-dot" /></button>
        </div>
      </header>
      <main
        className="orange-dashboard-main"
        onClick={(event) => {
          if (event.target instanceof Element) {
            const link = event.target.closest("a");
            if (link) {
              event.preventDefault();
              onDetail(link.textContent?.replace(/\s+/g, " ").trim() || "Dashboard detail");
            }
          }
        }}
      >
        {children}
      </main>
      <nav aria-label="Main navigation" className="sh-bottom-nav orange-dashboard-bottom-nav">
        {navigation.map(({ label, icon: Icon, badge }) => (
          <button key={label} onClick={() => onDetail(`${label} preview`)}>
            <span className="orange-nav-icon">
              <Icon size={22} strokeWidth={label === "Services" ? 2.4 : 2} />
              {badge ? <span className="orange-nav-badge">{badge}</span> : null}
            </span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
