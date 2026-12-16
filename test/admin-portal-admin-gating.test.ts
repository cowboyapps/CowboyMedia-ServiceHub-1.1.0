import { test, after } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

// --- jsdom globals + polyfills (mirrors test/messages-admin-gating.test.ts) -
// This is a real render test: it mounts the dedicated admin management surface
// (the /admin route → admin-portal.tsx) as a customer and as an admin and
// asserts the client-side gating. The admin portal is where Knowledge Base
// article create/edit/delete and News create/edit actually live, reached via
// its own route. The server already enforces these permissions; this
// complements that by confirming a customer who navigates straight to /admin
// is blocked (sees the "Access Denied" no-access state) and never sees the
// admin tooling, while an admin sees the management tiles.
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
g.getComputedStyle = window.getComputedStyle.bind(window);

const BROWSER_GLOBALS = [
  "HTMLElement", "HTMLTextAreaElement", "HTMLInputElement", "HTMLButtonElement",
  "HTMLSelectElement", "HTMLAnchorElement", "HTMLDivElement",
  "Element", "Node", "Document", "DocumentFragment", "ShadowRoot",
  "Event", "CustomEvent", "MouseEvent", "PointerEvent", "FocusEvent",
  "KeyboardEvent", "InputEvent", "NodeFilter", "DOMException",
  "MutationObserver",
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

class DOMRectStub implements DOMRect {
  x = 0; y = 0; width = 0; height = 0;
  top = 0; right = 0; bottom = 0; left = 0;
  toJSON(): unknown { return this; }
}
g.DOMRect = DOMRectStub;
w.DOMRect = DOMRectStub;

interface PointerCaptureProto {
  hasPointerCapture?: (pointerId: number) => boolean;
  setPointerCapture?: (pointerId: number) => void;
  releasePointerCapture?: (pointerId: number) => void;
  scrollIntoView?: () => void;
  getBoundingClientRect: () => DOMRect;
}
const HEProto = window.HTMLElement.prototype as unknown as PointerCaptureProto;
HEProto.hasPointerCapture ??= () => false;
HEProto.setPointerCapture ??= () => {};
HEProto.releasePointerCapture ??= () => {};
HEProto.scrollIntoView ??= () => {};
HEProto.getBoundingClientRect = () => new DOMRectStub();

// matchMedia (used by useIsMobile in admin portal subcomponents).
const matchMediaImpl = (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent() { return false; },
});
g.matchMedia = matchMediaImpl;
w.matchMedia = matchMediaImpl;

// Some admin portal subcomponents open reconnecting WebSockets on mount. jsdom
// has no WebSocket; a stub that never fires events keeps things stable.
class WebSocketStub {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = 0;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: unknown) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  send(): void {}
  close(): void { this.readyState = 3; }
  addEventListener(): void {}
  removeEventListener(): void {}
}
g.WebSocket = WebSocketStub;
w.WebSocket = WebSocketStub;

g.IS_REACT_ACT_ENVIRONMENT = true;

// --- Test fixtures + a fetch stub that serves the page's queries ----------
const CUSTOMER_USER = { id: "cust-1", role: "customer", fullName: "Casey Customer", username: "casey", email: "casey@example.com" };
const ADMIN_USER = { id: "admin-1", role: "master_admin", fullName: "Avery Admin", username: "avery", email: "avery@example.com" };

// Set per-test before mounting so /api/auth/me returns the right identity.
let currentUser: typeof CUSTOMER_USER | typeof ADMIN_USER | null = null;

