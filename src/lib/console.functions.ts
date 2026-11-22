import { createServerFn } from "@tanstack/react-start";
import * as ed from "@noble/ed25519";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  parseAction, scoreRisk, riskLevel, evaluatePolicies, decide, mockExecute, parsePlainPolicy,
  CAN, MAX_TASK_LEN, RATE_LIMIT_PER_MIN, AGENT_IDS, type Policy, type PolicyRule, type Role, type ParsedAction,
} from "./engine";
import { canonical, sha256Hex, toHex, fromHex, GENESIS, type ReceiptBody } from "./receipt-core";

type Ctx = { supabase: any; userId: string; claims: any };

async function gate(ctx: Ctx, check: (r: Role[]) => boolean) {
  if (ctx.claims?.aal !== "aal2") throw new Error("Two-step verification required");
  const { data, error } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  if (error) throw new Error("Could not load roles");
  const roles = (data ?? []).map((r: { role: Role }) => r.role) as Role[];
  if (!check(roles)) throw new Error("Forbidden: your role does not allow this action");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return { roles, admin: supabaseAdmin, email: (ctx.claims?.email as string) ?? "" };
}

async function audit(admin: any, actorId: string, email: string, action: string, detail: string) {
  await admin.from("audit_log").insert({ actor_id: actorId, actor_email: email, action, detail: detail.slice(0, 1000) });
}

async function signingKey() {
  const s = process.env["AEGIS_SIGNING_SEED"];
  if (!s) throw new Error("Signing key not configured");
  return fromHex(await sha256Hex(s));
}

async function appendReceipt(admin: any, eventId: string, body: Omit<ReceiptBody, "prevHash" | "timestamp">) {
  const sk = await signingKey();
  const pk = toHex(await ed.getPublicKeyAsync(sk));
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: last } = await admin.from("receipts").select("hash").order("created_at", { ascending: false }).limit(1).maybeSingle();
    const full: ReceiptBody = { ...body, timestamp: new Date().toISOString(), prevHash: last?.hash ?? GENESIS };
    const hash = await sha256Hex(canonical(full));
    const signature = toHex(await ed.signAsync(fromHex(hash), sk));
    const { error } = await admin.from("receipts").insert({ event_id: eventId, hash, prev_hash: full.prevHash, body: full, signature, public_key: pk });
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
    const { data } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    return { userId: context.userId, email: (context.claims as any)?.email ?? "", aal: (context.claims as any)?.aal ?? "aal1", roles: (data ?? []).map((r) => r.role) as Role[] };
  });

