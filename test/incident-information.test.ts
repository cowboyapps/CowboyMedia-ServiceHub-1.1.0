import { test } from "node:test";
import assert from "node:assert/strict";
import { currentIncidentInformation, recordedIncidentInformation, incidentInformationSchema, INCIDENT_STARTERS } from "../shared/incident-information";
import { markContentReadSnapshot } from "../server/content-read-snapshot";

test("legacy guidance is unspecified, and a new event never inherits outdated instructions", () => {
  assert.equal(currentIncidentInformation({}).action, "unspecified");
  const old = { customerSummary: "Old cause", customerAction: "required", customerActionDetail: "Restart", nextUpdateAt: new Date() };
  assert.equal(currentIncidentInformation(old).summary, "Old cause");
  assert.deepEqual(currentIncidentInformation(old, {}), { summary: null, action: "unspecified", actionDetail: null, nextUpdateAt: null });
});

test("guidance validates explicit actions and timezone-aware estimates", () => {
  assert.equal(incidentInformationSchema.safeParse({ customerAction: "required" }).success, false);
  assert.equal(incidentInformationSchema.safeParse({ customerSummary: "x".repeat(281) }).success, false);
  assert.equal(incidentInformationSchema.safeParse({ nextUpdateAt: "2026-12-08T10:00" }).success, false);
  assert.equal(incidentInformationSchema.safeParse({ nextUpdateAt: "2026-12-08T10:00:00-05:00", customerAction: "none" }).success, true);
  assert.equal(incidentInformationSchema.safeParse({ customerAction: "wait" }).success, false);
  for (const starter of INCIDENT_STARTERS) assert.doesNotMatch(starter.message, /\{\{|restart|caused by/i);
});

test("resolution suppresses current guidance without changing the recorded explanation", () => {
  const original = { status: "resolved", customerSummary: "Original explanation", customerAction: "required", customerActionDetail: "Original instructions", nextUpdateAt: "2027-01-01T00:00:00Z" };
  const later = { customerSummary: "Later explanation", customerAction: "required", customerActionDetail: "Later instructions", nextUpdateAt: "2027-02-01T00:00:00Z" };
  assert.deepEqual(currentIncidentInformation(original, later), { summary: null, action: "unspecified", actionDetail: null, nextUpdateAt: null });
  assert.deepEqual(currentIncidentInformation(original), { summary: null, action: "unspecified", actionDetail: null, nextUpdateAt: null }, "legacy resolved alerts without a timeline are safe too");
  assert.equal(recordedIncidentInformation(original).summary, "Original explanation");
  assert.equal(recordedIncidentInformation(later).actionDetail, "Later instructions");
});

test("read snapshot is account-scoped, alert-scoped, exact, and rejects a newer unseen event", async () => {
  const marks: unknown[] = [];
  let latest = "new";
  const store = {
    getAlertUpdates: async () => [{ id: latest }],
    getUnreadContentEvents: async (user: string) => {
      assert.equal(user, "reader");
      return [{ id: "old-notice", referenceId: "incident" }, { id: "other-incident", referenceId: "other" }, { id: "arrived-later", referenceId: "incident" }];
    },
    markContentNotificationsRead: async (...args: unknown[]) => { marks.push(args); },
  };
  const body = { category: "alerts", referenceId: "incident", observedUpdateId: "old", notificationIds: ["old-notice", "foreign-user-notice", "other-incident"] };
  assert.equal((await markContentReadSnapshot(store, "reader", body)).status, 409);
  assert.equal(marks.length, 0, "opening the original cannot consume a subsequent update");
  latest = "old";
  assert.equal((await markContentReadSnapshot(store, "reader", body)).status, 200);
  assert.deepEqual(marks, [["reader", "alerts", ["old-notice"]]], "new arrivals and other records stay unread");
});

test("failed read-state loads never write, and malformed snapshots fail closed", async () => {
  let writes = 0;
  const store = {
    getAlertUpdates: async () => { throw new Error("offline"); },
    getUnreadContentEvents: async () => [],
    markContentNotificationsRead: async () => { writes++; },
  };
  assert.equal((await markContentReadSnapshot(store, "reader", { category: "alerts", notificationIds: "all" })).status, 400);
  await assert.rejects(() => markContentReadSnapshot(store, "reader", { category: "alerts", referenceId: "a", notificationIds: [] }), /offline/);
  assert.equal(writes, 0);
});
