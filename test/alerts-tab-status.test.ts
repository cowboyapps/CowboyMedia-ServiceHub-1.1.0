import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { setupComponentTestTeardown } from "./helpers/component-test-teardown";

// React render coverage for the streamlined alert-status flow in the AlertsTab
// (client/src/pages/admin-portal.tsx): active alerts surface a prominent,
// colour-coded current status plus inline one-tap status controls and a Resolve
// action; clicking a status pill opens the streamlined post-update dialog
// pre-set to that status with the impact + notification options collapsed;
// resolved alerts hide the inline controls; and an expanded alert shows a
// readable update timeline.

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  pretendToBeVisual: true,
  url: "http://localhost/admin?tab=alerts",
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
g.dispatchEvent = window.dispatchEvent.bind(window);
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

// Radix Select needs pointer-capture + rect APIs jsdom doesn't implement.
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

g.IS_REACT_ACT_ENVIRONMENT = true;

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
// Capture the streamlined post-update write so we can assert its payload
// defaults (these drive customer notification fan-out + status recompute).
interface CapturedPost { url: string; body: FormData }
let capturedUpdatePost: CapturedPost | null = null;
// The one-tap Resolve dialog PATCHes a separate endpoint; capture it too so we
// can assert it notifies customers (does NOT go silent) by default.
let capturedResolvePost: CapturedPost | null = null;
let generalPosts: Record<string, unknown>[] = [];
// Read through a function so control-flow analysis keeps the declared union type
// after the test resets the module-level variable to null (the fetch closure
// reassigns it out of band).
const getCapturedUpdatePost = (): CapturedPost | null => capturedUpdatePost;
const getCapturedResolvePost = (): CapturedPost | null => capturedResolvePost;
// GET refetches must resolve to an array — the tab maps over updates/alerts.
g.fetch = (async (input: unknown, init?: { method?: string; body?: unknown }) => {
  const url = typeof input === "string" ? input : String(input);
  if (url === "/api/admin/service-updates" && init?.method === "POST") {
    generalPosts.push(JSON.parse(init.body as string));
    return jsonResponse({ id: "fixture-general", publishing: { saved: true, notifications: "suppressed", warnings: [] } });
  }
  const body = init?.body as FormData | undefined;
  const isFormData = !!body && typeof body.append === "function" && typeof body.get === "function";
  if (isFormData && /\/api\/admin\/alerts\/.+\/updates$/.test(url)) {
    capturedUpdatePost = { url, body: body! };
  }
  if (isFormData && /\/api\/admin\/alerts\/.+\/resolve$/.test(url)) {
    capturedResolvePost = { url, body: body! };
  }
  return jsonResponse(isFormData ? { id: "saved-fixture", publishing: { saved: true, notifications: "requested", warnings: [] } } : []);
}) as unknown as typeof fetch;
w.fetch = g.fetch;

const React = await import("react");
g.React = React;
w.React = React;
const { act } = React;
const { createRoot } = await import("react-dom/client");
type Root = import("react-dom/client").Root;
const { QueryClientProvider } = await import("@tanstack/react-query");
const { queryClient } = await import("../client/src/lib/queryClient");
const { AlertsTab, ServiceUpdatesTab } = await import("../client/src/pages/admin-portal");

// One of the tests fires a real useMutation (POST) and unmounts; React Query's
// mutation gc timer would otherwise pin the event loop until the watchdog kills
// the file. The shared teardown always collapses mutation gcTime to 0 to fix
// that. Query gcTime is left alone (collapseQueryGcTime:false): the timeline
// test seeds the per-alert updates cache and reads it back before the expanded
// query mounts an observer, so gcTime:0 would GC that seed prematurely.
setupComponentTestTeardown({ queryClient, window, collapseQueryGcTime: false });

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function flushFrames(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await sleep(0);
    });
  }
}

function byTestId(root: ParentNode, id: string): HTMLElement | null {
  return root.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
}

// Drive the TipTap message editor: writing the DOM + firing an input event makes
// ProseMirror's observer flush, so the form's message field (required) is filled.
function typeIntoEditor(testId: string, html: string): void {
  const ce = window.document.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;
  if (!ce) throw new Error(`editor "${testId}" not found`);
  ce.innerHTML = html;
  ce.dispatchEvent(new window.InputEvent("input", { bubbles: true }));
}