// When set, the /api/auth/me handler awaits this promise before responding,
// letting a test hold the auth query in its unresolved (loading) state across
// the first render and resolve it afterwards.
let authGate: Promise<void> | null = null;
const accountPins = new Map<string, { enabled: boolean; pins: string[] }>();
let pinsGate: Promise<void> | null = null;
let pinWriteGate: Promise<void> | null = null;
let failPinWrites = false;
let failPinReads = false;
let pinWrites = 0;

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const realFetch = globalThis.fetch;
g.fetch = async (input: unknown, init?: RequestInit): Promise<Response> => {
  const url = typeof input === "string" ? input : String((input as { url?: string }).url ?? input);
  const pathname = url.split("?")[0];

  if (pathname === "/api/auth/me") {
    if (authGate) await authGate;
    return currentUser ? jsonResponse(currentUser) : jsonResponse(null, 401);
  }
  if (pathname === "/api/admin/my-permissions") return jsonResponse({ permissions: [] });
  if (pathname === "/api/admin/section-pins") {
    const id = currentUser?.id ?? "";
    if (init?.method === "PUT") {
      pinWrites++;
      if (pinWriteGate) await pinWriteGate;
      if (failPinWrites) return jsonResponse({ message: "Save failed" }, 500);
      const value = JSON.parse(String(init.body));
      accountPins.set(id, value.enabled ? value : { enabled: false, pins: [] });
    } else if (pinsGate) {
      // Capture identity before waiting, like an authenticated server request.
      await pinsGate;
    }
    if (init?.method !== "PUT" && failPinReads) return jsonResponse({ message: "Unavailable" }, 500);
    return jsonResponse(accountPins.get(id) ?? { enabled: false, pins: [] });
  }
  if (pathname === "/api/content-notifications/counts") return jsonResponse({});
  if (pathname === "/api/admin/chat/unread-count") return jsonResponse({ count: 0 });
  if (pathname === "/api/admin/ticket-auto-close") return jsonResponse({
    enabled: false, days: 7, message: "This ticket was closed due to inactivity.",
    reminderEnabled: false, reminderHoursBefore: 12,
  });

  // Unknown endpoints: succeed quietly so background fetches don't error.
  return jsonResponse({});
};

after(() => {
  g.fetch = realFetch;
  try {
    window.close();
  } catch {}
});

// Dynamic imports so the jsdom globals above are installed before React and
// the component tree evaluate.
const React = await import("react");
// admin-portal.tsx and auth.tsx rely on Vite's automatic JSX runtime and do
// not import React. Under tsx the JSX compiles to classic `React.createElement`
// calls that resolve `React` from the global scope, so expose it there before
// those modules render.
g.React = React;
w.React = React;
const { act } = React;
const { createRoot } = await import("react-dom/client");
type Root = import("react-dom/client").Root;
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { getQueryFn } = await import("../client/src/lib/queryClient");
const { AuthProvider } = await import("../client/src/lib/auth");
const { Router, Route } = await import("wouter");
const { memoryLocation } = await import("wouter/memory-location");
const AdminPortal = (await import("../client/src/pages/admin-portal")).default;
const { adminSectionPinsKey, MAX_ADMIN_SECTION_PINS } = await import("../client/src/hooks/use-admin-section-pins");

async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await act(async () => {
      await new Promise<void>((r) => setTimeout(r, 0));
    });
  }
}

interface MountResult {
  container: HTMLElement;
  root: Root;
  queryClient: InstanceType<typeof QueryClient>;
  history: string[];
  cleanup: () => void;
}

async function mountAdmin(
  path: string,
  user: typeof CUSTOMER_USER | typeof ADMIN_USER,
  search = "",
  { seed = true, permissions = [] }: { seed?: boolean; permissions?: string[] } = {},
): Promise<MountResult> {
  currentUser = user;
  const container = window.document.createElement("div");
  window.document.body.appendChild(container);

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { queryFn: getQueryFn({ on401: "returnNull" }), retry: false, refetchInterval: false, refetchOnWindowFocus: false, staleTime: Infinity, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });

  // Seed the auth cache so the very first render already knows the identity.
  // Most tests want this so the portal renders its resolved state immediately.
  // The "auth resolves after first render" test passes seed: false to exercise
  // the null → admin upgrade explicitly.
  if (seed) {
    queryClient.setQueryData(["/api/auth/me"], user);
  }
  queryClient.setQueryData(["/api/admin/my-permissions"], { permissions });

  const { hook, history } = memoryLocation({ path: search ? `${path}?${search}` : path, record: true });
  // Model both hooks from the same live location so query-only navigation
  // exercises the actual section/menu round trip.
  const searchHook = () => hook()[0].split("?")[1] ?? "";
  const locationHook = (): ReturnType<typeof hook> => {
    const [location, navigate] = hook();
    return [location.split("?")[0], navigate];
  };

  const Wrapper: React.FC = () =>
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          Router,
          {
            hook: locationHook,
            searchHook,
            children: React.createElement(Route, { path: "/admin", component: AdminPortal }),
          },
        ),
      ),
    );

  const root = createRoot(container);
  await act(async () => {
    root.render(React.createElement(Wrapper));
  });
  await flush();

  return {
    container,
    root,
    queryClient,
    history: history!,
    cleanup: () => {
      act(() => root.unmount());
      container.remove();
      queryClient.clear();
    },
  };
}

