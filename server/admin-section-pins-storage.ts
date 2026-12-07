import { eq } from "drizzle-orm";
import { adminSectionPinPreferences } from "@shared/schema";
import { db } from "./db";
import type { AdminSectionPinsStore } from "./admin-section-pins";
import { adminSectionIdSchema, MAX_ADMIN_SECTION_PINS } from "@shared/admin-section-pins";

export const adminSectionPinsStore: AdminSectionPinsStore = {
  async get(userId) {
    const [row] = await db.select().from(adminSectionPinPreferences)
      .where(eq(adminSectionPinPreferences.userId, userId));
    const pins = [...new Set(row?.pins ?? [])].flatMap(id => {
      const parsed = adminSectionIdSchema.safeParse(id);
      return parsed.success ? [parsed.data] : [];
    }).slice(0, MAX_ADMIN_SECTION_PINS);
    return row ? { enabled: row.enabled, pins }
      : { enabled: false, pins: [] };
  },
  async set(userId, value) {
    await db.insert(adminSectionPinPreferences).values({ userId, ...value })
      .onConflictDoUpdate({ target: adminSectionPinPreferences.userId, set: value });
  },
};
