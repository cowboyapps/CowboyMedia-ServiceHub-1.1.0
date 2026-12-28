import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { JSDOM } from "jsdom";

register("./helpers/asset-stub-loader.mjs", import.meta.url);

const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true, url: "http://localhost/" });
const g = globalThis as any;
const w = dom.window as any;
g.window = w;
for (const key of ["document", "navigator", "location", "history", "HTMLElement", "HTMLInputElement", "Element", "Node", "NodeFilter", "Event", "CustomEvent", "MouseEvent", "FocusEvent", "MutationObserver", "sessionStorage", "localStorage"]) {
  Object.defineProperty(g, key, { value: w[key], configurable: true, writable: true });
}
g.addEventListener = w.addEventListener.bind(w);
g.removeEventListener = w.removeEventListener.bind(w);
g.dispatchEvent = w.dispatchEvent.bind(w);
g.getComputedStyle = w.getComputedStyle.bind(w);
g.requestAnimationFrame = (cb: () => void) => setTimeout(cb, 0);
g.cancelAnimationFrame = clearTimeout;
g.IS_REACT_ACT_ENVIRONMENT = true;

const posts: string[] = [];
g.fetch = async (url: string, options?: { method?: string }) => {
  if (options?.method === "POST") posts.push(url);
  const body = url === "/api/auth/me"
    ? { id: "u1", role: "customer", onboardingTourCompletedAt: "2026-01-01" }
    : { announce: posts.length === 0 };
  return new Response(JSON.stringify(body), { status: 200 });
};

test("an unconnected customer sees the popup once, with the invite requirement", async () => {
  const React = await import("react");
  g.React = React;
  const { createRoot } = await import("react-dom/client");
  const { QueryClientProvider } = await import("@tanstack/react-query");
  const { queryClient } = await import("../client/src/lib/queryClient");
  const { setupComponentTestTeardown } = await import("./helpers/component-test-teardown");
  setupComponentTestTeardown({ queryClient, window: w, collapseQueryGcTime: false });
  const { AuthProvider } = await import("../client/src/lib/auth");
  const { StreamexecAnnouncement } = await import("../client/src/components/streamexec-announcement");

  const root = createRoot(document.body.appendChild(document.createElement("div")));
  const wait = () => React.act(async () => { await new Promise((r) => setTimeout(r, 60)); });
  await React.act(async () => {
    root.render(React.createElement(QueryClientProvider, { client: queryClient },
      React.createElement(AuthProvider, null, React.createElement(StreamexecAnnouncement))));
  });
  await wait();
  await wait();
  assert.match(document.body.textContent ?? "", /created your billing account using the email invite/);

  await React.act(async () => {
    (document.querySelector('[data-testid="button-announcement-dismiss"]') as HTMLButtonElement).click();
  });
  await wait();
  assert.equal(document.querySelector('[data-testid="dialog-streamexec-announcement"]'), null);
  assert.deepEqual(posts, ["/api/streamexec/announcement/dismiss"]);
  await React.act(async () => root.unmount());
  queryClient.clear();
});
