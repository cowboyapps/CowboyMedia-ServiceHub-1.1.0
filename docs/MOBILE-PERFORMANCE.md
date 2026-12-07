# Mobile performance comparison

## Opt-in startup download budget — December 7, 2026

Run **`npm run perf:startup`** to build the production client, measure three
independent cold phone visits and fail with a nonzero exit status if any budget
is exceeded or a measurement is invalid. Chromium must be installed and on PATH
as `chromium`, or selected with `CHROMIUM_PATH`. The command uses the installed
Vite/tsx dependencies and takes about a minute. No extra browser packages,
application backend, database, release hooks or notification jobs are started.

This is a **release/CI-ready, opt-in check**, not a recurring performance gate.
It is deliberately **not wired into prebuild, deployment, workflows or CI**.
The regular test suite exercises its deterministic regression fixtures, not
the timed browser benchmark. Enabling a recurring benchmark is separate work.

### Current measured baseline and limits

The production client contains **863,833 B raw / 262,539 B gzip** initial
JavaScript, matching the earlier V11 optimized build below. This task adds
measurement safeguards and budgets, not another runtime optimization.
The isolated Vite subprocess explicitly sets **`NODE_ENV=production`**, even
when the parent runs under `NODE_ENV=test`. Vite preserves an explicitly set
test environment during `vite build`; that bundles development React and
invalidates production comparisons. An initial development-mode measurement
was discarded, not used to raise the production limits.

Chromium **155.0.8059.79**, three fresh contexts, fixed **15-second** foreground
observation per navigation. The same **390×844 / DPR 3, 4× CPU, 150 ms latency,
200,000 B/s shared origin download pacer** and isolated guest response described
below are used. Only cold visits run in budget mode; the standalone measurement
script still supports the three cold/warm scenarios.

| Budget | Current measurement | Maximum |
| --- | ---: | ---: |
| Complete initial static JavaScript, raw | 863,833 B | 950,000 B |
| Complete initial static JavaScript, gzip estimate | 262,539 B | 285,000 B |
| Cold foreground transfer, all resources | 638,728 B | 750,000 B |
| Cold foreground JavaScript | 262,868 B | 290,000 B |
| Cold foreground images | 222,093 B | 240,000 B |
| Cold foreground media, including cancelled ranges | 114,322 B | 180,000 B |

The graph still contains one eager JS file, no static dependency edges, and 23
dynamic page imports. The algorithm walks every transitive static import,
deduplicates shared/cyclic dependencies, and counts them even if the entry
shrinks. CSS and referenced assets are recorded; actual downloads, rather than
references alone, count against the foreground budgets.

Transfer caps use the **median of all three cold trials for each metric**:
total transfers were **638,728 / 640,950 / 637,616 B**, including media ranges
of **114,322 / 116,544 / 113,210 B**. Each trial must independently pass the
measurement-validity checks. First contentful paints were **2,288 / 2,212 /
2,256 ms**; splash mount-to-removal was **2,235 / 2,222 / 2,210 ms** (rounded).
No JavaScript errors occurred. As in the historical constrained run, video did
not reach `canplay` before the splash finished; the fallback remained available.
These timings are observations, not new timing budgets.

Static JS caps allow about 9–10% growth; total transfer allows about 17%, and
images about 8%. Media gets extra headroom for chunk delivery/cancellation
timing, but not enough for restoring the old large preload or leaving it
downloading after unmount. Independent image/media caps prevent a smaller JS
file from concealing a hidden logo or unnecessary video transfer.

Fixed limits live in `script/mobile-startup-budgets.json`. They are **never
automatically raised** by a passing or failing run. Investigate failures first;
if an intentional product change needs a new baseline, review its complete
static graph and three cold traces, then explicitly update the limits and this
document together. Use the same Chromium version/profile when comparing runs.
Do not shorten the splash to pass: its **2,000 ms visible period, 200 ms fade
and 2,700 ms safety completion are unchanged**, with existing timer tests
preserved. A render check also rejects a skipped or shortened splash.

### Measurement safety, accounting and evidence

- The benchmark serves static build files, returns `null` only for
  `GET /api/auth/me`, rejects unknown APIs with 501 and rejects writes with 405.
  Browser HTTP(S) requests outside that fixture origin and all WebSockets are
  blocked. It never imports `server/index.ts` or uses real customer fixtures.