function has(id: string): boolean {
  return window.document.body.querySelector(`[data-testid="${id}"]`) !== null;
}

function sectionFilter(): HTMLInputElement {
  return window.document.querySelector('[data-testid="input-admin-section-filter"]')!;
}

async function filterSections(value: string): Promise<void> {
  await act(async () => {
    const input = sectionFilter();
    // Use the native setter so React sees an actual input event, not just a
    // programmatic value update tracked as already handled.
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

async function click(id: string): Promise<void> {
  await act(async () => {
    const button = window.document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    assert.ok(button, `button ${id} exists`);
    button.click();
  });
  await flush();
}

test("pins persist across visits, leave all sections present, and unpin from either list", async () => {
  window.localStorage.clear();
  let h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    await click("pin-admin-news");
    assert.ok(has("shortcut-admin-news"));
    assert.ok(has("tile-admin-news"));
    assert.equal(h.history.length, 1, "pinning never navigates");
    assert.deepEqual(JSON.parse(window.localStorage.getItem(adminSectionPinsKey(ADMIN_USER.id))!), ["news"]);
    assert.equal(h.container.querySelector('[data-testid="pin-admin-news"]')?.getAttribute("aria-pressed"), "true");
    assert.equal(h.container.querySelectorAll("button button").length, 0, "pin controls are not nested");
    h.cleanup();
    h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
    assert.ok(has("shortcut-admin-news"), "pin survives remount");
    await click("unpin-shortcut-news");
    assert.equal(has("shortcut-admin-news"), false);
    await click("pin-admin-news");
    await click("pin-admin-news");
    assert.equal(has("shortcut-admin-news"), false, "full menu also unpins");
  } finally {
    h.cleanup();
    window.localStorage.clear();
  }
});

test("sync is opt-in, imports local pins, loads on a second device, and can be disabled", async () => {
  accountPins.clear();
  window.localStorage.clear();
  pinWrites = 0;
  let h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    await click("pin-admin-news");
    assert.equal(pinWrites, 0, "local-only edits never upload");
    await click("switch-admin-shortcut-sync");
    assert.deepEqual(accountPins.get(ADMIN_USER.id), { enabled: true, pins: ["news"] });
    h.cleanup();
    window.localStorage.clear(); // A fresh browser/device has no local pins.
    h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
    assert.ok(has("shortcut-admin-news"));
    await click("pin-admin-services");
    assert.deepEqual(accountPins.get(ADMIN_USER.id)?.pins, ["news", "services"]);
    await click("switch-admin-shortcut-sync");
    assert.deepEqual(accountPins.get(ADMIN_USER.id), { enabled: false, pins: [] });
    assert.ok(has("shortcut-admin-news"), "disabling sync keeps local shortcuts");
    const before = pinWrites;
    await click("pin-admin-alerts");
    assert.equal(pinWrites, before);
    h.cleanup();
    window.localStorage.clear();
    h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
    assert.equal(has("shortcut-admin-news"), false, "opted-out account has no shared pins");
  } finally {
    h.cleanup();
    accountPins.clear();
    window.localStorage.clear();
  }
});

test("synced shortcuts stay account isolated and immediately respect permission and role revocation", async () => {
  const second = { ...ADMIN_USER, id: "synced-admin-2", role: "admin" };
  accountPins.set(ADMIN_USER.id, { enabled: true, pins: ["services", "deploy"] });
  accountPins.set(second.id, { enabled: true, pins: ["alerts"] });
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    assert.ok(has("shortcut-admin-deploy"));
    await act(async () => {
      h.queryClient.setQueryData(["/api/admin/my-permissions"], { permissions: ["services.view"] });
      h.queryClient.setQueryData(["/api/auth/me"], { ...ADMIN_USER, role: "admin" });
    });
    await flush();
    assert.ok(has("shortcut-admin-services"));
    assert.equal(has("shortcut-admin-deploy"), false);
    await act(async () => {
      h.queryClient.setQueryData(["/api/admin/my-permissions"], { permissions: ["alerts.view"] });
    });
    await flush();
    assert.equal(has("shortcut-admin-services"), false);
    currentUser = second;
    await act(async () => { h.queryClient.setQueryData(["/api/auth/me"], second); });
    await flush();
    assert.ok(has("shortcut-admin-alerts"));
    assert.equal(has("shortcut-admin-deploy"), false);
    await click("pin-admin-alerts");
    assert.deepEqual(accountPins.get(second.id)?.pins, []);
    assert.deepEqual(accountPins.get(ADMIN_USER.id)?.pins, ["services", "deploy"]);
    await act(async () => { h.queryClient.setQueryData(["/api/auth/me"], CUSTOMER_USER); });
    await flush();
    assert.equal(has("switch-admin-shortcut-sync"), false);
    assert.ok(has("text-admin-access-denied"));
  } finally {
    h.cleanup();
    accountPins.clear();
    window.localStorage.clear();
  }
});

