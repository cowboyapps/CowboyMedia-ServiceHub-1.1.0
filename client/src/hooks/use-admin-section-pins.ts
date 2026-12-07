import { useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/queryClient";
import { adminSectionPinsSchema, adminSectionIdSchema, MAX_ADMIN_SECTION_PINS } from "@shared/admin-section-pins";

export { MAX_ADMIN_SECTION_PINS };
export const adminSectionPinsKey = (userId: string) =>
  `servicehub:admin-section-pins:v1:${encodeURIComponent(userId)}`;

function parsePins(raw: string | null): string[] {
  const value: unknown = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((key): key is string => typeof key === "string"))]
    .slice(0, MAX_ADMIN_SECTION_PINS);
}

// Local preferences remain the default. Account sync requires explicit opt-in.
export function useAdminSectionPins(userId: string | undefined) {
  const [saved, setSaved] = useState<{
    userId?: string;
    keys: string[];
    error: string | null;
    enabled: boolean;
    busy: boolean;
    loaded: boolean;
  }>({ keys: [], error: null, enabled: false, busy: false, loaded: false });
  const currentUser = useRef(userId);
  currentUser.current = userId;
  const revision = useRef(0);
  const writing = useRef(false);

  useEffect(() => {
    let disposed = false;
    writing.current = false;
    ++revision.current;
    if (!userId) {
      setSaved({ keys: [], error: null, enabled: false, busy: false, loaded: false });
      return;
    }
    const storageKey = adminSectionPinsKey(userId);
    let localKeys: string[] = [];
    let localError: string | null = null;
    try {
      localKeys = parsePins(window.localStorage.getItem(storageKey));
    } catch {
      localError = "Saved shortcuts could not be loaded in this browser.";
    }
    setSaved({ userId, keys: localKeys, error: localError, enabled: false, busy: true, loaded: false });
    const loadAccount = async () => {
      if (writing.current) return;
      const requestRevision = ++revision.current;
      try {
        const response = await apiRequest("GET", "/api/admin/section-pins");
        const value = adminSectionPinsSchema.parse(await response.json());
        if (disposed || currentUser.current !== userId || revision.current !== requestRevision) return;
        let storageError: string | null = null;
        if (value.enabled) {
          try {
            window.localStorage.setItem(storageKey, JSON.stringify(value.pins));
          } catch {
            storageError = "Account shortcuts loaded, but this browser could not keep an offline copy.";
          }
        }
        setSaved(previous => ({
          userId, keys: value.enabled ? value.pins : previous.keys,
          enabled: value.enabled, busy: false, loaded: true,
          error: storageError ?? (value.enabled ? null : previous.error),
        }));
      } catch {
        if (disposed || currentUser.current !== userId || revision.current !== requestRevision) return;
        setSaved(previous => ({
          ...previous, busy: false,
          error: "Account shortcut sync is unavailable. Your browser shortcuts are still available. Retry by returning to this window.",
        }));
      }
    };
    void loadAccount();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== null) return;
      // Synced preferences are authoritative; storage events never upload data.
      setSaved(previous => {
        if (previous.enabled) return previous;
        try {
          return { ...previous, keys: parsePins(window.localStorage.getItem(storageKey)) };
        } catch {
          return { ...previous, error: "Saved shortcuts could not be loaded in this browser." };
        }
      });
      void loadAccount();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void loadAccount();
    };
    const invalidatePendingSave = () => { ++revision.current; };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", loadAccount);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      disposed = true;
      invalidatePendingSave();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", loadAccount);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId]);

  const persist = async (keys: string[], enabled: boolean) => {
    if (!userId || currentUser.current !== userId || saved.userId !== userId || saved.busy || writing.current) return;
    const requestRevision = ++revision.current;
    const next = [...new Set(keys)].flatMap(id => {
      const parsed = adminSectionIdSchema.safeParse(id);
      return parsed.success ? [parsed.data] : [];
    }).slice(0, MAX_ADMIN_SECTION_PINS);
    writing.current = true;
    setSaved(previous => ({ ...previous, busy: true }));
    let accountSaved = false;
    try {
      if (enabled || saved.enabled) {
        await apiRequest("PUT", "/api/admin/section-pins", { enabled, pins: next });
        accountSaved = true;
      }
      if (currentUser.current !== userId || revision.current !== requestRevision) return;
      // The account save has succeeded even if browser storage is blocked.
      if (enabled || saved.enabled) {
        setSaved({ userId, keys: next, enabled, busy: false, loaded: true, error: null });
      }
      window.localStorage.setItem(adminSectionPinsKey(userId), JSON.stringify(next));
      setSaved({
        userId, keys: next, enabled, busy: false, loaded: saved.loaded || enabled,
        error: saved.loaded || enabled ? null : saved.error,
      });
    } catch {
      if (currentUser.current !== userId || revision.current !== requestRevision) return;
      setSaved(previous => ({
        ...previous, busy: false,
        error: accountSaved
          ? "Account preference saved, but this browser could not keep an offline copy."
          : enabled || saved.enabled
          ? "Shortcuts could not be saved to your account. Please try again."
          : "Shortcuts could not be saved. Allow browser storage and try again.",
      }));
    } finally {
      if (currentUser.current === userId && revision.current === requestRevision) writing.current = false;
    }
  };

  // Do not expose the previous account's choices during an identity transition.
  return {
    pinnedKeys: saved.userId === userId ? saved.keys : [],
    pinsError: saved.userId === userId ? saved.error : null,
    syncEnabled: saved.userId === userId && saved.enabled,
    pinsBusy: saved.userId !== userId || saved.busy,
    syncAvailable: saved.userId === userId && saved.loaded,
    savePins: (keys: string[]) => { void persist(keys, saved.enabled); },
    setSyncEnabled: (enabled: boolean) => { void persist(saved.keys, enabled); },
  };
}
