import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

// Production dashboard coverage: approved canvas hierarchy with real queries,
// priority-sorted incidents, latest updates, honest refresh failures and links.

// --- jsdom globals + polyfills (mirrors test/my-services-empty-state.test.ts)
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  pretendToBeVisual: true,
  url: "http://localhost/",
});
const { window } = dom;

type GlobalShim = Record<string, unknown>;
const g = globalThis as unknown as GlobalShim;
const w = window as unknown as GlobalShim;

g.window = window;
g.document = window.document;
g.navigator = window.navigator;
g.location = window.location;
g.history = window.history;
g.addEventListener = window.addEventListener.bind(window);
g.removeEventListener = window.removeEventListener.bind(window);
g.getComputedStyle = window.getComputedStyle.bind(window);

const BROWSER_GLOBALS = [
  "HTMLElement", "HTMLTextAreaElement", "HTMLInputElement", "HTMLButtonElement",
  "HTMLSelectElement", "HTMLAnchorElement", "HTMLDivElement",
  "Element", "Node", "Document", "DocumentFragment", "ShadowRoot",
  "Event", "CustomEvent", "MouseEvent", "PointerEvent", "FocusEvent",
  "KeyboardEvent", "InputEvent", "NodeFilter", "DOMException", "MutationObserver",
] as const;
for (const key of BROWSER_GLOBALS) {
  if (w[key] !== undefined) {
    g[key] = w[key];
  }
}

const rafImpl: typeof requestAnimationFrame = (cb) =>
  setTimeout(() => cb(Date.now()), 0) as unknown as number;
const cafImpl: typeof cancelAnimationFrame = (id) =>
  clearTimeout(id as unknown as NodeJS.Timeout);
g.requestAnimationFrame = rafImpl;
g.cancelAnimationFrame = cafImpl;
w.requestAnimationFrame = rafImpl;
w.cancelAnimationFrame = cafImpl;

class ResizeObserverStub implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
g.ResizeObserver = ResizeObserverStub;
w.ResizeObserver = ResizeObserverStub;

g.IS_REACT_ACT_ENVIRONMENT = true;

// --- Route-driven fetch stub. Each test declares per-URL responses; anything
// not declared resolves to an empty 200 array so background refetches are inert.
interface StubResponse {
  status: number;
  body: unknown;
}
type RouteTable = Record<string, StubResponse>;
let routes: RouteTable = {};

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
    text: async () => JSON.stringify(body),
    clone() { return this; },
  };
}

const fetchStub = (async (input: unknown) => {
  const url = String(input);
  const path = url.replace(/^https?:\/\/[^/]+/, "");
  const hit = routes[path];
  if (hit) return jsonResponse(hit.body, hit.status);
  return jsonResponse([]);
}) as unknown as typeof fetch;
g.fetch = fetchStub;
w.fetch = fetchStub;

// --- Dynamic imports so jsdom globals are installed before React evaluates.
const React = await import("react");
g.React = React;
w.React = React;
const { act } = React;
const { createRoot } = await import("react-dom/client");
type Root = import("react-dom/client").Root;
const { QueryClientProvider } = await import("@tanstack/react-query");
const { queryClient } = await import("../client/src/lib/queryClient");
const { AuthProvider } = await import("../client/src/lib/auth");
const { setupComponentTestTeardown } = await import("./helpers/component-test-teardown");
const Dashboard = (await import("../client/src/pages/dashboard")).default;
const { refreshDashboardActivity } = await import("../client/src/lib/dashboard-activity");

setupComponentTestTeardown({ queryClient, window });

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function flushFrames(): Promise<void> {
  for (let i = 0; i < 8; i++) {
    await act(async () => {
      await sleep(0);
    });
  }
}

function findByTestId(root: ParentNode, id: string): Element | null {
  return root.querySelector(`[data-testid="${id}"]`);
}

// A failed query goes through one retry (default retryDelay ~1s) before it
// settles into isError, so error-state assertions must wait it out.
async function waitForTestId(root: ParentNode, id: string, timeoutMs = 8000): Promise<Element> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const el = findByTestId(root, id);
    if (el) return el;
    if (Date.now() > deadline) {
      throw new Error(`timed out waiting for [data-testid="${id}"]`);
    }
    await act(async () => {
      await sleep(100);
    });
  }
}

// --- Fixtures
const USER = {
  id: "user-1",
  username: "jane",
  fullName: "Jane Customer",
  email: "jane@example.com",
  role: "customer",
  subscribedServices: [],
};

function service(id: string, status: string) {
  return { id, name: `Service ${id}`, description: "", status };
}

function alert(id: string, severity: string, opts: { status?: string; serviceIds?: string[] } = {}) {
  return {
    id,
    title: `Alert ${id}`,
    message: "Something happened",
    severity,
    status: opts.status ?? "active",
    serviceIds: opts.serviceIds ?? [],
    createdAt: new Date(Date.now() - 60_000).toISOString(),
  };
}

