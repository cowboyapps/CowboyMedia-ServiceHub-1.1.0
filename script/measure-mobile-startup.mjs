// Local production-build benchmark. No application server, credentials, writes,
// live data, or external notifications. Requires Chromium and the existing ws.
// node script/measure-mobile-startup.mjs /tmp/client-build output.json [repeats]
// node script/measure-mobile-startup.mjs /tmp/client-build --serve (safe preview)
import { createServer } from "node:http";
import { readFile, mkdtemp, rm, writeFile, stat } from "node:fs/promises";
import { resolve, extname, join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import WebSocket from "ws";

const directory = resolve(process.argv[2]);
const output = process.argv[3];
const repeats = Number(process.argv[4] || 3);
const profile = {
  viewport: "Chromium phone viewport 390x844, DPR 3, mobile layout emulation",
  downloadBytesPerSecond: 200_000, uploadBytesPerSecond: 93_750,
  latencyMs: 150, cpuSlowdown: 4,
  note: "Local gzip static server with a shared 200KB/s response pacer (including media ranges), CDP 150ms latency and 4x CPU; guest API fixtures; service worker bypassed; third-party fonts blocked. Not physical-device or production API latency.",
};
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".mp4": "video/mp4", ".json": "application/json" };
// Chrome's network emulation does not reliably limit streaming media ranges.
// Pace ALL response bodies at the origin, sharing one budget across requests.
// This also avoids treating cancelled media as if the full file transferred.
const queue = [];
const pacer = setInterval(() => {
  let budget = profile.downloadBytesPerSecond / 20;
  let remaining = queue.length;
  for (const job of [...queue]) {
    if (!job.res.destroyed) {
      const count = Math.min(job.data.length - job.offset, Math.floor(budget / remaining));
      if (count > 0) {
        job.res.write(job.data.subarray(job.offset, job.offset + count));
        job.offset += count;
        budget -= count;
      }
    }
    remaining--;
    if (job.res.destroyed || job.offset === job.data.length) {
      queue.splice(queue.indexOf(job), 1);
      if (!job.res.destroyed) job.res.end();
    }
  }
}, 50);
pacer.unref();
function sendBody(res, data) {
  if (output === "--serve") res.end(data);
  else queue.push({ res, data, offset: 0 });
}
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (pathname.startsWith("/api/")) {
      // Fail closed: no live backend and no mutating benchmark requests.
      res.writeHead(req.method === "GET" ? 200 : 405, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      sendBody(res, Buffer.from(pathname === "/api/auth/me" ? "null" : "[]"));
      return;
    }
    let filename = resolve(directory, "." + pathname);
    if (!filename.startsWith(directory + "/")) filename = join(directory, "index.html");
    try { if (!(await stat(filename)).isFile()) throw new Error(); }
    catch {
      if (extname(pathname)) { res.writeHead(404); res.end(); return; }
      filename = join(directory, "index.html");
    }
    let data = await readFile(filename);
    const type = types[extname(filename)] || "application/octet-stream";
    const headers = { "Content-Type": type, "Cache-Control": pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache", "Accept-Ranges": "bytes" };
    headers.ETag = `"${createHash("sha1").update(data).digest("hex")}"`;
    if (req.headers["if-none-match"] === headers.ETag && !req.headers.range) {
      res.writeHead(304, headers);
      res.end();
      return;
    }
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    if (range) {
      const start = Number(range[1]), end = Math.min(Number(range[2] || data.length - 1), data.length - 1);
      headers["Content-Range"] = `bytes ${start}-${end}/${data.length}`;
      data = data.subarray(start, end + 1);
      headers["Content-Length"] = data.length;
      res.writeHead(206, headers);
    } else {
      if (/javascript|css|html|json/.test(type) && req.headers["accept-encoding"]?.includes("gzip")) {
        data = gzipSync(data);
        headers["Content-Encoding"] = "gzip";
        headers.Vary = "Accept-Encoding";
      }
      headers["Content-Length"] = data.length;
      res.writeHead(200, headers);
    }
    sendBody(res, data);
  } catch (error) { res.writeHead(500); res.end(String(error)); }
});
await new Promise(resolve => server.listen(output === "--serve" ? 5000 : 0, output === "--serve" ? "0.0.0.0" : "127.0.0.1", resolve));
if (output === "--serve") {
  console.log("Production client fixture preview on port 5000; no application backend or outbound notifications.");
  // Serve without launching the measurement browser.
  await new Promise(() => {});
}
const origin = `http://127.0.0.1:${server.address().port}`;
const userDir = await mkdtemp(join(tmpdir(), "startup-chromium-"));
const chrome = spawn(process.env.CHROMIUM_PATH || "chromium", [
  "--headless=new", "--no-sandbox", "--disable-dev-shm-usage",
  "--autoplay-policy=no-user-gesture-required", "--remote-debugging-port=0",
  `--user-data-dir=${userDir}`, "about:blank",
], { stdio: "ignore" });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => { socket.once("open", resolve); socket.once("error", reject); });
  let id = 0;
  const pending = new Map(), listeners = new Set();
  socket.on("message", raw => {
    const message = JSON.parse(raw);
    if (message.id) {
      const callback = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) callback?.reject(new Error(JSON.stringify(message.error)));
      else callback?.resolve(message.result);
    } else for (const listener of listeners) listener(message);
  });
  return {
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const key = ++id;
        pending.set(key, { resolve, reject });
        socket.send(JSON.stringify({ id: key, method, params }));
      });
    },
    listeners, close: () => socket.close(),
  };
}

