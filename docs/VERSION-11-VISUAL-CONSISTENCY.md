# Version 11 visual consistency

December 7, 2026. Local development only; app version remains 11.0.0.

## Applied

- Extended the existing permanent charcoal/orange theme, without another
  dashboard redesign or new business workflows.
- Updated welcome-tour cards, signup welcome, the existing historical account
  notice, installation prompt, notification panel, release notes, shared toasts,
  and empty/error feedback.
- Attached app typography directly to shared portal content, including dialogs,
  confirmation dialogs, dropdown/context menus, selects, tooltips, popovers,
  hover cards and menubars. Portals no longer depend on inheriting the app
  shell's font.
- Refined desktop sidebar states and made More-menu navigation icons neutral.
  More-menu labels can wrap rather than being truncated.
- Removed remaining decorative teal/cyan accents in the touched admin surfaces.
  Status/severity colors, charts, subscriber avatar choices and authored rich
  content were not recolored.
- Corrected outdated admin release-note copy and preview labels: publishing
  makes notes available on What's New; it does not create a welcome popup or
  send a customer notification.
- Gave tour cards a safe-area-aware height limit and scrollable content.
  Component-specific selector precedence preserves this behavior against later
  utility styles. Tour and toast transitions respect reduced-motion settings.

## Preserved

- Bottom-navigation source and its existing style rules are unchanged.
  Its order, icons, role-specific destinations, badges and keyboard handling
  were not redesigned. More-menu styling is scoped to the separate sheet.
- The approved Latest first dashboard layout is unchanged.
- Existing welcome eligibility, historical version labels, dismissal storage,
  modal queue, notification actions and update/reload behavior are unchanged.
- Portal positioning, focus/collision behavior, safe-area rules, keyboard-inset
  adjustments and caller-supplied inline styles remain intact.
- No dependency, API, backend, permission, version, deployment or production
  changelog changes were made.

## Verification

- 119 focused checks passed across 15 test files, covering theme/contrast,
  onboarding, welcome queue, installation prompts, version badges,
  notifications, admin permissions, dashboard, bottom navigation and dialog
  keyboard behavior.
- TypeScript, application lint, frontend production compilation and whitespace
  checks passed. This was not a full release-gate run.
- The main application restarted and served on port 5000.
- A 390×844 guest screenshot captured the existing loading animation.
  **Signed-in screens and interactive visual states were not visually verified**
  in this pass; component and source/style regressions covered their contracts.
- Real-device touch behavior, external notification delivery and production
  performance were not tested. Existing development WHMCS read failures and
  screenshot-browser HMR warnings remain outside this styling pass.

Nothing was pushed, published or deployed.

## Signed-in follow-up

The signed-in browser checks are recorded in
[Version 11 signed-in verification](VERSION-11-SIGNED-IN-VERIFICATION.md).
That report supersedes the guest-only verification limitation above, not the
implementation history. The browser checks found keyboard/queue defects and
small-screen notice overflow; this styling must not be described as having
passed signed-in phone verification. The follow-up changed documentation only,
not application behavior.
