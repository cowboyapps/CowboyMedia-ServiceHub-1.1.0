import { randomBytes } from "crypto";
import type { Express, Request, Response, RequestHandler } from "express";
import {
  STREAMEXEC_ORIGIN, connectUrl, callStreamexec, streamexecConfig,
  type StreamexecCall, type StreamexecConfig, type StreamexecResponse,
} from "./streamexec";
import type { StreamexecStore } from "./streamexec-store";

export interface StreamexecDeps {
  store: StreamexecStore;
  getUser: (id: string) => Promise<{ whmcsClientId?: number | null; whmcsLinkedAt?: Date | null } | undefined>;
  /** The email WHMCS holds for this client, or null if WHMCS cannot answer. */
  getWhmcsEmail: (clientId: number) => Promise<string | null>;
  call?: StreamexecCall;
  config?: () => StreamexecConfig | null;
}

const STATE_TTL_MS = 30 * 60 * 1000;
const EMAIL_RETRY_MS = 60 * 60 * 1000;
const SIGN_IN_OFF_MS = 5 * 60 * 1000;

const hasError = (r: StreamexecResponse, code: string) => JSON.stringify(r.data ?? null).includes(code);
const isNotLinked = (r: StreamexecResponse) => r.status === 401 && hasError(r, "not_linked");

