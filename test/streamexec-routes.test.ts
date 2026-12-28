import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { registerStreamexecRoutes } from "../server/streamexec-routes";
import type { StreamexecStore } from "../server/streamexec-store";
import type { StreamexecCall } from "../server/streamexec";
import { isSensitiveBodyPath } from "../server/request-log";

async function setup(replies: Record<string, { status: number; data: any }>, options: { row?: any; user?: any; proven?: string | null } = {}) {
  const rows = new Map<string, any>();
  if (options.row) rows.set("u1", { userId: "u1", ...options.row });
  const calls: { path: string; options: any }[] = [];
  const store: StreamexecStore = {
    async get(id) { return rows.get(id); },
    async save(id, patch) { rows.set(id, { userId: id, ...rows.get(id), ...patch }); },
    async clearKey(id, key) { if (rows.get(id)?.linkKey === key) rows.get(id).linkKey = null; },
    async saveKeyIfNone(id, key) { if (!rows.get(id).linkKey) rows.get(id).linkKey = key; },
    async provenWhmcsEmail() { return options.proven ?? null; },
  };
  const call: StreamexecCall = async (path, opts) => {
    calls.push({ path, options: opts });
    return replies[path] ?? { status: 0, data: null };
  };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as any).session = { userId: "u1" }; next(); });
  registerStreamexecRoutes(app, (_req, _res, next) => next(), {
    store, call,
    config: () => ({ appId: "app", appSecret: "topsecret" }),
    getUser: async () => options.user,
  });
  const server = app.listen(0);
  const port = (server.address() as any).port;
  const request = async (path: string, body?: unknown) => {
    const res = await fetch(`http://127.0.0.1:${port}/api/streamexec/${path}`, body === undefined ? {} : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const text = await res.text();
    assert.doesNotMatch(text, /topsecret|shl_/, "secrets must never reach the browser");
    return JSON.parse(text);
  };
  const close = async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); };
  return { request, rows, calls, close };
}

const services = { status: 200, data: { currency: "USD", services: [{ id: "1" }] } };

test("connect saves a state, and only that state can swap the code", async () => {
  const t = await setup({ "/api/connect/token": { status: 200, data: { link_key: "shl_new" } } });
  const url = new URL((await t.request("connect", {})).url);
  assert.equal(url.origin + url.pathname, "https://login.cowboymedia.net/connect");
  assert.equal(url.searchParams.get("redirect_uri"), "https://cowboyhub.app/");
  assert.equal((await t.request("callback", { state: "wrong", code: "c" })).result, "bad_state");
  assert.equal(t.calls.length, 0);
  const state = url.searchParams.get("state");
  assert.equal((await t.request("callback", { state, code: "c" })).result, "connected");
  assert.equal(t.rows.get("u1").linkKey, "shl_new");
  assert.equal((await t.request("callback", { state, code: "c" })).result, "bad_state");
  await t.close();
});

test("not_linked deletes the key; other 401s keep it", async () => {
  const gone = await setup({ "/api/connect/services": { status: 401, data: { error: "not_linked" } } }, { row: { linkKey: "shl_a" } });
  assert.equal((await gone.request("services")).state, "disconnected");
  assert.equal(gone.rows.get("u1").linkKey, null);
  await gone.close();
  const badSecret = await setup({ "/api/connect/services": { status: 401, data: { error: "invalid_client" } } }, { row: { linkKey: "shl_a" } });
  assert.equal((await badSecret.request("services")).state, "unavailable");
  assert.equal(badSecret.rows.get("u1").linkKey, "shl_a");
  await badSecret.close();
});

test("only a stored, confirmed email is used to link", async () => {
  for (const proven of ["proven@example.com", null]) {
    const t = await setup(
      { "/api/connect/link-by-email": { status: 200, data: { link_key: "shl_e" } }, "/api/connect/services": services },
      { user: { whmcsClientId: 5, whmcsLinkedAt: new Date() }, proven },
    );
    assert.equal((await t.request("services")).state, proven ? "ok" : "disconnected");
    if (proven) assert.equal((t.calls[0].options.body as any).email, proven);
    else assert.equal(t.calls.length, 0);
    await t.close();
  }
});

test("409 and 404 fall back to Connect without retrying, and unlinked users are not sent", async () => {
  for (const status of [409, 404]) {
    const t = await setup({ "/api/connect/link-by-email": { status, data: {} } }, { user: { whmcsClientId: 5, whmcsLinkedAt: new Date() }, proven: "a@example.com" });
    assert.equal((await t.request("services")).state, "disconnected");
    assert.equal((await t.request("invoices")).state, "disconnected");
    assert.equal(t.calls.length, 1);
    await t.close();
  }
  const none = await setup({}, { user: {} });
  assert.equal((await none.request("services")).state, "disconnected");
  assert.equal(none.calls.length, 0);
  await none.close();
});

test("sign-in returns a one-time url, handles not_joined, and hides buttons when off", async () => {
  const replies: any = { "/api/connect/sign-in": { status: 409, data: { error: "not_joined" } }, "/api/connect/services": services };
  const t = await setup(replies, { row: { linkKey: "shl_a" } });
  assert.equal((await t.request("sign-in", { to: "order" })).url, "https://login.cowboymedia.net/sign-up");
  replies["/api/connect/sign-in"] = { status: 200, data: { url: "https://login.cowboymedia.net/connect/open?ticket=1" } };
  assert.equal((await t.request("sign-in", { invoiceId: "9" })).result, "ok");
  assert.deepEqual(t.calls.at(-1)!.options.body, { invoice_id: "9" });
  replies["/api/connect/sign-in"] = { status: 403, data: { error: "sign_in_off" } };
  assert.equal((await t.request("sign-in", { to: "services" })).result, "sign_in_off");
  assert.equal((await t.request("services")).signIn, false);
  await t.close();
});

test("StreamExec response bodies are never logged", () => {
  assert.equal(isSensitiveBodyPath("/api/streamexec/services"), true);
});
