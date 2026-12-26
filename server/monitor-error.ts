const EXPLANATIONS: Record<string, string> = {
  ENOTFOUND: "DNS lookup failed",
  EAI_AGAIN: "DNS lookup temporarily failed",
  ECONNREFUSED: "connection refused",
  ECONNRESET: "connection reset",
  ETIMEDOUT: "connection timed out",
  ENETUNREACH: "network unreachable",
  EHOSTUNREACH: "host unreachable",
  UND_ERR_CONNECT_TIMEOUT: "connection timed out",
  UND_ERR_SOCKET: "connection closed unexpectedly",
  CERT_HAS_EXPIRED: "certificate expired",
  ERR_TLS_CERT_ALTNAME_INVALID: "certificate does not match the address",
};

/**
 * Node's fetch reports most network problems as "fetch failed" and keeps the
 * real reason in error.cause. Only the error code is used, never the raw
 * message, so addresses and credentials are not copied into outage history.
 */
export function describeFetchFailure(err: unknown): string {
  const error = err as { message?: string; cause?: { code?: unknown; errors?: { code?: unknown }[] } } | null | undefined;
  const base = error?.message || "Connection failed";
  // Trying several IP addresses yields an AggregateError with one code each.
  const codes = [error?.cause?.code, ...(error?.cause?.errors ?? []).map((e) => e?.code)]
    .filter((code): code is string => typeof code === "string" && /^[A-Z0-9_]+$/.test(code));
  if (codes.length === 0) return base;
  const details = Array.from(new Set(codes))
    .map((code) => (EXPLANATIONS[code] ? `${EXPLANATIONS[code]} [${code}]` : code));
  return `${base}: ${details.join(", ")}`;
}
