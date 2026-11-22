import { createServerFn } from "@tanstack/react-start";
import * as ed from "@noble/ed25519";
import { sha256Hex, toHex, fromHex } from "./receipt-core";

async function seed() {
  const s = process.env["AEGIS_SIGNING_SEED"];
  if (!s) throw new Error("Signing key not configured");
  return fromHex(await sha256Hex(s));
}

export const getPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  return { publicKey: toHex(await ed.getPublicKeyAsync(await seed())), alg: "Ed25519" };
});