- The shared response-body pacer includes MP4 ranges. Foreground CDP accounting
  accumulates received bytes even without `loadingFinished`; completed
  requests use Chrome's final encoded total. Response-header bytes are included
  when reported, including for cancelled media. It does not substitute an
  entire video's `Content-Length` for the bytes actually received.
- A run cannot pass simply because something failed to load: missing guest
  form/splash/logo/media, JS errors, cold cache hits, HTTP errors, incomplete
  non-media requests, or changed observation/profile settings are rejected.
  Video cancellation with `net::ERR_ABORTED` at splash unmount is expected and
  its received bytes are still counted.
- Service-worker fetch handling is bypassed. **Worker installation/background
  traffic, external fonts and browser housekeeping are excluded** from the
  foreground totals; these are not physical-device, signed-in, or production
  latency measurements. The safe fixture screenshot confirmed the existing
  portrait animation and branding; signed-in UI was not browser-verified.
- The command writes fresh `graph.json`, `network.json` (all request records)
  and `budget.json` under ignored `generated-artifacts/mobile-startup/`.
  Old reports are cleared before starting so a failed run cannot leave an old
  passing summary. The compact, tracked [baseline evidence](evidence/mobile-startup-budget.json)
  preserves the graph, per-trial request bytes and results from this run.

Verification: **14 focused tests passed** (eight budget tests plus six existing
splash tests), the full TypeScript check passed, and `npm run perf:startup`
passed all six limits. Negative fixtures prove rejection of an oversized
statically imported dependency behind a tiny entry, extra hidden images,
unfinished media ranges, excessive total transfer and invalid measurements.
The production-environment regression test probes Vite's resolved production
mode through the same subprocess launcher with a `NODE_ENV=test` parent.
The full production benchmark also passed with that test-mode parent.
The regular app workflow was never started; the temporary static-only preview
workflow was removed after its phone screenshot.

```sh
# Standalone safe measurements, if separate reports are useful:
NODE_ENV=production npx vite build --outDir generated-artifacts/startup-manual --manifest
npx tsx script/measure-client-bundle.ts generated-artifacts/startup-manual
node script/measure-mobile-startup.mjs generated-artifacts/startup-manual \
  generated-artifacts/startup-manual-network.json 3 --cold-only

# Fast deterministic checks; no browser or backend:
NODE_ENV=test npx tsx --test test/mobile-startup-budget.test.ts test/splash-screen.test.ts
```

## V11 startup pass — December 7, 2026

This pass keeps the approved animation, not just its logo: all **121 frames**,
**652×1408** dimensions, **24 fps**, and **5.041667-second source duration** remain.
The visible splash is still **2,000 ms + a 200 ms fade**, with the existing
2,700 ms safety completion. No faster paint result is obtained by shortening it.

### What changed

- Re-encoded the original complete MP4 as H.264, with `moov` playback metadata at
  the front instead of the end. The shipped video is **973,149 bytes** instead of
  **2,653,147 bytes**, a **63.3% reduction**. The original remains tracked.
  Compression is not pixel-lossless: whole-video SSIM is **0.996016**. A
  side-by-side decoded frame check showed the same artwork, framing and motion;
  no new animation, cropping, scaling, frame-rate change or trimming was used.
- Explicitly release the video source when the splash unmounts. Removing the
  element alone allowed hidden preload traffic to continue on the measurement
  browser. Playback is not stopped before the existing fade/completion.
- Render only the visible dark-theme brand logo. ServiceHub is permanently dark;
  the CSS-hidden light-theme `<img>` was still downloading another **222,749-byte**
  image on cold startup. The visible logo and its sizing are unchanged.
- Load password recovery, public status and public incident screens through the
  existing lazy-page loading/retry/recovery boundary, only when opened. Main auth,
  dashboard, services and alerts remain eager. `main.tsx` needed no change.

### Complete initial static graph

The production manifest's transitive static closure contains one JavaScript
chunk in both builds; **there are no hidden statically imported vendor chunks**.
The graph files include every static edge, CSS and referenced media, and also
record the dynamic routes separately:

