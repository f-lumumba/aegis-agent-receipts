import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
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
    // Contact details are sealed as AES-256-GCM envelopes before they reach the database.
    const { sealLead } = await import("./leads-crypto.server");
    const id = crypto.randomUUID();
    const sealed = await sealLead(id, v.lead);
    const { error } = await admin.from("leads").insert({ id, ...sealed, agents: v.lead.agents, ip_hash: ipHash });
    if (error) throw new Error("Could not submit, please try again");
    const { notifyLead } = await import('./notifications.server');
    await notifyLead(id);
    return { ok: true as const };
  });

/** Platform admins only. Contact details are decrypted server-side and never stored in plaintext. */
export const listLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (context.claims['aal'] !== 'aal2') throw new Error('Two-step verification is required to view demo requests');
    const { data: adminRow } = await context.supabase
      .from("platform_admins")
      .select("user_id")
      .eq("user_id", context.userId)
      .limit(1);
    if (!adminRow?.length) throw new Error("Only platform admins can view demo requests");
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await admin
      .from("leads")
      .select("id,created_at,name,email,company,agents,use_case")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error("Could not load demo requests");
    const { openLead } = await import("./leads-crypto.server");
    const leads = await Promise.all(
      (data ?? []).map(async (row) => ({
        id: row.id,
        created_at: row.created_at,
        agents: row.agents,
        ...(await openLead(row)),
      })),
    );
    return { leads };
  });