let browser;
const runs = [];
try {
  let activePort;
  for (let i = 0; i < 100; i++) {
    try { activePort = (await readFile(join(userDir, "DevToolsActivePort"), "utf8")).trim().split("\n"); break; }
    catch { await pause(100); }
  }
  if (!activePort) throw new Error("Chromium did not open its debugging port");
  browser = await connect(`ws://127.0.0.1:${activePort[0]}${activePort[1]}`);
  for (let trial = 0; trial < repeats; trial++) {
    const { browserContextId } = await browser.send("Target.createBrowserContext");
    const { targetId } = await browser.send("Target.createTarget", { url: "about:blank", browserContextId });
    const page = await connect(`ws://127.0.0.1:${activePort[0]}/devtools/page/${targetId}`);
    await page.send("Page.enable");
    await page.send("Runtime.enable");
    await page.send("Network.enable");
    await page.send("Network.setBypassServiceWorker", { bypass: true });
    await page.send("Network.setBlockedURLs", { urls: ["https://*", "wss://*"] });
    await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
    await page.send("Emulation.setCPUThrottlingRate", { rate: profile.cpuSlowdown });
    await page.send("Network.emulateNetworkConditions", {
      offline: false, latency: profile.latencyMs,
      // The server paces downloads, including range requests. Keep CDP's
      // latency/CPU simulation without applying the download limit twice.
      downloadThroughput: -1,
      uploadThroughput: profile.uploadBytesPerSecond, connectionType: "cellular4g",
    });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
      window.__startup = { splashAt: null, splashRemovedAt: null, videoReadyAt: null, authAt: null, errors: [] };
      addEventListener('error', e => { if (e.message) window.__startup.errors.push(e.message); });
      document.addEventListener('canplay', e => { if (e.target.tagName === 'VIDEO') window.__startup.videoReadyAt = performance.now(); }, true);
      new MutationObserver(() => {
        const s = window.__startup, now = performance.now();
        const splash = document.querySelector('[data-testid="splash-screen"]');
        if (splash && s.splashAt === null) s.splashAt = now;
        if (!splash && s.splashAt !== null && s.splashRemovedAt === null) s.splashRemovedAt = now;
        if (document.querySelector('input[type="password"]') && s.authAt === null) s.authAt = now;
      }).observe(document, { childList: true, subtree: true });
    })();` });
    for (const kind of ["cold", "warm-same-session", "warm-new-session"]) {
      if (kind === "warm-new-session") await page.send("Runtime.evaluate", { expression: "sessionStorage.clear()" });
      const requests = new Map();
      const listener = ({ method, params: p }) => {
        if (method === "Network.requestWillBeSent") requests.set(p.requestId, { url: p.request.url, type: p.type, encodedBytes: 0 });
        if (method === "Network.responseReceived") Object.assign(requests.get(p.requestId) || {}, { status: p.response.status, cached: !!(p.response.fromDiskCache || p.response.fromServiceWorker) });
        if (method === "Network.dataReceived") {
          const item = requests.get(p.requestId);
          if (item) item.encodedBytes += p.encodedDataLength || 0;
        }
        if (method === "Network.loadingFinished") {
          const item = requests.get(p.requestId);
          if (item) { item.encodedBytes = p.encodedDataLength; item.finished = true; }
        }
      };
      page.listeners.add(listener);
      await page.send("Page.navigate", { url: origin + "/" });
      // Fixed 15s observation window includes partial media cancelled at splash
      // unmount, not just successful PerformanceResourceTiming entries.
      await pause(15_000);
      const { result } = await page.send("Runtime.evaluate", { returnByValue: true, expression: `({
        ...window.__startup,
        paints: performance.getEntriesByType('paint').map(p => ({name:p.name,ms:p.startTime})),
        domContentLoadedMs: performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd,
        loadMs: performance.getEntriesByType('navigation')[0]?.loadEventEnd,
        splashPresent: !!document.querySelector('[data-testid="splash-screen"]')
      })` });
      page.listeners.delete(listener);
      const local = [...requests.values()].filter(r => r.url.startsWith(origin));
      const sum = filter => local.filter(filter).reduce((n, r) => n + r.encodedBytes, 0);
      runs.push({
        trial: trial + 1, kind, ...result.value,
        totalTransferBytes: sum(() => true),
        jsTransferBytes: sum(r => r.type === "Script"),
        mediaTransferBytes: sum(r => r.type === "Media"),
        requests: local.map(r => ({ ...r, url: r.url.replace(origin, "") })),
      });
      console.error(`trial ${trial + 1} ${kind}: ${runs.at(-1).totalTransferBytes} bytes`);
    }
    page.close();
    await browser.send("Target.disposeBrowserContext", { browserContextId });
  }
  const report = { chromium: (await browser.send("Browser.getVersion")).product, profile, observationMs: 15_000, runs };
  await writeFile(output, JSON.stringify(report, null, 2) + "\n");
} finally {
  browser?.close();
  chrome.kill();
  clearInterval(pacer);
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await pause(300);
  await rm(userDir, { recursive: true, force: true });
}