interface MountResult {
  container: HTMLElement;
  root: Root;
  cleanup: () => void;
}

async function mountDashboard(table: RouteTable): Promise<MountResult> {
  routes = {
    "/api/auth/me": { status: 200, body: USER },
    "/api/services": { status: 200, body: [] },
    "/api/alerts": { status: 200, body: [] },
    "/api/news": { status: 200, body: [] },
    "/api/tickets": { status: 200, body: [] },
    "/api/service-updates": { status: 200, body: [] },
    ...table,
  };

  const container = window.document.createElement("div");
  window.document.body.appendChild(container);

  const Wrapper: React.FC = () =>
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(AuthProvider, null, React.createElement(Dashboard)),
    );

  const root = createRoot(container);
  await act(async () => {
    root.render(React.createElement(Wrapper));
  });
  await flushFrames();

  return {
    container,
    root,
    cleanup: () => {
      act(() => root.unmount());
      container.remove();
      queryClient.clear();
      routes = {};
    },
  };
}

test("followed services select related incidents while the activity feed stays chronological", async () => {
  const c = await mountDashboard({
    "/api/auth/me": { status: 200, body: { ...USER, subscribedServices: ["followed"] } },
    "/api/services": { status: 200, body: [service("followed", "degraded"), service("other", "outage")] },
    "/api/alerts": { status: 200, body: [
      alert("unrelated", "critical", { status: "identified", serviceIds: ["other"] }),
      alert("related", "warning", { status: "identified", serviceIds: ["other", "followed"] }),
    ] },
    "/api/service-updates": { status: 200, body: [
      { id: "other-update", title: "Unfollowed information", description: "Other service", serviceId: "other", createdAt: new Date().toISOString() },
      { id: "followed-update", title: "Followed information", description: "Followed service", serviceId: "followed", createdAt: new Date(Date.now() - 60_000).toISOString() },
    ] },
  });
  try {
    await flushFrames();
    assert.match(c.container.querySelector('[data-testid="hero-status"]')!.textContent!, /Alert related/);
    assert.ok(c.container.textContent!.includes("Service other"), "all affected services of a relevant multi-service incident remain visible");
    assert.ok(findByTestId(c.container, "update-row-followed-update"), "followed-service information is retained");
    assert.ok(c.container.textContent!.indexOf("Unfollowed information") < c.container.textContent!.indexOf("Followed information"), "newer selected activity appears first");
    assert.ok(Array.from(c.container.querySelectorAll('a[href="/alerts"]')).some(link => link.textContent?.includes("View all")));
  } finally { c.cleanup(); }
});

test("resolutions survive live refresh and reload, with actual event time and no read writes", async () => {
  const previousFetch = globalThis.fetch;
  const writes: string[] = [];
  globalThis.fetch = (async (input, init) => {
    if (init?.method && init.method !== "GET") writes.push(String(input));
    return previousFetch(input, init);
  }) as typeof fetch;
  const now = new Date().toISOString();
  const old = { ...alert("old", "critical", { serviceIds: ["s1"], status: "investigating" }), createdAt: "2020-01-01T00:00:00Z" };
  const base: RouteTable = {
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [old] },
    "/api/alerts/old/updates": { status: 200, body: [{ id: "investigation", message: "Investigating", createdAt: "2020-01-01T00:00:00Z" }] },
    "/api/alerts/activity/resolved": { status: 200, body: [] },
  };
  let c = await mountDashboard(base);
  try {
    assert.ok(findByTestId(c.container, "dashboard-latest-alert-update"));
    routes["/api/alerts"] = { status: 200, body: [{ ...old, status: "resolved", resolvedAt: "2020-01-02T00:00:00Z" }] };
    routes["/api/alerts/activity/resolved"] = { status: 200, body: [{
      alertId: "old", updateId: "restored", message: "<p>Connection <strong>restored</strong>.</p>", resolvedAt: now,
    }] };
    // Each lifecycle event invalidates the alert prefix, including the batch read.
    for (const type of ["alert_resolved", "alert_update"]) {
      await act(async () => { refreshDashboardActivity(queryClient, { type }); });
      await flushFrames();
      const row = findByTestId(c.container, "dashboard-resolved-alert-old")!;
      assert.match(row.textContent!, /Resolved.*Alert old.*Connection restored/s);
      assert.equal(row.querySelector("time")?.getAttribute("datetime"), now);
      assert.equal(row.getAttribute("href"), "/alerts/old?latest=1");
      assert.equal(row.querySelector("strong"), null, "resolution rich text is sanitized to plain text");
      assert.equal(findByTestId(c.container, "dashboard-latest-alert-update"), null, "one projected entry per alert");
      assert.match(findByTestId(c.container, "text-active-alerts-count")!.textContent!, /0 active alerts/);
      assert.match(findByTestId(c.container, "hero-status")!.textContent!, /running normally/);
    }
    const persisted = { ...routes };
    c.cleanup();
    c = await mountDashboard(persisted);
    assert.match(findByTestId(c.container, "dashboard-resolved-alert-old")!.textContent!, /Connection restored/);
    assert.deepEqual(writes, [], "reading resolution activity never marks content read or sends notifications");
  } finally { c.cleanup(); globalThis.fetch = previousFetch; }
});

