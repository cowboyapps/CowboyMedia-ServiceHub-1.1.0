---
name: StreamExec billing transition
description: WHMCS is retired; StreamExec is the replacement billing system and https://login.cowboymedia.net is the interim customer portal.
---

WHMCS is no longer in use and must not be re-enabled, polled, or surfaced in Admin Portal setup or customer linking flows. The creator built a custom replacement called StreamExec that will eventually be integrated with ServiceHub.

**Why:** The user retired WHMCS and asked to remove WHMCS setup while directing customers to https://login.cowboymedia.net during the transition to StreamExec.

**How to apply:** Keep WHMCS background pollers disabled and WHMCS setup/linking UI hidden. Direct customers on My Services, Billing, and Settings to https://login.cowboymedia.net until the StreamExec integration is built. Do not drop legacy WHMCS database tables/columns without explicit user approval and migrations.

**Integration built:** My Services, Billing and Settings use a server-side StreamExec connection, with the portal notice as fallback while the app secret is unset. Keep WHMCS code until the user confirms StreamExec works live.

**Why email linking avoids the profile email:** ServiceHub signup never confirms addresses, so only an address tied to the existing WHMCS link may be sent to StreamExec.

**How to apply:** The return address is the production domain, so a real connection can only be tested live; the production env file needs the secret separately from Replit Secrets.

The user reconfirmed that WHMCS is not used at all: new StreamExec work must not call it, even for one-off lookups.

Customers connect to StreamExec only through the Connect step. Linking by email from old WHMCS data was removed at the user's direction.
