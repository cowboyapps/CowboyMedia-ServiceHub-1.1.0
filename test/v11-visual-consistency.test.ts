import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postcss from "postcss";

const source = (path: string) => readFileSync(`client/src/${path}`, "utf8");
const css = () => postcss.parse(source("components/app-wide-consistency.css"));

test("the V11 finishing layer is imported once and never restyles the protected bottom navigation", () => {
  assert.equal(source("index.css").match(/@import "\.\/components\/app-wide-consistency\.css";/g)?.length, 1);
  css().walkRules(rule => {
    assert.doesNotMatch(rule.selector, /sh-bottom-nav|bottom-nav|^:root$|^html$|^body$/);
    assert.notEqual(rule.selector.trim(), ".sh-v11-app",
      "the finishing layer must not redefine app-wide defaults that also affect bottom navigation");
  });
});

test("overlooked welcome, install, notification and release surfaces have explicit V11 styling hooks", () => {
  for (const [path, hook] of [
    ["components/onboarding-tour.tsx", "sh-onboarding-card"],
    ["components/welcome-v7-dialog.tsx", "sh-welcome-v7"],
    ["App.tsx", "sh-signup-welcome"],
    ["components/pwa-install-banner.tsx", "sh-install-card"],
    ["components/notification-center.tsx", "sh-notification-panel"],
    ["components/ui/toast.tsx", "sh-toast"],
    ["components/query-error-state.tsx", "sh-query-error-state"],
    ["components/empty-state.tsx", "sh-empty-state"],
    ["components/error-boundary.tsx", "sh-error-boundary"],
    ["pages/whats-new-page.tsx", "sh-whats-new-page"],
  ]) {
    assert.ok(source(path).includes(hook), `${path} exposes ${hook}`);
    let styled = false;
    css().walkRules(rule => { if (rule.selector.includes(`.${hook}`)) styled = true; });
    assert.ok(styled, `${hook} has actual styling, not just a class name`);
  }
});

test("decorative refinements do not overwrite semantic palette or authored content colors", () => {
  css().walkDecls(decl => {
    assert.doesNotMatch(decl.prop, /^--(?:primary|background|foreground|sh-(?:positive|warning|danger)-text|chart-\d+)$/,
      "use existing palette tokens rather than changing global or status colors");
  });
  css().walkRules(rule => {
    assert.doesNotMatch(rule.selector, /\[class[*^$]?=["'][^"']*(?:teal|blue|cyan)|\.ProseMirror|\.tiptap/,
      "do not recolor arbitrary authored content or semantic classes");
    if (rule.selector.includes(".sh-toast") && !rule.selector.includes("description")) {
      const changesColor = rule.nodes.some(node => node.type === "decl" && /^(background|border|color)/.test(node.prop));
      if (changesColor) assert.match(rule.selector, /:not\(\.destructive\)/, "error toasts keep their semantic colors");
    }
  });
});

test("one-time account notice asks customers to connect and keeps its eligibility gates", () => {
  const welcome = source("components/welcome-v7-dialog.tsx");
  assert.match(welcome, /navigate\("\/my-services"\)/);
  assert.doesNotMatch(welcome, /Online Account\s+System/);
  assert.match(welcome, /WELCOME_V7_CUTOFF/);
  assert.match(welcome, /welcomeV7DismissedAt/);
  assert.match(welcome, /useModalSlot/);
  assert.doesNotMatch(welcome, /import.*APP_VERSION/);
  assert.doesNotMatch(source("pages/admin-portal.tsx"), /publish to fire welcome popup|Publishing will start showing the welcome popup/);
});

test("portaled menus, pickers and dialogs use app typography outside the app shell", () => {
  for (const primitive of [
    "dialog", "alert-dialog", "popover", "dropdown-menu", "context-menu",
    "menubar", "select", "tooltip", "hover-card", "toast",
  ]) {
    assert.match(source(`components/ui/${primitive}.tsx`), /sh-portal-surface/,
      `${primitive} must not fall back to unrelated body typography when portaled`);
  }
  let hasPortalFont = false;
  css().walkRules(".sh-portal-surface", rule => {
    rule.walkDecls("font-family", decl => {
      if (decl.value === "var(--font-sans)") hasPortalFont = true;
    });
  });
  assert.ok(hasPortalFont);
});

test("welcome-tour scrolling wins against later Tailwind overflow utilities", () => {
  const declarations = new Map<string, string>();
  css().walkRules(".sh-v11-app.sh-onboarding-card", rule => {
    rule.walkDecls(decl => { declarations.set(decl.prop, decl.value); });
  });
  assert.equal(declarations.get("overflow-y"), "auto");
  assert.match(declarations.get("max-height") ?? "", /100dvh.*safe-area-inset-top.*safe-area-inset-bottom/);
  assert.match(source("components/onboarding-tour.tsx"), /sh-v11-app sh-onboarding-card/);
});

test("reduced-motion refinements cover tour and toast transitions without targeting the bottom bar", () => {
  const reduced = new Set<string>();
  css().walkAtRules("media", media => {
    if (!media.params.includes("prefers-reduced-motion: reduce")) return;
    media.walkRules(rule => {
      rule.walkDecls("transition", decl => { if (decl.value === "none") reduced.add(rule.selector); });
    });
  });
  assert.ok([...reduced].some(selector => selector.includes("onboarding-spotlight")));
  assert.ok([...reduced].some(selector => selector.includes(".sh-onboarding-card")));
  assert.ok([...reduced].some(selector => selector.includes(".sh-toast")));
});
