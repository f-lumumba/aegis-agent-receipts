import * as ed from "@noble/ed25519";

export interface ReceiptBody {
  receiptId: string;
  task: string;
  agentId: string;
  checks: { name: string; outcome: string; detail: string }[];
  riskScore: number;
  decision: string;
  result: string;
  timestamp: string;
  prevHash: string;
}
export interface Receipt { body: ReceiptBody; hash: string; signature: string; publicKey: string; alg: "Ed25519+SHA-256" }

export const GENESIS = "0".repeat(64);

export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}
export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const fromHex = (h: string) => new Uint8Array((h.match(/.{2}/g) ?? []).map((x) => parseInt(x, 16)));

export async function sha256Hex(s: string) {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
}

export async function verifyReceipt(r: Receipt, prev?: Receipt) {
  const hash = await sha256Hex(canonical(r.body));
  const hashOk = hash === r.hash;
  let sigOk = false;
  try { sigOk = await ed.verifyAsync(fromHex(r.signature), fromHex(r.hash), fromHex(r.publicKey)); } catch { sigOk = false; }
  const chainOk = prev ? r.body.prevHash === prev.hash : null;
  return { hashOk, sigOk, chainOk, computedHash: hash };
}

const MAX_RECEIPT_CHARS = 20_000;

/** Parse pasted or uploaded receipt text. Throws with a human-readable reason. */
export function parseReceipt(t: string): Receipt {
  if (t.length > MAX_RECEIPT_CHARS) throw new Error("Input too large");
  const r = JSON.parse(t) as Receipt;
  if (!r?.body || !r.hash || !r.signature || !r.publicKey) throw new Error("Not a receipt: missing body/hash/signature/publicKey");
  return r;
}

/** Same parse, but returns null instead of throwing — for text that may not be a receipt. */
export function tryParseReceipt(t: string): Receipt | null {
  try { return parseReceipt(t); } catch { return null; }
}
