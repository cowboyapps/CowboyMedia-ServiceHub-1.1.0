import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { setupComponentTestTeardown } from "./helpers/component-test-teardown";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/alerts",
  pretendToBeVisual: true,
});
const { window } = dom;
const g = globalThis as unknown as Record<string, unknown>;
for (const key of [
  "window", "document", "navigator", "location", "history", "HTMLElement",
  "Element", "Node", "Event", "MouseEvent", "CustomEvent", "MutationObserver",
]) {
  g[key] = key === "window" ? window : (window as unknown as Record<string, unknown>)[key];
}
g.getComputedStyle = window.getComputedStyle.bind(window);
g.addEventListener = window.addEventListener.bind(window);
g.removeEventListener = window.removeEventListener.bind(window);
g.dispatchEvent = window.dispatchEvent.bind(window);
g.requestAnimationFrame = window.requestAnimationFrame.bind(window);
g.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
g.IS_REACT_ACT_ENVIRONMENT = true;
const readRequests: string[] = [];
g.fetch = async (url: string, options?: RequestInit) => {
  if (options?.method === "POST") readRequests.push(String(options.body));
  return new Response(JSON.stringify({ success: true }), {
    status: 200, headers: { "Content-Type": "application/json" },
  });
};

const React = await import("react");
g.React = React;
const { act } = React;
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const AlertsPage = (await import("../client/src/pages/alerts-page")).default;
const { AuthProvider } = await import("../client/src/lib/auth");
const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
setupComponentTestTeardown({ queryClient: client, window });

function alert(id: string, status: string) {
  return {
    id, title: `${status} incident`, description: "<p>Actual incident description</p>",
    status, severity: "critical", serviceIds: ["service-1"],
    createdAt: "2026-11-01T12:00:00Z",
    // Active/resolved classification must use status, not legacy resolvedAt.
    resolvedAt: status === "resolved" ? null : "2026-11-02T12:00:00Z",
  };
}

async function flush() {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
}

async function mount(alerts?: ReturnType<typeof alert>[]) {
  readRequests.length = 0;
  client.setQueryDefaults(["/api/alerts"], { queryFn: () => new Promise(() => {}) });
  if (alerts) client.setQueryData(["/api/alerts"], alerts);
  client.setQueryData(["/api/services"], [{ id: "service-1", name: "Streaming service" }]);
  client.setQueryData(["/api/auth/me"], { id: "reader", role: "customer", subscribedServices: [] });
  client.setQueryData(["/api/content-notifications/unread-references", "alerts"], ["monitoring"]);
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(React.createElement(QueryClientProvider, { client },
      React.createElement(AuthProvider, null, React.createElement(AlertsPage))));
  });
  await flush();
  return {
    container,
    cleanup() { act(() => root.unmount()); container.remove(); client.clear(); },
  };
}

function selectResolved(container: HTMLElement) {
  const tab = container.querySelector<HTMLElement>('[data-testid="tab-resolved-alerts"]')!;
  act(() => {
    tab.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true, button: 0 }));
    tab.click();
  });
}

test("listing retains actual statuses, services, detail links and read marking", async () => {
  const c = await mount([
    alert("investigating", "investigating"), alert("identified", "identified"),
    alert("monitoring", "monitoring"), alert("resolved", "resolved"),
  ]);
  try {
    for (const status of ["investigating", "identified", "monitoring"]) {
      const row = c.container.querySelector<HTMLAnchorElement>(`[data-testid="card-alert-${status}"]`)!;
      assert.ok(row);
      assert.equal(row.getAttribute("href"), `/alerts/${status}`);
      assert.match(row.textContent ?? "", /Critical/);
      assert.match(row.textContent ?? "", /Streaming service/);
      assert.match(row.textContent ?? "", /Actual incident description/);
      assert.ok(row.querySelector('[data-testid="badge-alert-status-pill"]'));
    }
    assert.match(c.container.querySelector('[data-testid="tab-active-alerts"]')!.textContent!, /3/);
    assert.equal(readRequests.length, 0, "listing incidents does not mark unseen timeline updates read");
    assert.match(c.container.querySelector('[data-testid="card-alert-monitoring"]')!.textContent!, /New to you/);
    selectResolved(c.container);
    await flush();
    const resolved = c.container.querySelector('[data-testid="card-alert-resolved-resolved"]')!;
    assert.ok(resolved, "resolved status is archived even without resolvedAt");
    assert.equal(resolved.getAttribute("href"), "/alerts/resolved");
    assert.match(resolved.textContent!, /Resolved/);
    assert.equal(c.container.querySelector('[data-testid="card-alert-monitoring"]'), null);
  } finally { c.cleanup(); }
});

test("empty list shows all clear and a separate empty resolved archive", async () => {
  const c = await mount([]);
  try {
    assert.match(c.container.textContent!, /All Clear/);
    selectResolved(c.container);
    await flush();
    assert.match(c.container.textContent!, /No resolved incidents yet/);
  } finally { c.cleanup(); }
});

test("loading does not claim all clear and failed listing offers retry", async () => {
  const c = await mount();
  try {
    assert.doesNotMatch(c.container.textContent!, /All Clear/);
    selectResolved(c.container);
    await flush();
    assert.doesNotMatch(c.container.textContent!, /No resolved incidents yet/);
    await act(async () => {
      client.getQueryCache().find({ queryKey: ["/api/alerts"], exact: true })!.setState({
        status: "error", fetchStatus: "idle", error: new Error("503: Unavailable"),
      });
    });
    await flush();
    assert.ok(c.container.querySelector('[data-testid="error-alerts"]'));
    assert.ok(c.container.querySelector('[data-testid="error-alerts-retry"]'));
    assert.doesNotMatch(c.container.textContent!, /All Clear/);
  } finally { c.cleanup(); }
});