test("a delayed account load cannot leak pins after switching accounts", async () => {
  accountPins.set(ADMIN_USER.id, { enabled: true, pins: ["news"] });
  let release!: () => void;
  pinsGate = new Promise<void>(resolve => { release = resolve; });
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    pinsGate = null;
    const second = { ...ADMIN_USER, id: "fresh-admin" };
    currentUser = second;
    await act(async () => { h.queryClient.setQueryData(["/api/auth/me"], second); });
    await flush();
    await act(async () => { release(); });
    await flush();
    assert.equal(has("shortcut-admin-news"), false);
    assert.equal(window.localStorage.getItem(adminSectionPinsKey(second.id)), null);
  } finally {
    release();
    pinsGate = null;
    h.cleanup();
    accountPins.clear();
    window.localStorage.clear();
  }
});

test("failed synced saves are visible and focus refresh picks up another device's changes", async () => {
  accountPins.set(ADMIN_USER.id, { enabled: true, pins: ["news"] });
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    failPinWrites = true;
    await click("pin-admin-services");
    assert.equal(has("shortcut-admin-services"), false);
    assert.match(h.container.querySelector('[role="alert"]')?.textContent ?? "", /could not be saved/);
    failPinWrites = false;
    accountPins.set(ADMIN_USER.id, { enabled: true, pins: ["alerts"] });
    await act(async () => { window.dispatchEvent(new window.Event("focus")); });
    await flush();
    assert.ok(has("shortcut-admin-alerts"));
    assert.equal(has("shortcut-admin-news"), false);
  } finally {
    failPinWrites = false;
    h.cleanup();
    accountPins.clear();
    window.localStorage.clear();
  }
});

test("a pending save cannot change the next account's shortcuts or browser cache", async () => {
  const second = { ...ADMIN_USER, id: "pending-save-admin" };
  accountPins.set(ADMIN_USER.id, { enabled: true, pins: ["news"] });
  accountPins.set(second.id, { enabled: true, pins: ["alerts"] });
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  let release!: () => void;
  try {
    pinWriteGate = new Promise<void>(resolve => { release = resolve; });
    await click("pin-admin-services");
    currentUser = second;
    await act(async () => { h.queryClient.setQueryData(["/api/auth/me"], second); });
    await flush();
    await act(async () => { release(); });
    await flush();
    assert.ok(has("shortcut-admin-alerts"));
    assert.equal(has("shortcut-admin-services"), false);
    assert.deepEqual(accountPins.get(second.id)?.pins, ["alerts"]);
    assert.deepEqual(accountPins.get(ADMIN_USER.id)?.pins, ["news", "services"]);
    assert.deepEqual(JSON.parse(window.localStorage.getItem(adminSectionPinsKey(second.id))!), ["alerts"]);
  } finally {
    release?.();
    pinWriteGate = null;
    h.cleanup();
    accountPins.clear();
    window.localStorage.clear();
  }
});

test("offline account reads keep browser pins available and recover without uploading them", async () => {
  window.localStorage.setItem(adminSectionPinsKey(ADMIN_USER.id), JSON.stringify(["news"]));
  failPinReads = true;
  const before = pinWrites;
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    assert.ok(has("shortcut-admin-news"));
    assert.match(h.container.querySelector('[role="alert"]')?.textContent ?? "", /sync is unavailable/);
    assert.equal(h.container.querySelector<HTMLButtonElement>('[data-testid="switch-admin-shortcut-sync"]')?.disabled, true);
    await click("pin-admin-services");
    assert.ok(has("shortcut-admin-services"));
    assert.equal(pinWrites, before);
    failPinReads = false;
    accountPins.set(ADMIN_USER.id, { enabled: true, pins: ["alerts"] });
    await act(async () => { window.dispatchEvent(new window.Event("focus")); });
    await flush();
    assert.ok(has("shortcut-admin-alerts"));
    assert.equal(has("shortcut-admin-news"), false);
    assert.equal(pinWrites, before, "reading sync state never uploads browser choices");
  } finally {
    failPinReads = false;
    h.cleanup();
    accountPins.clear();
    window.localStorage.clear();
  }
});

