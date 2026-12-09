import type { Request, Response } from "express";
import type { Service, User } from "@shared/schema";
import type { AlertResolution } from "@shared/dashboard-activity";
import { getErrorMessage } from "./error-utils";

type Deps = {
  getUser(id: string): Promise<User | undefined>;
  getAllServices(): Promise<Service[]>;
  getRecentAlertResolutions(serviceIds: string[]): Promise<AlertResolution[]>;
};

export function createAlertActivityHandler(deps: Deps) {
  return async (req: Request, res: Response) => {
    try {
      const user = await deps.getUser(req.session.userId!);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      const services = await deps.getAllServices();
      // Like the dashboard, missing/deleted subscriptions fall back to all services.
      const followed = services.filter(service => user.subscribedServices?.includes(service.id));
      res.json(await deps.getRecentAlertResolutions(followed.map(service => service.id)));
    } catch (error) {
      res.status(500).json({ message: getErrorMessage(error) });
    }
  };
}
