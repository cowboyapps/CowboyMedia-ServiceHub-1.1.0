// Isolated, development-only browser fixtures. Does not call routes or any
// notification adapters. Never copies or modifies customer records.
import { randomUUID, randomBytes, scryptSync } from "node:crypto";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import { and, eq, inArray } from "drizzle-orm";
import { db, pool } from "../server/db";
import { users, services, serviceAlerts, alertServices, alertUpdates, adminRoles, contentNotifications, serviceUpdates, adminActivityLogs, userNotifications } from "../shared/schema";

if (process.env.NODE_ENV !== "test") throw new Error("Run only with NODE_ENV=test against the development database");
const filename = "generated-artifacts/information-fixtures.json";
try {
  if (process.argv[2] === "cleanup") {
    const fixture = JSON.parse(await readFile(filename, "utf8"));
    const owned = await db.select({ id: services.id }).from(services).where(and(eq(services.id, fixture.serviceId), eq(services.name, fixture.serviceName)));
    if (!owned.length) throw new Error("Fixture service ownership could not be verified");
    const ids = (await db.select({ id: alertServices.alertId }).from(alertServices).where(eq(alertServices.serviceId, fixture.serviceId))).map(row => row.id);
    if (ids.length) {
      await db.delete(alertUpdates).where(inArray(alertUpdates.alertId, ids));
      await db.delete(alertServices).where(inArray(alertServices.alertId, ids));
      await db.delete(serviceAlerts).where(inArray(serviceAlerts.id, ids));
    }
    await db.delete(serviceUpdates).where(eq(serviceUpdates.serviceId, fixture.serviceId));
    await db.delete(contentNotifications).where(inArray(contentNotifications.userId, fixture.userIds));
    await db.delete(userNotifications).where(inArray(userNotifications.userId, fixture.userIds));
    await db.delete(adminActivityLogs).where(inArray(adminActivityLogs.actorId, fixture.userIds));
    await db.delete(users).where(inArray(users.id, fixture.userIds));
    await db.delete(adminRoles).where(inArray(adminRoles.id, fixture.roleIds));
    await db.delete(services).where(eq(services.id, fixture.serviceId));
    await unlink(filename);
    console.log("Removed isolated information fixtures.");
  } else {
    const suffix = randomUUID().slice(0, 8);
    const serviceName = `Information check ${suffix}`;
    const [service] = await db.insert(services).values({ name: serviceName, status: "degraded" }).returning();
    const roleIds: string[] = [], userIds: string[] = [];
    const accounts: Record<string, string> = {};
    const password = randomBytes(18).toString("hex");
    const salt = randomBytes(16).toString("hex");
    const hash = `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
    for (const kind of ["customer", "viewer", "manager", "master"]) {
      let roleId: string | undefined;
      if (kind === "viewer" || kind === "manager") {
        const permissions = ["alerts.view", "service_updates.view", ...(kind === "manager" ? ["alerts.manage", "service_updates.manage"] : [])];
        const [role] = await db.insert(adminRoles).values({ name: `information-${kind}-${suffix}`, permissions }).returning();
        roleId = role.id; roleIds.push(role.id);
      }
      const username = `information-${kind}-${suffix}`;
      const [user] = await db.insert(users).values({
        username, password: hash, email: `${username}@example.invalid`, fullName: `Information ${kind}`,
        role: kind === "master" ? "master_admin" : kind === "customer" ? "customer" : "admin", adminRoleId: roleId,
        subscribedServices: [service.id], emailNotifications: false, notificationPrefs: {},
        onboardingTourCompletedAt: new Date(), setupReminderDismissed: true, servicesPickerDismissed: true,
        whmcsLinkPromptDismissedAt: new Date(), welcomeV7DismissedAt: new Date(),
      }).returning();
      accounts[kind] = username; userIds.push(user.id);
    }
    const [alert] = await db.insert(serviceAlerts).values({
      title: `Fixture playback interruption ${suffix}`, description: "<p>Original fixture report. No external customer is affected.</p>",
      customerSummary: "Some fixture streams are interrupted.", customerAction: "none", status: "investigating", impact: "degraded",
    }).returning();
    await db.insert(alertServices).values({ alertId: alert.id, serviceId: service.id });
    await db.insert(alertUpdates).values({ alertId: alert.id, message: "<p>Latest fixture update with <a href=\"https://example.com/help\">attachment information</a>.</p>", status: "identified", customerSummary: "The fixture issue remains active.", customerAction: "unspecified", nextUpdateAt: new Date(Date.now() - 60_000) });
    await db.update(serviceAlerts).set({ status: "identified" }).where(eq(serviceAlerts.id, alert.id));
    await db.insert(contentNotifications).values({ userId: userIds[0], category: "alerts", referenceId: alert.id, message: "Fixture update" });
    const fixture = { serviceId: service.id, serviceName, alertId: alert.id, roleIds, userIds, accounts, password };
    await mkdir("generated-artifacts", { recursive: true });
    await writeFile(filename, JSON.stringify(fixture, null, 2), { mode: 0o600 });
    console.log(`Created isolated information fixtures; browser setup is in ${filename}.`);
  }
} finally { await pool.end(); }
