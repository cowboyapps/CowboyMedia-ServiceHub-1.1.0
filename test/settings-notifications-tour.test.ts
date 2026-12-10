import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Settings places the prominent Notifications card at the top before account details", () => {
  const settings = readFileSync("client/src/pages/settings-page.tsx", "utf8");
  const notifIndex = settings.indexOf('data-testid="card-settings-notifications"');
  const accountIndex = settings.indexOf('data-testid="card-settings-account-summary"');

  assert.ok(notifIndex > -1, "Notifications card has a stable testid");
  assert.ok(accountIndex > -1, "Account summary card has a stable testid");
  assert.ok(notifIndex < accountIndex, "Notifications card renders at the top of Settings before account summary");

  assert.match(settings, /id="notifications"/, "supports /settings#notifications deep link");
  assert.match(settings, /data-testid="callout-push-notifications"/, "renders prominent push callout");
  assert.match(settings, /data-testid="button-enable-push-notifications"/, "renders primary Turn on notifications button");
  assert.match(settings, /data-testid="switch-push-notifications"/, "preserves master push switch");
  assert.match(settings, /data-testid="badge-push-status"/, "shows push status badge");
  assert.match(settings, /data-testid="button-open-notif-prefs"/, "preserves notification preferences button");
  assert.match(settings, /ONBOARDING_PUSH_CHANGED_EVENT/, "stays in sync when enabled from the welcome tour");
});

test("Welcome tour navigates to Settings and spotlights the top notifications option", () => {
  const tour = readFileSync("client/src/components/onboarding-tour.tsx", "utf8");
  const settingsStep = tour.match(/key: "settings",([\s\S]*?)\n  },/)?.[1];

  assert.ok(settingsStep, "settings step exists");
  assert.match(settingsStep, /title: "Turn on notifications"/);
  assert.match(settingsStep, /route: "\/settings"/);
  assert.match(settingsStep, /desktopSelector: '\[data-testid="callout-push-notifications"\], \[data-testid="card-settings-notifications"\]'/);
  assert.match(settingsStep, /mobileSelector: '\[data-testid="callout-push-notifications"\], \[data-testid="card-settings-notifications"\]'/);
  assert.match(tour, /queryPrioritySelector/, "resolves fallback selectors in priority order");
  assert.match(tour, /isBottomTarget/, "places mobile tooltip below top-of-page targets instead of overlapping");
  assert.match(tour, /ONBOARDING_PUSH_CHANGED_EVENT/, "notifies Settings when push is enabled from the tour");
});

test("Welcome tour gates keyboard/navigation on modal ownership and respects focused buttons on Enter", () => {
  const tour = readFileSync("client/src/components/onboarding-tour.tsx", "utf8");
  assert.match(tour, /if \(!active \|\| !isMine\) return;/, "keyboard handler does not fire while hidden behind another modal");
  assert.match(tour, /if \(!active \|\| !isMine \|\| !step\?\.route\) return;/, "route navigation waits until tour owns modal slot");
  assert.match(
    tour,
    /target\?\.closest\('button, a, input, textarea, select, \[role="button"\]'\)/,
    "Enter does not hijack focused buttons like Back or Skip",
  );
});

test("Announcement and v7 welcome dialogs stay bounded and wrap cleanly on small phones", () => {
  const app = readFileSync("client/src/App.tsx", "utf8");
  const v7 = readFileSync("client/src/components/welcome-v7-dialog.tsx", "utf8");

  assert.match(app, /data-testid="dialog-announcement"/);
  assert.match(app, /max-h-\[calc\(100dvh-2rem\)\] overflow-y-auto overflow-x-hidden" data-testid="dialog-announcement"/);
  assert.match(app, /whitespace-normal h-auto py-2 text-center" onClick=\{handleLink\} data-testid="button-announcement-link"/);

  assert.match(v7, /max-h-\[calc\(100dvh-2rem\)\] overflow-y-auto overflow-x-hidden"/);
  assert.match(v7, /whitespace-normal h-auto py-2 text-center" onClick=\{goSettings\} data-testid="button-welcome-v7-settings"/);
});
