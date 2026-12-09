---
name: Computed timestamp decoding
description: Preserve UTC semantics when projecting PostgreSQL timestamps through SQL expressions
---

Computed timestamp expressions need the same decoder as ordinary Drizzle timestamp columns before serialization to customers.

**Why:** PostgreSQL timestamps without time zone returned through a raw SQL expression can remain timezone-less strings. Browsers interpret those strings in local time, shifting the displayed event time even when UTC-based tests appear correct.

**How to apply:** When selecting a computed timestamp such as a coalesced event/fallback time, explicitly map it through the appropriate timestamp column decoder. Assert that the database result is a Date and serializes to an ISO timestamp with a timezone.
