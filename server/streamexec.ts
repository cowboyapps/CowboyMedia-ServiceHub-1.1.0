// Server-only client for the StreamExec billing connection. The app secret and
// customer link keys are used here and must never be logged or sent to a browser.
export const STREAMEXEC_ORIGIN = "https://login.cowboymedia.net";
export const STREAMEXEC_RETURN_URL = "https://cowboyhub.app/";

export interface StreamexecConfig {
  appId: string;
  appSecret: string;
}

export function streamexecConfig(): StreamexecConfig | null {
  const appId = process.env.STREAMEXEC_APP_ID?.trim();
  const appSecret = process.env.STREAMEXEC_APP_SECRET?.trim();
  return appId && appSecret ? { appId, appSecret } : null;
}

export function connectUrl(appId: string, state: string): string {
  const query = new URLSearchParams({ client_id: appId, redirect_uri: STREAMEXEC_RETURN_URL, state });
  return `${STREAMEXEC_ORIGIN}/connect?${query}`;
}

export interface StreamexecResponse {
  /** 0 when StreamExec could not be reached. */
  status: number;
  data: any;
}

export type StreamexecCall = (
  path: string,
  options?: { body?: unknown; linkKey?: string; appSecret?: string },
) => Promise<StreamexecResponse>;

export const callStreamexec: StreamexecCall = async (path, options = {}) => {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.linkKey) headers.Authorization = `Bearer ${options.linkKey}`;
  if (options.appSecret) headers["X-App-Secret"] = options.appSecret;
  try {
    const response = await fetch(`${STREAMEXEC_ORIGIN}${path}`, {
      method: options.body === undefined ? "GET" : "POST",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    return { status: response.status, data: await response.json().catch(() => null) };
  } catch {
    return { status: 0, data: null };
  }
};
