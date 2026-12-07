// Service-alert admin routes, extracted from the monolithic registerRoutes() in
// server/routes.ts so they can be mounted on a throwaway Express app and driven
// over HTTP in tests. The motivating bug class — a route that mutates alert
// coverage but forgets to recompute + broadcast the affected services' status —
// can only be caught by exercising the route boundary, which was impossible
// while these handlers lived inline. All side-effecting collaborators (storage,
// broadcast, notification fan-out) are injected via AlertRouteDeps so tests can
// pass spies and assert the recompute/broadcast orchestration fires per path.

import type { Express, Request, Response, NextFunction, RequestHandler } from "express";
import type { Service } from "@shared/schema";
import { getParam } from "./http-params";
import { recomputeForCoveredServices, recomputeForServiceChange } from "./alert-status";
import { getErrorMessage } from "./error-utils";
import { stripHtmlPreserveBreaks, htmlToPlainTextInline } from "@shared/html-text";
import { alertSeverityLabel } from "@shared/severity";
import { incidentInformationSchema } from "@shared/incident-information";
import { composeAlertCreated, composeAlertUpdate, composeAlertResolved, type TelegramCategory } from "./telegram";
import {
  composeAlertCreated as composeDiscordAlertCreated,
  composeAlertUpdate as composeDiscordAlertUpdate,
  composeAlertResolved as composeDiscordAlertResolved,
} from "./discord";

export interface AlertRouteDeps {
  sanitizeRichText?: (html: string) => string;
  storage: typeof import("./storage").storage;
  broadcast: (data: any) => void;
  saveUploadedFile: (file: any) => Promise<string>;
  parseServiceIds: (raw: any) => string[];
  logActivity: (category: string, action: string, opts: any) => void;
  customerWantsPush: (user: any, categoryKey: string, severity?: string | null) => boolean;
  customerWantsEmail: (user: any, categoryKey: string, severity?: string | null) => boolean;
  customerWantsInApp: (user: any, categoryKey: string) => boolean;
  sendPushToUser: (userId: string, payload: any, notif?: any) => Promise<any> | any;
  sendTemplatedEmail: (to: string, template: string, vars: any, name?: string) => Promise<any> | any;
  fireDiscordForServices: (services: Service[], payload: any) => void;
  fireTelegram: (text: string, category?: TelegramCategory) => void;
  getBaseUrl: (req: Request) => string;
  notifyServiceSubscribers: (
    serviceId: string,
    event: "status" | "incident" | "resolved",
    vars: {
      service_name: string;
      alert_title: string;
      alert_description?: string;
      impact_label?: string;
      severity_label?: string;
      resolve_message?: string;
    },
    baseUrl: string,
  ) => Promise<void> | void;
}

export interface AlertRouteMiddleware {
  // Mirrors server/routes.ts requirePermission(viewPerm, managePerm) → RequestHandler.
  // Generic-over-P so route-param inference survives this middleware on the
  // injected routes (see server/routes.ts for the rationale).
  requirePermission: (
    viewPerm: string,
    managePerm?: string,
  ) => <P>(req: Request<P>, res: Response, next: NextFunction) => unknown;
  // Mirrors multer's instance: upload.single(field) → RequestHandler.
  upload: { single: (field: string) => RequestHandler };
}

// Whitelists shared by the create / edit / post-update routes. Severity keys
// the push/email preference checks and the UI badge; impact feeds the
// service-status recompute and customer-facing labels — arbitrary strings in
// either would propagate to customers.
const VALID_SEVERITIES = ["info", "warning", "critical"];
const VALID_IMPACTS = ["operational", "degraded", "outage", "maintenance"];
// Post-update lifecycle statuses (mirrors the admin UI's ALERT_ACTIVE_STATUSES
// + terminal "resolved"). The status lands in alert_updates AND the alert row,
// so a garbage string would surface in the timeline and could leave an alert
// permanently "active" with a nonsense label.
const VALID_UPDATE_STATUSES = ["investigating", "identified", "monitoring", "resolved"];
// Statuses an alert may be BORN with (mirrors the admin UI's create form,
// which only offers the active lifecycle stages). "resolved" is excluded —
// resolving is a lifecycle action (post-update / resolve routes) that also
// stamps resolvedAt; letting create persist "resolved" would produce a
// resolved row with no resolvedAt (the exact drift called out in replit.md).
const VALID_CREATE_STATUSES = ["investigating", "identified", "monitoring"];

