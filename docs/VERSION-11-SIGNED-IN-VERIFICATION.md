# Version 11 Signed-In Visual and Browser Verification (Task 883)

Scope: signed-in visual and browser checks of the Version 11 styling and flows (welcome tour, update notices, More sheet, PWA install and update fixtures) at 320x568, 667x320 and 1440x900, for a new customer, a historic customer and a master_admin.

Environment: dev preview at `https://${REPLIT_DEV_DOMAIN}:5000` (the bare domain returns 502 because it routes to an unstarted mockup sandbox). Browser: Chromium via Stagehand. The app was not restarted or reconfigured for this pass; one earlier restart of the "Start application" workflow did not change the bare-domain 502.

Not certified: no physical iPhone or Safari testing was done. Safe-area behavior was checked only by setting the `--sat`/`--sab` CSS variables. The iOS banner check used a user-agent override only. No claim of iOS/Safari certification is made.

Fixtures: three users seeded directly in the local dev database (`t883customernew…`, `t883customerhistoric…`, `t883masteradmin…`, all `@example.invalid`). Notice APIs (`/api/announcements/active`, `/api/whmcs/service-announcements`, `/api/changelog`, `/api/admin/changelog/pending-publish`) were overridden in the browser only. Every publish POST was blocked and logged; none was sent. The PWA install dismissal cool-off (14 days, `pwaInstallBannerDismissedUntil`) hid the install banner on the first pass; it was cleared for this fixture before the banner was re-checked. This is a fixture effect, not an app change.

## Corrections to the first report

- **Desktop tour role.** The 1440x900 welcome tour in the first report ran on the historic customer, not the new customer. Its results stand for the historic customer. The new-customer 1440x900 tour was checked in this pass for steps 1 and 2 only (see addendum).
- **Reduced motion.** The first report listed a reduced-motion simulation as observed. This tool has no CSS media emulation (`emulateMedia`/CDP are unavailable). The only control was a JavaScript `matchMedia` override. Reduced-motion behavior is **unverified**.
- **Safe-area toast.** The first report stated the toast bottom was 56 px from the viewport bottom under safe-area simulation. That row did not measure the toast against the bottom nav. The addendum records the overlap that was measured.
- **Item 9 (update toast).** The first report only covered the deferred branch with the textarea focused. This pass also covers the idle branch (see addendum).

## Summary

**Overall result: failed verification, not approved for small-phone sign-off.**
This task recorded defects; it did not fix them. Unverified motion and device
states below are not passing checks.

| Area | Viewport | Result |
| --- | --- | --- |
| New customer welcome tour (9 steps, Start/Next/Back, arrow keys, spotlight, Finish) | 320x568 | Pass for layout and navigation; keyboard issues below |
| New customer welcome tour, steps 1–2 | 1440x900 | Pass (see addendum) |
| Announcement dialog overflow | 320x568 | Fail (horizontal overflow, re-confirmed in addendum) |
| Customer More sheet (grouped rows, scroll, Sign Out) | 320x568 | Pass; focus-return issue |
| Master admin More sheet (admin News row, grouped rows, scroll) | 320x568 | Pass; focus-return issue |
| Master admin bottom bar (Services, Tickets, Alerts, Admin, More) | 320x568 | Pass |
| Historic customer v7 welcome dialog | 667x320 | Fail (overflow, buttons unreachable by wheel) |
| Historic customer welcome tour (9 steps) | 667x320 | Pass for geometry; step 9 footer needs card scroll |
| Hidden tour completed by keyboard while not rendered | 667x320 | Fail (queue/keyboard defect) |
| Desktop welcome tour and sidebar spotlight (historic customer) | 1440x900 | Pass |
| Master admin changelog-publish prompt, dismissed with Later | 1440x900 | Pass (no publish request sent) |
| Reduced-motion simulation | 320x568 | Unverified (JS override only) |
| PWA install (accepted, dismissed) and SW update toast | 320x568 | Pass with notes (see addendum) |
| Safe-area simulation (`--sat`/`--sab`) | 320x568 | Fail for the accepted install toast over the bottom nav (addendum) |
| Version badge (published changelog) | 375x667 | Fail: the badge is not mounted anywhere (addendum) |
| iOS install guidance (user-agent override only) | 375x667 | Observed only; not iOS/Safari certification |

