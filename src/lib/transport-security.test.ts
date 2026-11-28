// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  HSTS_MAX_AGE_SECONDS,
  MIN_TLS_VERSION,
  hardeningHeaders,
  hostWithoutPort,
  httpsRedirectTarget,
  isLocalHost,
  tlsVersionAtLeast,
} from "./transport-security";

describe("TLS 1.2+ in-transit floor", () => {
  it("accepts TLS 1.2 and higher", () => {
    for (const version of ["1.2", "1.3", "TLSv1.2", "TLSv1.3", "TLS 1.2", "1.10"]) {
      expect(tlsVersionAtLeast(version)).toBe(true);
    }
  });
  it("rejects anything below the floor and unreadable values", () => {
    for (const version of ["1.0", "1.1", "TLSv1.0", "TLSv1.1", "SSLv3", "ssl3", "", "unknown", null, undefined, 1.2]) {
      expect(tlsVersionAtLeast(version)).toBe(false);
    }
  });
  it("honours an explicit minimum", () => {
    expect(tlsVersionAtLeast("1.2", "1.3")).toBe(false);
    expect(tlsVersionAtLeast("1.3", "1.3")).toBe(true);
    expect(MIN_TLS_VERSION).toBe("1.2");
  });
});

describe("in-transit hardening headers", () => {
  it("pins HSTS for at least one year with subdomains on secure responses", () => {
    const hsts = hardeningHeaders(true)["Strict-Transport-Security"] ?? "";
    const maxAge = Number(/max-age=(\d+)/.exec(hsts)?.[1] ?? "0");
    expect(maxAge).toBeGreaterThanOrEqual(HSTS_MAX_AGE_SECONDS);
    expect(HSTS_MAX_AGE_SECONDS).toBeGreaterThanOrEqual(31_536_000);
    expect(hsts).toContain("includeSubDomains");
  });
  it("never claims HSTS over an insecure origin", () => {
    expect(hardeningHeaders(false)["Strict-Transport-Security"]).toBeUndefined();
  });
  it("always refuses MIME sniffing and limits referrer leakage", () => {
    for (const secure of [true, false]) {
      const headers = hardeningHeaders(secure);
      expect(headers["X-Content-Type-Options"]).toBe("nosniff");
      expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    }
  });
});

describe("plaintext traffic moved to HTTPS", () => {
  it("redirects a public plaintext request to the same https URL", () => {
    expect(httpsRedirectTarget("http://app.example.com/policies?x=1", "http", "app.example.com")).toBe(
      "https://app.example.com/policies?x=1",
    );
    expect(httpsRedirectTarget("http://app.example.com:80/", "http", "app.example.com:80")).toBe("https://app.example.com/");
  });
  it("leaves local development and already-secure traffic alone", () => {
    expect(httpsRedirectTarget("http://localhost:8080/demo", "http", "localhost:8080")).toBeNull();
    expect(httpsRedirectTarget("http://127.0.0.1:8080/", "http", "127.0.0.1:8080")).toBeNull();
    expect(httpsRedirectTarget("https://app.example.com/", "https", "app.example.com")).toBeNull();
    expect(httpsRedirectTarget("http://app.example.com/", null, "app.example.com")).toBeNull();
    expect(httpsRedirectTarget("not a url", "http", "app.example.com")).toBeNull();
  });
  it("recognises local hosts including bracketed IPv6", () => {
    expect(hostWithoutPort("[::1]:8080")).toBe("[::1]");
    expect(hostWithoutPort("app.example.com:8080")).toBe("app.example.com");
    expect(isLocalHost("[::1]:8080")).toBe(true);
    expect(isLocalHost("aegis.internal.local")).toBe(true);
    expect(isLocalHost("app.example.com")).toBe(false);
  });
});
