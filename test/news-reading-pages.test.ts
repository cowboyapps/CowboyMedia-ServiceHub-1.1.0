import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { setupComponentTestTeardown } from "./helpers/component-test-teardown";

// Mount the real read-only routes. No login bypass, browser server, customer
// content, or external notifications are involved in this component fixture.
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "https://example.test/news", pretendToBeVisual: true,
});
const { window } = dom;
const g = globalThis as unknown as Record<string, unknown>;
const w = window as unknown as Record<string, unknown>;
Object.assign(g, {
  window, document: window.document, navigator: window.navigator,
  location: window.location, history: window.history,
  getComputedStyle: window.getComputedStyle.bind(window),
  addEventListener: window.addEventListener.bind(window),
  removeEventListener: window.removeEventListener.bind(window),
  dispatchEvent: window.dispatchEvent.bind(window),
  IS_REACT_ACT_ENVIRONMENT: true,
});
for (const key of [
  "HTMLElement", "HTMLInputElement", "HTMLButtonElement", "HTMLImageElement",
  "Element", "Node", "Document", "DocumentFragment", "ShadowRoot", "Event",
  "CustomEvent", "MouseEvent", "KeyboardEvent", "FocusEvent", "MutationObserver", "NodeFilter",
]) if (w[key]) g[key] = w[key];
Object.assign(g, {
  requestAnimationFrame: (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0),
  cancelAnimationFrame: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
});
window.HTMLElement.prototype.scrollIntoView = () => {};
window.HTMLElement.prototype.hasPointerCapture = () => false;
window.HTMLElement.prototype.setPointerCapture = () => {};
window.HTMLElement.prototype.releasePointerCapture = () => {};
class SocketStub {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  readyState = 0;
  send() {}
  close() { this.readyState = 3; }
  addEventListener() {}
  removeEventListener() {}
}
g.WebSocket = SocketStub;
w.WebSocket = SocketStub;

const React = await import("react");
g.React = React;
const { act } = React;
const { createRoot } = await import("react-dom/client");
const { QueryClientProvider } = await import("@tanstack/react-query");
const { queryClient } = await import("../client/src/lib/queryClient");
const { AuthProvider } = await import("../client/src/lib/auth");
const { Router, Route, Switch } = await import("wouter");
const NewsPage = (await import("../client/src/pages/news-page")).default;
const NewsDetail = (await import("../client/src/pages/news-detail")).default;
const { NewsArticleCard } = await import("../client/src/components/news-article-card");
setupComponentTestTeardown({ queryClient, window });
queryClient.setDefaultOptions({
  ...queryClient.getDefaultOptions(),
  queries: { ...queryClient.getDefaultOptions().queries, retry: false },
});

const ISO = "2026-11-01T14:30:00.000Z";
const STORY = { id: "story-one", title: "Company news " + "long-title-".repeat(18), content: "Read the whole story.\nhttps://example.test/" + "long-link".repeat(40), imageUrl: null, createdAt: ISO };
const OTHER = { ...STORY, id: "story-two", title: "Previously read story" };
type Reply = { body: unknown; status?: number };
let replies: Record<string, Reply> = {};
let requests: Array<{ path: string; method: string; body: unknown }> = [];
const fetchStub = (async (input: unknown, options?: RequestInit) => {
  const path = String(input).replace(/^https?:\/\/[^/]+/, "");
  const method = options?.method ?? "GET";
  requests.push({ path, method, body: options?.body });
  const reply = replies[`${method} ${path}`] ?? replies[path] ?? { body: [] };
  return new Response(JSON.stringify(reply.body), {
    status: reply.status ?? 200, headers: { "Content-Type": "application/json" },
  });
}) as typeof fetch;
g.fetch = fetchStub;
w.fetch = fetchStub;
async function settle() {
  for (let n = 0; n < 8; n++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
}
async function mounted(path: string, overrides: Record<string, Reply>, run: (container: HTMLElement) => Promise<void>, component?: React.ReactElement) {
  replies = {
    "/api/auth/me": { body: { id: "reader", role: "customer", username: "reader", fullName: "Example Reader" } },
    "/api/news": { body: [STORY, OTHER] },
    "/api/news/story-one": { body: STORY },
    "/api/content-notifications/unread-references/news": { body: ["story-one"] },
    "/api/news/reactions/all": { body: {} },
    "/api/news/story-one/reactions": { body: [] },
    ...overrides,
  };
  requests = [];
  queryClient.clear();
  window.history.replaceState({}, "", path);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(
      React.createElement(QueryClientProvider, { client: queryClient },
        React.createElement(AuthProvider, null,
          React.createElement(Router, null, component ?? React.createElement(Switch, null,
            React.createElement(Route, { path: "/news/:id", component: NewsDetail }),
            React.createElement(Route, { path: "/news", component: NewsPage }),
          )))),
    ));
    await settle();
    await run(container);
  } finally {
    await act(async () => root.unmount());
    container.remove();
    queryClient.clear();
  }
}