test("multiple resolutions coexist with an active incident and merge chronologically across the four-entry boundary", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "degraded")] },
    "/api/alerts": { status: 200, body: [
      alert("live", "critical", { status: "identified" }),
      ...["r1", "r2"].map(id => ({ ...alert(id, "critical", { status: "resolved" }), createdAt: "2020-01-01T00:00:00Z" })),
    ] },
    "/api/alerts/live/updates": { status: 200, body: [{ id: "u", message: "Current guidance", createdAt: "2026-01-03T00:00:00Z" }] },
    "/api/alerts/activity/resolved": { status: 200, body: [1, 2].map(i => ({
      alertId: `r${i}`, updateId: `ru${i}`, message: `Resolution ${i}`, resolvedAt: `2026-01-0${i === 1 ? 5 : 2}T00:00:00Z`,
    })) },
    "/api/service-updates": { status: 200, body: [{ id: "s", title: "Service update", serviceId: "s1", createdAt: "2026-01-04T00:00:00Z" }] },
    "/api/news": { status: 200, body: [{ id: "n", title: "News", content: "Story", createdAt: "2026-01-01T00:00:00Z" }] },
  });
  try {
    const stream = c.container.querySelector(".lf-stream")!;
    assert.deepEqual([...stream.querySelectorAll(".lf-event")].map(row => row.getAttribute("data-testid")), [
      "dashboard-resolved-alert-r1", "update-row-s", "dashboard-latest-alert-update", "dashboard-resolved-alert-r2", "news-row-n",
    ]);
    assert.equal(stream.querySelector(".lf-timeline")!.querySelectorAll(".lf-event").length, 4);
    const earlier = stream.querySelector("details")!;
    assert.equal(earlier.open, false);
    act(() => earlier.querySelector("summary")!.click());
    assert.equal(earlier.open, true);
    assert.match(findByTestId(c.container, "hero-status")!.textContent!, /Alert live/);
    assert.match(findByTestId(c.container, "text-active-alerts-count")!.textContent!, /1 active alert/);
  } finally { c.cleanup(); }
});

test("resolved activity follows service relevance with empty and stale-subscription fallback", async () => {
  for (const subscribedServices of [["s1"], [], ["deleted"], undefined]) {
    const c = await mountDashboard({
      "/api/auth/me": { status: 200, body: { ...USER, subscribedServices } },
      "/api/services": { status: 200, body: [service("s1", "operational"), service("s2", "operational")] },
      "/api/alerts": { status: 200, body: ["s1", "s2"].map(id => alert(id, "warning", { status: "resolved", serviceIds: [id] })) },
      "/api/alerts/activity/resolved": { status: 200, body: ["s1", "s2"].map(id => ({ alertId: id, updateId: null, message: null, resolvedAt: null })) },
    });
    try {
      assert.ok(findByTestId(c.container, "dashboard-resolved-alert-s1"));
      assert.equal(!!findByTestId(c.container, "dashboard-resolved-alert-s2"), !subscribedServices?.includes("s1"));
    } finally { c.cleanup(); }
  }
});

test("legacy resolutions and failed resolution reads have honest fallbacks without concealing news or service updates", async () => {
  for (const status of [200, 500]) {
    const c = await mountDashboard({
      "/api/services": { status: 500, body: { message: "Health failed" } },
      "/api/alerts": { status: 200, body: [
        { ...alert("legacy", "warning", { status: "resolved" }), description: "Investigating original", resolvedAt: null },
        { ...alert("dated", "warning", { status: "resolved" }), resolvedAt: "2026-01-02T00:00:00Z" },
      ] },
      "/api/alerts/activity/resolved": { status, body: status === 500 ? { message: "Timeline failed" } : [
        { alertId: "legacy", updateId: null, message: null, resolvedAt: null },
        { alertId: "dated", updateId: null, message: null, resolvedAt: "2026-01-02T00:00:00Z" },
      ] },
      "/api/news": { status: 200, body: [{ id: "n", title: "Independent news", content: "Story", createdAt: "2026-01-01T00:00:00Z" }] },
      "/api/service-updates": { status: 200, body: [{ id: "s", title: "Independent update", serviceId: "s1", createdAt: "2026-01-01T00:00:00Z" }] },
    });
    try {
      if (status === 500) await waitForTestId(c.container, "error-dashboard-resolutions");
      const legacy = findByTestId(c.container, "dashboard-resolved-alert-legacy")!;
      assert.match(legacy.textContent!, /Resolved.*Date unavailable.*Resolution message unavailable/s);
      assert.equal(legacy.querySelector("time"), null);
      assert.equal(legacy.getAttribute("href"), "/alerts/legacy");
      assert.doesNotMatch(legacy.textContent!, /Investigating original/);
      assert.equal(findByTestId(c.container, "dashboard-resolved-alert-dated")!.querySelector("time")!.getAttribute("datetime"), "2026-01-02T00:00:00.000Z");
      assert.ok(findByTestId(c.container, "news-row-n"));
      assert.ok(findByTestId(c.container, "update-row-s"));
    } finally { c.cleanup(); }
  }
});

