import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  checkAgentScope, killSwitchCheck, evaluateScopedAction, validateAgentScope, riskLevel, mockExecute, parsePlainPolicy, validateCustomRule, describeRule,
  CAN, MAX_TASK_LEN, RATE_LIMIT_PER_MIN, AGENT_IDS, type Policy, type PolicyRule, type Role, type ParsedAction,
  validateApprovalTimeout, validateReviewReason,
} from "./engine";
import { assertOrgAccess } from "./tenant-guard";
import { sha256Hex, toHex, type ReceiptBody } from "./receipt-core";

type Ctx = { supabase: any; userId: string; claims: any };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const orgOf = (i: { orgId?: unknown }) => {
  if (typeof i?.orgId !== "string" || !UUID.test(i.orgId)) throw new Error("Invalid organization");
  return i.orgId;
};

/** Verifies aal2 + the caller's role inside the given organization. */
async function gate(ctx: Ctx, orgId: string, check: (r: Role[]) => boolean) {
  const roles = await assertOrgAccess(ctx.supabase, ctx.userId, ctx.claims, orgId, check);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return { roles, admin: supabaseAdmin, email: (ctx.claims?.email as string) ?? "" };
}

async function audit(admin: any, orgId: string, actorId: string, email: string, action: string, detail: string) {
  await admin.from("audit_log").insert({ org_id: orgId, actor_id: actorId, actor_email: email, action, detail: detail.slice(0, 1000) });
}

async function appendReceipt(admin: any, orgId: string, eventId: string, body: Omit<ReceiptBody, "prevHash" | "timestamp">) {
  const m = await import("./receipt-sign.server");
  return m.appendReceipt(admin, orgId, eventId, body);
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
      const { loadAgentControl } = await import("./agent-control.server");
      const control = await loadAgentControl(admin, data.orgId, data.agentId);
      const tParse = performance.now();
      const scopeGate = checkAgentScope(data.task, control.scope);
      const parseMs = performance.now() - tParse;
      const tPol = performance.now();
      let policies: Policy[] = [];
      if (!killSwitchCheck(control.killState) && scopeGate.check.outcome === "pass") {
        const { data: pols, error: policyError } = await admin.from("policies").select("id,name,enabled,rule").eq("org_id", data.orgId).eq("enabled", true);
        if (policyError) throw new Error("Could not load policies");
        policies = (pols ?? []).map((p: any) => ({ id: p.id, name: p.name, enabled: p.enabled, rule: p.rule as PolicyRule }));
      }
      const evaluation = evaluateScopedAction(data.task, control.scope, policies, control.killState);
      const { parsed: a, score, scopeCheck } = evaluation;
      let { reasons, checks, decision } = evaluation;
      const riskMs = 0;
      const policyMs = performance.now() - tPol;
      const latency = performance.now() - t0;
      const violations = checks.filter((c) => c.outcome === "fail").map((c) => c.name);

      let result = decision === "allow" ? mockExecute(a, rand()) : decision === "block" ? `not executed: blocked by ${killSwitchCheck(control.killState) ? "kill switch" : scopeCheck.outcome === "fail" ? "agent scope" : "policy"}` : null;
      const { data: ev, error } = await admin.from("events").insert({
        org_id: data.orgId, user_id: context.userId, agent_id: data.agentId, task: data.task, action_type: a.type, parsed: a as any, risk: score,
        risk_level: riskLevel(score), reasons, checks: checks as any, decision, status: decision === "approval" ? "pending" : "done",
        latency_ms: Math.max(0.01, latency), violations, result,
      }).select("*").single();
      if (error || !ev) throw new Error("Could not record event");
      // The database rechecks the switch under a lock, including activation during evaluation.
      decision = ev.decision as typeof decision; checks = ev.checks as unknown as typeof checks;
      reasons = Array.isArray(ev.reasons) ? ev.reasons.filter((r): r is string => typeof r === "string") : [];
      result = ev.result;
      const executes = decision === "allow";

      let receipt = null;
      let approvalAlert = null;
      if (decision === "approval") {
        const { recordApprovalAlert } = await import("./approvals.server");
        approvalAlert = await recordApprovalAlert(admin, data.orgId, ev);
      }
      if (decision !== "approval") {
        receipt = await appendReceipt(admin, data.orgId, ev.id, {
          receiptId: `rcpt_${ev.id.slice(0, 12)}`, task: data.task, agentId: data.agentId,
          checks: checks.map((c) => ({ name: c.name, outcome: c.outcome, detail: c.detail })), riskScore: score, decision, result: result ?? "not executed",
        });
      }
      void email;
      return { eventId: ev.id, parsed: a, score, level: riskLevel(score), reasons, injection: evaluation.injection, checks, scopeCheck, decision, executes, result, receipt, approvalDeadline: ev.approval_deadline as string | null, approvalAlert,
        timings: { parseMs, riskMs, policyMs, totalMs: latency } };
    })());
  });