test("pins stay separate on live account switches and hide when permissions or roles change", async () => {
  window.localStorage.clear();
  const firstKey = adminSectionPinsKey(ADMIN_USER.id);
  const second = { ...ADMIN_USER, id: "another-admin", role: "admin" };
  window.localStorage.setItem(firstKey, JSON.stringify(["services", "news", "deploy", "online-users"]));
  window.localStorage.setItem(adminSectionPinsKey(second.id), JSON.stringify(["alerts"]));
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    assert.ok(has("shortcut-admin-deploy"));
    await act(async () => {
      h.queryClient.setQueryData(["/api/admin/my-permissions"], { permissions: ["services.view"] });
      h.queryClient.setQueryData(["/api/auth/me"], { ...ADMIN_USER, role: "admin" });
    });
    await flush();
    assert.ok(has("shortcut-admin-services"));
    assert.ok(has("shortcut-admin-online-users"), "admin-only section retains existing role rules");
    for (const key of ["news", "deploy"]) {
      assert.equal(has(`shortcut-admin-${key}`), false);
      assert.equal(has(`pin-admin-${key}`), false);
    }
    await act(async () => {
      h.queryClient.setQueryData(["/api/admin/my-permissions"], { permissions: ["alerts.view"] });
    });
    await flush();
    assert.equal(has("shortcut-admin-services"), false, "permission revocation applies without remount");
    await act(async () => { h.queryClient.setQueryData(["/api/auth/me"], second); });
    await flush();
    assert.ok(has("shortcut-admin-alerts"));
    assert.equal(has("shortcut-admin-online-users"), false, "previous account pins never carry over");
    await click("pin-admin-alerts");
    assert.equal(window.localStorage.getItem(firstKey), JSON.stringify(["services", "news", "deploy", "online-users"]));
    await act(async () => { h.queryClient.setQueryData(["/api/auth/me"], CUSTOMER_USER); });
    await flush();
    assert.ok(has("text-admin-access-denied"));
    assert.equal(has("shortcut-admin-alerts"), false);
  } finally {
    h.cleanup();
    window.localStorage.clear();
  }
});

test("six-pin cap still allows unpinning and ignores obsolete or duplicate saved sections", async () => {
  window.localStorage.clear();
  window.localStorage.setItem(adminSectionPinsKey(ADMIN_USER.id), JSON.stringify(["news", "news", "retired-section", 123]));
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    assert.equal(h.container.querySelectorAll('[data-testid="shortcut-admin-news"]').length, 1);
    assert.equal(has("shortcut-admin-retired-section"), false);
    for (const key of ["users", "services", "alerts", "messages", "support-tickets"]) {
      await click(`pin-admin-${key}`);
    }
    assert.equal(h.container.querySelectorAll('[data-testid^="shortcut-admin-"]').length, MAX_ADMIN_SECTION_PINS);
    const extra = h.container.querySelector<HTMLButtonElement>('[data-testid="pin-admin-overview"]')!;
    assert.equal(extra.disabled, true);
    await click("unpin-shortcut-news");
    assert.equal(extra.disabled, false);
    await click("pin-admin-overview");
    assert.ok(has("shortcut-admin-overview"));
  } finally {
    h.cleanup();
    window.localStorage.clear();
  }
});

test("shortcut badges mirror the menu and external sections keep their existing destinations", async () => {
  window.localStorage.clear();
  window.localStorage.setItem(adminSectionPinsKey(ADMIN_USER.id), JSON.stringify(["users", "admin-chat", "messages", "support-tickets"]));
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    await act(async () => {
      h.queryClient.setQueryData(["/api/content-notifications/counts"], { "admin-users": 7 });
      h.queryClient.setQueryData(["/api/admin/chat/unread-count"], { count: 3 });
    });
    await flush();
    for (const [key, count] of [["users", "7"], ["admin-chat", "3"]]) {
      assert.equal(h.container.querySelector(`[data-testid="badge-shortcut-${key}"]`)?.textContent, count);
      assert.equal(h.container.querySelector(`[data-testid="badge-tile-${key}"]`)?.textContent, count);
    }
    await click("shortcut-admin-messages");
    assert.equal(h.history.at(-1), "/messages");
  } finally {
    h.cleanup();
  }
  const tickets = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    await click("shortcut-admin-support-tickets");
    assert.equal(tickets.history.at(-1), "/tickets");
  } finally {
    tickets.cleanup();
    window.localStorage.clear();
  }
});

