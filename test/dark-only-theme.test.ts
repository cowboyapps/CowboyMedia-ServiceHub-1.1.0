import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { ThemeProvider, useTheme } from "../client/src/lib/theme-provider";

const html = readFileSync("client/index.html", "utf8");
const bootScript = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(bootScript, "the pre-render theme script exists");

for (const stored of ["light", "system", "dark", null]) {
  test(`first paint stays dark with saved preference ${stored}`, () => {
    const dom = new JSDOM(html, { url: "https://servicehub.test", runScripts: "outside-only" });
    if (stored) dom.window.localStorage.setItem("theme", stored);
    dom.window.eval(bootScript);
    assert.ok(dom.window.document.documentElement.classList.contains("dark"));
    assert.ok(!dom.window.document.documentElement.classList.contains("light"));
    assert.equal(dom.window.document.documentElement.style.colorScheme, "dark");
    assert.equal(dom.window.localStorage.getItem("theme"), "dark");
    dom.window.close();
  });
}

test("dark first paint does not depend on JavaScript or local storage", () => {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  assert.ok(dom.window.document.documentElement.classList.contains("dark"));
  assert.equal(dom.window.document.documentElement.style.colorScheme, "dark");
  // An opaque origin makes localStorage throw; the boot script must still work.
  assert.doesNotThrow(() => dom.window.eval(bootScript));
  assert.ok(dom.window.document.documentElement.classList.contains("dark"));
  dom.window.close();
});

test("the provider exposes only dark mode even when storage is blocked", async () => {
  const dom = new JSDOM("<html class='light'><body><div id='root'></div></body></html>");
  const globals = globalThis as unknown as Record<string, unknown>;
  const previous = new Map<string, unknown>();
  const additions = {
    window: dom.window,
    document: dom.window.document,
    React,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  for (const [key, value] of Object.entries(additions)) {
    previous.set(key, globals[key]);
    globals[key] = value;
  }
  let current: ReturnType<typeof useTheme> | undefined;
  function Consumer() {
    current = useTheme();
    return React.createElement("span", null, current.resolvedTheme);
  }
  const root = createRoot(dom.window.document.getElementById("root")!);
  try {
    await act(async () => root.render(
      React.createElement(ThemeProvider, null, React.createElement(Consumer)),
    ));
    assert.deepEqual(current, { theme: "dark", resolvedTheme: "dark" });
    assert.ok(dom.window.document.documentElement.classList.contains("dark"));
    assert.ok(!dom.window.document.documentElement.classList.contains("light"));
    assert.equal(dom.window.document.documentElement.style.colorScheme, "dark");
  } finally {
    await act(async () => root.unmount());
    for (const [key, value] of previous) {
      if (value === undefined) delete globals[key];
      else globals[key] = value;
    }
    dom.window.close();
  }
});

test("settings no longer offer theme selectors and PWA chrome is dark", () => {
  const settings = readFileSync("client/src/pages/settings-page.tsx", "utf8");
  assert.doesNotMatch(settings, /button-theme-(system|light|dark)|setTheme/);
  const manifest = JSON.parse(readFileSync("client/public/manifest.json", "utf8"));
  assert.equal(manifest.background_color, "#141414");
  assert.equal(manifest.theme_color, "#141414");
  assert.match(html, /name="theme-color" content="#141414"/);
});
