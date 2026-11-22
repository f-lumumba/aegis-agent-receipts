import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { validateLead, LEAD_RATE_PER_HOUR, type LeadInput } from "./engine";
import { sha256Hex } from "./receipt-core";

/** Public demo request: honeypot + minimum fill time + per-IP hourly limit, then stored for platform admins. */
export const submitLead = createServerFn({ method: "POST" })
  .inputValidator((i: LeadInput) => i)
  .handler(async ({ data }) => {
    const v = validateLead(data);
    if (!v.ok) {
      if (v.spam) return { ok: true as const }; // don't reveal spam detection to bots
      throw new Error(v.error);
    }
    const ip = getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const ipHash = await sha256Hex(`lead:${ip}:${process.env["AEGIS_SIGNING_SEED"] ?? ""}`);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { count } = await admin.from("leads").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", new Date(Date.now() - 3600000).toISOString());
    if ((count ?? 0) >= LEAD_RATE_PER_HOUR) throw new Error("Too many requests from your network. Try again in an hour.");
    const { error } = await admin.from("leads").insert({ name: v.lead.name, email: v.lead.email, company: v.lead.company, agents: v.lead.agents, use_case: v.lead.useCase, ip_hash: ipHash });
    if (error) throw new Error("Could not submit, please try again");
    return { ok: true as const };
  });
