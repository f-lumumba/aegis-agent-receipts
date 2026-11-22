import { createServerFn } from "@tanstack/react-start";
import * as ed from "@noble/ed25519";
import { canonical, sha256Hex, toHex, fromHex, type ReceiptBody, type Receipt } from "./receipt-core";

async function seed() {
  const s = process.env["AEGIS_SIGNING_SEED"];
  if (!s) throw new Error("Signing key not configured");
  return fromHex(await sha256Hex(s));
}

export const getPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  return { publicKey: toHex(await ed.getPublicKeyAsync(await seed())), alg: "Ed25519" };
});

const str = (v: unknown, max: number) => {
  if (typeof v !== "string" || v.length > max) throw new Error("Invalid receipt field");
  return v;
};

export const signReceipt = createServerFn({ method: "POST" })
  .inputValidator((i: ReceiptBody) => {
    const checks = Array.isArray(i.checks) ? i.checks.slice(0, 20).map((c) => ({ name: str(c.name, 200), outcome: str(c.outcome, 20), detail: str(c.detail, 300) })) : [];
    const score = Number(i.riskScore);
    if (!Number.isFinite(score) || score < 0 || score > 100) throw new Error("Invalid risk score");
    const prevHash = str(i.prevHash, 64);
    if (!/^[0-9a-f]{64}$/.test(prevHash)) throw new Error("Invalid prevHash");
    return { receiptId: str(i.receiptId, 64), task: str(i.task, 500), agentId: str(i.agentId, 64), checks, riskScore: score, decision: str(i.decision, 20), result: str(i.result, 1000), timestamp: new Date().toISOString(), prevHash } satisfies ReceiptBody;
  })
  .handler(async ({ data }): Promise<Receipt> => {
    const sk = await seed();
    const hash = await sha256Hex(canonical(data));
    const sig = await ed.signAsync(fromHex(hash), sk);
    return { body: data, hash, signature: toHex(sig), publicKey: toHex(await ed.getPublicKeyAsync(sk)), alg: "Ed25519+SHA-256" };
  });
