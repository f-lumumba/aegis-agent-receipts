import { createServerFn } from "@tanstack/react-start";
import * as ed from "@noble/ed25519";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  parseAction, scoreRisk, riskLevel, evaluatePolicies, decide, mockExecute, parsePlainPolicy,
  CAN, MAX_TASK_LEN, RATE_LIMIT_PER_MIN, AGENT_IDS, type Policy, type PolicyRule, type Role, type ParsedAction,
} from "./engine";
import { canonical, sha256Hex, toHex, fromHex, GENESIS, type ReceiptBody } from "./receipt-core";

type Ctx = { supabase: any; userId: string; claims: any };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const orgOf = (i: { orgId?: unknown }) => {
  if (typeof i?.orgId !== "string" || !UUID.test(i.orgId)) throw new Error("Invalid organization");
  return i.orgId;
};

/** Verifies aal2 + the caller's role inside the given organization. */
async function gate(ctx: Ctx, orgId: string, check: (r: Role[]) => boolean) {
  if (ctx.claims?.aal !== "aal2") throw new Error("Two-step verification required");
  const { data, error } = await ctx.supabase.from("org_memberships").select("role").eq("user_id", ctx.userId).eq("org_id", orgId);
  if (error) throw new Error("Could not load roles");
  const roles = (data ?? []).map((r: { role: Role }) => r.role) as Role[];
  if (!roles.length) throw new Error("Forbidden: not a member of this organization");
  if (!check(roles)) throw new Error("Forbidden: your role does not allow this action");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return { roles, admin: supabaseAdmin, email: (ctx.claims?.email as string) ?? "" };
}

async function audit(admin: any, orgId: string, actorId: string, email: string, action: string, detail: string) {
  await admin.from("audit_log").insert({ org_id: orgId, actor_id: actorId, actor_email: email, action, detail: detail.slice(0, 1000) });
}

async function signingKey() {
  const s = process.env["AEGIS_SIGNING_SEED"];
  if (!s) throw new Error("Signing key not configured");
  return fromHex(await sha256Hex(s));
}

async function appendReceipt(admin: any, orgId: string, eventId: string, body: Omit<ReceiptBody, "prevHash" | "timestamp">) {
  const sk = await signingKey();
  const pk = toHex(await ed.getPublicKeyAsync(sk));
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: last } = await admin.from("receipts").select("hash").eq("org_id", orgId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const full: ReceiptBody = { ...body, timestamp: new Date().toISOString(), prevHash: last?.hash ?? GENESIS };
    const hash = await sha256Hex(canonical(full));
    const signature = toHex(await ed.signAsync(fromHex(hash), sk));
    const { error } = await admin.from("receipts").insert({ org_id: orgId, event_id: eventId, hash, prev_hash: full.prevHash, body: full, signature, public_key: pk });
    if (!error) return { body: full, hash, signature, publicKey: pk, alg: "Ed25519+SHA-256" as const };
    if (error.code !== "23505") throw new Error("Could not store receipt");
  }
  throw new Error("Receipt chain busy, try again");
}

const rand = () => toHex(crypto.getRandomValues(new Uint8Array(4)));
function withTimeout<T>(p: Promise<T>, ms = 10000) {
  return Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("Sandbox timeout (10s)")), ms))]);
}

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("org_memberships").select("org_id, role, organizations(name)").eq("user_id", context.userId).order("created_at");
    const orgs = (data ?? []).map((m: any) => ({ id: m.org_id as string, name: (m.organizations?.name as string) ?? "Organization", role: m.role as Role }));
    return { userId: context.userId, email: (context.claims as any)?.email ?? "", aal: (context.claims as any)?.aal ?? "aal1", orgs };
  });