## Failures and observations

1. **Hidden onboarding tour is completed by keyboard input while not rendered (high).** The historic customer's v7 welcome dialog was open at 667x320 and the tour was held back. The tour's window-level keydown handler in `client/src/components/onboarding-tour.tsx` (lines 249-268) stays active whenever `active` is true, even when `isMine` is false, so it is not gated by the modal slot. Pressing Escape closed the v7 dialog, and the server then recorded `welcomeV7DismissedAt` and `onboardingTourCompletedAt` about 6 ms apart (`2026-12-07T20:59:53.160Z` and `.166Z`). The tour was never rendered. Expected: the tour does not respond to keys or complete while another modal owns the slot. Actual: it is marked complete invisibly.

2. **Enter on a focused tour button advances the tour instead of activating the button (medium).** The same window handler calls `preventDefault()` and `advance()` on Enter regardless of focus. Observed: Enter on focused Back (step 2) advanced to step 3; Enter on focused Skip (step 3) advanced to step 4 instead of closing. Tab from the first tour step moved focus out to the header and dashboard content, and the tour stayed open, so focus is not contained in the dialog.

3. **v7 welcome dialog overflows at 667x320 (medium).** The dialog is about 467 px tall, starts at top -73, and has `overflow: visible`. The "Link my account in Settings" button sits at y 280–320 and "Dismiss" at y 328–368, both at or below the viewport bottom. The dialog did not respond to wheel scrolling. Enter, Space and a focused Dismiss did not close it, and Escape did (see item 1, which means that dismissal also completed the hidden tour). Screenshots: t5ywxr, xxcg1, vsz863, dw63gy, jdiqfw.

4. **Announcement dialog overflows at 320 px (medium).** Dialog width 288 px, `scrollWidth` 489, `clientWidth` 271. The link button uses `whitespace-nowrap`, which forces the overflow. The heading and body are also clipped at the right edge in this pass. Screenshots: zmnkod, 6xf2wo, zj4cj6.

5. **Tour step 9 footer clipped at 667x320 (low).** Before scrolling, the card's Finish and Skip buttons extend to y 323, past the 320 px viewport. The card has internal scroll (314 scroll height vs 286 client), and after a wheel scroll inside the card Finish is fully visible at y 255–295. Finish then completes the tour and redirects to `/settings`. Screenshots: knijgi, f7cz0l.

6. **Focus does not return to the More button after Escape (low).** Observed for the customer and the master_admin at 320x568: focus goes to the body or to the install banner. Screenshot: y4e03n.

7. **Settings Replay button label wraps one letter per line at 320 px (low).** Seen in an earlier pass; the Help row is cramped.

8. **PWA install banner covers Help content at 320 px (low).** Seen in an earlier pass.

9. **Service-worker "Finish what you're typing" toast (note).** With the Bio textarea focused, the toast reads "Finish what you're typing — we'll reload in 30 seconds" with a Reload now button. Closing the toast with X did not cancel the 30 s fallback reload, which matches `client/src/main.tsx` (lines 72-74) but may not be what users expect.

10. **Console warning (note).** React warns `Missing Description or aria-describedby` for `DialogContent` on the v7 dialog, the changelog-publish prompt, the More sheet and the welcome dialog. Vite HMR to `localhost:5173` also fails in this environment, which is an environment issue and not an app defect.

11. **Announcement after tour Finish (not verified).** For the historic customer, the queued announcement did not appear after Finish at 667x320. The cause was not confirmed; it may be the fixture dismissal state or item 1.

## Passes