test("empty, unavailable and stale subscription preferences fall back to all-service incident information", async () => {
  for (const subscribedServices of [[], undefined, ["deleted-service"]]) {
    const c = await mountDashboard({
      "/api/auth/me": { status: 200, body: { ...USER, subscribedServices } },
      "/api/services": { status: 200, body: [service("available", "outage")] },
      "/api/alerts": { status: 200, body: [alert("visible", "critical", { status: "identified", serviceIds: ["available"] })] },
    });
    try {
      await flushFrames();
      assert.match(c.container.querySelector('[data-testid="hero-status"]')!.textContent!, /Alert visible/);
      assert.ok(!c.container.querySelector('[data-testid="hero-status"]')!.textContent!.includes("running normally"));
    } finally { c.cleanup(); }
  }
});

test("unread support notifications link to tickets without adding a help action to the incident", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [alert("a1", "medium")] },
    "/api/ticket-notifications/unread-count": { status: 200, body: { count: 2 } },
  });
  try {
    const unread = findByTestId(c.container, "link-dashboard-unread-tickets");
    assert.equal(unread?.getAttribute("href"), "/tickets");
    assert.match(unread?.textContent ?? "", /2 unread support notifications/);
    const hero = findByTestId(c.container, "hero-status")?.closest("section");
    assert.ok(hero);
    assert.equal(hero.querySelector('a[href="/tickets"]'), null);
    assert.doesNotMatch(hero.textContent ?? "", /Get help|Contact/);
  } finally { c.cleanup(); }
});

test("support lists the most recently updated open tickets first and hides zero unread counts", async () => {
  const c = await mountDashboard({
    "/api/tickets": { status: 200, body: [
      { id: "older", subject: "Older request", status: "open", createdAt: "2026-01-01T10:00:00Z" },
      { id: "closed", subject: "Closed request", status: "closed", createdAt: "2026-02-05T10:00:00Z" },
      { id: "recent", subject: "Recent reply", status: "open", createdAt: "2026-01-01T10:00:00Z", lastCommunicationAt: "2026-02-01T10:00:00Z" },
    ] },
    "/api/ticket-notifications/unread-count": { status: 200, body: { count: 0 } },
  });
  try {
    assert.deepEqual([...c.container.querySelectorAll('[data-testid^="ticket-row-"]')].map(el => el.getAttribute("data-testid")), ["ticket-row-recent", "ticket-row-older"]);
    assert.equal(findByTestId(c.container, "link-dashboard-unread-tickets"), null);
    assert.ok(c.container.querySelector(".af-dashboard-grid"), "secondary sections share the responsive layout");
  } finally { c.cleanup(); }
});

test("green all-clear hero when every service is operational and no active alerts", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational"), service("s2", "operational")] },
    "/api/alerts": { status: 200, body: [alert("a-resolved", "critical", { status: "resolved" })] },
  });
  try {
    const hero = findByTestId(c.container, "hero-status");
    assert.ok(hero, "hero renders");
    assert.match(hero!.textContent || "", /Your services are running normally/);
    assert.equal(hero!.getAttribute("href"), "/services", "clear hero links to service details");
    assert.match(
      findByTestId(c.container, "text-active-alerts-count")!.textContent || "",
      /0 active alerts/,
    );
    assert.equal(findByTestId(c.container, "hero-status-error"), null, "no error state");
  } finally {
    c.cleanup();
  }
});

test("yellow issue hero for a non-critical active alert, deep-linking to the first alert", async () => {
  const first = alert("a1", "medium", { serviceIds: ["s1"] });
  const second = alert("a2", "low");
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [first, second] },
  });
  try {
    const hero = findByTestId(c.container, "hero-status");
    assert.ok(hero, "hero renders");
    const text = hero!.closest("section")!.textContent || "";
    assert.match(text, /Active service issue/);
    assert.doesNotMatch(text, /outage/i, "issue hero must not claim an outage");
    assert.doesNotMatch(text, /All services are running smoothly/);
    assert.equal(hero!.getAttribute("href"), "/alerts/a1", "hero links to the FIRST active alert");
    assert.match(text, /Alert a1/, "hero subtitle names the first alert");
    assert.match(text, /Service s1/, "hero subtitle names the affected service");
    assert.match(
      findByTestId(c.container, "text-active-alerts-count")!.textContent || "",
      /2 active alerts/,
    );
    assert.ok(findByTestId(c.container, "link-view-all-alerts"), "view-all link for multiple alerts");
  } finally {
    c.cleanup();
  }
});

