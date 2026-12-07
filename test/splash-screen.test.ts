import { test, after } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

register("./helpers/asset-stub-loader.mjs", import.meta.url);
const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true });
let pauses = 0, releases = 0;
dom.window.HTMLMediaElement.prototype.pause = function () { pauses++; };
dom.window.HTMLMediaElement.prototype.load = function () { releases++; };
Object.assign(globalThis, {
  window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
  HTMLElement: dom.window.HTMLElement, Node: dom.window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
});
const React = await import("react");
Object.assign(globalThis, { React });
const { createRoot } = await import("react-dom/client");
const { SplashScreen } = await import("../client/src/components/splash-screen");
after(() => dom.window.close());

test("splash keeps the full two seconds, 200ms fade, muted inline video and logo fallback", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const container = document.createElement("div");
  const root = createRoot(container);
  let completions = 0;
  try {
    await React.act(async () => root.render(React.createElement(SplashScreen, { onComplete: () => completions++ })));
    const video = container.querySelector("video")!;
    const splash = container.querySelector('[data-testid="splash-screen"]')!;
    const fallback = container.querySelector('[data-testid="splash-logo-fallback"]')!;
    assert.ok(video.autoplay);
    assert.ok(video.muted);
    assert.ok(video.playsInline);
    assert.equal(video.preload, "auto");
    assert.ok(fallback.classList.contains("opacity-100"));
    assert.ok(fallback.querySelector("img"));
    assert.match(fallback.textContent!, /Version /);
    await React.act(async () => t.mock.timers.tick(1999));
    assert.equal(completions, 0);
    assert.ok(splash.classList.contains("opacity-100"));
    await React.act(async () => video.dispatchEvent(new dom.window.Event("canplay")));
    assert.ok(fallback.classList.contains("opacity-0"));
    await React.act(async () => video.dispatchEvent(new dom.window.Event("error")));
    assert.ok(fallback.classList.contains("opacity-100"));
    await React.act(async () => t.mock.timers.tick(1));
    assert.ok(splash.classList.contains("opacity-0"));
    assert.equal((splash as HTMLElement).style.transitionDuration, "200ms");
    assert.equal(completions, 0, "playback readiness never extends the timer");
    await React.act(async () => t.mock.timers.tick(199));
    assert.equal(completions, 0);
    await React.act(async () => t.mock.timers.tick(1));
    assert.equal(completions, 1);
    await React.act(async () => t.mock.timers.tick(1000));
    assert.equal(completions, 1, "safety timer must not complete twice");
  } finally {
    await React.act(async () => root.unmount());
    t.mock.timers.reset();
  }
});

test("splash safety completes once even when React cannot commit the fade before 2700ms", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const root = createRoot(document.createElement("div"));
  let completions = 0;
  try {
    await React.act(async () => root.render(React.createElement(SplashScreen, { onComplete: () => completions++ })));
    await React.act(async () => t.mock.timers.tick(2700));
    assert.equal(completions, 1);
    await React.act(async () => t.mock.timers.tick(500));
    assert.equal(completions, 1);
  } finally {
    await React.act(async () => root.unmount());
    t.mock.timers.reset();
  }
});

test("unmount cancels splash completion timers", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const root = createRoot(document.createElement("div"));
  let completions = 0;
  const pausedBefore = pauses, releasedBefore = releases;
  try {
    await React.act(async () => root.render(React.createElement(SplashScreen, { onComplete: () => completions++ })));
    await React.act(async () => root.unmount());
    await React.act(async () => t.mock.timers.tick(5000));
    assert.equal(completions, 0);
    assert.equal(pauses, pausedBefore + 1);
    assert.equal(releases, releasedBefore + 1, "unmount releases the preload instead of finishing a hidden download");
  } finally { t.mock.timers.reset(); }
});

test("permanent dark branding renders only the visible logo", async () => {
  const { BrandLogo } = await import("../client/src/components/brand-logo");
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await React.act(async () => root.render(React.createElement(BrandLogo, { className: "h-24", "data-testid": "brand" })));
    assert.equal(container.querySelectorAll("img").length, 1, "no hidden light-theme image download");
    assert.equal(container.querySelector("img")!.alt, "CowboyMedia");
    assert.equal(container.querySelector("img")!.className, "block h-24");
    assert.ok(container.querySelector('[data-testid="brand"]'));
  } finally { await React.act(async () => root.unmount()); }
});

test("startup preserves phone/session gating and eager auth, service status and recovery", () => {
  const app = readFileSync("client/src/App.tsx", "utf8");
  assert.match(app, /sessionStorage\.getItem\("splashShown"\)/);
  assert.match(app, /matchMedia\("\(max-width: 767px\)"\)\.matches\s*&&\s*window\.matchMedia\("\(orientation: portrait\)"\)\.matches/);
  assert.match(app, /sessionStorage\.setItem\("splashShown", "1"\)/);
  assert.match(app, /import \{ SplashScreen \} from/);
  for (const page of ["auth-page", "dashboard", "services-page", "alerts-page"]) {
    assert.match(app, new RegExp(`import \\w+ from "@/pages/${page}"`));
  }
  for (const page of ["forgot-password-page", "reset-password-page", "public-status-page", "public-incident-page"]) {
    assert.ok(app.includes(`lazyPage(() => import("@/pages/${page}"))`));
  }
  const main = readFileSync("client/src/main.tsx", "utf8");
  assert.match(main, /registerServiceWorker\(\)/);
  assert.match(main, /createStaleDeployReloadHandler/);
  assert.match(main, /sessionStorage\.removeItem\("splashShown"\)/);
});

test("optimized splash keeps every video frame and puts playback metadata first", () => {
  const original = readFileSync("attached_assets/ServiceHub_Loading_Screen_1778502829390.mp4");
  const optimized = readFileSync("attached_assets/ServiceHub_Loading_Screen_optimized.mp4");
  function boxes(buffer: Buffer) {
    const result: { type: string; offset: number }[] = [];
    for (let offset = 0; offset < buffer.length;) {
      const size = buffer.readUInt32BE(offset);
      assert.ok(size >= 8 && offset + size <= buffer.length, "valid top-level MP4 atom");
      result.push({ type: buffer.toString("ascii", offset + 4, offset + 8), offset });
      offset += size;
    }
    return result;
  }
  const atoms = boxes(optimized);
  assert.ok(atoms.findIndex(a => a.type === "moov") >= 0);
  assert.ok(atoms.findIndex(a => a.type === "moov") < atoms.findIndex(a => a.type === "mdat"));
  function sampleCount(buffer: Buffer) {
    const atom = buffer.indexOf(Buffer.from("stsz"));
    assert.ok(atom >= 0, "video sample-size table exists");
    return buffer.readUInt32BE(atom + 12);
  }
  assert.equal(sampleCount(original), 121);
  assert.equal(sampleCount(optimized), sampleCount(original), "no trimmed animation frames");
  assert.ok(optimized.length < original.length * 0.4, "at least 60% less media");
});