const SERVICES = [{ id: "svc-1", name: "API", status: "operational", description: "", icon: null, sortOrder: 0 }];

function activeAlert(overrides: Record<string, unknown> = {}) {
  return {
    id: "alert-1",
    title: "Database latency",
    description: "<p>Investigating elevated latency.</p>",
    severity: "critical",
    status: "investigating",
    impact: "degraded",
    imageUrl: null,
    serviceIds: ["svc-1"],
    createdAt: new Date().toISOString(),
    resolvedAt: null,
    ...overrides,
  };
}

interface MountResult {
  container: HTMLElement;
  root: Root;
  cleanup: () => void;
}

async function mountAlertsTab(
  alerts: Record<string, unknown>[],
  opts: { canManage?: boolean; updates?: Record<string, unknown[]>; general?: boolean } = {},
): Promise<MountResult> {
  window.history.replaceState(null, "", opts.general ? "/admin?tab=service-updates&compose=new" : "/admin?tab=alerts");
  const container = window.document.createElement("div");
  window.document.body.appendChild(container);

  queryClient.setQueryData(["/api/alerts"], alerts);
  queryClient.setQueryData(["/api/services"], SERVICES);
  queryClient.setQueryData(["/api/service-updates"], []);
  queryClient.setQueryData(["/api/admin/alert-drafts?status=pending"], []);
  for (const a of alerts) {
    queryClient.setQueryData(["/api/alerts", a.id, "updates"], opts.updates?.[a.id as string] ?? []);
  }

  const Wrapper: React.FC = () =>
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(opts.general ? ServiceUpdatesTab : AlertsTab, { canManage: opts.canManage ?? true }),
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
    },
  };
}

test("general-update deep link opens and silently publishes exactly once", async () => {
  generalPosts = [];
  const c = await mountAlertsTab([], { general: true });
  try {
    for (let i = 0; i < 30 && !window.document.querySelector('[data-testid="input-service-update-description-content"]'); i++) await flushFrames();
    const dialog = window.document.querySelector<HTMLElement>('[data-testid="dialog-create-service-update"]')!;
    assert.ok(dialog, "direct link opens the correct editor");
    const select = dialog.querySelector<HTMLSelectElement>('[data-testid="select-service-update-service"]')!;
    assert.equal(select.tagName, "SELECT", "native service choice avoids the Radix native-option deletion crash");
    const title = dialog.querySelector<HTMLInputElement>('[data-testid="input-service-update-title"]')!;
    await act(async () => {
      select.value = "svc-1";
      select.dispatchEvent(new window.Event("change", { bubbles: true }));
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(title, "Fixture maintenance information");
      title.dispatchEvent(new window.Event("input", { bubbles: true }));
      const editor = dialog.querySelector<HTMLElement>('[data-testid="input-service-update-description-content"]')!;
      editor.innerHTML = "<p>Fixture information only, no service action requested.</p>";
      editor.dispatchEvent(new window.InputEvent("input", { bubbles: true }));
      dialog.querySelector<HTMLButtonElement>("#general-update-silent")!.click();
    });
    await flushFrames();
    assert.match(dialog.textContent!, /Silent:.*No push, email, in-app, Discord or Telegram notifications are requested/);
    await act(async () => {
      const submit = dialog.querySelector<HTMLButtonElement>('[data-testid="button-submit-service-update"]')!;
      submit.click();
      submit.click();
    });
    await flushFrames();
    assert.equal(generalPosts.length, 1, "double activation cannot produce a duplicate");
    assert.equal(generalPosts[0].serviceId, "svc-1");
    assert.equal(generalPosts[0].silent, true);
    assert.equal(generalPosts[0].title, "Fixture maintenance information");
    assert.match(window.document.body.textContent!, /Content saved/);
    assert.equal(window.location.search.includes("compose"), false);
  } finally { c.cleanup(); }
});

test("active alert shows colour-coded current status + inline status controls", async () => {
  const c = await mountAlertsTab([activeAlert()]);
  try {
    const badge = byTestId(c.container, "badge-alert-status-alert-1");
    assert.ok(badge, "status badge renders");
    assert.match(badge!.textContent ?? "", /Investigating/);

    const controls = byTestId(c.container, "inline-status-controls-alert-1");
    assert.ok(controls, "inline status controls render without expanding the card");
    assert.ok(byTestId(controls!, "button-set-status-identified-alert-1"), "quick 'Identified' status control");
    assert.ok(byTestId(controls!, "button-set-status-monitoring-alert-1"), "quick 'Monitoring' status control");
    assert.ok(byTestId(controls!, "button-resolve-inline-alert-1"), "one-tap Resolve control");
  } finally {
    c.cleanup();
  }
});

