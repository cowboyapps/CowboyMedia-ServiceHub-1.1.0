import { and, eq } from "drizzle-orm";
import { streamexecLinks, type StreamexecLink } from "@shared/schema";
import { db } from "./db";

export type StreamexecPatch = Partial<Omit<StreamexecLink, "userId">>;

export interface StreamexecStore {
  get(userId: string): Promise<StreamexecLink | undefined>;
  save(userId: string, patch: StreamexecPatch): Promise<void>;
  /** Deletes the key only if it is still the one StreamExec rejected. */
  clearKey(userId: string, linkKey: string): Promise<void>;
}

export const streamexecStore: StreamexecStore = {
  async get(userId) {
    const [row] = await db.select().from(streamexecLinks).where(eq(streamexecLinks.userId, userId));
    return row;
  },
  async save(userId, patch) {
    await db.insert(streamexecLinks).values({ userId, ...patch })
      .onConflictDoUpdate({ target: streamexecLinks.userId, set: patch });
  },
  async clearKey(userId, linkKey) {
    await db.update(streamexecLinks).set({ linkKey: null, linkedAt: null })
      .where(and(eq(streamexecLinks.userId, userId), eq(streamexecLinks.linkKey, linkKey)));
  },
};