test("unreadable or unwritable preferences give feedback without breaking the menu", async () => {
  window.localStorage.clear();
  window.localStorage.setItem(adminSectionPinsKey(ADMIN_USER.id), "{bad-json");
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  const original = window.Storage.prototype.setItem;
  try {
    assert.ok(has("admin-menu-grouped"));
    assert.match(h.container.querySelector('[role="alert"]')?.textContent ?? "", /could not be loaded/);
    window.Storage.prototype.setItem = () => { throw new Error("Storage blocked"); };
    await click("pin-admin-news");
    assert.equal(has("shortcut-admin-news"), false, "failed save is not presented as persisted");
    assert.match(h.container.querySelector('[role="alert"]')?.textContent ?? "", /could not be saved/);
    window.Storage.prototype.setItem = original;
    await click("pin-admin-news");
    assert.ok(has("shortcut-admin-news"), "a later successful save recovers");
    assert.equal(h.container.querySelector('[role="alert"]'), null);
  } finally {
    window.Storage.prototype.setItem = original;
    h.cleanup();
    window.localStorage.clear();
  }
});

test("pinned internal sections keep deep links and restore menu scroll on return", async () => {
  window.localStorage.clear();
  window.localStorage.setItem(adminSectionPinsKey(ADMIN_USER.id), JSON.stringify(["ticket-auto-close"]));
  const scrollContainer = window.document.createElement("div");
  scrollContainer.id = "app-scroll-container";
  window.document.body.appendChild(scrollContainer);
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    scrollContainer.scrollTop = 480;
    await click("shortcut-admin-ticket-auto-close");
    assert.equal(h.history.at(-1), "/admin?tab=ticket-auto-close");
    assert.ok(has("button-admin-back"));
    scrollContainer.scrollTop = 0; // Simulate the shorter section clamping scroll.
    await click("button-admin-back");
    assert.equal(h.history.at(-1), "/admin?tab=_menu");
    assert.equal(scrollContainer.scrollTop, 480);
    assert.ok(has("shortcut-admin-ticket-auto-close"));
    assert.ok(has("admin-menu-grouped"));
  } finally {
    h.cleanup();
    scrollContainer.remove();
    window.localStorage.clear();
  }
});

// --- Customer is blocked at /admin ---------------------------------------

test("customer navigating to /admin is blocked and never sees the admin tooling", async () => {
  const h = await mountAdmin("/admin", CUSTOMER_USER);
  try {
    // The no-access state is shown...
    assert.ok(has("text-admin-access-denied"), "customer sees the Access Denied no-access state");

    // ...and none of the admin management surface renders.
    assert.equal(has("text-admin-title"), false, "no Admin Portal heading for customer");
    assert.equal(has("admin-menu-grouped"), false, "no admin tile menu for customer");
    assert.equal(has("input-admin-section-filter"), false, "no menu filter for customer");
    assert.equal(has("tile-admin-knowledge-base"), false, "no Knowledge Base admin tile for customer");
    assert.equal(has("tile-admin-news"), false, "no News admin tile for customer");
    assert.equal(has("tile-admin-users"), false, "no Users admin tile for customer");
  } finally {
    h.cleanup();
  }
});

// --- Admin sees the management surface -----------------------------------

test("admin at /admin sees the management tiles including Knowledge Base and News", async () => {
  // tab=_menu forces the tile menu (otherwise a master_admin with
  // dashboard.view auto-lands on the heavier Overview dashboard).
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    assert.equal(has("text-admin-access-denied"), false, "admin is not blocked");
    assert.ok(has("text-admin-title"), "admin sees the Admin Portal heading");
    assert.ok(has("admin-menu-grouped"), "admin sees the tile menu");
    assert.ok(has("tile-admin-knowledge-base"), "admin sees the Knowledge Base tile");
    assert.ok(has("tile-admin-news"), "admin sees the News tile");
    assert.ok(has("tile-admin-users"), "admin sees the Users tile");
  } finally {
    h.cleanup();
  }
});