- **New customer, 320x568:** the tour auto-starts after login. Start, Next, Back, ArrowLeft/ArrowRight, spotlight and Finish all work. The card (288x262) fits above the bottom nav. Finish redirected to `/settings` and sent PATCH `/api/auth/onboarding-complete`; the completion timestamp was set and the tour did not return after reload. The announcement dismissed correctly and stayed dismissed after reload. Escape, the X button and backdrop click on a replayed tour closed it without changing completion.
- **Customer More sheet, 320x568:** neutral grey icons, one-line labels, internal scroll (scroll height 890 vs client 453). Sign Out works. Shift+Tab reverses through the rows; Tab stops after Sign Out were not re-read in this pass.
- **Master admin More sheet, 320x568:** grouped rows, admin News row present, internal scroll (scroll height 945 vs client 453), version footer present.
- **Master admin bottom bar, 320x568:** Services, Tickets, Alerts, Admin, More; nav spans y 511–568; no horizontal overflow (`scrollWidth` 320).
- **Historic customer tour, 667x320:** steps 1–9 fit; cards stay between y 16 and 280 for steps 1–8; spotlight is on from step 3; Next and Skip stay inside the viewport for steps 1–8.
- **Community Chat, customer at 320x568:** step 6 displayed "Community Chat"
  and body text directing phone users to More. The observed spotlight
  `(250,506,76,68)` surrounded More `(256,512,64,56)`; its bottom extended
  beyond the viewport. The subscriber mutual-help wording is present in the
  source; only the title, More instruction and spotlight were explicitly
  recorded by the browser check.
- **Desktop tour, 1440x900 (historic customer):** the step 1 card is centered (530–910 px horizontally). Spotlights land on the sidebar items: Dashboard (left 2, top 180, 236x54), Services (top 230), Alerts (top 280). Tooltip sits at left 12, width 360. Screenshots: k5m8ug, 8ubht8.
- **Master admin, 1440x900:** no tour and no v7 dialog. The changelog-publish prompt for v11.0.0 is shown. "Later" closed it with no publish POST (only login/logout were recorded as non-GET requests).
- **PWA install:** accepted runs the install prompt, shows the "Installing ServiceHub" toast and removes the banner without a dismiss key. Dismissed sets the cool-off (about 14 days) with no toast; the banner is removed.
- **SW update:** idle branch shows "A new version is available — Reloading…" and auto-reloads (see addendum).

## Addendum (this pass)

All geometry is in CSS pixels from `getBoundingClientRect()` on the dev preview. Screenshot ids refer to captures in this pass.

### A. Install banner and install toast against the bottom nav (safe-area simulation `--sab` 34px, `--sat` 44px)

Follow-up: the toast positioning defects in sections A/B were fixed and rechecked with controlled events. See [toast/navigation verification](evidence/toast-navigation/task-890-toast-nav-clearance.md) for current measurements and retained screenshots. The tables below preserve the original findings; unrelated failures in this report remain outside that fix.

| Item | Viewport | Measured | Result | Screenshot |
| --- | --- | --- | --- | --- |
| Install banner before Install | 320x568 | banner 12,294 to 281,470; nav 477–568; no overlap (7 px clearance) | Pass | mexd1m |
| Accepted install toast | 320x568 | toast 382–496 (left 16, right 289); nav 477–568; **overlap 19 px** | Fail (medium) | q42vdq, ezwboo |
| Close X of accepted toast | 320x568 | X at 256–391 top, 415 bottom; hit-test on its center returns the toast | Pass for the X; the toast covers the nav top strip | ezwboo |
| Install banner after accepted | 320x568 | removed; `pwaInstallBannerDismissedUntil` not set | Pass | q42vdq |
| Native `userChoice` dismissed vs X | 667x320 | both leave the banner hidden, no toast, 14-day key | Pass (same result) | 31v3pv |
| Native `userChoice` dismissed vs X | 1440x900 | both leave the banner hidden, no toast, 14-day key | Pass (same result) | ayom5y |

Note: the 320 toast overlap was measured with `--sab` 34px. Without a safe-area value, the nav is 56 px tall; this measurement was not repeated without the simulation.

### B. Deferred update toast (SW_RELOAD_REQUIRED with Bio textarea focused) and Reload now