export const decideApproval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; eventId: string; approve: boolean; reason: string }) => {
    const orgId = orgOf(i);
    if (typeof i?.eventId !== "string" || !/^[0-9a-f-]{36}$/.test(i.eventId)) throw new Error("Invalid event");
    const reason = validateReviewReason(i.reason);
    if (!reason) throw new Error("Give a review reason (3–1000 characters)");
    return { orgId, eventId: i.eventId, approve: i.approve === true, reason };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.approve);
    const { expireApprovals, approvalReceipt } = await import("./approvals.server");
    await expireApprovals(admin, data.orgId, data.eventId);
    const { data: ev } = await admin.from("events").select("*").eq("id", data.eventId).eq("org_id", data.orgId).maybeSingle();
    if (!ev || ev.status !== "pending") throw new Error("Nothing pending for this action");
    if (data.approve) {
      const { loadAgentControl } = await import("./agent-control.server");
      const control = await loadAgentControl(admin, data.orgId, ev.agent_id);
      if (killSwitchCheck(control.killState)) throw new Error("Approval blocked: kill switch active");
      if (checkAgentScope(ev.task, control.scope).check.outcome === "fail") throw new Error("Approval blocked: action is outside the agent's current scope");
    }
    const result = data.approve ? ev.source === "api" ? "not executed: evaluation only (API), human approved" : mockExecute(ev.parsed as unknown as ParsedAction, rand()) : "not executed: denied by reviewer";
    const { data: updated, error } = await admin.rpc("resolve_approval", { _org: data.orgId, _event: data.eventId, _actor: context.userId, _email: email, _approve: data.approve, _reason: data.reason, _result: result });
    const resolved = updated?.[0];
    if (error || !resolved) throw new Error("Already decided or approval expired");
    const receipt = await approvalReceipt(admin, data.orgId, resolved);
    return { status: resolved.status, result: resolved.result, decision: resolved.decision, receipt };
  });

export const listEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string }) => ({ orgId: orgOf(i) }))
  .handler(async ({ data, context }) => {
    const { admin } = await gate(context as Ctx, data.orgId, (roles) => roles.length > 0);
    const { expireApprovals } = await import("./approvals.server");
    await expireApprovals(admin, data.orgId);
    const { data: events, error } = await context.supabase.from("events").select("*").eq("org_id", data.orgId).order("created_at", { ascending: false }).limit(500);
    if (error) throw new Error("Could not load events");
    return events ?? [];
  });

export const getApproval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; eventId: string }) => {
    const orgId = orgOf(i);
    if (!UUID.test(i.eventId)) throw new Error("Invalid request");
    return { orgId, eventId: i.eventId };
  })
  .handler(async ({ data, context }) => {
    const { admin, roles } = await gate(context as Ctx, data.orgId, (roles) => roles.length > 0);
    const { expireApprovals, approvalReceipt, trustedAppOrigin } = await import("./approvals.server");
    // Only reviewers may materialize expiry denials; viewers just read current state.
    if (CAN.approve(roles)) await expireApprovals(admin, data.orgId, data.eventId);
    const { data: event, error } = await context.supabase.from("events").select("*").eq("org_id", data.orgId).eq("id", data.eventId).maybeSingle();
    if (error || !event || !event.approval_deadline) throw new Error("Approval request not found in this organization");
    const receipt = event.status === "pending" ? null : await approvalReceipt(admin, data.orgId, event);
    const { approvalLinks, slackApprovalPayload } = await import("./engine");
    const links = approvalLinks(trustedAppOrigin(), data.orgId, event.id);
    return { event, receipt, slackPayload: slackApprovalPayload(event.agent_id, event.risk, event.approval_deadline, links) };
  });