- [Before graph](evidence/mobile-startup-before-graph.json)
- [After graph](evidence/mobile-startup-after-graph.json)

| Built resource | Before | After |
| --- | ---: | ---: |
| All initial JavaScript, raw | 897,877 B | 863,833 B |
| All initial JavaScript, gzip estimate | 269,609 B | 262,539 B |
| Initial CSS, gzip estimate | 37,660 B | 37,644 B |
| On-demand pages | 19 | 23 |
| Splash file, complete | 2,653,147 B | 973,149 B |

JavaScript gzip savings are **2.6%**, not a dramatic entry-file claim. Most
startup transfer savings come from the video and the unnecessary logo. Asset
references in the graph are not assumed to have transferred: actual requests
are recorded separately, including partial media requests.

### Mobile measurement method

Production Vite builds, Chromium phone viewport **390×844 / DPR 3**, **4× CPU
slowdown**, **150 ms added request latency**, **200,000 B/s aggregate download**
(1.6 Mbit/s) and **93,750 B/s upload**. The local static fixture serves gzip for
JS/CSS/HTML, immutable hashed assets, ETag revalidation and MP4 range responses.
All response bodies share a server-side bandwidth budget. Chrome's nominal CDP
download limit did not reliably throttle MP4 ranges; using that alone produced
unrealistic media rates, so it was not used for these final measurements.

Three independent fresh browser contexts are measured, each followed by:

1. **Cold:** empty browser cache and session, first phone visit.
2. **Warm same session:** reload, cache retained, `splashShown` retained.
3. **Warm new session:** reload with only session storage cleared; asset cache
   retained, splash shown again.

Each navigation has a fixed **15-second observation window**. Reported transfer
is the page target's CDP encoded network bytes, including headers, range
responses and received bytes from unfinished/cancelled requests. It excludes
third-party fonts (blocked identically in both runs), browser housekeeping and
service-worker installation/background traffic. The bandwidth pacer nevertheless
applies to worker requests too. Page requests bypass service-worker fetch
handling for comparable browser-cache measurements; recovery is checked with
the separate service-worker regressions.

The guest API is an isolated local fixture, not a live service or database.
These are repeatable mobile-layout/network simulations, **not physical iPhone
or Android measurements**, production API latency, signed-in dashboard timings,
or Lighthouse scores. “Auth ready” means the guest password form appeared;
“splash removed” measures when it no longer blocks interaction. `canplay` means
video decode readiness, not a guarantee that the first decoded frame was painted.

### Measured before/after results

Chromium **155.0.8059.79**, median of three trials per scenario. Transfer counts
below are the foreground 15-second trace, **not** the full MP4 file size.
Raw per-request traces and individual loading measurements:
[before](evidence/mobile-startup-before.json) /
[after](evidence/mobile-startup-after.json).

| Foreground transfer | Before | After | Change |
| --- | ---: | ---: | ---: |
| Cold phone startup, all recorded resources | 2,618,804 B | 637,288 B | **−75.7%** |
| Cold startup, JavaScript | 269,938 B | 262,868 B | −2.6% |
| Cold startup, video ranges/partial downloads | 1,864,291 B | 112,882 B | −93.9% |
| Warm same-session reload, all recorded resources | 672 B | 672 B | unchanged |
| Warm same-session video | 0 B | 0 B | unchanged |
| Warm new-session startup, all recorded resources | 748,531 B | 441,000 B | **−41.1%** |
| Warm new-session video ranges | 747,859 B | 440,328 B | −41.1% |

| Loading measurement from navigation | Before | After |
| --- | ---: | ---: |
| Cold first contentful paint | 2,272 ms | 2,256 ms |
| Cold guest password form appeared (behind splash) | 2,455 ms | 2,447 ms |
| Cold splash removed / form unobstructed | 4,465 ms | 4,438 ms |
| Warm same-session first contentful paint | 576 ms | 568 ms |
| Warm same-session password form appeared | 555 ms | 548 ms |
| Warm new-session first contentful paint | 352 ms | 412 ms |
| Warm new-session splash removed | 2,566 ms | 2,630 ms |
| Warm new-session video `canplay` | 396 ms | 608 ms |