| Viewport | Toast | Nav | Overlap | Reload now control | Reload result | Screenshot |
| --- | --- | --- | --- | --- | --- | --- |
| 320x568 | 322–496 (left 16, right 304) | 477–568 | 19 px | 169–271 x, 393–425 y; hit-testable | Real reload (window marker cleared) | 4lxv64, ogfk05 |
| 667x320 | 210–304 (left 16, right 651) | 263–320 | **41 px**; toast covers the upper nav strip | 516–618 x, 241–273 y; hit-testable | Real reload | 8pf2pg, xyyu3p |
| 1440x900 | 770–884 (left 1036, right 1424) | desktop sidebar, no bottom nav | none | 1289–1391 x, 811–843 y; hit-testable | Real reload | 5h5xmw, 3ywy26 |

Idle branch: with focus on BODY (no text field) at 667x320, the toast shows "A new version is available — Reloading…" with no Reload now button; the page auto-reloads. Screenshot utp4j2.

### C. Welcome dialog (signup) and announcement queue at 320x568

- Signup welcome (sessionStorage `showWelcome`, customerNew): the dialog is 773 px tall in a 568 px viewport with no internal scroll. The Get Started button (about y 605–645) and the Close X are below the viewport. A Close click was rejected as a stale reference; Escape dismissed it. Screenshots: 8dltsp, 0rx724. Confirms the first report's "Get Started overflow" observation.
- Announcement and welcome order: after clearing the announcement dismissal flag and setting `showWelcome`, the dialog recorder logged `welcome`, then `announcement`, then `welcome` again. The announcement (priority 60) took the visible slot, and the welcome (priority 55) reappeared after the announcement was closed. The code comment in `client/src/App.tsx` (lines 508-512) states the intended order as tour, announcement, welcome. Observed order differs from that comment at its start (welcome rendered first); the cause (for example, announcement registration timing) is not confirmed. Status: **observed, cause unverified**.
- Announcement overflow confirmed at 320x568: the heading "Announcement" and the body text are clipped at the right edge and the link button is cut off. Screenshot zj4cj6.

### D. Version badge (published changelog)

- `client/src/components/version-badge.tsx` defines `VersionBadge` (`data-testid="badge-app-version"`, visible from 360 px). Searching `client/src` shows no import or render of `VersionBadge`.
- Observed at 375x667 (customerNew, signed in on the dashboard): no element with `data-testid="badge-app-version"` exists and no pulsing "new" dot appears. The `/api/changelog` response was not inspected in this pass, so the badge is absent regardless of changelog data. Screenshot yc5fa6.
- Result: **Fail (not mounted)**. The published-changelog badge cannot be verified because it is not rendered. The new-version popup was not shown (no dialog in the DOM).

### E. Master admin publish prompt: Preview and Later (no publish sent)

- 1440x900: prompt open with Publish, Preview, Review in Admin Portal, Later, Close (ucoex4).
- 320x568: dialog 280x476 at 16–304 x, 46–522 y; all actions inside the viewport; no horizontal overflow (`scrollWidth` 320). Screenshot kuxr01.
- Preview at 320x568 expands the release notes inline (dialog scroll height 1208 vs client 509); the button changes to "Hide preview". The dialog scrolls internally, and Later is reachable at the bottom of the scrolled content. Clicking Later closed the prompt and recorded 0 publish POSTs (blocked count 0). Screenshots: 0xmj45, mgkvqa.
- 667x320: dialog 16–304 y (288 px tall, 512 px wide), scroll height 414 vs client 286 before Preview; Later at 369–407 y, below the visible area. Expanding Preview gives scroll height 796; Later at 739–777 before scrolling, reachable after scrolling the dialog. Clicking Later dismissed the prompt with 0 publish POSTs and the dismissal key set. Screenshots: ianclm, 61avkb, opobd8.
- Fixture note: the dismissal is stored in localStorage `changelog-publish-prompt:<userId>:11.0.0`. Only the master_admin fixture's key was cleared to reproduce the prompt at 667x320.
- Result: **Pass with note**: at 667x320, Later is only reachable by scrolling inside the dialog.

### F. iOS install guidance (user-agent override only)