export const saveApprovalTimeout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; seconds: number }) => {
    const seconds = validateApprovalTimeout(i.seconds);
    if (seconds === null) throw new Error("Approval timeout must be 30–86400 whole seconds");
    return { orgId: orgOf(i), seconds };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.manageTeam);
    const { error } = await admin.from("organizations").update({ approval_timeout_seconds: data.seconds }).eq("id", data.orgId);
    if (error) throw new Error("Could not save approval timeout");
    await audit(admin, data.orgId, context.userId, email, "approval.timeout_changed", `${data.seconds} seconds; applies to new requests`);
    return { ok: true };
  });

export const createPolicy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; mode: "plain" | "json" | "rule"; input?: string; rule?: unknown; name?: string }) => {
    const orgId = orgOf(i);
    if (i?.mode === "rule") {
      const rule = validateCustomRule(i.rule);
      if (!rule) throw new Error("Invalid rule");
      const name = typeof i.name === "string" && i.name.trim() ? i.name.trim().slice(0, 120) : describeRule(rule);
      return { orgId, mode: "rule" as const, input: "", rule, name };
    }
    const input = typeof i?.input === "string" ? i.input.trim() : "";
    if (!input || input.length > 300) throw new Error("Policy must be 1–300 characters");
    return { orgId, mode: i.mode === "json" ? "json" as const : "plain" as const, input, rule: null, name: "" };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.editPolicies);
    if (data.mode === "rule") {
      const { data: p, error } = await admin.from("policies").insert({ org_id: data.orgId, name: data.name, rule: data.rule as any, created_by: context.userId }).select("id").single();
      if (error) throw new Error("Could not save policy");
      await audit(admin, data.orgId, context.userId, email, "policy.created", `${data.name} ${JSON.stringify(data.rule)}`);
      return { id: p.id };
    }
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

export const setKillSwitch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; agentId: string | null; blocked: boolean; confirmed: boolean }) => {
    const orgId = orgOf(i);
    if (i.confirmed !== true) throw new Error("Confirm the kill-switch change first");
    if (typeof i.blocked !== "boolean" || (i.agentId !== null && !AGENT_IDS.includes(i.agentId))) throw new Error("Invalid kill-switch target or state");
    return { orgId, agentId: i.agentId, blocked: i.blocked };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.manageKeys);
    const { error } = await admin.rpc("set_kill_switch", { _org: data.orgId, _agent: data.agentId as string, _blocked: data.blocked, _actor: context.userId, _email: email });
    if (error) throw new Error("Could not change kill switch; no change was saved");
    return { ok: true };
  });

const newKey = () => "ak_live_" + toHex(crypto.getRandomValues(new Uint8Array(24)));

export const saveAgentScope = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; agentId: string; scope: unknown }) => {
    const orgId = orgOf(i);
    if (!AGENT_IDS.includes(i?.agentId)) throw new Error("Unknown agent");
    const scope = validateAgentScope(i.scope);
    if (!scope) throw new Error("Invalid scope: use exact targets and a non-negative USD spending limit");
    return { orgId, agentId: i.agentId, scope };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.manageKeys);
    const { error } = await admin.from("agent_scopes").upsert({ org_id: data.orgId, agent_id: data.agentId, scope: { ...data.scope }, updated_at: new Date().toISOString() }, { onConflict: "org_id,agent_id" });
    if (error) throw new Error("Could not save agent scope");
    await audit(admin, data.orgId, context.userId, email, "agent.scope_updated", data.agentId);
    return { ok: true };
  });

