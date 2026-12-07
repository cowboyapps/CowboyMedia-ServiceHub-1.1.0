import type { Request, Response } from "express";
import { adminSectionPinsSchema, type AdminSectionPins } from "@shared/admin-section-pins";

export interface AdminSectionPinsStore {
  get(userId: string): Promise<AdminSectionPins>;
  set(userId: string, value: AdminSectionPins): Promise<void>;
}

// Mounted behind requireAdmin, which rechecks the signed-in user's live role.
export function createAdminSectionPinsHandlers(store: AdminSectionPinsStore) {
  return {
    get: async (req: Request, res: Response) => {
      try {
        res.json(await store.get(req.session.userId!));
      } catch {
        res.status(500).json({ message: "Account shortcuts could not be loaded." });
      }
    },
    put: async (req: Request, res: Response) => {
      const parsed = adminSectionPinsSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Choose up to six valid, unique admin shortcuts." });
      }
      const value = parsed.data.enabled ? parsed.data : { enabled: false, pins: [] };
      try {
        await store.set(req.session.userId!, value);
        res.json(value);
      } catch {
        res.status(500).json({ message: "Account shortcuts could not be saved. Try again." });
      }
    },
  };
}
