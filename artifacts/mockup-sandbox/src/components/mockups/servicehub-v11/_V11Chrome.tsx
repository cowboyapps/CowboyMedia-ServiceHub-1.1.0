import type { ReactNode } from "react";
import { Activity, AlertTriangle, Home, MessageSquare, Newspaper, Search, Bell } from "lucide-react";
import "./_v11.css";

const previewBase = "/__mockup/preview/servicehub-v11";
const tabs = [
  { title: "Dashboard", href: `${previewBase}/Dashboard`, icon: Home },
  { title: "Services", href: `${previewBase}/Dashboard`, icon: Activity },
  { title: "Alerts", href: `${previewBase}/Alert`, icon: AlertTriangle },
  { title: "Tickets", href: `${previewBase}/Ticket`, icon: MessageSquare },
  { title: "News", href: `${previewBase}/Dashboard`, icon: Newspaper },
];

export function V11Chrome({ children, page }: { children: ReactNode; page: string }) {
  const active = page === "Ticket" ? "Tickets" : page === "Alert" ? "Alerts" : page;
  return (
    <div className="dark current-mockup v11-shell" data-page={page}>
      <div className="v11-topline">Version 11 preview <span aria-hidden="true">&nbsp;·&nbsp;</span> sample data</div>
      <header className="v11-header">
        <div className="v11-brand">
          <a href={`${previewBase}/Dashboard`} className="v11-home-link" aria-label="ServiceHub dashboard"><Home size={17} /></a>
          <img src="/__mockup/images/servicehub-preview-logo.png" alt="CowboyMedia ServiceHub" />
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
          <button className="v11-head-action" type="button" aria-label="Search preview"><Search size={17} /></button>
          <button className="v11-head-action" type="button" aria-label="Notifications preview"><Bell size={17} /></button>
        </div>
      </header>
      <main className="v11-main">{children}</main>
      <nav className="v11-bottom-nav" aria-label="ServiceHub preview navigation">
        {tabs.map(({ title, href, icon: Icon }) => (
          <a key={title} href={href} className="v11-nav-item" aria-current={active === title ? "page" : undefined}>
            <Icon size={19} aria-hidden="true" /><span>{title}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
