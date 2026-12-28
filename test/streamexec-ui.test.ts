import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true, url: "http://localhost/my-services" });
const g = globalThis as any;
const w = dom.window as any;
g.window = w;
for (const key of ["document", "navigator", "location", "history", "HTMLElement", "Element", "Node", "Event", "MouseEvent", "MutationObserver", "sessionStorage", "localStorage"]) {
  Object.defineProperty(g, key, { value: w[key], configurable: true, writable: true });
}
g.addEventListener = w.addEventListener.bind(w);
g.removeEventListener = w.removeEventListener.bind(w);
g.IS_REACT_ACT_ENVIRONMENT = true;

const replies: Record<string, unknown> = {
  "/api/streamexec/services": {
    state: "ok", currency: "USD", signIn: true,
    services: [{ id: "s1", name: "Gold plan", status: "active", trial: true, billing_cycle: "trial", price: 12.5, next_due_date: "2027-01-31", username: "cowboy", password: "hunter2", dns: null }],
  },
  "/api/streamexec/invoices": {
    state: "ok", currency: "USD", signIn: true,
    invoices: [
      { id: "old", number: "INV-1", status: "paid", total: 5, date: "2026-01-01", due_date: "2026-01-08" },
      { id: "new", number: "INV-2", status: "overdue", total: 7, date: "2026-12-01", due_date: "2026-12-08" },
    ],
  },
};
g.fetch = async (url: string) => new Response(JSON.stringify(replies[url]), { status: 200 });

test("service rows and invoices render what StreamExec sends", async () => {
  const React = await import("react");
  g.React = React;
  const { createRoot } = await import("react-dom/client");
  const { QueryClientProvider } = await import("@tanstack/react-query");
  const { queryClient } = await import("../client/src/lib/queryClient");
  const { setupComponentTestTeardown } = await import("./helpers/component-test-teardown");
  setupComponentTestTeardown({ queryClient, window: w });
  const { MyStreamexecServices, MyInvoices } = await import("../client/src/components/streamexec");

  const root = createRoot(document.body.appendChild(document.createElement("div")));
  await React.act(async () => {
    root.render(React.createElement(QueryClientProvider, { client: queryClient },
      React.createElement(MyStreamexecServices), React.createElement(MyInvoices)));
  });
  await React.act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  const text = () => document.body.textContent ?? "";
  assert.match(text(), /Gold plan/);
  assert.match(text(), /Trial/);
  assert.match(text(), /\$12\.50/);
  assert.match(text(), /Order a new service/);
  assert.ok(text().indexOf("INV-2") < text().indexOf("INV-1"), "newest first");
  assert.equal(document.querySelectorAll('[data-testid^="button-view-pay-"]').length, 2);

  await React.act(async () => {
    (document.querySelector('[data-testid="card-active-service-s1"] button') as HTMLButtonElement).click();
  });
  assert.match(text(), /cowboy/);
  assert.doesNotMatch(text(), /hunter2/, "password is hidden until revealed");
  assert.match(text(), /Renew/);
  await React.act(async () => root.unmount());
});
