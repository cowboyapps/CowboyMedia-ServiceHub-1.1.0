import assert from "node:assert/strict";
import type { measureClientBundle } from "./measure-client-bundle";

export type StartupRequest = {
  url: string; type: string; encodedBytes: number; status?: number;
  cached?: boolean; finished?: boolean; failed?: boolean;
};
export type StartupRun = {
  trial: number; kind: string; splashAt: number | null; splashRemovedAt: number | null;
  authAt: number | null; splashPresent: boolean; errors: string[]; requests: StartupRequest[];
};
export type StartupReport = {
  schemaVersion: number; chromium: string; observationMs: number; fixture: string;
  profile: { downloadBytesPerSecond: number; uploadBytesPerSecond: number; latencyMs: number; cpuSlowdown: number; viewport: string };
  runs: StartupRun[];
};
export type StartupBudgets = {
  schemaVersion: number; coldTrials: number;
  initialJavaScriptRawBytes: number; initialJavaScriptGzipBytes: number;
  coldTotalTransferBytes: number; coldJavaScriptTransferBytes: number;
  coldImageTransferBytes: number; coldMediaTransferBytes: number;
};

function bytes(value: number) {
  assert.ok(Number.isSafeInteger(value) && value >= 0, `Invalid byte count: ${value}`);
  return value;
}

// Use observed bytes, never Content-Length: a cancelled range still costs data.
// Include all requests, even hidden images, cached entries and unfinished media.
export function transferTotals(requests: StartupRequest[]) {
  const sum = (type?: string) => requests
    .filter(request => !type || request.type === type)
    .reduce((total, request) => total + bytes(request.encodedBytes), 0);
  return { total: sum(), javaScript: sum("Script"), image: sum("Image"), media: sum("Media") };
}

export function checkStartupBudget(
  graph: ReturnType<typeof measureClientBundle>, report: StartupReport, budgets: StartupBudgets,
) {
  assert.equal(budgets.schemaVersion, 1, "Unknown budget schema");
  assert.equal(report.schemaVersion, 1, "Rerun the current measurement script");
  assert.equal(report.fixture, "guest-v1", "Budget requires the deterministic guest fixture");
  assert.match(report.chromium, /^Chrome\/\d+/, "Chromium version must be recorded");
  assert.equal(report.observationMs, 15_000, "Keep the full observation window");
  assert.equal(report.profile.viewport, "Chromium phone viewport 390x844, DPR 3, mobile layout emulation");
  assert.equal(report.profile.downloadBytesPerSecond, 200_000);
  assert.equal(report.profile.uploadBytesPerSecond, 93_750);
  assert.equal(report.profile.latencyMs, 150);
  assert.equal(report.profile.cpuSlowdown, 4);
  assert.ok(Number.isInteger(budgets.coldTrials) && budgets.coldTrials >= 3, "At least three cold trials required");
  const cold = report.runs.filter(run => run.kind === "cold");
  assert.equal(cold.length, budgets.coldTrials, "Missing cold trials");
  assert.equal(new Set(cold.map(run => run.trial)).size, cold.length, "Duplicate cold trials");
  for (const run of cold) {
    assert.deepEqual(run.errors, [], `Trial ${run.trial}: JavaScript errors`);
    assert.equal(run.splashPresent, false, `Trial ${run.trial}: splash still blocks the page`);
    assert.ok(typeof run.authAt === "number" && run.authAt > 0 && run.authAt < report.observationMs,
      `Trial ${run.trial}: guest form never appeared`);
    assert.ok(typeof run.splashAt === "number" && typeof run.splashRemovedAt === "number"
      && run.splashRemovedAt < report.observationMs
      && run.splashRemovedAt - run.splashAt >= 2_100,
    `Trial ${run.trial}: approved splash was skipped or shortened`);
    assert.ok(run.requests.some(r => r.type === "Script" && r.finished && r.encodedBytes > 0), "No completed script");
    assert.ok(run.requests.some(r => r.type === "Image" && r.finished && r.encodedBytes > 0), "No completed logo");
    assert.ok(run.requests.some(r => r.type === "Media" && r.status === 206 && r.encodedBytes > 0), "No splash range transfer");
    for (const request of run.requests) {
      assert.ok(request.url.startsWith("/") && !request.url.startsWith("//"), "Non-fixture request in report");
      assert.ok(!request.cached, `Cold cache was not empty: ${request.url}`);
      // Cancelling video at splash unmount is expected. Other errors must not
      // make a broken page falsely pass a download budget.
      assert.ok((request.status ?? 0) >= 200 && (request.status ?? 0) < 300, `Failed request: ${request.url}`);
      assert.ok(request.type === "Media" || (request.finished && !request.failed), `Incomplete request: ${request.url}`);
      if (request.type === "Media" && request.failed) {
        assert.ok("cancelled" in request && request.cancelled === true
          && "failure" in request && request.failure === "net::ERR_ABORTED", `Failed media: ${request.url}`);
      }
    }
  }
  const totals = cold.map(run => transferTotals(run.requests));
  const median = (values: number[]) => {
    const sorted = values.sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const measured = {
    initialJavaScriptRawBytes: bytes(graph.initialJavaScript.rawBytes),
    initialJavaScriptGzipBytes: bytes(graph.initialJavaScript.gzipBytes),
    coldTotalTransferBytes: median(totals.map(t => t.total)),
    coldJavaScriptTransferBytes: median(totals.map(t => t.javaScript)),
    coldImageTransferBytes: median(totals.map(t => t.image)),
    coldMediaTransferBytes: median(totals.map(t => t.media)),
  };
  const checks = Object.entries(measured).map(([metric, actual]) => {
    const limit = budgets[metric as keyof typeof measured];
    assert.ok(bytes(limit) > 0, `Missing positive budget: ${metric}`);
    return { metric, actual, limit, passed: actual <= limit };
  });
  return { passed: checks.every(check => check.passed), checks };
}