// Register the six service-alert admin routes on `app`. Pulled out of
// registerRoutes() verbatim; the only change is that collaborators are reached
// through the injected `deps`/`middleware` rather than module/closure scope.
export function registerAlertRoutes(
  app: Express,
  middleware: AlertRouteMiddleware,
  deps: AlertRouteDeps,
): void {
  const { requirePermission, upload } = middleware;
  // Generic-over-P wrapper so route-param inference survives the multer
  // middleware (see the matching helper in server/routes.ts for the rationale).
  const withUpload = (field: string) => {
    const handler = upload.single(field);
    return <P>(req: Request<P>, res: Response, next: NextFunction): void => {
      handler(req as Request, res, next);
    };
  };
  const {
    storage,
    broadcast,
    saveUploadedFile,
    parseServiceIds,
    logActivity,
    customerWantsPush,
    customerWantsEmail,
    customerWantsInApp,
    sendPushToUser,
    sendTemplatedEmail,
    fireDiscordForServices,
    fireTelegram,
    getBaseUrl,
    notifyServiceSubscribers,
  } = deps;

  // Dependencies the alert-status orchestration (server/alert-status.ts) needs:
  // recompute a service's derived status, then broadcast it to connected clients.
  const alertStatusDeps = {
    recompute: (serviceId: string) => storage.recomputeServiceStatus(serviceId),
    broadcast: (message: { type: "service_updated"; serviceId: string }) => broadcast(message),
  };

  const information = (body: Record<string, unknown>) => {
    if (!["customerSummary", "customerAction", "customerActionDetail", "nextUpdateAt"].some(key => body[key] !== undefined)) return {};
    const nullable = (value: unknown) => value === "" || value == null ? null : value;
    const parsed = incidentInformationSchema.parse({
      customerSummary: nullable(body.customerSummary),
      customerAction: nullable(body.customerAction),
      customerActionDetail: nullable(body.customerActionDetail),
      nextUpdateAt: nullable(body.nextUpdateAt),
    });
    return { ...parsed, nextUpdateAt: parsed.nextUpdateAt ? new Date(parsed.nextUpdateAt) : null };
  };
  const text = (value: unknown) => deps.sanitizeRichText?.(String(value ?? "")) ?? String(value ?? "");
  const notificationWarning = (res: Response, message: string) => {
    res.locals.notificationWarnings ??= [];
    if (!res.locals.notificationWarnings.includes(message)) res.locals.notificationWarnings.push(message);
  };
  const notifyPush = async (res: Response, ...args: Parameters<typeof sendPushToUser>) => {
    try {
      const result = await sendPushToUser(...args);
      if (result?.status === "failed") notificationWarning(res, "Some push requests failed. Content is saved; check notification logs rather than reposting.");
    } catch { notificationWarning(res, "Some push requests failed. Content is saved; check notification logs rather than reposting."); }
  };
  // After a database write, notification/recompute errors must not turn a
  // successful publication into an invitation to post the same message again.
  const failure = (res: Response, error: unknown) => {
    if (res.locals.savedContent) return res.status(200).json({
      ...res.locals.savedContent,
      publishing: { saved: true, notifications: "incomplete", warnings: ["Content was saved, but some follow-up work failed. Check notification logs and service status; do not repost."] },
    });
    return res.status(500).json({ message: getErrorMessage(error) });
  };
  app.use("/api/admin/alerts", (req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => {
      if (res.locals.savedContent && !body.publishing) {
        const warnings: string[] = res.locals.notificationWarnings ?? [];
        body = { ...body, publishing: { saved: true, notifications: req.body?.silent === true || req.body?.silent === "true" ? "suppressed" : warnings.length ? "incomplete" : "requested", warnings } };
      }
      return json(body);
    };
    next();
  });

  app.post("/api/admin/alerts", requirePermission("alerts.view", "alerts.manage"), withUpload("image"), async (req, res) => {
    try {
      const info = information(req.body);
      if (!text(req.body.title).trim() || !htmlToPlainTextInline(text(req.body.description)).trim()) return res.status(400).json({ message: "Title and description are required" });
      const imageUrl = req.file ? await saveUploadedFile(req.file) : undefined;
      const { sendPush, sendEmail, serviceImpact, serviceIds: rawServiceIds, silent: rawSilent } = req.body;
      const parsedSendPush = sendPush === "false" ? false : sendPush !== false;
      const parsedSendEmail = sendEmail === "false" ? false : sendEmail !== false;
      const silent = rawSilent === "true" || rawSilent === true;
      // Explicit field-by-field pick (mirrors the PATCH edit route): the insert
      // payload is built ONLY from the fields a create is allowed to set.
      // Server-owned columns — id, createdAt, resolvedAt, postmortemHtml,
      // postmortemPublishedAt, postmortemAuthorId — can never be injected by a
      // crafted request, because nothing from req.body is spread into it.
      const alertData: Record<string, any> = {};
      if (req.body.title !== undefined) alertData.title = req.body.title;
      if (req.body.description !== undefined) alertData.description = text(req.body.description);
      if (req.body.severity !== undefined) alertData.severity = req.body.severity;
      if (req.body.status !== undefined) alertData.status = req.body.status;
      if (imageUrl) alertData.imageUrl = imageUrl;
      const serviceIds = parseServiceIds(rawServiceIds);
      if (serviceIds.length === 0) {
        return res.status(400).json({ message: "At least one service is required" });
      }
      // Same whitelist as the edit route: an arbitrary severity string would
      // poison the severity-keyed push/email preference checks and the UI
      // badge. Absent severity is fine (schema defaults to "warning"), but a
      // present invalid value is a client bug — reject loudly.
      if (alertData.severity !== undefined) {
        if (typeof alertData.severity !== "string" || !VALID_SEVERITIES.includes(alertData.severity)) {
          return res.status(400).json({ message: "Invalid severity. Must be one of: info, warning, critical" });
        }
      }
      // Impact feeds service-status recompute and customer-facing labels, so
      // only whitelisted values may be persisted. Only a truly absent field
      // falls back to the long-standing "degraded" default; any provided value
      // (including "" or null) must match the whitelist or the request is
      // rejected.
      const impact = serviceImpact === undefined ? "degraded" : serviceImpact;
      if (typeof impact !== "string" || !VALID_IMPACTS.includes(impact)) {
        return res.status(400).json({ message: "Invalid impact. Must be one of: operational, degraded, outage, maintenance" });
      }
      alertData.impact = impact;
      // Status whitelist: without this gate an arbitrary `status` string would
      // land on the alert row — poisoning the "active alerts" filters and
      // timeline labels. Absent status is fine (schema defaults to
      // "investigating"), but a present invalid value is a client bug — reject
      // loudly.
      if (alertData.status !== undefined) {
        if (typeof alertData.status !== "string" || !VALID_CREATE_STATUSES.includes(alertData.status)) {
          return res.status(400).json({ message: "Invalid status. Must be one of: investigating, identified, monitoring" });
        }
      }
      res.locals.publishingWriteAttempted = true;
      const alert = await storage.createAlert({ ...alertData, ...info } as Parameters<typeof storage.createAlert>[0], serviceIds);
      res.locals.savedContent = alert;
      // Recompute each covered service's status so a shared service keeps its
      // most-severe active impact rather than being clobbered by this one.
      await recomputeForCoveredServices(alert.serviceIds, alertStatusDeps);
      const coveredServices = (await Promise.all(alert.serviceIds.map(sid => storage.getService(sid)))).filter((s): s is Service => !!s);
      const serviceNames = coveredServices.map(s => s.name);
      const serviceNameDisplay = serviceNames.length > 0 ? serviceNames.join(", ") : "Service";
      const impactLabel = impact === "outage" ? "Outage" : impact === "maintenance" ? "Maintenance" : "Degraded Performance";
      logActivity("alert", "alert_created", { actorId: req.session.userId!, targetId: alert.id, targetType: "alert", summary: `Alert created${silent ? " (silently)" : ""}: ${alert.title} (${serviceNameDisplay} — ${impactLabel})`, details: JSON.stringify({ title: alert.title, description: alert.description, severity: alert.severity, services: serviceNames, impact, silent }) });
      broadcast({ type: "new_alert", alert });
      // Silent create: status + timeline + activity log + realtime refresh still
      // happen above, but skip every customer-facing notification channel below.
      if (silent) {
        console.log(`[Alert Create] Alert ${alert.id} created silently — notifications suppressed`);
        return res.json(alert);
      }
      const allUsers = await storage.getAllUsers();
      const subscribers = allUsers.filter(u => u.id !== req.session.userId && u.subscribedServices?.some(sid => alert.serviceIds.includes(sid)));
      console.log(`[Alert Create] Alert ${alert.id} — sendPush=${parsedSendPush}, ${subscribers.length} subscriber(s)`);
      for (const u of subscribers) {
        if (parsedSendPush && customerWantsPush(u, "service_alert", alert.severity)) {
          await notifyPush(res, u.id, {
            title: `[${alertSeverityLabel(alert.severity)}] ${serviceNameDisplay}: ${impactLabel}`,
            body: alert.title,
            url: `/alerts/${alert.id}`,
            tag: `alert-${alert.id}`,
            resourceLabel: `${serviceNameDisplay} alert: ${alert.title}`,
            rollupNoun: "updates",
          }, u.role === "customer" ? { type: "alert", referenceType: "alert", referenceId: alert.id } : undefined);
        }
        if (parsedSendEmail && u.email && customerWantsEmail(u, "service_alert", alert.severity)) {
          await sendTemplatedEmail(u.email, "customer_service_alert", {
            alert_title: `${serviceNameDisplay}: ${impactLabel}`,
            alert_description: `${alert.title}\n\n${stripHtmlPreserveBreaks(alert.description)}`,
            severity_label: alertSeverityLabel(alert.severity),
            customer_name: u.fullName,
          }, u.fullName);
        }
      }
      const subIds = subscribers.filter(u => customerWantsInApp(u, "service_alert")).map(u => u.id);
      await storage.createContentNotificationBulk(subIds, "alerts", `${serviceNameDisplay}: ${impactLabel} — ${alert.title}`, alert.id).catch(() => notificationWarning(res, "Some in-app notifications could not be saved. Do not repost."));
      fireDiscordForServices(coveredServices, composeDiscordAlertCreated({
        serviceNames,
        impact,
        severity: alert.severity,
        title: alert.title,
        description: alert.description,
        alertId: alert.id,
        baseUrl: getBaseUrl(req),
      }));
      fireTelegram(composeAlertCreated({
        serviceNames,
        impact,
        severity: alert.severity,
        title: alert.title,
        description: alert.description,
      }), "alert");
      for (const s of coveredServices) {
        void notifyServiceSubscribers(s.id, "incident", {
          service_name: s.name,
          alert_title: alert.title,
          alert_description: stripHtmlPreserveBreaks(alert.description),
          impact_label: impactLabel,
          severity_label: alertSeverityLabel(alert.severity),
        }, getBaseUrl(req));
      }
      res.json(alert);
    } catch (e) {
      if (e instanceof Error && e.name === "ZodError") return res.status(400).json({ message: "Invalid customer explanation or next-update time" });
      failure(res, e);
    }
  });

  // Editing an alert's core details (title/description/severity/covered services)
  // is a CORRECTION action and intentionally sends NO customer-facing
  // notifications — unlike create / post-update / resolve, which are the channels
  // for communicating new information (each notify-by-default with a "silent"
  // opt-out). Re-pinging every subscriber on a typo fix or wording tweak would be
  // spam and erode trust in alert notifications; admins who want to tell customers
  // about a change should "post an update" instead. So edits are inherently
  // silent and the edit form has no notification controls. If notifications are
  // ever added here, gate them behind a `silent` toggle (default OFF) exactly like
  // the other lifecycle routes for consistency.
  app.patch("/api/admin/alerts/:id", requirePermission("alerts.view", "alerts.manage"), withUpload("image"), async (req, res) => {
    try {
      const imageUrl = req.file ? await saveUploadedFile(req.file) : undefined;
      const data: Record<string, any> = {};
      if (req.body.title !== undefined) data.title = req.body.title;
      if (req.body.description !== undefined) data.description = req.body.description;
      if (req.body.severity !== undefined) {
        // Same whitelist as the post-update route: an arbitrary severity string
        // would poison the severity-keyed push/email preference checks and the
        // UI badge. Edits send severity explicitly, so an invalid value is a
        // client bug — reject loudly instead of silently ignoring.
        if (typeof req.body.severity !== "string" || !VALID_SEVERITIES.includes(req.body.severity)) {
          return res.status(400).json({ message: "Invalid severity. Must be one of: info, warning, critical" });
        }
        data.severity = req.body.severity;
      }
      if (imageUrl) data.imageUrl = imageUrl;
      if (req.body.removeImage === "true") data.imageUrl = null;
      const updated = await storage.updateAlert(getParam(req, "id"), data);
      if (!updated) return res.status(404).json({ message: "Alert not found" });
      if (req.body.serviceIds !== undefined) {
        const newServiceIds = parseServiceIds(req.body.serviceIds);
        if (newServiceIds.length === 0) {
          return res.status(400).json({ message: "At least one service is required" });
        }
        const previousServiceIds = updated.serviceIds;
        await storage.setAlertServices(getParam(req, "id"), newServiceIds);
        // Recompute every service that gained or lost this alert so statuses stay correct.
        await recomputeForServiceChange(previousServiceIds, newServiceIds, alertStatusDeps);
        const refreshed = await storage.getAlert(getParam(req, "id"));
        return res.json(refreshed ?? updated);
      }
      res.json(updated);
    } catch (e) {
      res.status(500).json({ message: getErrorMessage(e) });
    }
  });

  app.post("/api/admin/alerts/:id/updates", requirePermission("alerts.view", "alerts.manage"), withUpload("image"), async (req, res) => {
    try {
      const info = information(req.body);
      const existing = await storage.getAlert(getParam(req, "id"));
      if (!existing) return res.status(404).json({ message: "Alert not found" });
      if (existing.status === "resolved") return res.status(409).json({ message: "This alert is resolved. Create a new alert for a new incident." });
      const imageUrl = req.file ? await saveUploadedFile(req.file) : undefined;
      const { sendPush, sendEmail, serviceImpact, silent: rawSilent, severity: rawSeverity, ...updateData } = req.body;
      const parsedSendPush = sendPush === "false" ? false : sendPush !== false;
      const parsedSendEmail = sendEmail === "false" ? false : sendEmail !== false;
      const silent = rawSilent === "true" || rawSilent === true;
      // Optional severity change riding along with the update. "no_change" (or
      // absent/invalid) leaves the alert's severity untouched.
      const newSeverity = typeof rawSeverity === "string" && VALID_SEVERITIES.includes(rawSeverity) ? rawSeverity : null;
      // Status is required and must be one of the lifecycle values the UI
      // understands — reject anything else before any storage write.
      if (typeof updateData.status !== "string" || !VALID_UPDATE_STATUSES.includes(updateData.status)) {
        return res.status(400).json({ message: "Invalid status. Must be one of: investigating, identified, monitoring, resolved" });
      }
      updateData.message = text(updateData.message);
      if (!htmlToPlainTextInline(updateData.message).trim()) {
        if (!silent) return res.status(400).json({ message: "Message is required" });
        updateData.message = `<p>Status changed to ${updateData.status}.</p>`;
      }
      res.locals.publishingWriteAttempted = true;
      const update = await storage.createAlertUpdate({
        alertId: getParam(req, "id"),
        message: updateData.message,
        status: updateData.status,
        ...info,
        ...(imageUrl ? { imageUrl } : {}),
      });
      res.locals.savedContent = update;
      if (updateData.status === "resolved") {
        await storage.updateAlert(getParam(req, "id"), { status: "resolved", resolvedAt: new Date(), ...(newSeverity ? { severity: newSeverity } : {}) });
      } else {
        await storage.updateAlert(getParam(req, "id"), { status: updateData.status, ...(newSeverity ? { severity: newSeverity } : {}) });
      }
      broadcast({ type: "alert_update", alertId: req.params.id, update });
      logActivity("alert", updateData.status === "resolved" ? "alert_resolved" : "alert_updated", { actorId: req.session.userId!, targetId: req.params.id, targetType: "alert", summary: `Alert ${updateData.status === "resolved" ? "resolved" : "updated"}${silent ? " (silently)" : ""}: ${htmlToPlainTextInline(updateData.message || "").substring(0, 100)}`, details: JSON.stringify({ status: updateData.status, message: updateData.message, serviceImpact, silent, ...(newSeverity ? { severity: newSeverity } : {}) }) });
      const alert = await storage.getAlert(getParam(req, "id"));
      if (alert) {
        const isResolved = updateData.status === "resolved";
        const impactLabels: Record<string, string> = { operational: "Operational", degraded: "Degraded", outage: "Outage", maintenance: "Maintenance" };
        // Only whitelisted impacts may persist or surface in labels. Like the
        // severity rider above, "no_change" / absent / invalid all leave the
        // alert's impact untouched (post-updates use sentinels, so ignoring is
        // the established contract here — no 400).
        const hasImpactChange = !isResolved && typeof serviceImpact === "string" && VALID_IMPACTS.includes(serviceImpact);
        const impactLabel = hasImpactChange ? impactLabels[serviceImpact] : null;
        // Persist the new impact on the alert so status recompute reflects it for all covered services.
        if (hasImpactChange) {
          await storage.updateAlert(getParam(req, "id"), { impact: serviceImpact });
        }
        const coveredServices = (await Promise.all(alert.serviceIds.map(sid => storage.getService(sid)))).filter((s): s is Service => !!s);
        const serviceNames = coveredServices.map(s => s.name);
        const serviceName = serviceNames.length > 0 ? serviceNames.join(", ") : "Service";
        // Recompute each covered service's status (handles resolve → operational
        // and impact changes, while keeping shared services at their worst active impact).
        await recomputeForCoveredServices(alert.serviceIds, alertStatusDeps);
        // Silent update: status + timeline + activity log + realtime refresh still
        // happen above, but skip every customer-facing notification channel below
        // (silent overrides the resolve-forces-notify behaviour too).
        if (silent) {
          console.log(`[Alert Update] Alert ${req.params.id} updated silently — notifications suppressed`);
          return res.json(update);
        }
        const pushSeverityPrefix = `[${alertSeverityLabel(alert.severity)}] `;
        const pushTitle = isResolved
          ? `${pushSeverityPrefix}${serviceName}: Resolved — Now Operational`
          : impactLabel
            ? `${pushSeverityPrefix}${serviceName}: ${impactLabel} — ${alert.title}`
            : `${pushSeverityPrefix}${serviceName} Alert Update: ${alert.title}`;
        const emailTitle = isResolved
          ? `${serviceName}: Issue Resolved — Service Restored`
          : impactLabel
            ? `${serviceName}: ${impactLabel} — ${alert.title}`
            : `${serviceName} Update: ${alert.title}`;
        const allUsers = await storage.getAllUsers();
        const subscribers = allUsers.filter(u => u.id !== req.session.userId && u.subscribedServices?.some(sid => alert.serviceIds.includes(sid)));
        console.log(`[Alert Update] Alert ${req.params.id} — status=${updateData.status}, sendPush=${parsedSendPush}, ${subscribers.length} subscriber(s)`);
        for (const u of subscribers) {
          if ((parsedSendPush || isResolved) && customerWantsPush(u, "service_alert", alert.severity)) {
            await notifyPush(res, u.id, {
              title: pushTitle,
              body: htmlToPlainTextInline(updateData.message || ""),
              url: `/alerts/${req.params.id}`,
              tag: `alert-${req.params.id}`,
              resourceLabel: `${serviceName} alert: ${alert.title}`,
              rollupNoun: "updates",
            }, u.role === "customer" ? { type: "alert", referenceType: "alert", referenceId: req.params.id } : undefined);
          }
          if ((parsedSendEmail || isResolved) && u.email && customerWantsEmail(u, "service_alert", alert.severity)) {
            await sendTemplatedEmail(u.email, "customer_service_alert", {
              alert_title: emailTitle,
              alert_description: stripHtmlPreserveBreaks(updateData.message || ""),
              severity_label: alertSeverityLabel(alert.severity),
              customer_name: u.fullName,
            }, u.fullName);
          }
        }
        const subIds = subscribers.filter(u => customerWantsInApp(u, "service_alert")).map(u => u.id);
        const notifMsg = isResolved
          ? `${serviceName}: Resolved — ${alert.title}`
          : `${serviceName} Update: ${alert.title}`;
        await storage.createContentNotificationBulk(subIds, "alerts", notifMsg, alert.id).catch(() => notificationWarning(res, "Some in-app notifications could not be saved. Do not repost."));
        fireDiscordForServices(coveredServices, composeDiscordAlertUpdate({
          serviceNames,
          title: alert.title,
          status: updateData.status,
          message: updateData.message,
          impact: hasImpactChange ? serviceImpact : null,
          alertId: alert.id,
          baseUrl: getBaseUrl(req),
        }));
        fireTelegram(composeAlertUpdate({
          serviceNames,
          title: alert.title,
          status: updateData.status,
          message: updateData.message,
          impact: hasImpactChange ? serviceImpact : null,
        }), "alert");
        if (isResolved) {
          for (const s of coveredServices) {
            void notifyServiceSubscribers(s.id, "resolved", {
              service_name: s.name,
              alert_title: alert.title,
              resolve_message: stripHtmlPreserveBreaks(updateData.message || ""),
            }, getBaseUrl(req));
          }
        } else if (hasImpactChange) {
          for (const s of coveredServices) {
            void notifyServiceSubscribers(s.id, "status", {
              service_name: s.name,
              alert_title: alert.title,
              alert_description: stripHtmlPreserveBreaks(updateData.message || ""),
              impact_label: impactLabel || "",
              severity_label: alertSeverityLabel(alert.severity),
            }, getBaseUrl(req));
          }
        }
      }
      res.json(update);
    } catch (e) {
      if (e instanceof Error && e.name === "ZodError") return res.status(400).json({ message: "Invalid customer explanation or next-update time" });
      failure(res, e);
    }
  });

  app.patch("/api/admin/alerts/:alertId/updates/:updateId", requirePermission("alerts.view", "alerts.manage"), withUpload("image"), async (req, res) => {
    try {
      const imageUrl = req.file ? await saveUploadedFile(req.file) : undefined;
      const data: Record<string, any> = {};
      if (req.body.message !== undefined) data.message = req.body.message;
      if (imageUrl) data.imageUrl = imageUrl;
      if (req.body.removeImage === "true") data.imageUrl = null;
      const updated = await storage.updateAlertUpdate(getParam(req, "updateId"), data);
      if (!updated) return res.status(404).json({ message: "Alert update not found" });
      res.json(updated);
    } catch (e) {
      res.status(500).json({ message: getErrorMessage(e) });
    }
  });

  app.patch("/api/admin/alerts/:id/resolve", requirePermission("alerts.view", "alerts.manage"), withUpload("image"), async (req, res) => {
    try {
      const existing = await storage.getAlert(getParam(req, "id"));
      if (!existing) return res.status(404).json({ message: "Alert not found" });
      if (existing.status === "resolved") return res.status(409).json({ message: "This alert is already resolved. Refresh to see its saved history." });
      const imageUrl = req.file ? await saveUploadedFile(req.file) : undefined;
      const resolveMessage = text(req.body?.message || "Issue has been resolved.");
      const silent = req.body?.silent === "true" || req.body?.silent === true;
      res.locals.publishingWriteAttempted = true;
      // Preserve the original authored explanation for history. Customer views
      // suppress stale guidance on resolved incidents instead of deleting it.
      const updated = await storage.updateAlert(getParam(req, "id"), { status: "resolved", resolvedAt: new Date() });
      if (!updated) return res.status(404).json({ message: "Alert not found" });
      res.locals.savedContent = updated;
      await storage.createAlertUpdate({
        alertId: getParam(req, "id"),
        message: resolveMessage,
        status: "resolved",
        ...(imageUrl ? { imageUrl } : {}),
      });
      // Recompute each covered service: a shared service stays non-operational
      // if it still has another active alert.
      await recomputeForCoveredServices(updated.serviceIds, alertStatusDeps);
      const coveredServices = (await Promise.all(updated.serviceIds.map(sid => storage.getService(sid)))).filter((s): s is Service => !!s);
      const serviceNames = coveredServices.map(s => s.name);
      const serviceName = serviceNames.length > 0 ? serviceNames.join(", ") : "Service";
      logActivity("alert", "alert_resolved", { actorId: req.session.userId!, targetId: req.params.id, targetType: "alert", summary: `Alert resolved${silent ? " (silently)" : ""}: ${updated.title} (${serviceName})`, details: JSON.stringify({ title: updated.title, resolveMessage, services: serviceNames, silent }) });
      broadcast({ type: "alert_resolved", alertId: req.params.id });
      // Silent resolve: status + timeline + activity log + realtime refresh still
      // happen above, but skip every customer-facing notification channel below.
      if (silent) {
        console.log(`[Alert Resolve] Alert ${req.params.id} resolved silently — notifications suppressed`);
        return res.json(updated);
      }
      const allUsers = await storage.getAllUsers();
      const subscribers = allUsers.filter(u => u.id !== req.session.userId && u.subscribedServices?.some(sid => updated.serviceIds.includes(sid)));
      console.log(`[Alert Resolve] Alert ${req.params.id} — ${subscribers.length} subscriber(s) to notify`);
      for (const u of subscribers) {
        if (customerWantsPush(u, "service_alert", updated.severity)) {
          await notifyPush(res, u.id, {
            title: `[${alertSeverityLabel(updated.severity)}] ${serviceName}: Resolved — Now Operational`,
            body: `${updated.title} has been resolved. Service is back to operational.`,
            url: `/alerts/${req.params.id}`,
            tag: `alert-${req.params.id}`,
            resourceLabel: `${serviceName} alert: ${updated.title}`,
            rollupNoun: "updates",
          }, u.role === "customer" ? { type: "alert", referenceType: "alert", referenceId: req.params.id } : undefined);
        }
        if (u.email && customerWantsEmail(u, "service_alert", updated.severity)) {
          await sendTemplatedEmail(u.email, "customer_service_alert", {
            alert_title: `${serviceName}: Issue Resolved — Service Restored`,
            alert_description: `${updated.title} has been resolved. Service is back to operational.`,
            severity_label: alertSeverityLabel(updated.severity),
            customer_name: u.fullName,
          }, u.fullName);
        }
      }
      const subIds = subscribers.filter(u => customerWantsInApp(u, "service_alert")).map(u => u.id);
      await storage.createContentNotificationBulk(subIds, "alerts", `${serviceName}: Resolved — ${updated.title}`, updated.id).catch(() => notificationWarning(res, "Some in-app notifications could not be saved. Do not repost."));
      fireDiscordForServices(coveredServices, composeDiscordAlertResolved({
        serviceNames,
        title: updated.title,
        resolveMessage,
        alertId: updated.id,
        baseUrl: getBaseUrl(req),
      }));
      fireTelegram(composeAlertResolved({
        serviceNames,
        title: updated.title,
        resolveMessage,
      }), "alert");
      for (const s of coveredServices) {
        void notifyServiceSubscribers(s.id, "resolved", {
          service_name: s.name,
          alert_title: updated.title,
          resolve_message: stripHtmlPreserveBreaks(resolveMessage || ""),
        }, getBaseUrl(req));
      }
      res.json(updated);
    } catch (e) {
      failure(res, e);
    }
  });

  app.delete("/api/admin/alerts/:id", requirePermission("alerts.view", "alerts.manage"), async (req, res) => {
    try {
      // Capture the covered ids BEFORE deletion — the junction rows go away with the alert.
      const alertToDelete = await storage.getAlert(getParam(req, "id"));
      await storage.deleteAlert(getParam(req, "id"));
      await recomputeForCoveredServices(alertToDelete?.serviceIds || [], alertStatusDeps);
      logActivity("alert", "alert_deleted", { actorId: req.session.userId!, targetId: req.params.id, targetType: "alert", summary: `Alert deleted: ${alertToDelete?.title || req.params.id}` });
      res.json({ message: "Alert deleted" });
    } catch (e) {
      res.status(500).json({ message: getErrorMessage(e) });
    }
  });
}