test("resolved alert hides inline status controls but keeps a Resolved badge", async () => {
  const c = await mountAlertsTab([activeAlert({ status: "resolved", resolvedAt: new Date().toISOString() })]);
  try {
    const badge = byTestId(c.container, "badge-alert-status-alert-1");
    assert.ok(badge, "status badge renders");
    assert.match(badge!.textContent ?? "", /Resolved/);
    assert.equal(byTestId(c.container, "inline-status-controls-alert-1"), null, "no inline status controls once resolved");
  } finally {
    c.cleanup();
  }
});

test("clicking a status pill opens the streamlined update dialog preset to that status with options collapsed", async () => {
  const c = await mountAlertsTab([activeAlert()]);
  try {
    const pill = byTestId(c.container, "button-set-status-identified-alert-1");
    assert.ok(pill);
    await act(async () => {
      pill!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    // Streamlined dialog only needs status + message; advanced options hidden.
    for (let i = 0; i < 100 && !window.document.querySelector('[data-testid="input-update-message-content"]'); i++) {
      await act(async () => { await sleep(20); });
    }
    assert.ok(window.document.querySelector('[data-testid="input-update-message-content"]'), "post-update dialog opened");
    assert.equal(window.document.querySelector('[data-testid="section-update-advanced"]'), null, "impact + notify options collapsed by default");
    const statusTrigger = window.document.querySelector('[data-testid="select-update-status"]') as HTMLElement | null;
    assert.ok(statusTrigger, "status control rendered");
    assert.match(statusTrigger!.textContent ?? "", /Identified/, "status preset from the clicked pill");
  } finally {
    c.cleanup();
  }
});

test("toggling 'Impact & notification options' reveals the secondary controls", async () => {
  const c = await mountAlertsTab([activeAlert()]);
  try {
    await act(async () => {
      byTestId(c.container, "button-set-status-monitoring-alert-1")!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();
    assert.equal(window.document.querySelector('[data-testid="section-update-advanced"]'), null, "advanced hidden initially");

    const toggle = window.document.querySelector('[data-testid="button-toggle-update-advanced"]') as HTMLElement | null;
    assert.ok(toggle, "advanced toggle rendered");
    await act(async () => {
      toggle!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    const advanced = window.document.querySelector('[data-testid="section-update-advanced"]');
    assert.ok(advanced, "advanced section revealed");
    assert.ok(window.document.querySelector('[data-testid="select-update-service-impact"]'), "service-impact control present in advanced");
    // The silent switch lives in the MAIN dialog body (always visible), NOT
    // inside the advanced section — one toggle to change status silently.
    assert.ok(window.document.querySelector('[data-testid="switch-update-silent"]'), "silent switch rendered");
    assert.ok(advanced!.querySelector('[data-testid="switch-update-silent"]'), "silent switch is available inside advanced options");
  } finally {
    c.cleanup();
  }
});

test("expanded alert shows a readable update timeline (status + message per entry)", async () => {
  const updates = {
    "alert-1": [
      { id: "u-1", alertId: "alert-1", status: "investigating", message: "<p>Looking into it.</p>", imageUrl: null, createdAt: new Date().toISOString() },
      { id: "u-2", alertId: "alert-1", status: "monitoring", message: "<p>Fix applied, monitoring.</p>", imageUrl: null, createdAt: new Date().toISOString() },
    ],
  };
  const c = await mountAlertsTab([activeAlert()], { updates });
  try {
    await act(async () => {
      byTestId(c.container, "button-expand-alert-alert-1")!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    const entry1 = byTestId(c.container, "alert-update-entry-u-1");
    const entry2 = byTestId(c.container, "alert-update-entry-u-2");
    assert.ok(entry1 && entry2, "both timeline entries render");
    assert.match(byTestId(c.container, "badge-alert-update-status-u-2")!.textContent ?? "", /Monitoring/);
    assert.match(byTestId(c.container, "text-alert-update-message-u-2")!.textContent ?? "", /Fix applied, monitoring/);
  } finally {
    c.cleanup();
  }
});

test("submitting the streamlined update (advanced collapsed) POSTs the notify-on defaults", async () => {
  const c = await mountAlertsTab([activeAlert()]);
  capturedUpdatePost = null;
  try {
    // One-tap: click the "Identified" status pill to open the streamlined dialog.
    await act(async () => {
      byTestId(c.container, "button-set-status-identified-alert-1")!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    // We deliberately never open the "Impact & notification options" section —
    // this asserts the defaults that apply when an admin just taps + posts.
    assert.equal(window.document.querySelector('[data-testid="section-update-advanced"]'), null, "advanced options stay collapsed");

    // Fill the required message, then submit exactly as-is.
    await act(async () => {
      typeIntoEditor("input-update-message-content", "<p>Fix deployed, monitoring recovery.</p>");
    });
    await flushFrames();

    await act(async () => {
      (window.document.querySelector('[data-testid="button-submit-update"]') as HTMLElement).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    const captured = getCapturedUpdatePost();
    assert.ok(captured, "streamlined submit POSTed to the updates endpoint");
    assert.match(captured!.url, /\/api\/admin\/alerts\/alert-1\/updates$/, "hits the per-alert updates route");
    const body = captured!.body;
    // These four defaults are what actually notify customers + recompute service
    // status during an incident; a silent UI regression here must fail the build.
    assert.equal(body.get("status"), "identified", "status = clicked pill's status");
    assert.equal(body.get("sendPush"), "true", "push notifications on by default");
    assert.equal(body.get("sendEmail"), "true", "subscriber emails on by default");
    assert.equal(body.get("serviceImpact"), "no_change", "service impact left unchanged by default");
    assert.equal(body.get("severity"), "no_change", "severity untouched unless the admin picks one");
    assert.equal(body.get("silent"), "false", "not silent — customers are notified");
  } finally {
    c.cleanup();
  }
});

test("silent status-only change: blank message + silent switch POSTs silent=true with a default status note", async () => {
  const c = await mountAlertsTab([activeAlert()]);
  capturedUpdatePost = null;
  try {
    // One-tap: open the streamlined dialog via the "Monitoring" pill.
    await act(async () => {
      byTestId(c.container, "button-set-status-monitoring-alert-1")!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    // Notification controls remain available under advanced options.
    await act(async () => { window.document.querySelector<HTMLElement>('[data-testid="button-toggle-update-advanced"]')!.click(); });
    await flushFrames();
    const silentSwitch = window.document.querySelector('[data-testid="switch-update-silent"]') as HTMLElement | null;
    assert.ok(silentSwitch, "silent switch is available inside advanced options");
    await act(async () => {
      silentSwitch!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    for (const id of ["switch-update-push", "switch-update-email"]) {
      const channel = window.document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!;
      assert.equal(channel.getAttribute("aria-checked"), "false", "silent posting shows channels effectively off");
      assert.equal(channel.disabled, true, "silent posting prevents contradictory channel choices");
    }

    // Submit with NO message — allowed only because the update is silent.
    await act(async () => {
      (window.document.querySelector('[data-testid="button-submit-update"]') as HTMLElement).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    const captured = getCapturedUpdatePost();
    assert.ok(captured, "silent status change POSTed to the updates endpoint");
    const body = captured!.body;
    assert.equal(body.get("status"), "monitoring", "status = clicked pill's status");
    assert.equal(body.get("silent"), "true", "silent — no customer notifications");
    assert.match(body.get("message") as string, /Status changed to Monitoring/, "default status note substituted for the blank message");
  } finally {
    c.cleanup();
  }
});

test("silent severity change: pick a severity + silent switch POSTs severity with a default note", async () => {
  const c = await mountAlertsTab([activeAlert()]);
  capturedUpdatePost = null;
  try {
    // Open the streamlined dialog via the current-status pill (status unchanged).
    await act(async () => {
      byTestId(c.container, "button-set-status-investigating-alert-1")!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    // The severity select lives in the MAIN dialog body (not the collapsed
    // advanced section) so a severity correction is one or two taps.
    await act(async () => { window.document.querySelector<HTMLElement>('[data-testid="button-toggle-update-advanced"]')!.click(); });
    await flushFrames();
    const severityTrigger = window.document.querySelector('[data-testid="select-update-severity"]') as HTMLElement | null;
    assert.ok(severityTrigger, "severity control available inside advanced options");
    assert.match(severityTrigger!.textContent ?? "", /Keep current severity/, "defaults to keeping the current severity");

    // Drive the Radix Select: mouse-pointerType pointerdown opens it, then a
    // plain click on the portaled item selects it.
    await act(async () => {
      severityTrigger!.dispatchEvent(new window.PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse", button: 0 }));
    });
    await flushFrames();
    const items = Array.from(window.document.querySelectorAll('[role="option"]'));
    const criticalItem = items.find((el) => /Critical/.test(el.textContent ?? "")) as HTMLElement | undefined;
    assert.ok(criticalItem, "Critical option rendered in the open select");
    await act(async () => {
      criticalItem!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    // Silent + blank message: allowed, default note substituted.
    const silentSwitch = window.document.querySelector('[data-testid="switch-update-silent"]') as HTMLElement | null;
    assert.ok(silentSwitch, "silent switch visible in the main dialog body");
    await act(async () => {
      silentSwitch!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    await act(async () => {
      (window.document.querySelector('[data-testid="button-submit-update"]') as HTMLElement).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    const captured = getCapturedUpdatePost();
    assert.ok(captured, "silent severity change POSTed to the updates endpoint");
    const body = captured!.body;
    assert.equal(body.get("severity"), "critical", "new severity travels with the update");
    assert.equal(body.get("silent"), "true", "silent — no customer notifications");
    assert.match(body.get("message") as string, /Severity changed to Critical/, "default note records the severity change");
  } finally {
    c.cleanup();
  }
});

test("a NON-silent update still requires a message (blank submit never posts)", async () => {
  const c = await mountAlertsTab([activeAlert()]);
  capturedUpdatePost = null;
  try {
    await act(async () => {
      byTestId(c.container, "button-set-status-identified-alert-1")!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    // Submit with no message and silent OFF — validation must block the POST.
    await act(async () => {
      (window.document.querySelector('[data-testid="button-submit-update"]') as HTMLElement).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    assert.equal(getCapturedUpdatePost(), null, "no POST — message is still required for notifying updates");
    assert.match(
      window.document.body.textContent ?? "",
      /Message is required/,
      "validation error explains the message requirement",
    );
  } finally {
    c.cleanup();
  }
});

test("submitting the one-tap Resolve dialog notifies customers by default (not silent)", async () => {
  const c = await mountAlertsTab([activeAlert()]);
  capturedResolvePost = null;
  try {
    // One-tap Resolve: open the resolve dialog from the inline control.
    await act(async () => {
      byTestId(c.container, "button-resolve-inline-alert-1")!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    // The "Resolve silently" switch defaults to off — submit the dialog as-is,
    // exactly as an admin does when they just want to mark the incident over.
    const silentSwitch = window.document.querySelector('[data-testid="switch-resolve-silent"]') as HTMLElement | null;
    assert.ok(silentSwitch, "resolve dialog opened with the silent switch");
    assert.notEqual(silentSwitch!.getAttribute("aria-checked"), "true", "silent is off by default");

    await act(async () => {
      (window.document.querySelector('[data-testid="button-confirm-resolve"]') as HTMLElement).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    });
    await flushFrames();

    const captured = getCapturedResolvePost();
    assert.ok(captured, "resolve submit PATCHed to the resolve endpoint");
    assert.match(captured!.url, /\/api\/admin\/alerts\/alert-1\/resolve$/, "hits the per-alert resolve route");
    // The resolve dialog only appends silent=true when the admin opts in, so by
    // default customers get the incident-over notification (push/email/Discord/
    // Telegram fan-out + status recompute to operational). A regression that
    // flips the default to silent would set silent=true here and fail the build.
    assert.notEqual(captured!.body.get("silent"), "true", "not silent — customers are told the incident is over");
  } finally {
    c.cleanup();
  }
});

test("view-only admin (canManage=false) sees status but no inline controls", async () => {
  const c = await mountAlertsTab([activeAlert()], { canManage: false });
  try {
    assert.ok(byTestId(c.container, "badge-alert-status-alert-1"), "status still visible");
    assert.equal(byTestId(c.container, "inline-status-controls-alert-1"), null, "acting controls require manage permission");
  } finally {
    c.cleanup();
  }
});