test("News keeps real article links, dates and unread markers", async () => {
  await mounted("/news", {}, async container => {
    const first = container.querySelector<HTMLAnchorElement>('[data-testid="card-news-story-one"]')!;
    const second = container.querySelector('[data-testid="card-news-story-two"]')!;
    assert.ok(first);
    assert.equal(first.getAttribute("href"), "/news/story-one");
    assert.ok(first.textContent?.includes(STORY.title), "long titles are not shortened in data");
    assert.match(first.textContent ?? "", /November 1, 2026/);
    const hasNewBadge = (element: Element) => Array.from(element.querySelectorAll("span")).some(span => span.textContent?.trim() === "New");
    assert.equal(hasNewBadge(first), true);
    assert.equal(hasNewBadge(second), false, "read articles never acquire a new badge");
    assert.equal(container.querySelector("a [data-testid^='button-news-react-']"), null, "reaction buttons are separate from navigation");
  });
});

test("News list reactions keep the reader on the list and submit the existing endpoint", async () => {
  await mounted("/news", {}, async container => {
    const reaction = container.querySelector<HTMLButtonElement>('[data-testid^="button-news-react-story-one-"]')!;
    assert.ok(reaction);
    await act(async () => reaction.click());
    await settle();
    assert.equal(window.location.pathname, "/news");
    const sent = requests.find(request => request.path === "/api/news/story-one/reactions" && request.method === "POST");
    assert.ok(sent);
    assert.ok(JSON.parse(String(sent.body)).emoji);
  });
});

test("News list failures retain a retry action instead of an empty success", async () => {
  await mounted("/news", { "/api/news": { body: { message: "Unavailable" }, status: 503 } }, async container => {
    const error = container.querySelector('[data-testid="error-news"]')!;
    assert.ok(error);
    replies["/api/news"] = { body: [STORY] };
    const retry = error.querySelector<HTMLButtonElement>("button")!;
    await act(async () => retry.click());
    await settle();
    assert.ok(container.querySelector('[data-testid="card-news-story-one"]'));
  });
});

test("article detail preserves long plain text and the original publication time", async () => {
  await mounted("/news/story-one", {}, async container => {
    assert.equal(container.querySelector('[data-testid="text-story-title"]')?.textContent, STORY.title);
    assert.equal(container.querySelector('[data-testid="text-story-content"]')?.textContent, STORY.content);
    assert.match(container.textContent ?? "", /November 1, 2026/);
    const back = container.querySelector('[data-testid="button-back-news"]')!;
    assert.equal(back.closest("a")?.getAttribute("href") ?? back.getAttribute("href"), "/news");
  });
});

test("rich article images remain keyboard-openable and unsafe markup stays removed", async () => {
  const content = '<p>Useful story</p><img src="/uploads/example.png" alt="Setup example" width="1200"><script>alert(1)</script>';
  await mounted("/news/story-one", { "/api/news/story-one": { body: { ...STORY, content } } }, async container => {
    const body = container.querySelector('[data-testid="text-story-content"]')!;
    assert.equal(body.querySelector("script"), null);
    const image = body.querySelector("img")!;
    assert.equal(image.getAttribute("tabindex"), "0");
    assert.equal(image.getAttribute("role"), "button");
    await act(async () => image.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    await settle();
    assert.ok(document.querySelector('[data-testid="button-close-lightbox"]'));
    await act(async () => (document.querySelector('[data-testid="button-close-lightbox"]') as HTMLButtonElement).click());
  });
});

test("unavailable articles remain distinguishable from a connection error", async () => {
  await mounted("/news/story-one", { "/api/news/story-one": { body: { message: "Missing" }, status: 404 } }, async container => {
    assert.match(container.textContent ?? "", /Story not found/);
    assert.equal(container.querySelector('[data-testid="error-news-detail"]'), null);
  });
  await mounted("/news/story-one", { "/api/news/story-one": { body: { message: "Unavailable" }, status: 503 } }, async container => {
    assert.ok(container.querySelector('[data-testid="error-news-detail"]'));
    assert.doesNotMatch(container.textContent ?? "", /Story not found/);
  });
});

test("shared news cards retain long titles and the genuine article destination", async () => {
  await mounted("/community", {}, async container => {
    const link = container.querySelector<HTMLAnchorElement>('[data-testid="news-card-msg-example"]')!;
    assert.ok(link);
    assert.equal(link.getAttribute("href"), "/news/story-one");
    assert.ok(link.textContent?.includes(STORY.title));
  }, React.createElement(NewsArticleCard, { id: STORY.id, messageId: "example" }));
});