- Set a `localStorage` flag (`t883ua`) that overrides `navigator.userAgent` to an iPhone Safari string (the app's `isIOS()` test matches it). With master_admin at 375x667, the iOS guidance banner ("Install ServiceHub — Tap the Share button, then Add to Home Screen") rendered after a short delay (screenshot c1cmx3).
- Banner 12–363 x, 491–603 y; bottom nav 610–667 y; overlap 0 px; Dismiss control 321–349 x, 505–533 y, hit-testable. Screenshot ud6rgb.
- Limits: this is a user-agent override in desktop Chromium, with no touch emulation (`maxTouchPoints` 0), no real Safari, and no iOS viewport or safe-area values. **Not iOS or Safari certification.**

### G. Desktop new customer tour (1440x900)

- Settings → Help → Replay, then Start: step 1 "Welcome to ServiceHub!" is centered in the viewport (screenshot 5oz1ot). Geometry values were not captured.
- Step 2 "Your Dashboard": card at (12, 240), 360x239; spotlight on Dashboard at (2, 180), 236x54. Matches the historic customer values in the first report. Screenshot fm4gxe.
- Steps 3–9 at 1440x900 for the new customer were not re-run in this pass.

### H. Reduced motion

- Not re-verified (see Corrections).

## Not tested

- Physical iPhone and Safari; iOS behavior was checked only through the user-agent override in section F.
- Full keyboard-only pass on the More sheet beyond Escape and Shift+Tab reversal; Tab stops after Sign Out were not re-read in this pass.
- Customer at 1440x900 beyond tour steps 1–2 and the dashboard, sidebar and Settings screens.
- Real reduced-motion (CSS media emulation is not available in this tool).
- Real push subscription and real update deployment (fixtures only).
- Version badge rendering: not mounted in the current code (section D).

## Changes made

- `docs/VERSION-11-SIGNED-IN-VERIFICATION.md` (this report, including corrections and addendum).
- `docs/VERSION-11-VISUAL-CONSISTENCY.md` links to these signed-in findings.
- Selected screenshots in `docs/evidence/v11-signed-in/` are retained with the report.
- The test-only fixture helper was temporary local setup, not a retained deliverable.
- No application code was changed in this pass. No push, publish, real notification, auth bypass or deployment was performed. The app was not restarted or reconfigured.

## Retained visual evidence

- [Tour at 320×568](evidence/v11-signed-in/tour-narrow-portrait.jpg)
- [Historical welcome at 667×320](evidence/v11-signed-in/historical-welcome-landscape.jpg)
- [Long announcement at 320×568](evidence/v11-signed-in/announcement-narrow-overflow.jpg)
- [Signup welcome at 320×568](evidence/v11-signed-in/signup-welcome-narrow-overflow.jpg)
- [Toast overlapping simulated safe-area navigation](evidence/v11-signed-in/toast-safe-area-overlap.jpg)

Other screenshot IDs above are browser-session references, not retained file
links. The five linked images are the durable evidence for this report.

## Source checks and interpretation

- Compared the styling commit with its parent: neither
  `client/src/components/bottom-nav.tsx` nor
  `client/src/components/dashboard/version-11.css` changed. This task also
  leaves both unchanged. Toast overlap is a surrounding-surface defect, not
  evidence of a bottom-bar redesign.
- Release publishing calls storage and returns the published entry; it does
  not send a notification. The running app mounts no generic version-welcome
  popup. The existing historical v7 popup has its own fixed eligibility gate.
  The browser observed no new-version welcome popup, but no real publish
  operation was performed.
- The stylesheet has reduced-motion rules disabling tour spotlight,
  progress-dot and toast transitions, and shared dialogs/toasts have
  reduced-motion animation utilities. This is source evidence only, not
  browser CSS-media verification.
- The missing version badge is a separate observation, not established as a
  regression introduced by the styling change. Likewise the queue's transient
  welcome/announcement order needs investigation; it is not proven to be a
  second root cause.

## Cleanup

Fixture cleanup is limited to the three users from `/tmp/task883/fixtures.json` and their sessions (`.local/task-883/fixtures.ts cleanup`). No broad `@example.invalid` cleanup was run. Cleanup for this pass ran once with `npx tsx .local/task-883/fixtures.ts cleanup` (reads `/tmp/task883/fixtures.json`) and returned `{"sessionsDeleted":1,"usersDeleted":3}`. The customerNew browser session was ended by that cleanup. No other users or sessions were touched.
