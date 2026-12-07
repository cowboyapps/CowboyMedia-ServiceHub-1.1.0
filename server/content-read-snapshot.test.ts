import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, pool } from "./db";
import { storage } from "./storage";
import { markContentReadSnapshot } from "./content-read-snapshot";
import { serviceAlerts, alertUpdates, contentNotifications, userNotifications } from "@shared/schema";

after(async () => { await pool.end(); });

test("alert read snapshots synchronize exact bell/content events without consuming later, other-incident or other-account notices", async () => {
  const reader = randomUUID(), otherReader = randomUUID();
  const alerts = await db.insert(serviceAlerts).values([
    { title: "Read snapshot fixture A", description: "Isolated fixture" },
    { title: "Read snapshot fixture B", description: "Isolated fixture" },
  ]).returning();
  const [incident, otherIncident] = alerts;
  try {
    const [original] = await db.insert(alertUpdates).values({
      alertId: incident.id, message: "Original fixture update", status: "investigating", createdAt: new Date("2026-01-01T00:00:00Z"),
    }).returning();
    const [content] = await db.insert(contentNotifications).values({
      userId: reader, category: "alerts", referenceId: incident.id, message: "Fixture",
    }).returning();
    const [bell, otherBell, foreignBell, dismissedBell] = await db.insert(userNotifications).values([
      { userId: reader, type: "alert", title: "Fixture", body: "", referenceType: "alert", referenceId: incident.id },
      { userId: reader, type: "alert", title: "Other incident", body: "", referenceType: "alert", referenceId: otherIncident.id },
      { userId: otherReader, type: "alert", title: "Other reader", body: "", referenceType: "alert", referenceId: incident.id },
      { userId: reader, type: "alert", title: "Dismissed", body: "", referenceType: "alert", referenceId: incident.id, dismissedAt: new Date() },
    ]).returning();
    const snapshot = await storage.getUnreadContentEvents(reader, "alerts");
    assert.ok(snapshot.some(event => event.id === `bell:${bell.id}`));
    assert.ok(!snapshot.some(event => event.id === `bell:${foreignBell.id}` || event.id === `bell:${dismissedBell.id}`));
    const [arrivedLater] = await db.insert(userNotifications).values({
      userId: reader, type: "alert", title: "Arrived after snapshot", body: "", referenceType: "alert", referenceId: incident.id,
    }).returning();
    const body = {
      category: "alerts", referenceId: incident.id, observedUpdateId: original.id,
      notificationIds: [content.id, `bell:${bell.id}`, `bell:${foreignBell.id}`, `bell:${otherBell.id}`],
    };
    assert.equal((await markContentReadSnapshot(storage, reader, body)).status, 200);
    assert.ok((await db.select().from(contentNotifications).where(eq(contentNotifications.id, content.id)))[0].readAt);
    const bellRows = await db.select().from(userNotifications).where(inArray(userNotifications.userId, [reader, otherReader]));
    assert.ok(bellRows.find(row => row.id === bell.id)!.readAt);
    for (const id of [arrivedLater.id, otherBell.id, foreignBell.id, dismissedBell.id]) {
      assert.equal(bellRows.find(row => row.id === id)!.readAt, null, "only acknowledged, eligible events may be consumed");
    }
    assert.ok((await storage.getUnreadContentNotificationReferenceIds(reader, "alerts")).includes(incident.id), "a bell-only unread event remains New to you");

    const [latest] = await db.insert(alertUpdates).values({
      alertId: incident.id, message: "New unseen fixture update", status: "identified",
    }).returning();
    const pending = { ...body, notificationIds: [`bell:${arrivedLater.id}`] };
    assert.equal((await markContentReadSnapshot(storage, reader, pending)).status, 409);
    assert.equal((await db.select().from(userNotifications).where(eq(userNotifications.id, arrivedLater.id)))[0].readAt, null);
    assert.equal((await markContentReadSnapshot(storage, reader, { ...pending, observedUpdateId: latest.id })).status, 200);
    assert.ok((await db.select().from(userNotifications).where(eq(userNotifications.id, arrivedLater.id)))[0].readAt);
  } finally {
    await db.delete(userNotifications).where(inArray(userNotifications.userId, [reader, otherReader]));
    await db.delete(contentNotifications).where(inArray(contentNotifications.userId, [reader, otherReader]));
    await db.delete(alertUpdates).where(inArray(alertUpdates.alertId, alerts.map(alert => alert.id)));
    await db.delete(serviceAlerts).where(inArray(serviceAlerts.id, alerts.map(alert => alert.id)));
  }
});
