interface ReadStore {
  getAlertUpdates(id: string): Promise<{ id: string }[]>;
  getUnreadContentEvents(userId: string, category: string): Promise<{ id: string; referenceId: string | null }[]>;
  markContentNotificationsRead(userId: string, category: string, ids?: string[]): Promise<void>;
}
export async function markContentReadSnapshot(store: ReadStore, userId: string, body: {
  category: string; notificationIds: unknown; referenceId?: unknown; observedUpdateId?: unknown;
}) {
  const { category, notificationIds, referenceId, observedUpdateId } = body;
  if (!Array.isArray(notificationIds) || notificationIds.length > 1000 || notificationIds.some(id => typeof id !== "string")) {
    return { status: 400, message: "Invalid notification snapshot" };
  }
  let ids: string[] = notificationIds;
  if (category === "alerts") {
    if (typeof referenceId !== "string") return { status: 400, message: "Alert reference is required" };
    const updates = await store.getAlertUpdates(referenceId);
    if ((updates[0]?.id ?? null) !== (observedUpdateId ?? null)) return { status: 409, message: "A newer alert update is available" };
    const events = await store.getUnreadContentEvents(userId, category);
    const eligible = new Set(events.filter(event => event.referenceId === referenceId).map(event => event.id));
    ids = ids.filter(id => eligible.has(id));
  }
  await store.markContentNotificationsRead(userId, category, ids);
  return { status: 200, message: "Read snapshot saved" };
}
