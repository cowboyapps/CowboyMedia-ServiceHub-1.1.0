/** A bounded, read-only projection of resolved timeline events. */
export const DASHBOARD_RESOLUTION_LIMIT = 8;

export type AlertResolution = {
  alertId: string;
  updateId: string | null;
  message: string | null;
  resolvedAt: Date | string | null;
};
