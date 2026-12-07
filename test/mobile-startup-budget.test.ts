import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { measureClientBundle } from "../script/measure-client-bundle";
import { runStartupProcess } from "../script/check-mobile-startup";
import { checkStartupBudget, transferTotals, type StartupReport, type StartupBudgets } from "../script/mobile-startup-budget";

const budgets: StartupBudgets = JSON.parse(readFileSync(new URL("../script/mobile-startup-budgets.json", import.meta.url), "utf8"));
const graph = {
  initialStaticGraph: [], initialCss: [],
  initialJavaScript: { files: ["index.js"], rawBytes: 863833, gzipBytes: 262539 },
  dashboardToAlertsAdditionalJavaScript: 0,
  alertDetailAdditionalJavaScript: { files: [], rawBytes: 0, gzipBytes: 0 },
  adminAdditionalJavaScript: null, dynamicRoutes: 23,
};
function fixture(): StartupReport {
  return {
    schemaVersion: 1, fixture: "guest-v1", chromium: "Chrome/155.0.8059.79", observationMs: 15000,
    profile: { viewport: "Chromium phone viewport 390x844, DPR 3, mobile layout emulation",
      downloadBytesPerSecond: 200000, uploadBytesPerSecond: 93750, latencyMs: 150, cpuSlowdown: 4 },
    runs: [1, 2, 3].map(trial => ({
      trial, kind: "cold", splashAt: 2200, splashRemovedAt: 4440, authAt: 2450,
      splashPresent: false, errors: [], requests: [
        { url: "/", type: "Document", encodedBytes: 1000, status: 200, finished: true },
        { url: "/index.js", type: "Script", encodedBytes: 262868, status: 200, finished: true },
        { url: "/logo.png", type: "Image", encodedBytes: 222093, status: 200, finished: true },
        // No loadingFinished event: these bytes MUST still count.
        { url: "/intro.mp4", type: "Media", encodedBytes: 113000, status: 206 },
      ],
    })),
  };
}

test("benchmark subprocess forces Vite production mode even under a test parent", () => {
  const directory = mkdtempSync(join(tmpdir(), "startup-production-"));
  const previous = process.env.NODE_ENV;
  try {
    const filename = join(directory, "probe.mjs");
    const output = join(directory, "result.json");
    const vite = new URL("../node_modules/vite/dist/node/index.js", import.meta.url).href;
    writeFileSync(filename, `
      import { writeFileSync } from "node:fs";
      import { resolveConfig } from ${JSON.stringify(vite)};
      const config = await resolveConfig({ configFile: false, root: ${JSON.stringify(directory)} }, "build");
      writeFileSync(process.argv[2], JSON.stringify({ nodeEnv: process.env.NODE_ENV, isProduction: config.isProduction }));
    `);
    process.env.NODE_ENV = "test";
    runStartupProcess(filename, [output]);
    assert.deepEqual(JSON.parse(readFileSync(output, "utf8")), { nodeEnv: "production", isProduction: true });
    assert.equal(process.env.NODE_ENV, "test", "Parent test environment must be preserved");
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
    rmSync(directory, { recursive: true, force: true });
  }
});

