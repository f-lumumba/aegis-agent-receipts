import { createFileRoute } from "@tanstack/react-router";
import { checkAgentScope, killSwitchCheck, evaluateScopedAction, riskLevel, keyStatus, MAX_TASK_LEN, API_RATE_PER_MIN, API_MAX_BODY_BYTES, type Policy, type PolicyRule } from "@/lib/engine";
import { sha256Hex } from "@/lib/receipt-core";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Authorization, Content-Type" };
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...CORS, ...extra } });
const fail = (status: number, code: string, message: string, extra?: Record<string, string>) => json({ error: { code, message } }, status, extra);

/** Public evaluation API: authenticates an agent key, checks an action against the org's active policies, returns a signed receipt. Never executes the action. */
export const Route = createFileRoute("/api/v1/check")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const t0 = performance.now();
        const auth = request.headers.get("authorization") ?? "";
        const key = auth.match(/^Bearer\s+(ak_live_[0-9a-f]{48})$/)?.[1];
        if (!key) return fail(401, "unauthorized", "Missing or malformed API key. Use: Authorization: Bearer ak_live_…");

        const len = Number(request.headers.get("content-length") ?? "0");
        if (len > API_MAX_BODY_BYTES) return fail(413, "payload_too_large", `Body must be ≤ ${API_MAX_BODY_BYTES} bytes`);
        const raw = await request.text();
        if (new TextEncoder().encode(raw).length > API_MAX_BODY_BYTES) return fail(413, "payload_too_large", `Body must be ≤ ${API_MAX_BODY_BYTES} bytes`);
        let body: any;
        try { body = JSON.parse(raw); } catch { return fail(400, "invalid_json", "Body must be JSON"); }
        const action = typeof body?.action === "string" ? body.action.trim() : "";
        const requestId = typeof body?.requestId === "string" ? body.requestId : null;
        if (requestId && !/^[0-9a-f-]{36}$/.test(requestId)) return fail(400, "invalid_request", "Invalid approval request ID");
        if (!requestId && (!action || action.length > MAX_TASK_LEN)) return fail(400, "invalid_action", `"action" must be a string of 1–${MAX_TASK_LEN} characters`);

        const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
        const { data: k } = await admin.from("agent_keys").select("id, org_id, agent_id, revoked_at, expires_at, load_test").eq("key_hash", await sha256Hex(key)).maybeSingle();
        if (!k || !k.org_id) return fail(401, "unauthorized", "Invalid API key");
        const status = keyStatus(k);
        if (status !== "active") return fail(401, `key_${status}`, `This API key is ${status}`);
        const orgId = k.org_id;
        const { expireApprovals, approvalReceipt, recordApprovalAlert } = await import("@/lib/approvals.server");
        if (requestId) {
          const { data: found } = await admin.from("events").select("id").eq("org_id", orgId).eq("key_id", k.id).eq("id", requestId).maybeSingle();
          if (!found) return fail(404, "not_found", "Approval request not found for this key");
          await expireApprovals(admin, orgId, requestId);
          const { data: event } = await admin.from("events").select("*").eq("org_id", orgId).eq("key_id", k.id).eq("id", requestId).maybeSingle();
          if (!event) return fail(404, "not_found", "Approval request not found");
          const receipt = await approvalReceipt(admin, orgId, event);
          return json({ id: event.id, decision: event.decision, status: event.status, approvalDeadline: event.approval_deadline, reviewer: event.reviewer_email, decidedAt: event.decided_at, reason: event.decision_reason, executed: false, receipt }, event.status === "pending" ? 202 : 200, { "Retry-After": "5" });
        }

        const since = new Date(Date.now() - 60000).toISOString();
        const { count } = await admin.from("events").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("key_id", k.id).gte("created_at", since);
        if ((count ?? 0) >= API_RATE_PER_MIN) return fail(429, "rate_limited", `Limit is ${API_RATE_PER_MIN} checks per minute per key`, { "Retry-After": "60" });

        const { loadAgentControl } = await import("@/lib/agent-control.server");
        let control;
        try { control = await loadAgentControl(admin, orgId, k.agent_id); }
        catch { return fail(503, "control_unavailable", "Could not load emergency controls; action denied"); }
        const scopeGate = checkAgentScope(action, control.scope);
        let policies: Policy[] = [];
        if (!killSwitchCheck(control.killState) && scopeGate.check.outcome === "pass") {
          const { data: pols, error: policyError } = await admin.from("policies").select("id,name,enabled,rule").eq("org_id", orgId).eq("enabled", true);
          if (policyError) return fail(500, "internal", "Could not load policies");
          policies = (pols ?? []).map((p) => ({ id: p.id, name: p.name, enabled: p.enabled, rule: p.rule as unknown as PolicyRule }));
        }
        const evaluation = evaluateScopedAction(action, control.scope, policies, control.killState);
        const { parsed, score, scopeCheck } = evaluation;
        let { reasons, checks, decision } = evaluation;
        const latency = Math.max(0.01, performance.now() - t0);
        let result = "not executed: evaluation only (API)";

        const { data: ev, error } = await admin.from("events").insert({
          org_id: orgId, user_id: null, agent_id: k.agent_id, task: action, action_type: parsed.type, parsed: parsed as any, risk: score,
          risk_level: riskLevel(score), reasons, checks: checks as any, decision, status: decision === "approval" ? "pending" : "done", latency_ms: latency,
          violations: checks.filter((c) => c.outcome === "fail").map((c) => c.name), result, source: k.load_test ? "loadtest" : "api", simulated: k.load_test === true, key_id: k.id,
        }).select("*").single();
        if (error || !ev) return fail(500, "internal", "Could not record check");
        decision = ev.decision as typeof decision; checks = ev.checks as unknown as typeof checks;
        reasons = Array.isArray(ev.reasons) ? ev.reasons.filter((r): r is string => typeof r === "string") : [];
        result = ev.result ?? "not executed: evaluation only (API)";
        void admin.from("agent_keys").update({ last_used_at: new Date().toISOString() }).eq("id", k.id).eq("org_id", orgId).then(() => {});

        const { appendReceipt } = await import("@/lib/receipt-sign.server");
        const receipt = await appendReceipt(admin, orgId, ev.id, {
          receiptId: `rcpt_${ev.id.slice(0, 12)}`, task: action, agentId: k.agent_id,
          checks: checks.map((c) => ({ name: c.name, outcome: c.outcome, detail: c.detail })), riskScore: score, decision, result,
        });
        const approvalAlert = decision === "approval" ? await recordApprovalAlert(admin, orgId, ev, new URL(request.url).origin) : null;
        return json({ id: ev.id, agentId: k.agent_id, action: { type: parsed.type, verb: parsed.verb, target: parsed.target }, riskScore: score, riskLevel: riskLevel(score), decision, status: ev.status, approvalDeadline: ev.approval_deadline, approvalAlert, reasons, injection: evaluation.injection, checks, scopeCheck, executed: false, latencyMs: Number(latency.toFixed(2)), receipt }, decision === "approval" ? 202 : 200);
      },
    },
  },
});