export const runTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; task: string; agentId: string }) => {
    const orgId = orgOf(i);
    const task = typeof i?.task === "string" ? i.task.trim() : "";
    if (!task || task.length > MAX_TASK_LEN) throw new Error(`Task must be 1–${MAX_TASK_LEN} characters`);
    if (!AGENT_IDS.includes(i.agentId)) throw new Error("Unknown agent");
    return { orgId, task, agentId: i.agentId };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.runTasks);
    return withTimeout((async () => {
      const since = new Date(Date.now() - 60000).toISOString();
      const { count } = await admin.from("events").select("id", { count: "exact", head: true }).eq("user_id", context.userId).eq("org_id", data.orgId).gte("created_at", since);
      if ((count ?? 0) >= RATE_LIMIT_PER_MIN) throw new Error(`Rate limit: ${RATE_LIMIT_PER_MIN} tasks per minute`);

      const t0 = performance.now();
      const { data: pols } = await admin.from("policies").select("id,name,enabled,rule").eq("org_id", data.orgId).eq("enabled", true);
      const policies: Policy[] = (pols ?? []).map((p: any) => ({ id: p.id, name: p.name, enabled: p.enabled, rule: p.rule as PolicyRule }));
      const tParse = performance.now();
      const a = parseAction(data.task);
      const parseMs = performance.now() - tParse;
      const tRisk = performance.now();
      const { score, reasons } = scoreRisk(a);
      const riskMs = performance.now() - tRisk;
      const tPol = performance.now();
      const checks = evaluatePolicies(a, score, data.task, policies);
      const policyMs = performance.now() - tPol;
      const decision = decide(checks);
      const latency = performance.now() - t0;
      const violations = checks.filter((c) => c.outcome === "fail").map((c) => c.name);

      const executes = decision === "allow";
      const result = decision === "allow" ? mockExecute(a, rand()) : decision === "block" ? "not executed: blocked by policy" : null;
      const { data: ev, error } = await admin.from("events").insert({
        org_id: data.orgId, user_id: context.userId, agent_id: data.agentId, task: data.task, action_type: a.type, parsed: a as any, risk: score,
        risk_level: riskLevel(score), reasons, checks: checks as any, decision, status: decision === "approval" ? "pending" : "done",
        latency_ms: Math.max(0.01, latency), violations, result,
      }).select("id").single();
      if (error) throw new Error("Could not record event");

      let receipt = null;
      if (decision !== "approval") {
        receipt = await appendReceipt(admin, data.orgId, ev.id, {
          receiptId: `rcpt_${ev.id.slice(0, 12)}`, task: data.task, agentId: data.agentId,
          checks: checks.map((c) => ({ name: c.name, outcome: c.outcome, detail: c.detail })), riskScore: score, decision, result: result!,
        });
      }
      void email;
      return { eventId: ev.id, parsed: a, score, level: riskLevel(score), reasons, checks, decision, executes, result, receipt,
        timings: { parseMs, riskMs, policyMs, totalMs: latency } };
    })());
  });

export const decideApproval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; eventId: string; approve: boolean }) => {
    const orgId = orgOf(i);
    if (typeof i?.eventId !== "string" || !/^[0-9a-f-]{36}$/.test(i.eventId)) throw new Error("Invalid event");
    return { orgId, eventId: i.eventId, approve: i.approve === true };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.approve);
    const { data: ev } = await admin.from("events").select("*").eq("id", data.eventId).eq("org_id", data.orgId).maybeSingle();
    if (!ev || ev.status !== "pending") throw new Error("Nothing pending for this action");
    const result = data.approve ? mockExecute(ev.parsed as unknown as ParsedAction, rand()) : "not executed: denied by reviewer";
    const status = data.approve ? "done" : "denied";
    const { data: upd } = await admin.from("events").update({ status, result, decided_by: context.userId }).eq("id", ev.id).eq("status", "pending").select("id");
    if (!upd?.length) throw new Error("Already decided");
    await audit(admin, data.orgId, context.userId, email, data.approve ? "approval.granted" : "approval.denied", `${ev.agent_id}: ${ev.task}`);
    const receipt = await appendReceipt(admin, data.orgId, ev.id, {
      receiptId: `rcpt_${ev.id.slice(0, 12)}`, task: ev.task, agentId: ev.agent_id,
      checks: [...(ev.checks as any[]).map((c) => ({ name: c.name, outcome: c.outcome, detail: c.detail })), { name: "Human review", outcome: data.approve ? "pass" : "fail", detail: `reviewer=${email || context.userId}` }],
      riskScore: ev.risk, decision: data.approve ? "approved" : "denied", result,
    });
    return { status, result, receipt };
  });

export const createPolicy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; mode: "plain" | "json"; input: string }) => {
    const orgId = orgOf(i);
    const input = typeof i?.input === "string" ? i.input.trim() : "";
    if (!input || input.length > 300) throw new Error("Policy must be 1–300 characters");
    return { orgId, mode: i.mode === "json" ? "json" as const : "plain" as const, input };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.editPolicies);
    const KINDS = ["block_delete_without_where", "approval_payment_over", "block_payment_over", "never_return_pii", "block_file_delete", "approval_risk_over", "block_keyword"];
    let rule: PolicyRule | null = null;
    let name = data.input;
    if (data.mode === "plain") rule = parsePlainPolicy(data.input);
    else {
      try {
        const j = JSON.parse(data.input);
        if (!KINDS.includes(j?.kind)) throw new Error();
        if ("threshold" in j && !(typeof j.threshold === "number" && j.threshold >= 0)) throw new Error();
        if (j.kind === "block_keyword" && (typeof j.keyword !== "string" || !j.keyword || j.keyword.length > 100)) throw new Error();
        if (j.kind === "never_return_pii" && !(Array.isArray(j.fields) && j.fields.every((f: unknown) => typeof f === "string"))) throw new Error();
        rule = j; name = `${j.kind}${j.threshold != null ? ` > ${j.threshold}` : ""}${j.keyword ? ` "${j.keyword}"` : ""}`;
      } catch { throw new Error(`Invalid JSON rule. kind must be one of: ${KINDS.join(", ")}`); }
    }
    if (!rule) throw new Error('Couldn\'t understand that rule. Try e.g. "Block payments over $20,000"');
    const { data: p, error } = await admin.from("policies").insert({ org_id: data.orgId, name, rule: rule as any, created_by: context.userId }).select("id").single();
    if (error) throw new Error("Could not save policy");
    await audit(admin, data.orgId, context.userId, email, "policy.created", `${name} ${JSON.stringify(rule)}`);
    return { id: p.id };
  });

