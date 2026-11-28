import { appendReceipt } from "./receipt-sign.server";
import { approvalLinks, slackApprovalPayload } from "./engine";

/** Materializes timestamp-based default denials on access; correctness never depends on a browser timer. */
export async function expireApprovals(admin: any, orgId: string, eventId?: string) {
  const { data, error } = await admin.rpc("expire_approvals", { _org: orgId, _event: eventId ?? null });
  if (error) throw new Error("Could not enforce approval deadlines");
  return data ?? [];
}

export async function approvalReceipt(admin: any, orgId: string, event: any) {
  const final = event.status !== "pending";
  const decision = final ? (event.decision === "allow" ? "approved" : "denied") : "approval";
  const { data: existing, error } = await admin.from("receipts").select("body,hash,signature,public_key").eq("org_id", orgId).eq("event_id", event.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Could not load approval receipt");
  if (existing?.body?.decision === decision) return { body: existing.body, hash: existing.hash, signature: existing.signature, publicKey: existing.public_key, alg: "Ed25519+SHA-256" as const };
  return appendReceipt(admin, orgId, event.id, {
    receiptId: `rcpt_${event.id.slice(0, 12)}`, task: event.task, agentId: event.agent_id,
    checks: [...(event.checks ?? []).map((c: any) => ({ name: c.name, outcome: c.outcome, detail: c.detail })),
      { name: final ? "Approval resolution" : "Approval deadline", outcome: final && event.decision !== "allow" ? "fail" : "pass", detail: final ? `reviewer=${event.reviewer_email ?? "system"}; at=${event.decided_at}; reason=${event.decision_reason}` : `Waiting until ${event.approval_deadline}; default=deny` }],
    riskScore: event.risk, decision, result: event.result ?? "not executed: waiting for approval",
  });
}

/** Integration placeholder only: never pretend that email or Slack has been delivered. */
export async function recordApprovalAlert(admin: any, orgId: string, event: any, origin: string) {
  const links = approvalLinks(origin, orgId, event.id);
  const slack = slackApprovalPayload(event.agent_id, event.risk, event.approval_deadline, links);
  const { error } = await admin.from("audit_log").insert({ org_id: orgId, action: "approval.alert_pending", detail: `${event.id}: email requires sender domain; Slack webhook placeholder only` });
  if (error) throw new Error("Could not record alert delivery state");
  return { email: "sender_domain_required" as const, slack: "placeholder" as const, links, slackPayload: slack };
}