# Task 890 toast / bottom-nav clearance (browser fixture pass)

Scope: controlled browser events only. No real push, deploy, or publish. Auth and notice endpoints served by a browser init-script fixture (fictional `toast-layout-fixture` customer); all non-GET same-origin requests and external calls were blocked by that fixture. The tester did not edit product code.

## Install accepted toast (synthetic beforeinstallprompt, 2500 ms banner delay, click Install)

| Viewport | --sab / --sat | Toast rect (top-bottom, left-right) | Nav rect | Overlap | Close X hit | Nav link hits | Screenshot ids |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 320x568 | 34px / 44px (set after load) | 348–462, 16–289 | 477–568 (right 305) | 0 px | toast (X at 256–280, 357–381) | Services, Tickets, Alerts, News, More and top strip all hit correctly | 1gh049 (final), 8u6p1s (earlier) |

Comparison: prior verification section A recorded toast 382–496, nav 477–568, and 19 px overlap. After the fix, the toast is 34 px higher because its viewport now honors cached `--sab: 34px`, matching the navigation's inset. The final toast-to-nav gap is 15 px.

## Deferred update (SW_RELOAD_REQUIRED, Bio textarea focused)

| Viewport | --sab | Toast rect | Nav rect | Overlap | Reload now | Nav hits | Reload result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 667x320 | 0px | 154–248, 16–651 | 263–320 | 0 px | center hits the toast's button; clicked, marker cleared | all 5 nav points hit nav items | real reload (window marker cleared) |
| 1440x900 | 0px | 770–884, 1036–1424 | no bottom nav (sidebar) | n/a | Reload now 811–843 y, 1289–1391 x, hit-testable; clicked, marker cleared | n/a | real reload |
| 844x390 (coarse-pointer via init override, landscape) | 0px | 204–318 | 333–390 | 0 px | Reload now center hit; clicked, marker cleared | all 5 nav links hit nav items | real reload |

## Idle branch (BODY focused, 667x320)

- Toast text: "A new version is available / Reloading…"; no Reload now button; toast 154–248, nav top 263.
- Window marker cleared by the automatic reload; exact delay was not measured. The unchanged source delay is 1800 ms.

## Dismiss X and 30 s fallback (667x320, Bio focused)

- Toast with Reload now shown; X clicked via `[toast-close]` 7.0 s after dispatch; toast removed.
- Marker still set at the 7 s point (fallback not yet fired).
- Waiting until past 30 s, marker cleared and page on /settings: fallback reload ran after the X dismissal. Exact timing was not measured (instrumentation reset by the reload).

## Breakpoint values (toast viewport bottom, computed)

| Viewport | Toast viewport bottom CSS | Bottom px from viewport edge | Nav |
| --- | --- | --- | --- |
| 640x360 | 56px | 56 | present (top 303) |
| 767x400 | 56px | 56 | present (top 343) |
| 768x400 | 0px | 0 | absent |

## Not verified / limitations

- Synthetic events only; no real iOS/Android install or Safari certification.
- 844x390 coarse-pointer case used a localStorage-gated init override of matchMedia and screen size; it is a simulation.
- Retained screenshots: [portrait install](install-portrait.jpg), [landscape update](update-landscape.jpg), [desktop update](update-desktop.jpg), [wide phone landscape](update-wide-phone.jpg).
- Safe-area simulation set by writing `--sab`/`--sat` on documentElement after load, as the request specified.

## Automated regression checks

- `test/toast-viewport-position.test.ts` renders the real Radix viewport through resize changes at 320, 639, 640, 667, 767, 768, 844, 1024, and 1440 px. It covers the shared phone-landscape policy and compiles the actual toast utilities to verify cached `--sab`, native `env()` fallback, and zero fallback.
- Focused viewport tests, existing phone-layout, install-banner and stale-deploy tests passed (21 tests total).
- `npm run check`, focused ESLint, and `git diff --check` passed.