test("complete static closure counts cycles and shared dependencies once, never dynamic routes", () => {
  const directory = mkdtempSync(join(tmpdir(), "startup-graph-"));
  try {
    mkdirSync(join(directory, ".vite"));
    const files = { "index.js": "entry", "vendor.js": "vendor".repeat(100), "shared.js": "shared", "lazy.js": "lazy".repeat(1000), "style.css": "body{}", "logo.png": "image" };
    for (const [name, content] of Object.entries(files)) writeFileSync(join(directory, name), content);
    const manifest = {
      "index.html": { file: "index.js", imports: ["vendor", "shared"], dynamicImports: ["lazy"], css: ["style.css"], assets: ["logo.png"] },
      vendor: { file: "vendor.js", imports: ["shared"] },
      shared: { file: "shared.js", imports: ["index.html"] },
      lazy: { file: "lazy.js" },
    };
    writeFileSync(join(directory, ".vite/manifest.json"), JSON.stringify(manifest));
    const result = measureClientBundle(directory);
    assert.deepEqual(result.initialJavaScript.files.sort(), ["index.js", "shared.js", "vendor.js"]);
    assert.equal(result.initialJavaScript.rawBytes, 611);
    assert.equal(result.initialJavaScript.gzipBytes,
      ["index.js", "vendor.js", "shared.js"].reduce((n, f) => n + gzipSync(readFileSync(join(directory, f))).length, 0));
    assert.equal(result.initialStaticGraph.length, 3);
    assert.deepEqual(result.initialStaticGraph[0].assets, ["logo.png"]);
    assert.equal(result.initialCss[0].rawBytes, 6);
    assert.equal(result.dynamicRoutes, 1);
    // Tiny entry, huge eager dependency: the graph budget must still fail.
    writeFileSync(join(directory, "vendor.js"), "x".repeat(budgets.initialJavaScriptRawBytes));
    assert.equal(checkStartupBudget(measureClientBundle(directory), fixture(), budgets).passed, false);
    manifest.vendor.imports = ["missing"];
    writeFileSync(join(directory, ".vite/manifest.json"), JSON.stringify(manifest));
    assert.throws(() => measureClientBundle(directory), /Manifest entry not found/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("approved workload passes and exact limits pass", () => {
  const result = checkStartupBudget(graph, fixture(), budgets);
  assert.equal(result.passed, true);
  const recorded = JSON.parse(readFileSync(new URL("../docs/evidence/mobile-startup-budget.json", import.meta.url), "utf8")) as
    StartupReport & { budget: ReturnType<typeof checkStartupBudget> };
  assert.deepEqual(checkStartupBudget(graph, recorded, budgets), recorded.budget);
  const exact = { ...budgets };
  for (const check of result.checks) exact[check.metric as keyof graphBudgetKeys] = check.actual;
  assert.equal(checkStartupBudget(graph, fixture(), exact).passed, true);
});
// Only metric keys, not schemaVersion/trial count.
type graphBudgetKeys = Omit<StartupBudgets, "schemaVersion" | "coldTrials">;

test("separate caps reject JS, hidden images, partial media, and total transfer", () => {
  for (const [type, amount, metric] of [
    ["Script", 40000, "coldJavaScriptTransferBytes"],
    ["Image", 222749, "coldImageTransferBytes"],
    ["Media", 100000, "coldMediaTransferBytes"],
    ["Other", 300000, "coldTotalTransferBytes"],
  ] as const) {
    const report = fixture();
    for (const run of report.runs) run.requests.push({
      url: "/extra", type, encodedBytes: amount, status: type === "Media" ? 206 : 200,
      ...(type === "Media" ? {} : { finished: true }),
    });
    const result = checkStartupBudget(graph, report, budgets);
    assert.equal(result.passed, false, type);
    assert.equal(result.checks.find(check => check.metric === metric)?.passed, false);
  }
});

test("raw and gzip graph budgets are independent", () => {
  for (const field of ["rawBytes", "gzipBytes"] as const) {
    const changed = structuredClone(graph);
    changed.initialJavaScript[field] = 2000000;
    assert.equal(checkStartupBudget(changed, fixture(), budgets).passed, false);
  }
});

test("median resists one noisy trial without hiding repeated regressions", () => {
  const report = fixture();
  report.runs[0].requests[3].encodedBytes = 1000000;
  assert.equal(checkStartupBudget(graph, report, budgets).passed, true);
  report.runs[1].requests[3].encodedBytes = 1000000;
  assert.equal(checkStartupBudget(graph, report, budgets).passed, false);
});

test("broken or incomparable measurements fail closed", () => {
  const changes: ((r: StartupReport) => void)[] = [
    r => { r.runs = []; },
    r => { r.runs[1].trial = 1; },
    r => { r.runs[0].authAt = null; },
    r => { r.runs[0].splashAt = null; },
    r => { r.runs[0].splashRemovedAt = 2500; },
    r => { r.runs[0].splashPresent = true; },
    r => { r.runs[0].errors.push("crash"); },
    r => { r.runs[0].requests[1].finished = false; },
    r => { r.runs[0].requests[1].cached = true; },
    r => { r.runs[0].requests[1].status = 404; },
    r => { r.runs[0].requests[2].encodedBytes = NaN; },
    r => { r.runs[0].requests[3].encodedBytes = -1; },
    r => { r.runs[0].requests[3].status = 500; },
    r => { r.runs[0].requests = r.runs[0].requests.filter(q => q.type !== "Media"); },
    r => { r.profile.downloadBytesPerSecond = 400000; },
    r => { r.observationMs = 3000; },
    r => { r.fixture = "live"; },
    r => { r.schemaVersion = 0; },
  ];
  for (const change of changes) {
    const report = fixture(); change(report);
    assert.throws(() => checkStartupBudget(graph, report, budgets));
  }
});

test("received bytes from aborted media are retained; advertised length is irrelevant", () => {
  const requests = [
    { url: "/video.mp4", type: "Media", encodedBytes: 12345, status: 206 },
    { url: "/video.mp4", type: "Media", encodedBytes: 23456, status: 206, finished: true },
  ];
  assert.equal(transferTotals(requests).media, 35801);
  assert.equal(transferTotals(requests).total, 35801);
  assert.throws(() => checkStartupBudget(graph, fixture(), { ...budgets, coldMediaTransferBytes: NaN }));
});
