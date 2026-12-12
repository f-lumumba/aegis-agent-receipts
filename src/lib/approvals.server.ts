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

/** Approval links always point at the app's own configured address, never a caller-supplied host. */
export function trustedAppOrigin(): string {
  const raw = process.env['APP_PUBLIC_ORIGIN'] || 'https://montclairlmk.com';
  const u = new URL(raw);
  if (u.protocol !== 'https:') throw new Error('APP_PUBLIC_ORIGIN must be https');
  return u.origin;
}

/** Email delivery uses current org reviewers. Slack remains explicitly a placeholder. */
export async function recordApprovalAlert(admin: any, orgId: string, event: any, _origin?: string) {
  if (event.org_id !== orgId || event.status !== 'pending' || event.decision !== 'approval') throw new Error('Invalid approval alert scope');
  const links = approvalLinks(trustedAppOrigin(), orgId, event.id);
  const slack = slackApprovalPayload(event.agent_id, event.risk, event.approval_deadline, links);
  let sent = 0, suppressed = 0, failed = 0;
  try {
    const { organizationReviewers } = await import('./notifications.server');
    const { sendTemplateEmail } = await import('./email-templates/send-email');
    const reviewers = await organizationReviewers(admin, orgId);
    for (const reviewer of reviewers) {
      try {
        const delivery = await sendTemplateEmail('approval-alert', reviewer.email, {
          templateData: { agentId: event.agent_id, risk: event.risk, deadline: event.approval_deadline, approveUrl: links.approve, denyUrl: links.deny },
          idempotencyKey: `approval-alert-${event.id}-${reviewer.id}`,
        });
        if (delivery.sent) sent++; else suppressed++;
      } catch { failed++; }
    }
  } catch { failed++; }
  const email = failed ? 'send_failed' : sent ? 'sent' : suppressed ? 'recipient_suppressed' : 'no_reviewers';
  const { error } = await admin.from("audit_log").insert({ org_id: orgId, action: "approval.alert_delivery", detail: `${event.id}: email=${email}; sent=${sent}; suppressed=${suppressed}; failed=${failed}; Slack webhook placeholder only` });
  if (error) throw new Error("Could not record alert delivery state");
  return { email, slack: "placeholder" as const, links, slackPayload: slack };
}