test("regular admin menu keeps granted sections without master-only tools", async () => {
  const h = await mountAdmin("/admin", { ...ADMIN_USER, role: "admin" }, "tab=_menu", {
    permissions: ["services.view", "alerts.view"],
  });
  try {
    assert.ok(has("tile-admin-services"));
    assert.ok(has("tile-admin-alerts"));
    for (const id of ["tile-admin-news", "tile-admin-users", "tile-admin-admin-management", "tile-admin-deploy", "tile-admin-changelog"]) {
      assert.equal(has(id), false, `${id} stays permission-gated`);
    }
    assert.ok(has("tile-admin-ticket-auto-close"), "existing admin-only controls stay available");
  } finally {
    h.cleanup();
  }
});

test("section filter matches existing labels and group names without changing the URL", async () => {
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    const input = sectionFilter();
    assert.equal(input.id, "admin-section-filter");
    assert.ok(window.document.querySelector(`label[for="${input.id}"]`));
    assert.notEqual(window.document.activeElement, input, "does not open a mobile keyboard on entry");
    await filterSections("  kNoWlEdGe   bAsE  ");
    assert.ok(has("tile-admin-knowledge-base"));
    assert.equal(window.document.querySelectorAll('[data-testid^="tile-admin-"]').length, 1);
    assert.equal(has("menu-group-support"), false, "empty groups disappear");
    assert.equal(window.document.getElementById("admin-section-filter-status")?.textContent, "1 matching section");

    await filterSections("INTEGRATIONS");
    for (const key of ["telegram", "discord"]) {
      assert.ok(has(`tile-admin-${key}`), "group matches retain all permitted group members");
    }
    assert.equal(has("tile-admin-whmcs"), false, "retired WHMCS setup is removed from the admin menu");
    assert.equal(has("tile-admin-billing-dashboard"), false, "retired WHMCS billing dashboard is removed from the admin menu");
    assert.equal(has("menu-group-content"), false);
    await filterSections("support email");
    assert.ok(has("tile-admin-email-templates"), "terms can match both the group and section");
    assert.equal(window.document.querySelectorAll('[data-testid^="tile-admin-"]').length, 1);
    await filterSections("   ");
    assert.ok(has("tile-admin-news"), "whitespace behaves as an empty filter");
    assert.deepEqual(h.history, ["/admin?tab=_menu"], "filtering does not navigate");
  } finally {
    h.cleanup();
  }
});

test("filtering shortcuts preserves hidden pins and the full-menu pin limit", async () => {
  window.localStorage.clear();
  const savedPins = ["news", "users", "alerts", "services", "messages", "support-tickets"];
  window.localStorage.setItem(adminSectionPinsKey(ADMIN_USER.id), JSON.stringify(savedPins));
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    await filterSections("Knowledge Base");
    assert.ok(has("tile-admin-knowledge-base"));
    assert.equal(has("shortcut-admin-news"), false, "nonmatching shortcuts are hidden, not removed");
    assert.equal(h.container.querySelector<HTMLButtonElement>('[data-testid="pin-admin-knowledge-base"]')?.disabled, true,
      "hidden pins still count toward the limit");
    assert.deepEqual(JSON.parse(window.localStorage.getItem(adminSectionPinsKey(ADMIN_USER.id))!), savedPins);
    await filterSections("News");
    assert.ok(has("shortcut-admin-news"));
    await click("unpin-shortcut-news");
    await filterSections("Knowledge Base");
    await click("pin-admin-knowledge-base");
    assert.ok(has("shortcut-admin-knowledge-base"), "matching sections can still be pinned");
    await click("button-clear-admin-section-filter");
    for (const key of [...savedPins.slice(1), "knowledge-base"]) {
      assert.ok(has(`shortcut-admin-${key}`), `${key} stays pinned after clearing`);
    }
    assert.equal(has("shortcut-admin-news"), false);
  } finally {
    h.cleanup();
    window.localStorage.clear();
  }
});

