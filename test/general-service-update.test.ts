import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  GENERAL_SERVICE_UPDATE_ID,
  GENERAL_SERVICE_UPDATE_LABEL,
  isGeneralServiceUpdate,
  resolveServiceUpdateLabel,
  selectServiceUpdateRecipients,
} from "../shared/service-updates";

test("selectServiceUpdateRecipients notifies all customers for General Service Update", () => {
  const users = [
    { id: "c1", role: "customer", subscribedServices: ["svc-1"] },
    { id: "c2", role: "customer", subscribedServices: [] },
    { id: "c3", role: "customer", subscribedServices: null },
    { id: "a1", role: "admin", subscribedServices: ["svc-1"] },
    { id: "m1", role: "master_admin", subscribedServices: [] },
  ];

  const generalRecipients = selectServiceUpdateRecipients(users, GENERAL_SERVICE_UPDATE_ID);
  assert.deepEqual(generalRecipients.map((u) => u.id), ["c1", "c2", "c3"]);

  const specificRecipients = selectServiceUpdateRecipients(users, "svc-1");
  assert.deepEqual(specificRecipients.map((u) => u.id), ["c1"]);
});

test("resolveServiceUpdateLabel resolves General Service Update and real services cleanly", () => {
  assert.equal(isGeneralServiceUpdate(GENERAL_SERVICE_UPDATE_ID), true);
  assert.equal(isGeneralServiceUpdate("svc-1"), false);
  assert.equal(isGeneralServiceUpdate(null), false);

  const lookup = (id: string) => (id === "svc-1" ? "Live TV" : undefined);
  assert.equal(resolveServiceUpdateLabel(GENERAL_SERVICE_UPDATE_ID, lookup), GENERAL_SERVICE_UPDATE_LABEL);
  assert.equal(resolveServiceUpdateLabel("svc-1", lookup), "Live TV");
  assert.equal(resolveServiceUpdateLabel("missing", lookup), "Unknown Service");
  assert.equal(resolveServiceUpdateLabel("missing", lookup, "Unknown"), "Unknown");
});

test("server routes, dashboard, Service Updates page, and Admin Portal wire General Service Update end-to-end", () => {
  const routes = readFileSync("server/routes.ts", "utf8");
  const adminPortal = readFileSync("client/src/pages/admin-portal.tsx", "utf8");
  const telegramPanel = readFileSync("client/src/components/admin/telegram-import-panel.tsx", "utf8");
  const dashboard = readFileSync("client/src/pages/dashboard.tsx", "utf8");
  const activity = readFileSync("client/src/components/dashboard/dashboard-activity.tsx", "utf8");
  const updatesPage = readFileSync("client/src/pages/service-updates-page.tsx", "utf8");

  assert.match(routes, /selectServiceUpdateRecipients\(allUsers, serviceId\)/);
  assert.match(routes, /!isGeneralServiceUpdate\(serviceId\) && !await storage\.getService\(serviceId\)/);
  assert.match(routes, /serviceExists: async id => isGeneralServiceUpdate\(id\) \|\| !!await storage\.getService\(id\)/);

  assert.match(adminPortal, /<option value=\{GENERAL_SERVICE_UPDATE_ID\}>\{GENERAL_SERVICE_UPDATE_LABEL\} \(All Users\)<\/option>/);
  assert.match(telegramPanel, /<SelectItem value=\{GENERAL_SERVICE_UPDATE_ID\}>\{GENERAL_SERVICE_UPDATE_LABEL\} \(All Users\)<\/SelectItem>/);

  assert.match(dashboard, /isGeneralServiceUpdate\(b\.serviceId\) \|\| followedIds\.has\(b\.serviceId\)/);
  assert.match(activity, /isGeneralServiceUpdate\(update\.serviceId\)/);
  assert.match(updatesPage, /ids\.has\(GENERAL_SERVICE_UPDATE_ID\)/);
});
