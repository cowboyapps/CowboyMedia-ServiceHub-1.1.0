import { useEffect, useState } from "react";

export const MAX_ADMIN_SECTION_PINS = 6;
export const adminSectionPinsKey = (userId: string) =>
  `servicehub:admin-section-pins:v1:${encodeURIComponent(userId)}`;

function parsePins(raw: string | null): string[] {
  const value: unknown = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((key): key is string => typeof key === "string"))]
    .slice(0, MAX_ADMIN_SECTION_PINS);
}

// Preferences are local to this browser and keyed by identity, never by role.
// Only explicit user edits write storage; loading auth cannot overwrite pins.
export function useAdminSectionPins(userId: string | undefined) {
  const [saved, setSaved] = useState<{
    userId?: string;
    keys: string[];
    error: string | null;
  }>({ keys: [], error: null });

  useEffect(() => {
    if (!userId) {
      setSaved({ keys: [], error: null });
      return;
    }
    const storageKey = adminSectionPinsKey(userId);
    const load = () => {
      try {
        setSaved({ userId, keys: parsePins(window.localStorage.getItem(storageKey)), error: null });
      } catch {
        setSaved({ userId, keys: [], error: "Saved shortcuts could not be loaded in this browser." });
      }
    };
    load();
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [userId]);

  const savePins = (keys: string[]) => {
    if (!userId) return;
    try {
      const next = [...new Set(keys)].slice(0, MAX_ADMIN_SECTION_PINS);
      window.localStorage.setItem(adminSectionPinsKey(userId), JSON.stringify(next));
      setSaved({ userId, keys: next, error: null });
    } catch {
      setSaved((previous) => ({
        userId,
        keys: previous.userId === userId ? previous.keys : [],
        error: "Shortcuts could not be saved. Allow browser storage and try again.",
      }));
    }
  };

  // Do not expose the previous account's choices during an identity transition.
  return {
    pinnedKeys: saved.userId === userId ? saved.keys : [],
    pinsError: saved.userId === userId ? saved.error : null,
    savePins,
  };
}
