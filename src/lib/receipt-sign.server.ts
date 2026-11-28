import * as ed from "@noble/ed25519";
import { canonical, sha256Hex, toHex, fromHex, GENESIS, type ReceiptBody } from "./receipt-core";

async function signingKey() {
  const s = process.env["AEGIS_SIGNING_SEED"];
  if (!s) throw new Error("Signing key not configured");
  return fromHex(await sha256Hex(s));
}

/** Server-only signing, also used by the isolated public mock demo. */
export async function signReceiptBody(body: ReceiptBody) {
  const sk = await signingKey();
  const hash = await sha256Hex(canonical(body));
  return { body, hash, signature: toHex(await ed.signAsync(fromHex(hash), sk)), publicKey: toHex(await ed.getPublicKeyAsync(sk)), alg: "Ed25519+SHA-256" as const };
}

/** Signs a receipt and appends it to the org's hash chain (retries on chain conflict). */
export async function appendReceipt(admin: any, orgId: string, eventId: string, body: Omit<ReceiptBody, "prevHash" | "timestamp">) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: last } = await admin.from("receipts").select("hash").eq("org_id", orgId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const full: ReceiptBody = { ...body, timestamp: new Date().toISOString(), prevHash: last?.hash ?? GENESIS };
    const receipt = await signReceiptBody(full);
    const { error } = await admin.from("receipts").insert({ org_id: orgId, event_id: eventId, hash: receipt.hash, prev_hash: full.prevHash, body: full, signature: receipt.signature, public_key: receipt.publicKey });
    if (!error) return receipt;
    if (error.code !== "23505") throw new Error("Could not store receipt");
  }
  throw new Error("Receipt chain busy, try again");
}
