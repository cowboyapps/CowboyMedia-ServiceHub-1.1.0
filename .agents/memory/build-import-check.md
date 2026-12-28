---
name: Production build import check
description: Passing tests and tsc does not prove a deploy will build; code run at module load is checked in a restricted context.
---
Run `npx tsx script/build.ts` before asking to push client changes.

**Why:** The deploy evaluates built client modules in a VM that provides only some browser globals (URL yes, URLSearchParams no). A deploy failed this way although tests, types and lint passed.

**How to apply:** Be careful with browser APIs in top-level (module-load) code.