test("yellow issue hero from a degraded service even with zero active alerts", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "degraded"), service("s2", "operational")] },
    "/api/alerts": { status: 200, body: [] },
  });
  try {
    const hero = findByTestId(c.container, "hero-status");
    assert.ok(hero, "hero renders");
    const text = hero!.closest("section")!.textContent || "";
    assert.match(text, /Active service issue/);
    assert.doesNotMatch(text, /All services are running smoothly/);
    assert.equal(hero!.getAttribute("href"), "/alerts", "no alert to deep-link → alerts index");
  } finally {
    c.cleanup();
  }
});

test("red outage hero when a critical alert is active", async () => {
  const critical = alert("a-crit", "critical", { serviceIds: ["s1"] });
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [critical] },
  });
  try {
    const hero = findByTestId(c.container, "hero-status");
    assert.ok(hero, "hero renders");
    const text = hero!.closest("section")!.textContent || "";
    assert.match(text, /Service outage/);
    assert.doesNotMatch(text, /All services are running smoothly/);
    assert.equal(hero!.getAttribute("href"), "/alerts/a-crit", "outage hero links to the alert");
  } finally {
    c.cleanup();
  }
});

test("red outage hero when a service reports outage status", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "outage")] },
    "/api/alerts": { status: 200, body: [] },
  });
  try {
    const hero = findByTestId(c.container, "hero-status");
    assert.ok(hero, "hero renders");
    assert.match(hero!.closest("section")!.textContent || "", /Service outage/);
  } finally {
    c.cleanup();
  }
});

test("monitoring is visibly distinct from an all-clear when a fix is being watched", async () => {
  const monitoring = alert("a-mon", "medium", { status: "monitoring", serviceIds: ["s1"] });
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [monitoring] },
  });
  try {
    const hero = findByTestId(c.container, "hero-status");
    assert.ok(hero, "hero renders");
    const text = hero!.textContent || "";
    assert.match(text, /Services are back; we’re keeping watch/, "monitoring does not claim a confirmed all-clear");
    assert.doesNotMatch(text, /experiencing an issue/i, "monitoring must not read as a problem");
    assert.doesNotMatch(text, /experiencing an outage/i);
    const note = findByTestId(c.container, "text-monitoring-note");
    assert.ok(note, "monitoring note renders");
    assert.match(note!.textContent || "", /We’re monitoring: Alert a-mon/, "note names the monitoring alert");
    assert.equal(hero!.getAttribute("href"), "/alerts/a-mon", "monitoring hero deep-links to the alert");
  } finally {
    c.cleanup();
  }
});

test("multiple monitoring alerts show first + count and link to the alerts list", async () => {
  const mon1 = alert("a-mon1", "medium", { status: "monitoring", serviceIds: ["s1"] });
  const mon2 = alert("a-mon2", "low", { status: "monitoring" });
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [mon1, mon2] },
  });
  try {
    const hero = findByTestId(c.container, "hero-status");
    assert.ok(hero, "hero renders");
    assert.match(hero!.textContent || "", /Services are back; we’re keeping watch/);
    const note = findByTestId(c.container, "text-monitoring-note");
    assert.match(note!.textContent || "", /We’re monitoring: Alert a-mon1 \(\+1 more\)/, "note shows first alert + count");
    assert.equal(hero!.getAttribute("href"), "/alerts", "multiple monitoring alerts link to the alerts list");
  } finally {
    c.cleanup();
  }
});

test("a monitoring alert never dilutes a real problem: issue hero + problem-only count", async () => {
  const problem = alert("a-live", "medium", { serviceIds: ["s1"] });
  const monitoring = alert("a-mon", "medium", { status: "monitoring" });
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [monitoring, problem] },
  });
  try {
    const hero = findByTestId(c.container, "hero-status");
    assert.ok(hero, "hero renders");
    const text = hero!.closest("section")!.textContent || "";
    assert.match(text, /Active service issue/);
    assert.equal(hero!.getAttribute("href"), "/alerts/a-live", "deep-links to the PROBLEM alert, not the monitoring one");
    assert.match(
      findByTestId(c.container, "text-active-alerts-count")!.textContent || "",
      /1 active alert/,
      "count excludes monitoring alerts",
    );
  } finally {
    c.cleanup();
  }
});

