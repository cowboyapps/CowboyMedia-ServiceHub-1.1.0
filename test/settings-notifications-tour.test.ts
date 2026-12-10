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