The result is substantially fewer downloads, **not a meaningful reduction in
loading wait**. Small timings vary, and the warm new-session measurements are
slightly slower in this run. Splash mount-to-removal medians remain about
2.24 seconds in both versions under 4× CPU emulation (the configured timer and
fade remain exactly 2,000 + 200 ms).

On this deliberately constrained cold profile, neither version reached
`canplay` before splash completion in any of the three trials: both used the
unchanged fallback logo. All warm new-session trials reached `canplay` before
the fade. On the unthrottled safe fixture preview, the 390×844 screenshot showed
the optimized animation playing with the unchanged artwork and layout.
No JavaScript errors were recorded in any of the eighteen measured navigations.

### Preservation and verification

- Phone/portrait and once-per-session conditions, fallback logo/version,
  video error handling, fixed timer, fade, safety completion and session reset
  on stale-version reload are preserved.
- No bottom-navigation edits, manual vendor chunks, data freshness/caching
  changes, authentication endpoint/provider changes, SW recovery changes,
  version updates, production writes, Git pushes or deployment.
- **127 focused regression tests across 12 files passed**, including actual
  splash timing/error/unmount tests, lazy page direct links/retry, auth state
  transitions, public status/incident rendering, dashboard/service/alert status,
  installed-PWA banners, service-worker offline/cache/deploy recovery, and style.
- Full TypeScript and application ESLint checks passed. The production client
  build and initialization of all **23 lazy page imports** passed, including
  opening Admin first to expose initialization cycles.
- Signed-in UI and physical-device Safari playback were not browser-verified.

### Reproduce without starting notification jobs

Baseline source: `a3723af006d01d5b52317b48b3f44900167df8de`. Use a temporary
archive of that revision with the same installed dependencies; do not switch,
reset or overwrite the main working tree. Build each client with the same Vite
configuration. These commands do not run the full application backend or
release/deployment scripts:

```sh
NODE_ENV=production npx vite build --outDir /tmp/startup-after --manifest
npx tsx script/measure-client-bundle.ts /tmp/startup-after
node script/measure-mobile-startup.mjs /tmp/startup-after /tmp/after-startup.json 3
NODE_OPTIONS=--experimental-vm-modules node script/validate-client-imports.mjs /tmp/startup-after
NODE_ENV=test npx tsx script/run-tests.ts \
  test/splash-screen.test.ts test/lazy-page.test.ts test/stale-deploy.test.ts \
  test/sw.test.ts test/auth-page-auth-gating.test.ts \
  test/public-status-page.test.ts test/public-incident-page.test.ts \
  test/dashboard-status-hero.test.ts test/alert-status-fallback.test.ts \
  test/alerts-tab-status.test.ts test/pwa-install-banner.test.ts \
  test/servicehub-style.test.ts
npm run check
npm run lint
```

Use the current measurement script against both build directories. Run trials
sequentially, without concurrent builds/tests or another benchmark.

Reproduce the full-length video encoding and quality check with FFmpeg:

```sh
ffmpeg -i attached_assets/ServiceHub_Loading_Screen_1778502829390.mp4 \
  -map 0:v:0 -an -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p \
  -movflags +faststart /tmp/servicehub-loading-optimized.mp4
ffmpeg -i attached_assets/ServiceHub_Loading_Screen_1778502829390.mp4 \
  -i /tmp/servicehub-loading-optimized.mp4 -lavfi ssim -f null -
```

The fixture-only `--serve` option permits a safe local screenshot without
starting notification polling or using real customer data. The main workflow
was temporarily pointed at this fixture for the screenshot, then stopped and
restored to `npm run dev`; the backend was not started because it runs
notification polling jobs.

## Historical mobile pass — November 12, 2026

Measured on November 12, 2026. This pass changes loading and unnecessary work,
not ServiceHub's branding or page layouts. Version remains 9.5.

## Results