test("alerts query failure shows the hero error state — never a false all-clear", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 500, body: { error: "boom" } },
  });
  try {
    await waitForTestId(c.container, "hero-status-error");
    assert.equal(findByTestId(c.container, "hero-status"), null, "no status hero at all");
    assert.doesNotMatch(
      c.container.textContent || "",
      /All services are running smoothly/,
      "a failed alerts query must NEVER show the green all-clear",
    );
  } finally {
    c.cleanup();
  }
});

test("services query failure shows hero + services error states — never all-clear", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 500, body: { error: "boom" } },
    "/api/alerts": { status: 200, body: [] },
  });
  try {
    await waitForTestId(c.container, "hero-status-error");
    assert.ok(findByTestId(c.container, "error-dashboard-services"), "services section error renders");
    assert.doesNotMatch(
      c.container.textContent || "",
      /All services are running smoothly/,
      "a failed services query must NEVER show the green all-clear",
    );
    assert.doesNotMatch(
      c.container.textContent || "",
      /No services to display/,
      "failure must not masquerade as an empty services list",
    );
  } finally {
    c.cleanup();
  }
});

test("tickets query failure shows an error state — never 'no open tickets'", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/tickets": { status: 500, body: { error: "boom" } },
  });
  try {
    await waitForTestId(c.container, "error-dashboard-tickets");
    assert.doesNotMatch(
      c.container.textContent || "",
      /You don't have any open tickets/,
      "a failed tickets query must NEVER claim there are no open tickets",
    );
    assert.equal(findByTestId(c.container, "button-open-ticket"), null, "no empty-state CTA on failure");
  } finally {
    c.cleanup();
  }
});

test("NEW badges appear only for unread service updates and news", async () => {
  const now = new Date().toISOString();
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/service-updates": {
      status: 200,
      body: [
        { id: "u1", serviceId: "s1", title: "Update one", content: "", createdAt: now },
        { id: "u2", serviceId: "s1", title: "Update two", content: "", createdAt: now },
      ],
    },
    "/api/news": {
      status: 200,
      body: [
        { id: "n1", title: "Story one", content: "<p>Body</p>", createdAt: now },
        { id: "n2", title: "Story two", content: "<p>Body</p>", createdAt: now },
      ],
    },
    "/api/content-notifications/unread-references/service-updates": { status: 200, body: ["u1"] },
    "/api/content-notifications/unread-references/news": { status: 200, body: ["n2"] },
  });
  try {
    const unreadUpdate = findByTestId(c.container, "update-row-u1");
    const readUpdate = findByTestId(c.container, "update-row-u2");
    assert.ok(unreadUpdate && readUpdate, "both update rows render");
    assert.match(unreadUpdate!.textContent || "", /New/, "unread update shows the NEW badge");
    assert.doesNotMatch(readUpdate!.textContent || "", /New/, "read update has no badge");

    const readNews = findByTestId(c.container, "news-row-n1");
    const unreadNews = findByTestId(c.container, "news-row-n2");
    assert.ok(readNews && unreadNews, "both news rows render");
    assert.match(unreadNews!.textContent || "", /New/, "unread story shows the NEW badge");
    assert.doesNotMatch(readNews!.textContent || "", /New/, "read story has no badge");
  } finally {
    c.cleanup();
  }
});

test("the highest-priority incident wins over a newer warning and monitoring alert", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [
      alert("monitoring", "critical", { status: "monitoring" }),
      alert("warning", "warning"),
      { ...alert("urgent", "high", { serviceIds: ["s1"] }), createdAt: new Date(Date.now() - 86_400_000).toISOString() },
    ] },
  });
  try {
    assert.equal(findByTestId(c.container, "hero-status")?.getAttribute("href"), "/alerts/urgent");
    assert.match(findByTestId(c.container, "text-active-alerts-count")?.textContent ?? "", /2 active alerts/);
    assert.match(findByTestId(c.container, "link-view-all-alerts")?.textContent ?? "", /View all alerts/);
  } finally { c.cleanup(); }
});

test("latest alert update uses real update data, not the original report or API order", async () => {
  const now = Date.now();
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [{ ...alert("live", "warning"), description: "Initial report" }] },
    "/api/alerts/live/updates": { status: 200, body: [
      { id: "new", message: "<p>The provider is restoring titles now</p>", createdAt: new Date(now).toISOString() },
      { id: "old", message: "Earlier investigation", createdAt: new Date(now - 100_000).toISOString() },
    ] },
  });
  try {
    const latest = findByTestId(c.container, "dashboard-latest-alert-update")!;
    assert.match(latest.textContent ?? "", /Latest update.*The provider is restoring titles now/);
    assert.doesNotMatch(latest.textContent ?? "", /Initial report|Earlier investigation|<p>/);
    assert.equal(latest.querySelector("time")?.getAttribute("datetime"), new Date(now).toISOString());
    const action = findByTestId(c.container, "link-dashboard-status-details")!;
    assert.equal(action.textContent?.trim(), "View latest update");
    assert.equal(action.getAttribute("href"), "/alerts/live?latest=1");
    const hero = action.closest("section")!;
    assert.equal(hero.querySelector('a[href="/tickets"]'), null, "incident does not promote contacting support");
    assert.match(hero.textContent ?? "", /No specific action has been provided/);
    assert.ok(findByTestId(c.container, "button-open-ticket"), "support remains available outside incident card");
  } finally { c.cleanup(); }
});

