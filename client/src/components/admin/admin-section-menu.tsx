import type { LucideIcon } from "lucide-react";
import { ChevronRight, Pin, PinOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export type AdminMenuSection = {
  key: string;
  label: string;
  icon: LucideIcon;
  color: string;
  bg: string;
  group: string;
  navigateTo?: string;
};

type AdminMenuGroup = { key: string; label: string };

export type AdminSectionMenuProps = {
  sections: AdminMenuSection[];
  groups: AdminMenuGroup[];
  pinnedKeys: string[];
  maxPins: number;
  pinsBusy?: boolean;
  syncEnabled?: boolean;
  onTogglePin: (key: string) => void;
  onOpen: (section: AdminMenuSection) => void;
  badgeCounts: Record<string, number>;
};

export function AdminSectionMenu({
  sections,
  groups,
  pinnedKeys,
  maxPins,
  pinsBusy = false,
  syncEnabled = false,
  onTogglePin,
  onOpen,
  badgeCounts,
}: AdminSectionMenuProps) {
  const pinnedSections = pinnedKeys
    .map((key) => sections.find((section) => section.key === key))
    .filter((section): section is AdminMenuSection => Boolean(section));
  const pinLimitReached = pinnedKeys.length >= maxPins;

  const renderRow = (section: AdminMenuSection, variant: "tile" | "shortcut") => {
    const Icon = section.icon;
    const isPinned = pinnedKeys.includes(section.key);
    const badgeCount = badgeCounts[section.key] ?? 0;
    const tileTestId = variant === "tile" ? `tile-admin-${section.key}` : `shortcut-admin-${section.key}`;
    const badgeTestId = variant === "tile" ? `badge-tile-${section.key}` : `badge-shortcut-${section.key}`;
    const pinTestId = variant === "tile" ? `pin-admin-${section.key}` : `unpin-shortcut-${section.key}`;

    return (
      <li key={`${variant}-${section.key}`} className="sh-v11-admin-menu-row">
        <button
          type="button"
          onClick={() => onOpen(section)}
          className="sh-v11-admin-nav-item sh-v11-admin-menu-open w-full flex items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-muted/50 active:bg-muted tap-interactive"
          data-testid={tileTestId}
        >
          <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${section.bg} ${section.color} ring-1 ring-inset ring-current/10`}>
            <Icon aria-hidden="true" className="w-[18px] h-[18px]" />
          </span>
          <span className="flex-1 min-w-0 text-sm font-medium truncate">{section.label}</span>
          {badgeCount > 0 && (
            <Badge
              variant="destructive"
              className="shrink-0 text-[10px] h-5 min-w-5 flex items-center justify-center px-1"
              data-testid={badgeTestId}
            >
              {badgeCount}
            </Badge>
          )}
          <ChevronRight aria-hidden="true" className="w-4 h-4 shrink-0 text-muted-foreground/50" />
        </button>
        <button
          type="button"
          aria-pressed={isPinned}
          aria-label={`${isPinned ? "Unpin" : "Pin"} ${section.label}${!isPinned && pinLimitReached ? ` (pin limit ${maxPins} reached)` : ""}`}
          title={!isPinned && pinLimitReached ? `You can pin up to ${maxPins} shortcuts` : undefined}
          disabled={pinsBusy || (!isPinned && pinLimitReached)}
          onClick={() => onTogglePin(section.key)}
          className="sh-v11-admin-pin-button"
          data-testid={pinTestId}
        >
          {isPinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
          <span>{isPinned ? "Unpin" : "Pin"}</span>
        </button>
      </li>
    );
  };

  return (
    <div className="sh-v11-admin-section-menu">
      {pinnedSections.length > 0 && (
        <section className="sh-v11-admin-shortcuts" aria-labelledby="admin-shortcuts-title">
          <div className="sh-v11-admin-shortcuts-heading">
            <div>
              <h2 id="admin-shortcuts-title">Shortcuts</h2>
              <p>{syncEnabled ? "Synced to your account" : "Saved in this browser"} · up to {maxPins}</p>
            </div>
            <span className="sh-v11-admin-pin-count">{pinnedSections.length}/{maxPins}</span>
          </div>
          <ul className="sh-v11-admin-shortcuts-list">
            {pinnedSections.map((section) => renderRow(section, "shortcut"))}
          </ul>
        </section>
      )}

      <div className="sh-v11-admin-menu grid gap-6 grid-cols-1 md:grid-cols-2 xl:grid-cols-3" data-testid="admin-menu-grouped">
        {groups.map((group) => {
          const items = sections.filter((section) => section.group === group.key);
          if (items.length === 0) return null;
          return (
            <section
              key={group.key}
              data-testid={`menu-group-${group.key}`}
              className="sh-v11-admin-group sh-panel rounded-xl border border-card-border bg-card overflow-hidden"
            >
              <div className="sh-v11-admin-group-head sh-section-head px-5 py-4 border-b border-border bg-muted/20">
                <h2 className="text-sm font-semibold tracking-tight">{group.label}</h2>
              </div>
              <ul className="divide-y divide-border">
                {items.map((section) => renderRow(section, "tile"))}
              </ul>
            </section>
          );
        })}
      </div>
      {pinnedSections.length === 0 && (
        <p className="sh-v11-admin-pin-help">Pin frequently used screens for quick access. Shortcuts are saved in this browser, up to {maxPins}.</p>
      )}
    </div>
  );
}
