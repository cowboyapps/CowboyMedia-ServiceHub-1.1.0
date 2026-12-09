import { test, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { inArray } from "drizzle-orm";
import { createAlertActivityHandler } from "./alert-activity";
import { requireAuth } from "./require-permission";
import { registerAlertRoutes, type AlertRouteDeps } from "./alert-routes";
import { storage } from "./storage";
import { db, pool } from "./db";
import { services, serviceAlerts, alertServices, alertUpdates, type User } from "@shared/schema";
import { DASHBOARD_RESOLUTION_LIMIT } from "@shared/dashboard-activity";

async function serve(app: express.Express, run: (base: string) => Promise<void>) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as { port: number }).port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

test("resolution reads require authentication and preserve followed-service fallback and failures", async () => {
  for (const subscribedServices of [["s1"], [], ["deleted"], undefined]) {
    const calls: string[][] = [];
    let fail = false;
    const app = express();
    app.use((req, _res, next) => {
      req.session = { userId: req.headers["x-user"] } as typeof req.session;
      next();
    });
    app.get("/api/alerts/activity/resolved", requireAuth, createAlertActivityHandler({
      getUser: async () => ({ subscribedServices }) as User,
      getAllServices: async () => [{ id: "s1" }, { id: "s2" }] as Awaited<ReturnType<typeof storage.getAllServices>>,
      getRecentAlertResolutions: async ids => {
        calls.push(ids);
        if (fail) throw new Error("Timeline unavailable");
        return [];
      },
    }));
    await serve(app, async base => {
      assert.equal((await fetch(`${base}/api/alerts/activity/resolved`)).status, 401);
      assert.deepEqual(calls, []);
      assert.equal((await fetch(`${base}/api/alerts/activity/resolved`, { headers: { "x-user": "reader" } })).status, 200);
      assert.deepEqual(calls[0], subscribedServices?.includes("s1") ? ["s1"] : []);
      fail = true;
      assert.equal((await fetch(`${base}/api/alerts/activity/resolved`, { headers: { "x-user": "reader" } })).status, 500);
    });
  }
});

const serviceIds: string[] = [];
const alertIds: string[] = [];
after(async () => {
  if (alertIds.length) {
    await db.delete(alertUpdates).where(inArray(alertUpdates.alertId, alertIds));
    await db.delete(alertServices).where(inArray(alertServices.alertId, alertIds));
    await db.delete(serviceAlerts).where(inArray(serviceAlerts.id, alertIds));
  }
  if (serviceIds.length) await db.delete(services).where(inArray(services.id, serviceIds));
  await pool.end();
});

async function fixtureService() {
  const service = await storage.createService({ name: "Resolution activity test", status: "operational" });
  serviceIds.push(service.id);
  return service;
}
async function fixtureAlert(serviceId: string, data: Partial<typeof serviceAlerts.$inferInsert> = {}) {
  const alert = await storage.createAlert({ title: "Historical incident", description: "Original investigation", ...data }, [serviceId]);
  alertIds.push(alert.id);
  return alert;
}

