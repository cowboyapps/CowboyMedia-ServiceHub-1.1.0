import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { randomUUID } from "node:crypto";
import { createIdempotencyMiddleware, getPublishingOutcome } from "../server/idempotency";
import { publishOnce, UncertainPublishingError, publishingFeedback } from "../client/src/lib/publishing";

test("publishing middleware replays the saved response without a second post and isolates users", async () => {
  const app = express();
  const userId = `publish-test-${randomUUID()}`;
  const key = randomUUID();
  let writes = 0;
  app.use((req, _res, next) => { req.session = { userId } as any; next(); });
  app.post("/post", createIdempotencyMiddleware({ scope: "publishing", writeFlag: "publishingWriteAttempted" }), (_req, res) => {
    res.locals.publishingWriteAttempted = true; writes++;
    res.json({ id: "saved", publishing: { saved: true, notifications: "requested" } });
  });
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));
  try {
    const port = (server.address() as { port: number }).port;
    const request = () => fetch(`http://127.0.0.1:${port}/post`, { method: "POST", headers: { "Idempotency-Key": key } });
    const first = await (await request()).json();
    const again = await (await request()).json();
    assert.deepEqual(again, first);
    assert.equal(writes, 1);
    assert.equal((await getPublishingOutcome(userId, key)).state, "done");
    assert.equal((await getPublishingOutcome("other-user", key)).state, "unknown");
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    const { db } = await import("../server/db");
    const { sql } = await import("drizzle-orm");
    await db.execute(sql`DELETE FROM idempotency_keys WHERE scoped_key = ${`${userId}:publishing:${key}`}`);
    const { pool } = await import("../server/db"); await pool.end();
  }
});

test("publishing feedback uses the saved server outcome rather than later form edits", () => {
  assert.match(publishingFeedback({ publishing: { saved: true, notifications: "requested", warnings: [] } }, true), /requested.*not confirmed/);
  assert.match(publishingFeedback({ publishing: { saved: true, notifications: "suppressed", warnings: [] } }, false), /suppressed/);
  assert.match(publishingFeedback({ publishing: { saved: true, notifications: "incomplete", warnings: [] } }), /do not publish a duplicate/);
});

test("a lost response checks the saved result without repeating the write", async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = async (path, init) => {
    calls.push(init?.method ?? "GET");
    if (init?.method === "POST") throw new TypeError("connection lost");
    assert.match(String(path), /publishing\/key/);
    return Response.json({ state: "done", status: 200, body: { id: "saved" } });
  };
  try {
    assert.equal((await publishOnce("POST", "/post", "{}", "key")).id, "saved");
    assert.deepEqual(calls, ["POST", "GET"]);
  } finally { globalThis.fetch = original; }
});

test("malformed responses also check the saved result and never repeat the write", async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = async (_path, init) => {
    calls.push(init?.method ?? "GET");
    if (init?.method === "POST") return new Response("<html>connection interrupted</html>", { status: 200 });
    return new Response("not JSON", { status: 200 });
  };
  try {
    await assert.rejects(() => publishOnce("POST", "/post", "{}", "key"), UncertainPublishingError);
    assert.deepEqual(calls, ["POST", "GET"]);
    calls.length = 0;
    globalThis.fetch = async (_path, init) => {
      calls.push(init?.method ?? "GET");
      return init?.method === "POST" ? Response.json({}) : Response.json({ state: "done", status: 200, body: { id: "saved" } });
    };
    assert.equal((await publishOnce("POST", "/post", "{}", "key")).id, "saved");
    assert.deepEqual(calls, ["POST", "GET"]);
  } finally { globalThis.fetch = original; }
});

test("uncertain outcomes remain locked and a rejected message is not silently retried", async () => {
  const original = globalThis.fetch;
  let posts = 0;
  globalThis.fetch = async (_path, init) => {
    if (init?.method === "POST") { posts++; throw new TypeError("connection lost"); }
    return Response.json({ state: "pending" });
  };
  try {
    await assert.rejects(() => publishOnce("POST", "/post", "{}", "key"), UncertainPublishingError);
    assert.equal(posts, 1);
    globalThis.fetch = async () => Response.json({ message: "Message required" }, { status: 400 });
    await assert.rejects(() => publishOnce("POST", "/post", "{}", "key"), /Message required/);
  } finally { globalThis.fetch = original; }
});
