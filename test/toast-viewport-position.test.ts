import { after, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import postcss from "postcss";
import tailwindcss from "tailwindcss";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
  pretendToBeVisual: true,
});
const { window } = dom;
Object.assign(globalThis, {
  window,
  document: window.document,
  navigator: window.navigator,
  HTMLElement: window.HTMLElement,
  getComputedStyle: window.getComputedStyle.bind(window),
  IS_REACT_ACT_ENVIRONMENT: true,
});
let coarse = false;
window.matchMedia = ((query: string) => ({
  matches: query === "(pointer: coarse)" ? coarse : window.innerWidth < 768,
  media: query,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent() { return false; },
})) as typeof window.matchMedia;
const React = await import("react");
Object.assign(globalThis, { React });
const { createRoot } = await import("react-dom/client");
const { ToastProvider, ToastViewport } = await import("../client/src/components/ui/toast");
const mobileBottom = "bottom-[calc(3.5rem+var(--sab,env(safe-area-inset-bottom,0px)))]";

after(() => dom.window.close());

test("toast follows bottom navigation at 640/768 and across phone rotation", async () => {
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container);
  const cases = [
    { width: 320, height: 568, screen: [320, 568], coarse: true, mobile: true },
    { width: 639, height: 568, screen: [1920, 1080], coarse: false, mobile: true },
    { width: 640, height: 568, screen: [1920, 1080], coarse: false, mobile: true },
    { width: 667, height: 320, screen: [320, 667], coarse: true, mobile: true },
    { width: 767, height: 568, screen: [1920, 1080], coarse: false, mobile: true },
    { width: 768, height: 900, screen: [1920, 1080], coarse: false, mobile: false },
    { width: 844, height: 390, screen: [390, 844], coarse: true, mobile: true },
    { width: 1024, height: 768, screen: [768, 1024], coarse: true, mobile: false },
    { width: 1440, height: 900, screen: [1920, 1080], coarse: false, mobile: false },
  ];
  try {
    for (const fixture of cases) {
      coarse = fixture.coarse;
      Object.defineProperty(window, "innerWidth", { configurable: true, value: fixture.width });
      Object.defineProperty(window, "innerHeight", { configurable: true, value: fixture.height });
      Object.defineProperty(window.screen, "width", { configurable: true, value: fixture.screen[0] });
      Object.defineProperty(window.screen, "height", { configurable: true, value: fixture.screen[1] });
      await React.act(async () => {
        root.render(React.createElement(ToastProvider, null,
          React.createElement(ToastViewport, { "aria-label": "Notifications" })));
        window.dispatchEvent(new window.Event("resize"));
      });
      const viewport = container.querySelector("ol")!;
      assert.ok(viewport, "real Radix viewport mounted");
      assert.equal(viewport.classList.contains(mobileBottom), fixture.mobile, `${fixture.width}px mobile offset`);
      assert.equal(viewport.classList.contains("bottom-0"), !fixture.mobile, `${fixture.width}px desktop offset`);
      assert.ok(!viewport.className.includes("sm:bottom"), "640px must not reset navigation clearance");
    }
  } finally {
    await React.act(async () => root.unmount());
    container.remove();
  }
});

test("generated toast CSS prefers cached safe area and retains env/zero fallback", async () => {
  const source = readFileSync("client/src/components/ui/toast.tsx", "utf8");
  const result = await postcss([tailwindcss({
    content: [{ raw: source, extension: "tsx" }],
    corePlugins: { preflight: false },
  })]).process("@tailwind utilities;", { from: undefined });
  const bottoms: string[] = [];
  result.root.walkDecls("bottom", (decl) => { bottoms.push(decl.value); });
  assert.ok(bottoms.includes("calc(3.5rem + var(--sab,env(safe-area-inset-bottom,0px)))"),
    "compiled offset must use cached --sab, fall back to env before setup, and zero on non-notched devices");
  assert.ok(bottoms.includes("0px"), "desktop remains at the screen bottom");
});