test("empty results, clear button and Escape preserve input focus", async () => {
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  try {
    await filterSections("no such section");
    assert.ok(has("admin-section-filter-empty"));
    assert.equal(window.document.querySelectorAll('[data-testid^="menu-group-"]').length, 0);
    assert.equal(window.document.getElementById("admin-section-filter-status")?.textContent, "0 matching sections");
    await click("button-clear-admin-section-filter");
    assert.equal(sectionFilter().value, "");
    assert.equal(window.document.activeElement, sectionFilter());
    assert.ok(has("tile-admin-news"));
    assert.equal(has("admin-section-filter-empty"), false);
    assert.equal(has("button-clear-admin-section-filter"), false);

    await filterSections("news");
    await act(async () => {
      sectionFilter().dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    assert.equal(sectionFilter().value, "");
    assert.equal(window.document.activeElement, sectionFilter());
    assert.ok(has("tile-admin-services"));
  } finally {
    h.cleanup();
  }
});

test("filtering by section or group never reveals unauthorized sections or counts", async () => {
  const h = await mountAdmin("/admin", { ...ADMIN_USER, role: "admin" }, "tab=_menu", {
    permissions: ["services.view"],
  });
  try {
    for (const term of ["Admin Management", "Deploy", "Changelog", "People & Access", "News"]) {
      await filterSections(term);
      assert.ok(has("admin-section-filter-empty"), `${term} stays inaccessible`);
      assert.equal(window.document.querySelectorAll('[data-testid^="tile-admin-"]').length, 0);
      assert.equal(window.document.getElementById("admin-section-filter-status")?.textContent, "0 matching sections");
    }
    await filterSections("Status");
    assert.ok(has("tile-admin-services"));
    assert.equal(has("tile-admin-alerts"), false);
    assert.equal(has("tile-admin-monitoring"), false);
    assert.equal(window.document.getElementById("admin-section-filter-status")?.textContent, "1 matching section");
    await filterSections("Customer Support");
    assert.ok(has("tile-admin-ticket-auto-close"), "existing admin-only access is preserved");
    assert.equal(has("tile-admin-support-tickets"), false);
  } finally {
    h.cleanup();
  }
});

test("filtered section navigation keeps URLs, filter state and menu scroll restoration", async () => {
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu");
  h.container.id = "app-scroll-container";
  try {
    await filterSections("Customer Support");
    h.container.scrollTop = 240;
    await click("tile-admin-ticket-auto-close");
    assert.equal(h.history.at(-1), "/admin?tab=ticket-auto-close");
    assert.ok(has("button-admin-back"));
    assert.equal(has("input-admin-section-filter"), false, "filter belongs only to menu");
    h.container.scrollTop = 0; // model a shorter section clamping the scroller
    await click("button-admin-back");
    assert.equal(h.history.at(-1), "/admin?tab=_menu");
    assert.equal(sectionFilter().value, "Customer Support");
    assert.equal(h.container.scrollTop, 240);
    assert.ok(has("tile-admin-support-tickets"));
    assert.equal(has("tile-admin-news"), false);
    await click("tile-admin-support-tickets");
    assert.equal(h.history.at(-1), "/tickets", "standalone section URL remains unchanged");
  } finally {
    h.cleanup();
  }
});

// --- Auth resolves AFTER the first render --------------------------------
// Regression guard: the portal used to call several hooks, early-return the
// "Access Denied" view, then call MORE hooks below the return. A first render
// with the user still unknown (null) followed by a re-render as admin changed
// the hook count and crashed React with "Rendered more hooks than during the
// previous render", white-screening the page. All hooks now run before the
// gate, so this null → admin upgrade must render cleanly.

test("admin portal survives auth resolving after the first render (no hook-count crash)", async () => {
  let releaseAuth: () => void = () => {};
  authGate = new Promise<void>((resolve) => { releaseAuth = resolve; });

  // seed: false → the first render happens while /api/auth/me is still
  // pending, so useAuth yields user=null and the portal takes the early
  // "Access Denied" return. Every hook must still have run on this render.
  const h = await mountAdmin("/admin", ADMIN_USER, "tab=_menu", { seed: false });
  try {
    assert.ok(has("text-admin-access-denied"), "shows Access Denied while auth is unresolved");
    assert.equal(has("text-admin-title"), false, "no admin surface before auth resolves");

    // Resolve auth to an admin. This re-renders the portal; if any hook still
    // lived below the early return the hook count would change here and React
    // would throw, so the admin surface would never appear.
    releaseAuth();
    authGate = null;
    await flush();

    assert.equal(has("text-admin-access-denied"), false, "Access Denied clears once admin resolves");
    assert.ok(has("text-admin-title"), "admin surface renders after auth resolves");
    assert.ok(has("admin-menu-grouped"), "admin sees the tile menu after auth resolves");
  } finally {
    authGate = null;
    h.cleanup();
  }
});
