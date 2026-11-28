import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Live database state only; never cache emergency controls in a worker. */
export async function loadAgentControl(admin: SupabaseClient<Database>, orgId: string, agentId: string) {
  const { data: org, error: orgError } = await admin.from("organizations").select("actions_blocked").eq("id", orgId).single();
  const { data: agent, error: agentError } = await admin.from("agent_scopes").select("scope,actions_blocked").eq("org_id", orgId).eq("agent_id", agentId).maybeSingle();
  if (orgError || agentError || !org) throw new Error("Could not load emergency controls; action denied");
  return { scope: agent?.scope, killState: { organizationBlocked: org.actions_blocked, agentBlocked: agent?.actions_blocked ?? false } };
}