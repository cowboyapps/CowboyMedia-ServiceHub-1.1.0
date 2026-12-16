---
name: StreamExec billing transition
description: WHMCS is retired; StreamExec is the replacement billing system and https://login.cowboymedia.net is the interim customer portal.
---

WHMCS is no longer in use and must not be re-enabled, polled, or surfaced in Admin Portal setup or customer linking flows. The creator built a custom replacement called StreamExec that will eventually be integrated with ServiceHub.

**Why:** The user retired WHMCS and asked to remove WHMCS setup while directing customers to https://login.cowboymedia.net during the transition to StreamExec.

**How to apply:** Keep WHMCS background pollers disabled and WHMCS setup/linking UI hidden. Direct customers on My Services, Billing, and Settings to https://login.cowboymedia.net until the StreamExec integration is built. Do not drop legacy WHMCS database tables/columns without explicit user approval and migrations.
