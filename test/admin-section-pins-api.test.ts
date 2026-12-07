import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type session from "express-session";
import type { AddressInfo } from "node:net";
import { createAdminSectionPinsHandlers } from "../server/admin-section-pins";
import { createRequireAdmin } from "../server/require-permission";
import type { AdminSectionPins } from "../shared/admin-section-pins";

test("shortcut API uses only session identity, validates IDs, and denies revoked staff and customers", async () => {
  const rows = new Map<string, AdminSectionPins>();
  const roles = new Map([["a", "admin"], ["b", "master_admin"], ["c", "customer"]]);
  let failStore = false;
  const handlers = createAdminSectionPinsHandlers({
    async get(id) {
      if (failStore) throw new Error("offline");
      return rows.get(id) ?? { enabled: false, pins: [] };
    },
    async set(id, value) {
      if (failStore) throw new Error("offline");
      rows.set(id, value);
    },
  });
  const guard = createRequireAdmin({
    async getUser(id) {
      const role = roles.get(id);
      return role ? { role } : undefined;
    },
  });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.session = { userId: req.header("x-test-user") } as session.Session & Partial<session.SessionData>;
    next();
  });
  app.get("/pins", guard, handlers.get);
  app.put("/pins", guard, handlers.put);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/pins`;
  async function request(user?: string, body?: unknown) {
    return fetch(url, {
      method: body ? "PUT" : "GET",
      headers: { "Content-Type": "application/json", ...(user ? { "x-test-user": user } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  try {
    for (const user of [undefined, "c", "missing"]) {
      assert.equal((await request(user)).status, user ? 403 : 401);
      assert.equal((await request(user, { enabled: true, pins: ["news"] })).status, user ? 403 : 401);
    }
    assert.deepEqual(await (await request("a")).json(), { enabled: false, pins: [] });
    assert.equal((await request("a", { enabled: true, pins: ["news"] })).status, 200);
    assert.equal((await request("b", { enabled: true, pins: ["services"] })).status, 200);
    assert.deepEqual(await (await request("a")).json(), { enabled: true, pins: ["news"] });
    assert.deepEqual(await (await request("b")).json(), { enabled: true, pins: ["services"] });
    for (const body of [
      { enabled: true, pins: ["news"], userId: "b" },
      { enabled: true, pins: ["https://example.com"] },
      { enabled: true, pins: ["news", "news"] },
      { enabled: true, pins: ["news", "users", "services", "alerts", "logs", "monitoring", "messages"] },
      { enabled: "yes", pins: [] },
      { enabled: true, pins: [123] },
      { pins: ["news"] },
    ]) assert.equal((await request("a", body)).status, 400);
    assert.deepEqual(rows.get("b"), { enabled: true, pins: ["services"] });
    roles.set("a", "customer");
    assert.equal((await request("a")).status, 403);
    assert.equal((await request("a", { enabled: true, pins: [] })).status, 403);
    assert.deepEqual(rows.get("a"), { enabled: true, pins: ["news"] });
    assert.equal((await request("b", { enabled: false, pins: ["services"] })).status, 200);
    assert.deepEqual(rows.get("b"), { enabled: false, pins: [] });
    failStore = true;
    assert.equal((await request("b")).status, 500);
    assert.equal((await request("b", { enabled: true, pins: [] })).status, 500);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