test("an incident without updates links to its original alert, not a fabricated latest update", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [alert("original", "warning")] },
    "/api/alerts/original/updates": { status: 200, body: [] },
  });
  try {
    const action = findByTestId(c.container, "link-dashboard-status-details")!;
    assert.equal(action.textContent?.trim(), "View alert");
    assert.equal(action.getAttribute("href"), "/alerts/original");
    assert.match(findByTestId(c.container, "dashboard-latest-alert-update")?.textContent ?? "", /Original report/);
    assert.equal(action.closest("section")?.querySelector('a[href="/tickets"]'), null);
  } finally { c.cleanup(); }
});

test("failed update reads keep the full alert accessible without claiming a latest target", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [alert("unavailable", "warning")] },
    "/api/alerts/unavailable/updates": { status: 500, body: { error: "Unavailable" } },
  });
  try {
    const deadline = Date.now() + 8000;
    while (!findByTestId(c.container, "dashboard-latest-alert-update")?.textContent?.includes("Latest update unavailable")) {
      assert.ok(Date.now() < deadline, "update request reaches its error state");
      await act(async () => { await sleep(100); });
    }
    const action = findByTestId(c.container, "link-dashboard-status-details")!;
    assert.equal(action.textContent?.trim(), "View alert");
    assert.equal(action.getAttribute("href"), "/alerts/unavailable");
    assert.equal(action.closest("section")?.querySelector('a[href="/tickets"]'), null);
  } finally { c.cleanup(); }
});

test("failed refresh hides a cached all-clear and marks service health unknown", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
  });
  try {
    assert.ok(findByTestId(c.container, "hero-status"));
    routes["/api/alerts"] = { status: 500, body: { error: "unavailable" } };
    await act(async () => { await queryClient.invalidateQueries({ queryKey: ["/api/alerts"] }); });
    await waitForTestId(c.container, "hero-status-error");
    assert.equal(findByTestId(c.container, "hero-status"), null);
    assert.doesNotMatch(c.container.textContent ?? "", /Your services are running normally/);
    assert.match(findByTestId(c.container, "service-row-s1")?.textContent ?? "", /Unknown/);
  } finally { c.cleanup(); }
});

test("stale cached status never presents a current all-clear", async () => {
  const rows = [service("s1", "operational")];
  const c = await mountDashboard({ "/api/services": { status: 200, body: rows } });
  try {
    await act(async () => {
      queryClient.setQueryData(["/api/services"], rows, { updatedAt: Date.now() - 6 * 60_000 });
    });
    await flushFrames();
    assert.match(findByTestId(c.container, "hero-status-error")?.textContent ?? "", /Status out of date/);
    assert.equal(findByTestId(c.container, "hero-status"), null);
    assert.match(findByTestId(c.container, "service-row-s1")?.textContent ?? "", /Unknown/);
  } finally { c.cleanup(); }
});

test("dashboard navigation keeps real customer destinations and service-update highlight links", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/service-updates": { status: 200, body: [{ id: "u1", title: "Update", description: "More titles restored", serviceId: "s1", createdAt: new Date().toISOString() }] },
    "/api/news": { status: 200, body: [{ id: "n1", title: "News", content: "Guide", createdAt: new Date().toISOString() }] },
  });
  try {
    assert.equal(findByTestId(c.container, "service-row-s1")?.getAttribute("href"), "/services/s1");
    assert.equal(findByTestId(c.container, "button-open-ticket")?.getAttribute("href"), "/tickets");
    assert.equal(findByTestId(c.container, "update-row-u1")?.getAttribute("href"), "/service-updates?highlight=u1");
    assert.equal(findByTestId(c.container, "news-row-n1")?.getAttribute("href"), "/news/n1");
    const sections = [...c.container.querySelectorAll(".af-section-heading")].map(el => el.textContent);
    assert.deepEqual(sections, ["Your services", "Support"]);
    const stream = c.container.querySelector(".lf-stream")!;
    assert.match(stream.textContent ?? "", /Latest activity/);
    assert.ok(stream.compareDocumentPosition(c.container.querySelector(".af-dashboard-grid")!) & window.Node.DOCUMENT_POSITION_FOLLOWING,
      "the activity feed appears before services and support");
    assert.ok(c.container.querySelector('[aria-label="Customer offers"]'));
    assert.doesNotMatch(c.container.textContent ?? "", /SAMPLE DATA|Sam|SH-2048|preview/i);
  } finally { c.cleanup(); }
});

