// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptField, encryptField, saveEncryptedField, type EncryptedField } from "./field-encryption.server";

const context = { scope: "org:test-a", table: "credentials", rowId: "test-row", field: "provider_key" };
const plaintext = "test-only-provider-credential";

beforeEach(() => {
  // Non-production fixtures only. Never read or print the real configured key.
  vi.stubEnv("AEGIS_FIELD_ENCRYPTION_KEY", "test-fixture-not-a-production-key-".repeat(3));
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("server AES-256-GCM field protection", () => {
  it("imports a non-exportable 256-bit AES key", async () => {
    const imported = vi.spyOn(crypto.subtle, "importKey");
    await encryptField(plaintext, context);
    const call = imported.mock.calls[0];
    if (!call) throw new Error("Encryption did not import a key");
    expect((call[1] as ArrayBuffer).byteLength).toBe(32);
    expect(call[2]).toEqual({ name: "AES-GCM" });
    expect(call[3]).toBe(false);
  });
  it("round-trips each recoverable secret category using AES-256-GCM", async () => {
    for (const field of ["provider_key", "receipt_signing_key", "customer_secret"]) {
      const binding = { ...context, field };
      const encrypted = await encryptField(plaintext, binding);
      expect(encrypted.algorithm).toBe("AES-256-GCM");
      expect(Buffer.from(encrypted.iv, "base64")).toHaveLength(12);
      expect(Buffer.from(encrypted.ciphertext, "base64")).toHaveLength(Buffer.byteLength(plaintext) + 16);
      expect(JSON.stringify(encrypted)).not.toContain(plaintext);
      expect(await decryptField(encrypted, binding)).toBe(plaintext);
    }
  });
  it("uses a fresh IV and ciphertext for every save", async () => {
    const a = await encryptField(plaintext, context);
    const b = await encryptField(plaintext, context);
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });
  it("rejects ciphertext and authentication tag tampering", async () => {
    const encrypted = await encryptField(plaintext, context);
    for (const index of [0, Buffer.from(encrypted.ciphertext, "base64").length - 1]) {
      const bytes = Buffer.from(encrypted.ciphertext, "base64");
      const byte = bytes[index];
      if (byte === undefined) throw new Error("Missing fixture byte");
      bytes[index] = byte ^ 1;
      await expect(decryptField({ ...encrypted, ciphertext: bytes.toString("base64") }, context)).rejects.toThrow("Could not decrypt sensitive field");
    }
  });
  for (const field of ["scope", "table", "rowId", "field"] as const) {
    it(`rejects ciphertext moved to a different ${field}`, async () => {
      const encrypted = await encryptField(plaintext, context);
      await expect(decryptField(encrypted, { ...context, [field]: "different" })).rejects.toThrow("Could not decrypt sensitive field");
    });
  }
  it("rejects missing and wrong encryption keys without fallback", async () => {
    const encrypted = await encryptField(plaintext, context);
    vi.stubEnv("AEGIS_FIELD_ENCRYPTION_KEY", "different-test-fixture-".repeat(4));
    await expect(decryptField(encrypted, context)).rejects.toThrow("Could not decrypt sensitive field");
    vi.stubEnv("AEGIS_FIELD_ENCRYPTION_KEY", "");
    const persist = vi.fn();
    await expect(saveEncryptedField(plaintext, context, persist)).rejects.toThrow("Could not encrypt sensitive field");
    expect(persist).not.toHaveBeenCalled();
  });
  it("rejects plaintext, unknown versions, invalid IVs and malformed ciphertext", async () => {
    const encrypted = await encryptField(plaintext, context);
    for (const value of [plaintext, null, { ...encrypted, version: 2 }, { ...encrypted, keyId: "unknown" }, { ...encrypted, iv: "AA==" }, { ...encrypted, ciphertext: "not base64" }]) {
      await expect(decryptField(value, context)).rejects.toThrow("Could not decrypt sensitive field");
    }
  });
  it("persists only ciphertext and decrypts the serialized stored envelope", async () => {
    let stored = "";
    const persist = vi.fn(async (encrypted: EncryptedField) => { stored = JSON.stringify(encrypted); return { id: "saved" }; });
    expect(await saveEncryptedField(plaintext, context, persist)).toEqual({ id: "saved" });
    expect(stored).not.toContain(plaintext);
    expect(await decryptField(JSON.parse(stored), context)).toBe(plaintext);
  });
  it("never logs plaintext, and sanitizes persistence failures", async () => {
    const spies = [vi.spyOn(console, "log"), vi.spyOn(console, "warn"), vi.spyOn(console, "error"), vi.spyOn(console, "debug"), vi.spyOn(console, "info")];
    const encrypted = await encryptField(plaintext, context);
    await decryptField(encrypted, context);
    await expect(saveEncryptedField(plaintext, context, async () => { throw new Error(plaintext); })).rejects.toThrow("Could not save encrypted sensitive field");
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
  it("rejects oversized UTF-8 secrets before persistence", async () => {
    const persist = vi.fn();
    await expect(saveEncryptedField("é".repeat(12_289), context, persist)).rejects.toThrow();
    expect(persist).not.toHaveBeenCalled();
  });
});