export const runTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { task: string; agentId: string }) => {
    const task = typeof i?.task === "string" ? i.task.trim() : "";
    if (!task || task.length > MAX_TASK_LEN) throw new Error(`Task must be 1–${MAX_TASK_LEN} characters`);
    if (!AGENT_IDS.includes(i.agentId)) throw new Error("Unknown agent");
    return { task, agentId: i.agentId };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, CAN.runTasks);
    return withTimeout((async () => {
      const since = new Date(Date.now() - 60000).toISOString();
      const { count } = await admin.from("events").select("id", { count: "exact", head: true }).eq("user_id", context.userId).gte("created_at", since);
      if ((count ?? 0) >= RATE_LIMIT_PER_MIN) throw new Error(`Rate limit: ${RATE_LIMIT_PER_MIN} tasks per minute`);

      const t0 = performance.now();
      const { data: pols } = await admin.from("policies").select("id,name,enabled,rule").eq("enabled", true);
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
        user_id: context.userId, agent_id: data.agentId, task: data.task, action_type: a.type, parsed: a as any, risk: score,
        risk_level: riskLevel(score), reasons, checks: checks as any, decision, status: decision === "approval" ? "pending" : "done",
        latency_ms: Math.max(0.01, latency), violations, result,
      }).select("id").single();
      if (error) throw new Error("Could not record event");

      let receipt = null;
      if (decision !== "approval") {
        receipt = await appendReceipt(admin, ev.id, {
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
  .inputValidator((i: { eventId: string; approve: boolean }) => {
    if (typeof i?.eventId !== "string" || !/^[0-9a-f-]{36}$/.test(i.eventId)) throw new Error("Invalid event");
    return { eventId: i.eventId, approve: i.approve === true };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, CAN.approve);
    const { data: ev } = await admin.from("events").select("*").eq("id", data.eventId).maybeSingle();
    if (!ev || ev.status !== "pending") throw new Error("Nothing pending for this action");
    const result = data.approve ? mockExecute(ev.parsed as unknown as ParsedAction, rand()) : "not executed: denied by reviewer";
    const status = data.approve ? "done" : "denied";
    const { data: upd } = await admin.from("events").update({ status, result, decided_by: context.userId }).eq("id", ev.id).eq("status", "pending").select("id");
    if (!upd?.length) throw new Error("Already decided");
    await audit(admin, context.userId, email, data.approve ? "approval.granted" : "approval.denied", `${ev.agent_id}: ${ev.task}`);
    const receipt = await appendReceipt(admin, ev.id, {
      receiptId: `rcpt_${ev.id.slice(0, 12)}`, task: ev.task, agentId: ev.agent_id,
      checks: [...(ev.checks as any[]).map((c) => ({ name: c.name, outcome: c.outcome, detail: c.detail })), { name: "Human review", outcome: data.approve ? "pass" : "fail", detail: `reviewer=${email || context.userId}` }],
      riskScore: ev.risk, decision: data.approve ? "approved" : "denied", result,
    });
    return { status, result, receipt };
  });

export const createPolicy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { mode: "plain" | "json"; input: string }) => {
    const input = typeof i?.input === "string" ? i.input.trim() : "";
    if (!input || input.length > 300) throw new Error("Policy must be 1–300 characters");
    return { mode: i.mode === "json" ? "json" as const : "plain" as const, input };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, CAN.editPolicies);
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
    const { data: p, error } = await admin.from("policies").insert({ name, rule: rule as any, created_by: context.userId }).select("id").single();
    if (error) throw new Error("Could not save policy");
    await audit(admin, context.userId, email, "policy.created", `${name} ${JSON.stringify(rule)}`);
    return { id: p.id };
  });

export const updatePolicy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { id: string; op: "enable" | "disable" | "delete" }) => {
    if (!["enable", "disable", "delete"].includes(i?.op) || typeof i.id !== "string") throw new Error("Invalid request");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, CAN.editPolicies);
    const { data: p } = await admin.from("policies").select("name").eq("id", data.id).maybeSingle();
    if (!p) throw new Error("Policy not found");
    if (data.op === "delete") await admin.from("policies").delete().eq("id", data.id);
    else await admin.from("policies").update({ enabled: data.op === "enable" }).eq("id", data.id);
    await audit(admin, context.userId, email, `policy.${data.op}d`, p.name);
    return { ok: true };
  });

export const rotateAgentKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { agentId: string }) => {
    if (!AGENT_IDS.includes(i?.agentId)) throw new Error("Unknown agent");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, CAN.manageKeys);
    const key = "ak_live_" + toHex(crypto.getRandomValues(new Uint8Array(24)));
    const { error } = await admin.from("agent_keys").upsert({ agent_id: data.agentId, key_prefix: key.slice(0, 14), key_hash: await sha256Hex(key), rotated_at: new Date().toISOString(), rotated_by: context.userId }, { onConflict: "agent_id" });
    if (error) throw new Error("Could not rotate key");
    await audit(admin, context.userId, email, "apikey.rotated", data.agentId);
    return { key }; // shown once, only the hash is stored
  });

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { userId: string; role: Role }) => {
    if (!["admin", "engineer", "viewer"].includes(i?.role) || typeof i.userId !== "string") throw new Error("Invalid request");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, CAN.manageTeam);
    if (data.userId === context.userId && data.role !== "admin") throw new Error("You can't remove your own admin role");
    await admin.from("user_roles").delete().eq("user_id", data.userId);
    const { error } = await admin.from("user_roles").insert({ user_id: data.userId, role: data.role });
    if (error) throw new Error("Could not update role");
    const { data: prof } = await admin.from("profiles").select("email").eq("id", data.userId).maybeSingle();
    await audit(admin, context.userId, email, "role.changed", `${prof?.email ?? data.userId} → ${data.role}`);
    return { ok: true };
  });