test("bounded resolution read selects actual resolution events, ignores active timestamp drift and never borrows investigating text", async () => {
  const service = await fixtureService();
  const old = await fixtureAlert(service.id, { status: "resolved", createdAt: new Date("2020-01-01"), resolvedAt: new Date("2020-01-02") });
  await storage.createAlertUpdate({ alertId: old.id, status: "resolved", message: "First resolution" });
  const [event] = await db.insert(alertUpdates).values({
    alertId: old.id, status: "resolved", message: "<p>Restored today</p>", createdAt: new Date("2090-01-01"),
  }).returning();
  await db.insert(alertUpdates).values({
    alertId: old.id, status: "investigating", message: "Do not use this as resolution", createdAt: new Date("2091-01-01"),
  });
  const timelineOnly = await fixtureAlert(service.id, { status: "resolved" });
  await db.insert(alertUpdates).values({
    alertId: timelineOnly.id, status: "resolved", message: "Legacy resolution event", createdAt: new Date("2089-01-01"),
  });
  const legacy = await fixtureAlert(service.id, { status: "resolved" });
  await storage.createAlertUpdate({ alertId: legacy.id, status: "investigating", message: "Still investigating" });
  const timestampOnly = await fixtureAlert(service.id, { status: "resolved", resolvedAt: new Date("2025-01-01") });
  const active = await fixtureAlert(service.id, { status: "investigating", resolvedAt: new Date("2099-01-01") });
  let rows = await storage.getRecentAlertResolutions([service.id]);
  assert.deepEqual(rows.map(row => row.alertId), [old.id, timelineOnly.id, timestampOnly.id, legacy.id]);
  assert.equal(rows[0].updateId, event.id);
  assert.equal(rows[0].message, "<p>Restored today</p>");
  assert.ok(rows[0].resolvedAt instanceof Date, "computed timestamps use Drizzle's UTC decoder before JSON serialization");
  assert.equal(new Date(rows[0].resolvedAt!).toISOString(), "2090-01-01T00:00:00.000Z");
  assert.equal(rows[1].message, "Legacy resolution event");
  assert.equal(new Date(rows[1].resolvedAt!).toISOString(), "2089-01-01T00:00:00.000Z");
  assert.equal(rows[2].message, null);
  assert.equal(rows[3].resolvedAt, null);
  assert.equal(rows[3].message, null);
  assert.ok(!rows.some(row => row.alertId === active.id));
  for (let i = 0; i < 10; i++) {
    await fixtureAlert(service.id, { status: "resolved", resolvedAt: new Date(`2080-01-${String(i + 1).padStart(2, "0")}`) });
  }
  rows = await storage.getRecentAlertResolutions([service.id]);
  assert.equal(rows.length, DASHBOARD_RESOLUTION_LIMIT);
  assert.equal(rows[0].alertId, old.id, "old creation date does not exclude a recent resolution");
  assert.ok(rows.every(row => row.resolvedAt));
  const other = await fixtureService();
  assert.deepEqual(await storage.getRecentAlertResolutions([other.id]), []);
});

test("both silent resolution paths persist timeline activity and broadcast refresh without sending notifications", async () => {
  const service = await fixtureService();
  const events: string[] = [];
  const unexpected = () => { assert.fail("Silent resolution must not send notifications"); };
  const app = express();
  app.use(express.json());
  registerAlertRoutes(app, {
    requirePermission: () => (req, _res, next) => { req.session = { userId: "test-admin" } as typeof req.session; next(); },
    upload: { single: () => (_req, _res, next) => next() },
  }, {
    storage, broadcast: event => events.push(event.type),
    saveUploadedFile: async () => "", parseServiceIds: () => [],
    logActivity: () => {}, getBaseUrl: () => "",
    customerWantsPush: () => false, customerWantsEmail: () => false, customerWantsInApp: () => false,
    sendPushToUser: unexpected, sendTemplatedEmail: unexpected,
    fireDiscordForServices: unexpected, fireTelegram: unexpected, notifyServiceSubscribers: unexpected,
  } satisfies AlertRouteDeps);
  await serve(app, async base => {
    for (const path of ["resolve", "updates"]) {
      const alert = await fixtureAlert(service.id);
      const response = await fetch(`${base}/api/admin/alerts/${alert.id}/${path}`, {
        method: path === "resolve" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ silent: true, status: "resolved", message: `Restored via ${path}` }),
      });
      assert.equal(response.status, 200);
      const rows = await storage.getRecentAlertResolutions([service.id]);
      const resolution = rows.find(row => row.alertId === alert.id)!;
      assert.equal(resolution.message, `Restored via ${path}`);
      assert.ok(resolution.updateId);
      assert.ok(resolution.resolvedAt);
      assert.equal((await storage.getAlert(alert.id))?.status, "resolved");
      assert.equal((await storage.getService(service.id))?.status, "operational");
    }
    assert.ok(events.includes("alert_resolved"));
    assert.ok(events.includes("alert_update"));
  });
});
