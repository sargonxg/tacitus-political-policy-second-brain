import { getRuntimeApiBaseUrl } from "@/lib/runtime-config";
import { getClientTraceContext } from "./client-context";
import type { ApiRequestError, NetworkError } from "./client";

export interface ClientErrorLogOptions {
  silent?: boolean;
}

/** Structured payload for client-side error logging (explicit context). */
export function apiErrorLogPayload(
  err: ApiRequestError,
  context: { url?: string } = {},
): Record<string, unknown> {
  const trace = getClientTraceContext();
  const payload: Record<string, unknown> = {
    status: err.status,
    code: err.code ?? null,
    message: err.message || "(no message)",
    retryable: err.details?.retryable ?? null,
    source: err.details?.source ?? null,
    diagnostics: err.details?.diagnostics ?? null,
    request_id: err.details?.request_id ?? null,
    traceparent: trace.traceparent ?? null,
    trace_id: trace.trace_id ?? null,
  };
  if (context.url) {
    payload.url = context.url;
  }
  return payload;
}

/** Log API errors at the correct level with full backend context. */
export function logClientApiError(
  err: ApiRequestError,
  options: ClientErrorLogOptions & { url?: string } = {},
): void {
  const payload = apiErrorLogPayload(err, { url: options.url });
  if (options.silent) {
    console.debug("[edgequake] API probe failed", payload);
    return;
  }
  // WHY console.warn (not console.error): Next.js dev promotes console.error
  // to a full-screen overlay. React Query and hooks handle failures via
  // isError/toast — logging must stay visible in devtools without hijacking
  // the page (same policy as network errors and 4xx responses).
  if (err.status >= 500) {
    console.warn("[edgequake] API server error", payload);
  } else if (err.status >= 400) {
    console.warn("[edgequake] API client error", payload);
  }
}

/** Log transport failures (no HTTP response) with trace context.
 *
 * WHY console.warn (not console.error): Next.js dev promotes console.error
 * to a full-screen error overlay, which crashes the dashboard whenever the
 * backend is briefly unavailable (cold start, restart, network blip). The
 * underlying failure is still thrown to callers — they decide UX via
 * React Query's `isError` / retry policies. console.warn keeps the failure
 * visible in devtools without hijacking the page.
 */
export function logClientNetworkError(
  err: NetworkError,
  options: ClientErrorLogOptions = {},
): void {
  const trace = getClientTraceContext();
  const payload = {
    message: err.message,
    code: "NETWORK_ERROR",
    source: "webui_client",
    apiBase: getRuntimeApiBaseUrl() || "(relative via dev proxy)",
    traceparent: trace.traceparent,
    trace_id: trace.trace_id,
  };
  if (options.silent) {
    console.debug("[edgequake] Network probe failed", payload);
    return;
  }
  console.warn("[edgequake] Network error", payload);
}

