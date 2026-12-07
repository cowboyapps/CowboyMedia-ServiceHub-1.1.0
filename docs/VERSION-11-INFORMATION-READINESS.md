# Version 11 information readiness

Date: December 7, 2026. App version remains **11.0.0**.

## Result

The changed customer/admin information journeys passed development verification.
No known critical posting, permission, navigation or customer-information failure
remains in the tested scope. This is not evidence of a production deployment or
external notification delivery.

## Final checklist

| Area | Result | Evidence |
| --- | --- | --- |
| Context-aware posting | Passed | Dashboard/detail shortcuts selected the correct incident. Direct links, reload, dismissal and back/forward did not create posts or reopen a dismissed editor. |
| Posting chooser | Passed | Managing/master-admin entry distinguishes new incident, existing incident update and general service information. |
| Editing and review | Passed | Status/message first; advanced impact, severity and notifications; editable neutral starters; customer/service/notification preview; rich text, validation, drafts and attachment controls retained. |
| Customer explanation | Passed | Validated summary, explicit action and timezone-aware optional estimate persist. A newer event supersedes older current guidance completely; unspecified guidance invents no instruction. Resolution suppresses stale current guidance/estimates without deleting original or timeline fields. |
| Customer presentation | Passed | Current status, affected services, newest message and actual posting time; original report, timeline, attachments, published postmortem and lower-emphasis support access retained. |
| Relevance/fallbacks | Passed | Followed-service prioritization includes multi-service incidents; related general updates first; obvious View all route. Component regressions cover empty, absent and stale subscription preferences. |
| Read state | Passed | Alerts list no longer marks a category read on entry. Successful detail loads acknowledge exact account-scoped content and bell notification IDs and the observed timeline event. Both stores update together. A newer event, later-arriving notice, other incident/account or failed load stays unread. Latest and New to you have different meanings. General-update reading now waits for a successful content load. |
| Duplicate/uncertain writes | Passed | Immediate submit lock plus persisted, account-scoped idempotency; double activation produced one entry. Lost/malformed responses trigger a bounded read-only outcome check, never an automatic second publish. Unconfirmed outcomes stay locked with history-check guidance. |
| Publishing outcomes | Passed | Saved content is distinguished from requested/suppressed notifications. Known failures keep the saved post visible and warn against duplicates. Feedback uses the saved server outcome rather than subsequently changed form controls. No delivery claim. |
| Lifecycle and notification contracts | Passed | Route regressions retain audit, service-status recomputation/live refresh for affected services, recipient preferences, actor/follower/channel rules and dedicated resolve confirmation. Normal notification paths exercised with stubs; browser writes all silent. |
| Private suggestions/imports | Passed | Existing monitoring/Telegram approval and permission contracts retained; full regression suite passed. No Telegram account setup, code request or public automatic posting added. |
| Role boundaries | Passed | Customer and view-only admin had no publishing controls; manual silent update requests returned 403. Managing admin published fixture content; master-admin chooser rendered all three choices. Existing backend permission checks remain in place. |
| Signed-in layouts/interactions | Passed | Actual password sign-in with isolated accounts; portrait 402×874, short landscape 844×390 and desktop 1280×900; both themes represented. New/update/general/resolve flows, long-message modal scrolling, keyboard focus/names, section filtering and pin/unpin exercised. |
| Menu scroll restoration | Passed by component regression | Existing interactive filtered-navigation test restored the menu's scroll position and URL/filter state. See browser limitation below. |
| Loading and recovery | Passed | Optional overview, Telegram, ticket-auto-close, crop, billing and rich-editor tools deferred. Shared missing-chunk loading/retry recovery reused; production module-initialization check passed for all 19 lazy pages. No manual vendor groups, new packages, polling or broad animations added. Existing scoped freshness retained. |
| Schema | Passed in development | Nullable fields on alerts and timeline events; committed migration `0057_sleepy_tarantula.sql`, snapshot and journal metadata. Development migration, migration check and schema/object audits passed. |

### Failures found and fixed

- Signing in from `/login` could leave an authenticated user on a 404. The
  authenticated route now redirects through the established auth page; normal
  manager/customer sign-in was rechecked successfully.
- Silent publishing previously left channel switches visibly checked. They now
  display disabled/off while preserving the choices to restore when unsilenced.
- General-update composition crashed in Radix's hidden service select during
  DOM deletion. That one field now uses a labeled native select. A real component
  regression opens the deep link and double-submits silently; a targeted continuation
  of the same signed-in check confirmed saving and customer visibility.
- Rich-editor toolbar names and duplicate underline registration were corrected;
  create/general dialogs received descriptions and resolve names its incident.
- Older component fixtures were updated for their new authentication dependency
  without replacing the existing interaction assertions.
- Completion checking found that suggested-draft entry points could inherit
  guidance from a cancelled composition. Every suggested-draft entry now initializes
  clean guidance, and cancellation clears it. Two component regressions author
  incident A's instructions/estimate, cancel, open incident B's outage/recovery
  suggestion and verify both the displayed fields and published payload are clean.
