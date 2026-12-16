export const GENERAL_SERVICE_UPDATE_ID = "general";
export const GENERAL_SERVICE_UPDATE_LABEL = "General Service Update";

export function isGeneralServiceUpdate(serviceId: string | null | undefined): boolean {
  return serviceId === GENERAL_SERVICE_UPDATE_ID;
}

export function resolveServiceUpdateLabel(
  serviceId: string,
  lookupName: (id: string) => string | undefined,
  fallback = "Unknown Service",
): string {
  if (isGeneralServiceUpdate(serviceId)) return GENERAL_SERVICE_UPDATE_LABEL;
  return lookupName(serviceId) || fallback;
}

export function selectServiceUpdateRecipients<
  T extends { role: string; subscribedServices?: string[] | null },
>(users: T[], serviceId: string): T[] {
  if (isGeneralServiceUpdate(serviceId)) {
    return users.filter((u) => u.role === "customer");
  }
  return users.filter(
    (u) => u.role === "customer" && !!u.subscribedServices?.includes(serviceId),
  );
}
