import { createMiddleware } from "@tanstack/react-start";

/** In-transit floor: TLS 1.2 or higher. */
export const MIN_TLS_VERSION = "1.2";
/** One year. Browsers that see this refuse plain http for the host afterwards. */
export const HSTS_MAX_AGE_SECONDS = 31_536_000;

const TLS_PREFIXES = ["TLSV", "TLS "];
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1", "0.0.0.0", "[::ffff:7f00:1]"]);

function parseVersion(raw: unknown): number[] | null {
  if (typeof raw !== "string") return null;
  let text = raw.trim().toUpperCase();
  for (const prefix of TLS_PREFIXES) {
    if (text.startsWith(prefix)) {
      text = text.slice(prefix.length);
      break;
    }
  }
  const parts = text.split(".").map((part) => Number.parseInt(part, 10));
  if (!parts.length || parts.some((part) => !Number.isFinite(part))) return null;
  return parts;
}

/** True only when `version` is readable and at or above the minimum. Unknown is not allowed. */
export function tlsVersionAtLeast(version: unknown, minimum: string = MIN_TLS_VERSION): boolean {
  const actual = parseVersion(version);
  const floor = parseVersion(minimum);
  if (!actual || !floor) return false;
  const length = Math.max(actual.length, floor.length);
  for (let index = 0; index < length; index += 1) {
    const a = actual[index] ?? 0;
    const b = floor[index] ?? 0;
    if (a !== b) return a > b;
  }
  return true;
}

/** Response headers that harden the connection. HSTS only goes out over a secure origin. */
export function hardeningHeaders(secure: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  };
  if (secure) {
    headers["Strict-Transport-Security"] = `max-age=${HSTS_MAX_AGE_SECONDS}; includeSubDomains; preload`;
  }
  return headers;
}

export function hostWithoutPort(host: string): string {
  const text = host.trim().toLowerCase();
  if (text.startsWith("[")) {
    const end = text.indexOf("]");
    return end === -1 ? text : text.slice(0, end + 1);
  }
  const colon = text.lastIndexOf(":");
  return colon === -1 ? text : text.slice(0, colon);
}

export function isLocalHost(host: string): boolean {
  const name = hostWithoutPort(host);
  return LOCAL_HOSTS.has(name) || name.endsWith(".localhost") || name.endsWith(".local");
}

/**
 * Plaintext public traffic is moved to HTTPS. Local development is left alone,
 * and a request whose URL is already https is never redirected (no loop).
 */
export function httpsRedirectTarget(rawUrl: string, forwardedProto: string | null, host: string): string | null {
  if (forwardedProto !== "http") return null;
  if (isLocalHost(host)) return null;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "http:") return null;
    url.protocol = "https:";
    url.port = "";
    return url.toString();
  } catch {
    return null;
  }
}

/** Cloudflare sets `cf.tlsVersion`; it is not controllable by the caller. */
function readTlsVersion(request: Request): string | null {
  const cf = (request as Request & { cf?: { tlsVersion?: unknown } }).cf;
  const value = cf?.tlsVersion;
  return typeof value === "string" ? value : null;
}

/**
 * Enforces the in-transit posture on every server request:
 * TLS 1.2+ floor, http -> https for public hosts, HSTS and hardening headers.
 */
export const transportSecurityMiddleware = createMiddleware().server(async ({ next, request }) => {
  if (new URL(request.url).pathname.startsWith("/lovable/")) return next();
  const tlsVersion = readTlsVersion(request);
  if (tlsVersion && !tlsVersionAtLeast(tlsVersion)) {
    return new Response(JSON.stringify({ error: `TLS ${MIN_TLS_VERSION} or higher is required` }), {
      status: 403,
      headers: { "content-type": "application/json", "cache-control": "no-store", ...hardeningHeaders(false) },
    });
  }

  const host = request.headers.get("host") ?? "";
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() ?? null;
  if ((request.method === "GET" || request.method === "HEAD") && forwardedProto === "http") {
    const target = httpsRedirectTarget(request.url, forwardedProto, host);
    if (target) return Response.redirect(target, 301);
  }

  const secure = forwardedProto === "https" || (forwardedProto === null && !isLocalHost(host));
  const result = await next();
  const response = result.response;
  const wanted = hardeningHeaders(secure);
  try {
    for (const [name, value] of Object.entries(wanted)) {
      if (!response.headers.has(name)) response.headers.set(name, value);
    }
    return result;
  } catch {
    // Immutable response headers: rebuild the response with the hardening set.
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(wanted)) {
      if (!headers.has(name)) headers.set(name, value);
    }
    const bodyless = response.status === 204 || response.status === 205 || response.status === 304;
    return { ...result, response: new Response(bodyless ? null : response.body, { status: response.status, statusText: response.statusText, headers }) };
  }
});