| Fixed workload | Before | After |
| --- | ---: | ---: |
| Initial JavaScript, including all static dependencies | 2,246,976 bytes | 890,529 bytes |
| Same JavaScript, gzip estimate | 640,595 bytes | 265,712 bytes |
| Additional JavaScript for dashboard → alerts list | 0 bytes | 0 bytes |
| Additional JavaScript for first alert-detail visit, gzip | 0 bytes (already downloaded upfront) | 4,137 bytes |
| On-demand page modules | 1 | 19 |
| History polling requests in a 60-second healthy-socket fixture, excluding initial load | 12 | 2 |
| History polling requests in the same disconnected-socket fixture | 12 | 12 |
| Independent recurring timers for the four shared unread queries across layout, sidebar and bottom navigation | 12 | 4 |
| Private conversation, 150 messages / 50 video cards / 10 typed characters: median React update render | 92.85 ms | 1.12 ms |
| Same conversation: total React update render time across 11 commits | 1,014.41 ms | 13.49 ms |

Initial JavaScript is **58.5% smaller by estimated gzip transfer**, or 60.4%
smaller uncompressed. The bundle figures count the complete static import graph;
looking only at the entry filename understates startup cost.

The conversation measurements are development React Profiler results in jsdom on
this container, not physical Pixel, Galaxy or iPhone frame-rate measurements.
They demonstrate removal of repeated bubble rendering while typing; they do not
promise a particular phone response time. Other messages in this fixture contain
long HTTPS links. Videos remain lightweight cards until opened.

Request counts are from a deterministic React Query scheduler replay, not a
production network trace. It advances 60 foreground seconds, then invalidates the
query to emulate a socket update and checks that the fetch happens immediately.
It also verifies hidden-window polling is suppressed. Badge timer consolidation
reduces scheduling work; it is **not** claimed to reduce requests by two thirds,
because React Query already deduplicates overlapping requests.

The alerts list stays eager because quick access to service health matters.
Opening a detail page now downloads a small additional chunk once rather than
making every customer download every detail screen at startup. API data caching
for the dashboard/alerts is unchanged. The private conversation list no longer
polls or requests list-only legacy/admin data while a conversation is open.

## Changes and safeguards

- Secondary pages download only when opened, with accessible loading feedback and
  an in-place retry for failed downloads. No broad prefetching.
- Read-only HTML helpers no longer import the editor. Explicit optional chunk
  boundaries prevent shared React dependencies from forcing charts/editor
  downloads at startup.
- One layout owner polls the shared unread counts at the same 15-second cadence;
  both navigation views continue observing those cache entries.
- Ticket and private-message sockets retain their immediate change handling,
  five-second disconnected fallback, reconnect/resume catch-up, and a
  thirty-second healthy-connection safety poll. A silently missed frame can take
  up to thirty seconds to reconcile while the socket still appears open.
- Private-message history JSX is reused during composer typing and upload
  progress, but refreshes when messages, receipts, permissions, reactions, or
  sending state change. No history virtualization or pagination was added.
- Existing support-ticket row memoization and scroll-following behavior remain.
- No changes to authentication, billing, attachment limits/storage/access,
  retention, permissions, version, or the two-second splash plus fade.

## Reproduce

Use the same Node/dependency versions and identical fixtures on both source
revisions. These commands compile only the client; they do not replace the full
deployment gates.

```sh
NODE_ENV=production npx vite build --outDir /tmp/servicehub-client-measurement --manifest
npx tsx script/measure-client-bundle.ts /tmp/servicehub-client-measurement
npx tsx --test --test-name-pattern='performance fixture' test/messages-admin-gating.test.ts
npx tsx --test test/conversation-polling.test.ts
```

For the original conversation baseline, use the pre-optimization conversation
component with the same profiler fixture. The checked-in fixture now also
verifies that cached edits still update the rendered message and its edited label.

Verification: 63 focused tests passed across nine files, including lazy-route
loading/retry/direct links, polling, customer/admin message actions, edits, read
visibility, retries, deletions, keyboard layout, scroll following, and alert
rendering. Full TypeScript and application ESLint checks passed. The production
client build passed. The application restarted successfully on port 5000;
the 390×844 guest screenshot captured the unchanged splash, not authenticated
dashboard or messaging screens. Those components were checked with render tests.

## Remaining opportunities

At the time of this historical pass, the splash video was approximately 2.65 MB before browser caching, and
some application/runtime code still loads at startup. These were not replaced
or cosmetically changed. Production API latency, server/database load and
real-device animation/keyboard performance were not measured in this pass.
No production configuration changes, Git pushes, or deployment were performed.