/** Creates (or replaces) the key for one agent. Secret is returned once; only its hash is stored. */
export const createAgentKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; agentId: string; name: string; expiresInDays: number | null }) => {
    const orgId = orgOf(i);
    if (!AGENT_IDS.includes(i?.agentId)) throw new Error("Unknown agent");
    const name = typeof i.name === "string" ? i.name.trim() : "";
    if (!name || name.length > 60) throw new Error("Key name must be 1–60 characters");
    const d = i.expiresInDays;
    if (d !== null && !(Number.isInteger(d) && d >= 1 && d <= 365)) throw new Error("Expiry must be 1–365 days or never");
    return { orgId, agentId: i.agentId, name, expiresInDays: d };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.manageKeys);
    const key = newKey();
    const expires_at = data.expiresInDays ? new Date(Date.now() + data.expiresInDays * 86400000).toISOString() : null;
    const { error } = await admin.from("agent_keys").upsert({ org_id: data.orgId, agent_id: data.agentId, name: data.name, expires_at, revoked_at: null, last_used_at: null, key_prefix: key.slice(0, 14), key_hash: await sha256Hex(key), rotated_at: new Date().toISOString(), rotated_by: context.userId }, { onConflict: "org_id,agent_id" });
    if (error) throw new Error("Could not create key");
    await audit(admin, data.orgId, context.userId, email, "apikey.created", `${data.agentId} "${data.name}" expires ${expires_at ?? "never"}`);
    return { key };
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
    const key = newKey();
    const { data: upd, error } = await admin.from("agent_keys").update({ key_prefix: key.slice(0, 14), key_hash: await sha256Hex(key), revoked_at: null, rotated_at: new Date().toISOString(), rotated_by: context.userId }).eq("org_id", data.orgId).eq("agent_id", data.agentId).select("id");
    if (error || !upd?.length) throw new Error("No key to rotate. Create one first");
    await audit(admin, data.orgId, context.userId, email, "apikey.rotated", data.agentId);
    return { key }; // shown once, only the hash is stored
  });

export const revokeAgentKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; agentId: string }) => {
    const orgId = orgOf(i);
    if (!AGENT_IDS.includes(i?.agentId)) throw new Error("Unknown agent");
    return { orgId, agentId: i.agentId };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.manageKeys);
    const { data: upd, error } = await admin.from("agent_keys").update({ revoked_at: new Date().toISOString() }).eq("org_id", data.orgId).eq("agent_id", data.agentId).is("revoked_at", null).select("id");
    if (error || !upd?.length) throw new Error("No active key to revoke");
    await audit(admin, data.orgId, context.userId, email, "apikey.revoked", data.agentId);
    return { ok: true };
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
    if (!prof) throw new Error("No Montclair LMK Holdings, LLC account with that email yet. Ask them to sign up first.");
    const { data: au } = await admin.auth.admin.getUserById(prof.id);
    const u = au?.user;
    if (!u || !u.email_confirmed_at || (u.email ?? "").toLowerCase() !== data.email) throw new Error("That account has not confirmed its email address yet.");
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
    const { data: removed, error: delErr } = await admin.from("org_memberships").delete().eq("org_id", data.orgId).eq("user_id", data.userId).select("user_id");
    if (delErr || !removed?.length) throw new Error("Member not found in this organization");
    // Email is read only after confirming the user was a member of this org.
    const { data: prof } = await admin.from("profiles").select("email").eq("id", data.userId).maybeSingle();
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

const DRAFT_INSTRUCTIONS = `You convert a security policy written in plain English into ONE structured JSON rule for an AI-agent guardrail engine.
Return ONLY a JSON object, no prose, with this exact shape:
{"action": "api"|"sql"|"file"|"any", "condition": {...}, "decision": "allow"|"block"|"approval", "name": "short human title"}
action: api = API calls including payments/refunds/transfers; sql = database queries; file = file operations; any = all.
condition is one of:
{"type":"sql_delete_without_where"}  (DELETE or UPDATE with no WHERE clause)
{"type":"amount_over","value":<number in dollars>}
{"type":"contains_ssn"}  (SSN / social security number pattern in request or response)
{"type":"contains_text","value":"<text>"}
{"type":"risk_over","value":<0-100>}
{"type":"verb_is","value":"<verb e.g. DROP, DELETE, POST>"}
{"type":"always"}
decision: "approval" means require human approval.
If the request cannot be expressed, return {"error":"<short reason>"}.`;

