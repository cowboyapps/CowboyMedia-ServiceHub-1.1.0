import { and, eq, isNull } from "drizzle-orm";
import { streamexecLinks, whmcsLinkVerifications, type StreamexecLink } from "@shared/schema";
import { db } from "./db";

export type StreamexecPatch = Partial<Omit<StreamexecLink, "userId">>;

export interface StreamexecStore {
  get(userId: string): Promise<StreamexecLink | undefined>;
  save(userId: string, patch: StreamexecPatch): Promise<void>;
  /** Deletes the key only if it is still the one StreamExec rejected. */
  clearKey(userId: string, linkKey: string): Promise<void>;
  /** Saves a key only if the user has none, so it never replaces a newer connect. */
  saveKeyIfNone(userId: string, linkKey: string): Promise<void>;
  /** The email this user proved they own when self-linking WHMCS. */
  provenWhmcsEmail(userId: string, clientId: number, linkedAt: Date): Promise<string | null>;
}

export const streamexecStore: StreamexecStore = {
  async get(userId) {
    const [row] = await db.select().from(streamexecLinks).where(eq(streamexecLinks.userId, userId));
    return row;
  },
  async save(userId, patch) {
    const insert = db.insert(streamexecLinks).values({ userId, ...patch });
    if (Object.keys(patch).length === 0) await insert.onConflictDoNothing();
    else await insert.onConflictDoUpdate({ target: streamexecLinks.userId, set: patch });
  },
  async clearKey(userId, linkKey) {
    await db.update(streamexecLinks).set({ linkKey: null, linkedAt: null })
      .where(and(eq(streamexecLinks.userId, userId), eq(streamexecLinks.linkKey, linkKey)));
  },
  async saveKeyIfNone(userId, linkKey) {
    await db.update(streamexecLinks).set({ linkKey, linkedAt: new Date() })
      .where(and(eq(streamexecLinks.userId, userId), isNull(streamexecLinks.linkKey)));
  },
  async provenWhmcsEmail(userId, clientId, linkedAt) {
    const rows = await db.select().from(whmcsLinkVerifications).where(and(
      eq(whmcsLinkVerifications.userId, userId),
      eq(whmcsLinkVerifications.whmcsClientId, clientId),
    ));
    // A code is also marked consumed when it expires or fails, so only trust the
    // one consumed at the moment the account was linked.
    const match = rows.find((row) => row.consumedAt && Math.abs(row.consumedAt.getTime() - linkedAt.getTime()) < 10_000);
    return match?.email ?? null;
  },
};