- Snapshot acknowledgement now synchronizes matching bell rows, not just content
  badges. Opaque bell IDs are included in the account-scoped snapshot; a development
  database regression verifies atomic, exact-ID updates and preservation of
  later, dismissed, other-incident and other-account events. Bell-only unread
  incidents also remain New to you.
- Final history checking found that resolution cleared the parent alert's only
  stored copy of its original guidance. Resolution now preserves those fields.
  Current resolved information suppresses stale guidance, while original-report
  and timeline panels label their own recorded explanations/estimates as historical,
  not current instructions. A real route/storage create → update → resolve
  regression, a resolved-current component regression, and a pure snapshot
  regression cover preservation and presentation, including legacy resolved alerts.

**Outstanding failures in changed flows: none observed.**

## Automated evidence

- The established resumable runner reached **244/244 passing files, 2,445 tests**
  at the full-suite checkpoint. Initial failures were repaired, then resumed.
- Subsequent focused checks covered the final fixes/extractions: **82 passing
  tests** across nine files; final outcome/general-publishing checks **17/17**;
  final relevance checks **23/23**. After the completion-check corrections,
  **59/59** focused tests passed across seven files, including the new database
  snapshot regression and both draft-isolation interactions. Counts overlap and
  must not be added together. Those corrections were verified with component/database
  checks rather than another broad browser pass.
- After the final history correction, **81/81** tests passed across the lifecycle,
  detail-rendering and shared-information suites. Type checking, lint, production
  compilation and the 19-page initialization check also passed again. The newly
  added historical panels were checked in component rendering, not in a further
  signed-in browser pass.
- `npm run check`, `npm run lint`, and `git diff --check`: passed after the final
  application changes.
- `npm run db:check` and the development schema/object audits: passed. The audit
  reported the pre-existing extra `push_subscriptions.app_scope` column; this
  work did not alter or remove it.
- Real Vite production compilation and
  `node --experimental-vm-modules script/validate-client-imports.mjs .build-information-after`:
  passed. No startup editor/chart signatures found in the entry chunk.
- The application workflow was restarted after the completed changes and served
  on port 5000 with migrations up to date.

## Comparable production frontend measurements

Same Vite configuration and production build mode, using `--manifest`.
`script/measure-client-bundle.ts` follows every **transitive static JavaScript
dependency**, deduplicates shared startup files and measures gzip per emitted file.
Optional dynamic imports are excluded until opened. These are frontend build
measurements, not production network timings.

| Static JavaScript scope | Before raw | After raw | Before gzip | After gzip |
| --- | ---: | ---: | ---: | ---: |
| Shared/customer startup | 891,708 B | 896,709 B | 267,408 B | 268,981 B |
| Admin additional to shared startup | 1,369,246 B | 500,064 B | 372,108 B | 117,534 B |
| Alert detail additional to startup | 12,495 B | 14,383 B | 4,467 B | 5,102 B |

Admin additional static loading fell **63.5% raw / 68.4% gzip**. Customer startup
grew **5,001 B raw / 1,573 B gzip** for the information/readiness functionality;
that increase is reported rather than described as a startup reduction.

Reproduce the build/measurement sequence from the workspace root:

```sh
npx vite build --manifest --outDir ../.build-information-after
npx tsx script/measure-client-bundle.ts .build-information-after
node --experimental-vm-modules script/validate-client-imports.mjs .build-information-after
```

The original before-build output was measured before implementation. Build
directories remain ignored; the comparable figures above are retained here.
New focused posting/preview/information/timeline components keep the Admin Portal
smaller than it was before this work.

## Signed-in evidence

All shown content is artificial fixture content entered through the application.
These are rendered signed-in screens, not login/splash screenshots:

- [Customer incident, portrait, dark](evidence/information-customer-phone.jpg)
- [Customer incident, desktop, light](evidence/information-customer-desktop.jpg)
- [Editor keyboard focus, short landscape](evidence/information-editor-landscape.jpg)
- [General-update preview and fixed action, portrait](evidence/information-general-preview-phone.jpg)

Browser checks created only isolated fixture records: one update and resolution,
one new alert, and one general update, all silent. The fixture service, alerts,
timeline entries, general update, accounts/roles, notifications and fixture audit
entries were removed afterward. The temporary credential file was deleted.
No customer data was copied.

## Not verified / intentionally excluded

- **Live push/email/Discord/Telegram delivery and production notification
  configuration:** intentionally not exercised; stubs verified requested
  destinations/policies/failure handling. Browser posts requested no deliveries.
- **Production database migration/deployment, GitHub push, release changelog or
  publication:** not performed, as explicitly out of scope.
- **Physical touch scrolling of the admin menu:** the tested desktop menu did
  not overflow. Interactive component coverage verifies scroll restoration;
  no physical-device gesture claim is made.
- **Real iOS/Safari or exhaustive assistive-technology certification:** viewport
  and keyboard checks used the testing browser, not a physical-device lab.
- **Unrelated WHMCS connectivity:** development startup still logs existing
  WHMCS read failures. Billing behavior was not changed or represented as
  production-verified. The unrelated Mockup Sandbox has its existing port conflict;
  signed-in incident checks used the incident application on port 5000.
- Vite's development HMR websocket warning and production size advisory remain;
  neither prevented the compiled app or tested information workflows.