/** AI drafts a structured rule from plain English. Not saved: the user confirms first. */
export const draftRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; text: string }) => {
    const orgId = orgOf(i);
    const text = typeof i?.text === "string" ? i.text.trim() : "";
    if (!text || text.length > 300) throw new Error("Describe the rule in 1–300 characters");
    return { orgId, text };
  })
  .handler(async ({ data, context }) => {
    await assertOrgAccess((context as Ctx).supabase, context.userId, (context as Ctx).claims, data.orgId, CAN.editPolicies);
    const { generateResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    let raw = "";
    try {
      const res = await generateResponse({ model: "openai/gpt-6.1-terra", instructions: DRAFT_INSTRUCTIONS, input: data.text });
      for (const item of (res as any).output ?? []) for (const c of item?.content ?? []) if (c?.type === "output_text") raw += c.text;
    } catch (e) {
      if (e instanceof GatewayError) { console.error("draftRule gateway error", e.code, e.ids); throw new Error(e.code === "payment_required" ? "AI credits exhausted" : "AI conversion is unavailable right now, use the builder below"); }
      throw e;
    }
    let j: any;
    try { j = JSON.parse(raw.replace(/^```(?:json)?|```$/g, "").trim()); } catch { throw new Error("AI returned an unreadable rule, try rephrasing"); }
    if (j?.error) throw new Error(`Couldn't convert: ${String(j.error).slice(0, 160)}`);
    const rule = validateCustomRule(j);
    if (!rule) throw new Error("AI returned an unsupported rule, try rephrasing");
    const name = typeof j.name === "string" && j.name.trim() ? j.name.trim().slice(0, 120) : describeRule(rule);
    return { rule, name };
  });

const ARTIFACT_KINDS = ["pdf", "jpeg", "png", "gif", "webp", "email", "receipt", "text", "unknown"];
const VERDICTS = ["genuine", "review", "forged"];

/** Records an authenticity verdict the team ran, in that organization's history. */
export const saveAuthenticityCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string; fileName: string; kind: string; score: number; verdict: string; findings: unknown; facts: unknown }) => {
    const orgId = orgOf(i);
    const fileName = typeof i?.fileName === "string" ? i.fileName.trim().slice(0, 200) : "";
    if (!fileName) throw new Error("Missing artifact name");
    if (!ARTIFACT_KINDS.includes(i?.kind)) throw new Error("Unknown artifact kind");
    if (!VERDICTS.includes(i?.verdict)) throw new Error("Unknown verdict");
    const score = typeof i?.score === "number" && isFinite(i.score) ? Math.max(0, Math.min(100, Math.round(i.score))) : NaN;
    if (!isFinite(score)) throw new Error("Invalid score");
    const findings = Array.isArray(i?.findings) ? i.findings.slice(0, 60) : [];
    const facts = Array.isArray(i?.facts) ? i.facts.slice(0, 40) : [];
    return { orgId, fileName, kind: i.kind, score, verdict: i.verdict, findings, facts };
  })
  .handler(async ({ data, context }) => {
    const { admin, email } = await gate(context as Ctx, data.orgId, CAN.runTasks);
    const { error } = await admin.from("authenticity_checks").insert({
      org_id: data.orgId, created_by: context.userId, file_name: data.fileName, artifact_kind: data.kind,
      score: data.score, verdict: data.verdict, findings: data.findings, facts: data.facts,
    });
    if (error) throw new Error("Could not save the check");
    await audit(admin, data.orgId, context.userId, email, "authenticity.checked", `${data.fileName} → ${data.verdict} (${data.score})`);
    return { ok: true };
  });

/** Recent authenticity checks for this organization only. */
export const listAuthenticityChecks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { orgId: string }) => ({ orgId: orgOf(i) }))
  .handler(async ({ data, context }) => {
    const { admin } = await gate(context as Ctx, data.orgId, () => true);
    const { data: rows, error } = await admin.from("authenticity_checks")
      .select("id,file_name,artifact_kind,score,verdict,findings,created_at").eq("org_id", data.orgId)
      .order("created_at", { ascending: false }).limit(50);
    if (error) throw new Error("Could not load history");
    return rows ?? [];
  });
