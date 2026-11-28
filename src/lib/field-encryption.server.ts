import { createServerOnlyFn } from "@tanstack/react-start";

/** Database format: ciphertext includes the 128-bit GCM authentication tag. */
export interface EncryptedField {
  version: 1;
  algorithm: "AES-256-GCM";
  keyId: "v1";
  iv: string;
  ciphertext: string;
}

/** Bind ciphertext to its tenant (or platform), row and field to prevent swaps. */
export interface FieldContext {
  scope: string;
  table: string;
  rowId: string;
  field: string;
}

const MAX_SECRET_BYTES = 24_576;
const encoder = new TextEncoder();

function associatedData(context: FieldContext) {
  const parts = [context.scope, context.table, context.rowId, context.field];
  if (parts.some((p) => typeof p !== "string" || !p || p.length > 200)) {
    throw new Error("Invalid encrypted field context");
  }
  return encoder.encode(JSON.stringify(["aegis-field", 1, "v1", ...parts]));
}

const encryptionKey = createServerOnlyFn(async () => {
  const secret = process.env["AEGIS_FIELD_ENCRYPTION_KEY"];
  if (!secret || secret.length < 64) throw new Error("Field encryption is not configured");
  // The secret manager generates high-entropy alphanumeric material. Hashing
  // converts it to exactly 256 key bits; no secret material is persisted here.
  const material = encoder.encode(secret);
  const digest = await crypto.subtle.digest("SHA-256", material);
  material.fill(0);
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
});

function encodeBase64(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

function decodeBase64(value: unknown, maxBytes: number) {
  if (typeof value !== "string" || value.length > Math.ceil(maxBytes / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error("Invalid encrypted field");
  }
  const result = Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
  if (result.length > maxBytes) throw new Error("Invalid encrypted field");
  return result;
}

/** Server-only. Encrypt before inserting/updating any recoverable secret. */
export const encryptField = createServerOnlyFn(async (plaintext: string, context: FieldContext): Promise<EncryptedField> => {
  if (typeof plaintext !== "string" || !plaintext || plaintext.length > MAX_SECRET_BYTES) throw new Error("Invalid secret size");
  const bytes = encoder.encode(plaintext);
  try {
    if (bytes.length > MAX_SECRET_BYTES) throw new Error("Invalid secret size");
    const key = await encryptionKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: associatedData(context), tagLength: 128 }, key, bytes);
    return { version: 1, algorithm: "AES-256-GCM", keyId: "v1", iv: encodeBase64(iv), ciphertext: encodeBase64(new Uint8Array(ciphertext)) };
  } catch {
    // Never attach raw crypto/provider errors, plaintext, or causes to errors.
    throw new Error("Could not encrypt sensitive field");
  } finally {
    bytes.fill(0);
  }
});

/** Server-only. Never return the plaintext from an RPC or put it in logs. */
export const decryptField = createServerOnlyFn(async (value: unknown, context: FieldContext): Promise<string> => {
  let bytes: Uint8Array | undefined;
  try {
    if (!value || typeof value !== "object") throw new Error();
    const envelope = value as Record<string, unknown>;
    if (envelope["version"] !== 1 || envelope["algorithm"] !== "AES-256-GCM" || envelope["keyId"] !== "v1") throw new Error();
    const iv = decodeBase64(envelope["iv"], 12);
    const ciphertext = decodeBase64(envelope["ciphertext"], MAX_SECRET_BYTES + 16);
    if (iv.length !== 12 || ciphertext.length < 17) throw new Error();
    const key = await encryptionKey();
    const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: associatedData(context), tagLength: 128 }, key, ciphertext);
    bytes = new Uint8Array(decrypted);
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("Could not decrypt sensitive field");
  } finally {
    bytes?.fill(0);
  }
});

/** Only the encrypted envelope reaches the persistence callback. */
export const saveEncryptedField = createServerOnlyFn(async <T>(
  plaintext: string,
  context: FieldContext,
  persist: (encrypted: EncryptedField) => Promise<T>,
): Promise<T> => {
  const encrypted = await encryptField(plaintext, context);
  try {
    return await persist(encrypted);
  } catch {
    throw new Error("Could not save encrypted sensitive field");
  }
});