export const updatePolicy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; id: string; op: "enable" | "disable" | "delete" }) => {
    const orgId = orgOf(i);
    if (!["enable", "disable", "delete"].includes(i?.op) || typeof i.id !== "string") throw new Error("Invalid request");
    return { orgId, id: i.id, op: i.op };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.editPolicies);
    const { data: p } = await admin.from("policies").select("name").eq("id", data.id).eq("org_id", data.orgId).maybeSingle();
    if (!p) throw new Error("Policy not found");
    if (data.op === "delete") await admin.from("policies").delete().eq("id", data.id).eq("org_id", data.orgId);
    else await admin.from("policies").update({ enabled: data.op === "enable" }).eq("id", data.id).eq("org_id", data.orgId);
    await audit(admin, data.orgId, context.userId, email, `policy.${data.op}d`, p.name);
    return { ok: true };
  });

export const rotateAgentKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; agentId: string }) => {
    const orgId = orgOf(i);
    if (!AGENT_IDS.includes(i?.agentId)) throw new Error("Unknown agent");
    return { orgId, agentId: i.agentId };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.manageKeys);
    const key = "ak_live_" + toHex(crypto.getRandomValues(new Uint8Array(24)));
    const { error } = await admin.from("agent_keys").upsert({ org_id: data.orgId, agent_id: data.agentId, key_prefix: key.slice(0, 14), key_hash: await sha256Hex(key), rotated_at: new Date().toISOString(), rotated_by: context.userId }, { onConflict: "org_id,agent_id" });
    if (error) throw new Error("Could not rotate key");
    await audit(admin, data.orgId, context.userId, email, "apikey.rotated", data.agentId);
    return { key }; // shown once, only the hash is stored
  });

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; userId: string; role: Role }) => {
    const orgId = orgOf(i);
    if (!["admin", "engineer", "viewer"].includes(i?.role) || typeof i.userId !== "string" || !UUID.test(i.userId)) throw new Error("Invalid request");
    return { orgId, userId: i.userId, role: i.role };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.manageTeam);
    if (data.userId === context.userId && data.role !== "admin") throw new Error("You can't remove your own admin role");
    const { data: upd, error } = await admin.from("org_memberships").update({ role: data.role }).eq("org_id", data.orgId).eq("user_id", data.userId).select("id");
    if (error || !upd?.length) throw new Error("Member not found in this organization");
    const { data: prof } = await admin.from("profiles").select("email").eq("id", data.userId).maybeSingle();
    await audit(admin, data.orgId, context.userId, email, "role.changed", `${prof?.email ?? data.userId} → ${data.role}`);
    return { ok: true };
  });

export const addMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; email: string; role: Role }) => {
    const orgId = orgOf(i);
    const em = typeof i?.email === "string" ? i.email.trim().toLowerCase() : "";
    if (!/^\S+@\S+\.\S+$/.test(em) || em.length > 254) throw new Error("Enter a valid email");
    if (!["admin", "engineer", "viewer"].includes(i?.role)) throw new Error("Invalid role");
    return { orgId, email: em, role: i.role };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.manageTeam);
    const { data: prof } = await admin.from("profiles").select("id").ilike("email", data.email).maybeSingle();
    if (!prof) throw new Error("No AegisCore account with that email yet. Ask them to sign up first.");
    const { error } = await admin.from("org_memberships").insert({ org_id: data.orgId, user_id: prof.id, role: data.role });
    if (error) throw new Error(error.code === "23505" ? "Already a member" : "Could not add member");
    await audit(admin, data.orgId, context.userId, email, "member.added", `${data.email} as ${data.role}`);
    return { ok: true };
  });

export const removeMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; userId: string }) => {
    const orgId = orgOf(i);
    if (typeof i?.userId !== "string" || !UUID.test(i.userId)) throw new Error("Invalid request");
    return { orgId, userId: i.userId };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.manageTeam);
    if (data.userId === context.userId) throw new Error("You can't remove yourself");
    const { data: prof } = await admin.from("profiles").select("email").eq("id", data.userId).maybeSingle();
    await admin.from("org_memberships").delete().eq("org_id", data.orgId).eq("user_id", data.userId);
    await audit(admin, data.orgId, context.userId, email, "member.removed", prof?.email ?? data.userId);
    return { ok: true };
  });

export const createOrganization = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { name: string }) => {
    const name = typeof i?.name === "string" ? i.name.trim() : "";
    if (!name || name.length > 100) throw new Error("Name must be 1–100 characters");
    return { name };
  })
  .handler(async ({ data, context }) => {
    if ((context.claims as any)?.aal !== "aal2") throw new Error("Two-step verification required");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: id, error } = await supabaseAdmin.rpc("provision_org", { _name: data.name, _owner: context.userId });
    if (error || !id) throw new Error("Could not create organization");
    await audit(supabaseAdmin, id as string, context.userId, (context.claims as any)?.email ?? "", "org.created", data.name);
    return { id: id as string };
  });