export function registerStreamexecRoutes(app: Express, requireAuth: RequestHandler, deps: StreamexecDeps) {
  const call = deps.call ?? callStreamexec;
  const config = deps.config ?? streamexecConfig;
  const { store } = deps;
  let signInOffUntil = 0;

  const report = (what: string, status: number) => console.error(`[streamexec] ${what} failed (HTTP ${status})`);

  async function linkByEmail(userId: string, cfg: StreamexecConfig): Promise<void> {
    const row = await store.get(userId);
    if (row?.linkKey || row?.emailLinkBlocked) return;
    if (row?.emailLinkTriedAt && Date.now() - row.emailLinkTriedAt.getTime() < EMAIL_RETRY_MS) return;
    const user = await deps.getUser(userId);
    if (!user?.whmcsClientId) return;
    // Never the ServiceHub profile email: signup does not confirm it.
    const email =
      (user.whmcsLinkedAt ? await store.provenWhmcsEmail(userId, user.whmcsClientId, user.whmcsLinkedAt) : null) ??
      (await deps.getWhmcsEmail(user.whmcsClientId));
    if (!email) {
      // Don't make every page load wait on a WHMCS that can't answer.
      await store.save(userId, { emailLinkTriedAt: new Date() });
      return;
    }
    const result = await call("/api/connect/link-by-email", {
      body: { client_id: cfg.appId, client_secret: cfg.appSecret, email },
    });
    if (result.status === 200 && typeof result.data?.link_key === "string") {
      await store.save(userId, {});
      await store.saveKeyIfNone(userId, result.data.link_key);
    } else if (result.status === 409) {
      await store.save(userId, { emailLinkBlocked: true });
    } else if (result.status === 404) {
      await store.save(userId, { emailLinkTriedAt: new Date() });
    } else if (result.status !== 403) {
      report("link by email", result.status);
    }
  }

  async function read(req: Request, res: Response, path: string, key: "services" | "invoices") {
    res.set("Cache-Control", "no-store");
    const cfg = config();
    if (!cfg) return res.json({ state: "unconfigured" });
    const userId = req.session.userId!;
    if (!(await store.get(userId))?.linkKey) {
      await linkByEmail(userId, cfg).catch(() => report("link by email", 0));
    }
    const linkKey = (await store.get(userId))?.linkKey;
    if (!linkKey) return res.json({ state: "disconnected" });
    const result = await call(path, { linkKey, appSecret: cfg.appSecret });
    if (isNotLinked(result)) {
      await store.clearKey(userId, linkKey);
      return res.json({ state: "disconnected" });
    }
    if (result.status === 429) return res.json({ state: "rate_limited" });
    if (result.status !== 200 || !Array.isArray(result.data?.[key])) {
      report(key, result.status);
      return res.json({ state: "unavailable" });
    }
    res.json({
      state: "ok",
      currency: result.data.currency ?? "USD",
      [key]: result.data[key],
      signIn: Date.now() >= signInOffUntil,
    });
  }

  const handle = (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler => (req, res) => {
    fn(req, res).catch(() => {
      report(req.path, 0);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    });
  };

  app.get("/api/streamexec/status", requireAuth, handle(async (req, res) => {
    const row = await store.get(req.session.userId!);
    res.json({ configured: !!config(), connected: !!row?.linkKey });
  }));
  app.get("/api/streamexec/services", requireAuth, handle((req, res) => read(req, res, "/api/connect/services", "services")));
  app.get("/api/streamexec/invoices", requireAuth, handle((req, res) => read(req, res, "/api/connect/invoices", "invoices")));

  app.post("/api/streamexec/connect", requireAuth, handle(async (req, res) => {
    const cfg = config();
    if (!cfg) return res.status(503).json({ message: "Account connection isn't available yet." });
    const state = randomBytes(32).toString("hex");
    await store.save(req.session.userId!, { connectState: state, connectStateExpiresAt: new Date(Date.now() + STATE_TTL_MS) });
    res.json({ url: connectUrl(cfg.appId, state) });
  }));

  app.post("/api/streamexec/callback", requireAuth, handle(async (req, res) => {
    const cfg = config();
    if (!cfg) return res.json({ result: "unavailable" });
    const userId = req.session.userId!;
    const { state, code, error } = req.body ?? {};
    const row = await store.get(userId);
    if (!row?.connectState || row.connectState !== state ||
        !row.connectStateExpiresAt || row.connectStateExpiresAt.getTime() < Date.now()) {
      return res.json({ result: "bad_state" });
    }
    await store.save(userId, { connectState: null, connectStateExpiresAt: null });
    if (error) return res.json({ result: "cancelled" });
    if (typeof code !== "string" || !code) return res.json({ result: "expired" });
    const result = await call("/api/connect/token", {
      body: { client_id: cfg.appId, client_secret: cfg.appSecret, code },
    });
    if (result.status === 200 && typeof result.data?.link_key === "string") {
      await store.save(userId, { linkKey: result.data.link_key, linkedAt: new Date(), emailLinkBlocked: false });
      return res.json({ result: "connected" });
    }
    if (result.status === 400) return res.json({ result: "expired" });
    report("code swap", result.status);
    res.json({ result: "unavailable" });
  }));

  app.post("/api/streamexec/sign-in", requireAuth, handle(async (req, res) => {
    res.set("Cache-Control", "no-store");
    const cfg = config();
    if (!cfg) return res.json({ result: "unavailable" });
    const { to, invoiceId } = req.body ?? {};
    let body: Record<string, string>;
    if (typeof invoiceId === "string" && invoiceId) body = { invoice_id: invoiceId };
    else if (to === "services" || to === "invoices" || to === "order") body = { to };
    else return res.status(400).json({ message: "Invalid request." });
    const userId = req.session.userId!;
    const linkKey = (await store.get(userId))?.linkKey;
    if (!linkKey) return res.json({ result: "not_linked" });
    const result = await call("/api/connect/sign-in", { body, linkKey, appSecret: cfg.appSecret });
    const url = result.data?.url;
    if (result.status === 200 && typeof url === "string" && url.startsWith(`${STREAMEXEC_ORIGIN}/`)) {
      return res.json({ result: "ok", url });
    }
    if (isNotLinked(result)) {
      await store.clearKey(userId, linkKey);
      return res.json({ result: "not_linked" });
    }
    if (result.status === 409 && hasError(result, "not_joined")) {
      return res.json({ result: "ok", url: `${STREAMEXEC_ORIGIN}/sign-up` });
    }
    if (result.status === 403 && hasError(result, "sign_in_off")) {
      signInOffUntil = Date.now() + SIGN_IN_OFF_MS;
      return res.json({ result: "sign_in_off" });
    }
    if (result.status === 404 && hasError(result, "invoice_not_found")) return res.json({ result: "invoice_not_found" });
    if (result.status === 429) return res.json({ result: "rate_limited" });
    report("sign-in", result.status);
    res.json({ result: "unavailable" });
  }));
}
