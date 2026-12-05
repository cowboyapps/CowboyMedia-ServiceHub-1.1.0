# Version 11 development

## Current direction — supersedes the historical procedure below

Develop version 11 immediately in this workspace on **`main`**. The user
explicitly abandoned the separate-project and separate-branch approach and no
longer requires parallel maintenance of the current version. Use the approved
canvas designs, correcting responsive fit as they are integrated.

Do not require the earlier separation setup or its startup gates to begin visual
development here. Do not delete the other project or branches, reset Git history,
change secrets, or change database connections as part of this decision.

Pushing to `main` triggers the existing production deployment pipeline. Local
development is not approval to push or deploy. Keep version 11 development notes
out of the production rolling changelog.

Everything below describes the **superseded separation approach**, retained only
as historical context. It does not impose requirements on current development.

## Historical release boundary

- This original workspace stays on `main` for maintenance of the current release.
- The proposed redesign lives in a separate Replit project on `version-11`.
- Canvas mockups are reference material, not permission to change the production UI.
- Do not merge `version-11` into `main`, push `main`, or release version 11 without explicit approval.
- An approved version 11 backup push must name the branch explicitly:
  `git push origin version-11:version-11`. Never use `--all`, `--mirror`, or a force push.
- Before any push, inspect the current branch, working-tree status, and commits being pushed.
- The checked-in VPS listener ignores push events except `refs/heads/main`.
  Its installed configuration still needs to be checked before treating remote branch
  pushes as a verified deployment boundary.

## Setup status and next gate

The original workspace and current app remain unchanged by the branch reservation.
Creating a local branch does **not** create a remote branch, another Replit project,
another database, or an isolated runtime.

Before redesign implementation, complete all of the following:

1. Reserve `version-11` without switching the original workspace away from `main`.
2. With approval, push **only** `version-11` to GitHub.
3. Create a separate private Replit project, preferably by importing that branch.
   If import initially selects `main`, switch the new project's checkout to
   `version-11` before making changes. Do not import, copy, or run a production
   `.env` file.
4. Verify the new project has a fresh, independent development database and
   independent test upload storage. Do not copy customer records, push
   subscriptions, database-stored webhook URLs, Telegram sessions, or live
   integration settings.
5. Audit secrets and connectors **before starting the app**. Replit remix behavior
   can copy secret values when remixing your own app; an app copy alone does not
   establish isolation. Do not blindly remove the original project's credentials.
6. Establish sandbox restrictions on the version 11 branch before normal server
   startup: block live outbound email/push/Discord/Telegram delivery, billing
   mutations, Telegram importing, and scheduled business jobs. Missing credentials
   or `NODE_ENV=development` alone are not a complete safety mechanism.
7. Verify those restrictions with targeted tests, then use fictional test accounts
   and test content to start the new app.
8. Confirm the two projects have different identities, their intended branches,
   independent database/upload resources, and no shared live-service sessions.

**Until these gates are complete, the version 11 workspace is not safe to run as
a second full app.** The isolated canvas sandbox can still display visual prototypes.
Do not change current-version credentials or stop current-version jobs as a shortcut.

## Maintenance while version 11 is in development

1. Make and test the current-version fix in the original workspace on `main`.
2. Review all outgoing commits, including any earlier local-only changes.
3. Push `main` only with approval; the existing VPS deployment gates remain intact.
4. Bring the fix forward into `version-11`, normally by merging the updated
   `origin/main` into that branch. Resolve conflicts there and retest.
5. Never merge the redesign back into `main` merely to pick up a maintenance fix.

## Database and release discipline

- Version 11 migrations run against its test database only during development.
- Use additive, backward-compatible changes where possible. Avoid dropping or
  renaming production fields while the current release still depends on them.
- Do not append version 11 development notes to the production rolling changelog.
  Keep them in the version 11 project until release preparation.
- Keep the current app's public version unchanged. Version 11 labeling belongs in
  its isolated project and is not a production release.
- Before release, verify responsive fit, keyboard behavior, attachments, receipts,
  notification links, permissions, accessibility, and measured performance.
- Releasing requires a reviewed merge and explicit approval. Saving a development
  branch to GitHub is not approval to release it.

## Operational reference

See `docs/OPERATIONS.md` for the existing production deployment process. Do not
change the VPS deployment target to `version-11` or bypass its validation gates.
