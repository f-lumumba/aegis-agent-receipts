import { getRequestHeader } from "@tanstack/react-start/server";
import { sha256Hex } from "./receipt-core";

export async function consumeDemoLimit() {
  const salt = process.env["AEGIS_SIGNING_SEED"];
  if (!salt) throw new Error("Demo signing is unavailable. Please try again later.");
  // Hosting supplies this header; never let visitor input select a counter.
  const ip = getRequestHeader("cf-connecting-ip") ?? "unknown";
  const ipHash = await sha256Hex(`public-live-demo:${salt}:${ip}`);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("consume_demo_check", { _ip_hash: ipHash });
  const counter = data?.[0];
  if (error || !counter) throw new Error("Demo checks are temporarily unavailable. Please try again later.");
  return counter;
}