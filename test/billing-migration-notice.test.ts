import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("My Services and Billing display the StreamExec integration notice with login.cowboymedia.net", () => {
  const notice = readFileSync("client/src/components/billing-migration-notice.tsx", "utf8");
  const myServices = readFileSync("client/src/pages/my-services-page.tsx", "utf8");
  const billing = readFileSync("client/src/pages/billing-page.tsx", "utf8");

  assert.match(notice, /https:\/\/login\.cowboymedia\.net/);
  assert.match(notice, /currently in the process of integrating with our new billing system/i);
  assert.match(notice, /StreamExec/);
  assert.match(notice, /data-testid="card-billing-migration-notice"/);
  assert.match(notice, /data-testid="link-billing-migration-url"/);
  assert.match(notice, /data-testid="button-billing-migration-portal"/);

  // The notice is now the fallback shown until StreamExec is configured.
  const streamexec = readFileSync("client/src/components/streamexec.tsx", "utf8");
  assert.match(streamexec, /"unconfigured"\) return <BillingMigrationNotice \/>/);
  assert.match(myServices, /<MyStreamexecServices \/>/);
  assert.doesNotMatch(myServices, /\/api\/my\/services|\/api\/my\/whmcs-services/);

  assert.match(billing, /<MyInvoices \/>/);
  assert.doesNotMatch(billing, /WhmcsProfileCard|BillingSummaryView/);
});

test("WHMCS setup, popups, link card, and background pollers are removed/disabled", () => {
  const adminPortal = readFileSync("client/src/pages/admin-portal.tsx", "utf8");
  const settings = readFileSync("client/src/pages/settings-page.tsx", "utf8");
  const app = readFileSync("client/src/App.tsx", "utf8");
  const serverIndex = readFileSync("server/index.ts", "utf8");

  assert.doesNotMatch(adminPortal, /key:\s*"whmcs"/);
  assert.doesNotMatch(adminPortal, /key:\s*"billing-dashboard"/);
  assert.doesNotMatch(adminPortal, /<WhmcsCustomerPanel\b/);

  assert.doesNotMatch(settings, /\/api\/whmcs\/link\/status|WhmcsLinkDialog|card-whmcs-link/);
  assert.match(settings, /ACCOUNT_PORTAL_URL/);

  assert.doesNotMatch(app, /<WhmcsLinkPrompt\b/);
  assert.doesNotMatch(app, /<NewServicePopup\b/);

  assert.match(serverIndex, /const WHMCS_POLLERS_ENABLED = false;/);
});