test("Latest first merges real content by time, preserves older activity, and never marks excerpts read", async () => {
  const now = Date.now();
  const writes: string[] = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    if (init?.method && init.method !== "GET") writes.push(String(input));
    return previousFetch(input as RequestInfo, init);
  }) as typeof fetch;
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [alert("a1", "warning")] },
    "/api/alerts/a1/updates": { status: 200, body: [
      { id: "latest", alertId: "a1", message: "<p>Newest incident message</p>", createdAt: new Date(now).toISOString() },
    ] },
    "/api/service-updates": { status: 200, body: [1, 3, 5].map(minutes => ({
      id: `u${minutes}`, title: `Service notice ${minutes}`, description: "<p>A service notice</p>", serviceId: "s1",
      createdAt: new Date(now - minutes * 60_000).toISOString(),
    })) },
    "/api/news": { status: 200, body: [2, 4, 6].map(minutes => ({
      id: `n${minutes}`, title: `Company news ${minutes}`, content: "<p>News content</p>",
      createdAt: new Date(now - minutes * 60_000).toISOString(),
    })) },
  });
  try {
    await flushFrames();
    const stream = c.container.querySelector(".lf-stream")!;
    assert.deepEqual([...stream.querySelectorAll(".lf-event")].map(row => row.getAttribute("data-testid")),
      ["dashboard-latest-alert-update", "update-row-u1", "news-row-n2", "update-row-u3", "news-row-n4", "update-row-u5", "news-row-n6"]);
    const older = stream.querySelector("details")!;
    assert.equal(older.open, false);
    assert.equal(older.querySelectorAll(".lf-event").length, 3);
    act(() => older.querySelector("summary")!.click());
    assert.equal(older.open, true);
    assert.equal(stream.querySelectorAll(".lf-event-incident").length, 1, "latest incident is not duplicated in the feed");
    assert.doesNotMatch(stream.textContent ?? "", /<p>/);
    assert.deepEqual(writes, [], "viewing dashboard excerpts must not mark content read");
  } finally { c.cleanup(); globalThis.fetch = previousFetch; }
});

test("required guidance stays visible above a collapsed incident explanation and old guidance is superseded", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "degraded")] },
    "/api/alerts": { status: 200, body: [{
      ...alert("guided", "warning"), customerSummary: "Old explanation", customerAction: "none",
      customerActionDetail: "Old instructions",
    }] },
    "/api/alerts/guided/updates": { status: 200, body: [{
      id: "new-guidance", alertId: "guided", message: "Current incident message", createdAt: new Date().toISOString(),
      customerSummary: "The current explanation", customerAction: "required", customerActionDetail: "Refresh your channel guide.",
      nextUpdateAt: new Date(Date.now() - 60_000).toISOString(),
    }] },
  });
  try {
    await flushFrames();
    const hero = findByTestId(c.container, "hero-status")!.closest("section")!;
    const quickFacts = hero.querySelector(".lf-incident-quickfacts")!;
    assert.match(quickFacts.textContent ?? "", /Refresh your channel guide/);
    assert.match(quickFacts.textContent ?? "", /estimate elapsed/);
    assert.doesNotMatch(hero.textContent ?? "", /Old explanation|Old instructions|No action needed/);
    const disclosure = hero.querySelector<HTMLButtonElement>(".lf-disclosure")!;
    const details = hero.querySelector<HTMLElement>(".lf-incident-detail")!;
    assert.equal(disclosure.getAttribute("aria-expanded"), "false");
    assert.equal(details.hidden, true);
    act(() => disclosure.click());
    assert.equal(disclosure.getAttribute("aria-expanded"), "true");
    assert.equal(details.hidden, false);
    assert.match(details.textContent ?? "", /The current explanation/);
    assert.equal(findByTestId(c.container, "link-dashboard-post-update"), null);
  } finally { c.cleanup(); }
});

test("activity errors do not hide successful categories or invent a latest update", async () => {
  const c = await mountDashboard({
    "/api/services": { status: 200, body: [service("s1", "operational")] },
    "/api/alerts": { status: 200, body: [alert("read-failed", "warning")] },
    "/api/alerts/read-failed/updates": { status: 500, body: { message: "Unavailable" } },
    "/api/service-updates": { status: 500, body: { message: "Unavailable" } },
    "/api/news": { status: 200, body: [{ id: "available", title: "Available news", content: "Still readable", createdAt: new Date().toISOString() }] },
  });
  try {
    await waitForTestId(c.container, "error-dashboard-service-updates");
    assert.ok(findByTestId(c.container, "news-row-available"));
    assert.match(c.container.textContent ?? "", /Latest update unavailable/);
    assert.equal(c.container.querySelectorAll(".lf-event-incident").length, 0);
    assert.doesNotMatch(c.container.textContent ?? "", /No recent activity to display/);
  } finally { c.cleanup(); }
});
