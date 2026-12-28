// StreamExec sends the customer back to "/?code=…&state=…". Capture that as soon
// as the app loads (it must survive a sign-in) and take it out of the address bar.
const STORAGE_KEY = "streamexecReturn";

export interface StreamexecReturn {
  state: string;
  code?: string;
  error?: string;
}

if (typeof window !== "undefined" && window.location?.pathname === "/") {
  const params = new URLSearchParams(window.location.search);
  const state = params.get("state");
  const code = params.get("code");
  const error = params.get("error");
  if (state && (code || error)) {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ state, code: code ?? undefined, error: error ?? undefined }));
    window.history.replaceState(null, "", "/");
  }
}

export function takeStreamexecReturn(): StreamexecReturn | null {
  const raw = sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  sessionStorage.removeItem(STORAGE_KEY);
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
