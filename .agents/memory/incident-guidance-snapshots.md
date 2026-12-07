---
name: Incident guidance snapshots
description: Why customer instructions and read acknowledgements must belong to the exact incident update being displayed
---

Treat each incident timeline event as a complete customer-information snapshot. A newer event without guidance means guidance is unspecified, not that the previous event's instructions should be inherited. Resolution suppresses stale instructions and update estimates only in the current presentation; retain original and timeline fields for explicitly historical display.

**Why:** The user required newer incident information never to be silently overridden by an older summary or instruction. Carrying guidance forward implicitly could tell customers to take an action that is no longer appropriate. Original-report fields may be the only historical copy: clearing them on resolution irreversibly deletes authored information.

**How to apply:** When extending incident presentation or posting, keep unspecified guidance explicit and preserve the distinction between current information and historical reports. Never invent a cause, customer instruction or next-update promise.

Explicitly initialize customer guidance at every editor entry, including suggested-draft approval, and clear it on cancellation.

**Why:** Programmatically opening a controlled dialog does not invoke its user-driven open callback. Relying on that callback alone can carry instructions between unrelated incidents.

**How to apply:** Exercise cancel-then-open-a-different-suggestion interactions and assert both displayed guidance and the publishing payload.

Read acknowledgements must identify the exact account-scoped notification events and timeline version that actually loaded.

**Why:** A new update can arrive while an older detail request is loading. A broad category acknowledgement would incorrectly mark that newer information read.

**How to apply:** Preserve snapshot-based acknowledgement for both content and bell events and reject stale acknowledgements. Failed loads must not consume unread events; never substitute a category-wide bell clear.
