import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Check, X, Copy } from "lucide-react";
import { PageHead, DecisionTag } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useOrg, errMsg } from "@/hooks/use-console";
import { getApproval, decideApproval } from "@/lib/console.functions";
import { CAN, effectiveApprovalStatus, scanInjection } from "@/lib/engine";
import { RiskFactors } from "@/components/RiskFactors";

export const Route = createFileRoute("/_authenticated/approvals/$eventId")({
  validateSearch: (s: Record<string, unknown>) => ({ orgId: typeof s["orgId"] === "string" ? s["orgId"] : "", choice: s["choice"] === "approve" ? "approve" : s["choice"] === "deny" ? "deny" : "" }),
  head: () => ({ meta: [
    { title: "Review agent request — Montclair LMK Holdings, LLC" }, { name: "description", content: "Approve or deny an agent action with a recorded reason and enforced deadline." },
    { property: "og:title", content: "Agent approval review — Montclair LMK Holdings, LLC" }, { property: "og:description", content: "Authenticated, audited human review of agent actions." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: ApprovalPage,
});

function ApprovalPage() {
  const { eventId } = Route.useParams(), search = Route.useSearch();
  const { orgId: selectedOrg, orgs } = useOrg();
  const orgId = search.orgId || selectedOrg;
  const role = orgs.find((o) => o.id === orgId)?.role;
  const read = useServerFn(getApproval), decide = useServerFn(decideApproval), qc = useQueryClient();
  const [reason, setReason] = useState(""), [busy, setBusy] = useState(false);
  const approval = useQuery({ queryKey: ["approval", orgId, eventId], enabled: Boolean(orgId), refetchInterval: 2000, queryFn: () => {
    if (!orgId) throw new Error("Select an organization");
    return read({ data: { orgId, eventId } });
  } });
  const event = approval.data?.event;
  const status = event ? effectiveApprovalStatus(event) : "";
  async function review(approve: boolean) {
    if (!orgId) return; setBusy(true);
    try { await decide({ data: { orgId, eventId, approve, reason } }); toast.success(approve ? "Request approved" : "Request denied"); void qc.invalidateQueries({ queryKey: ["approval"] }); void qc.invalidateQueries({ queryKey: ["events"] }); void qc.invalidateQueries({ queryKey: ["audit"] }); }
    catch (error) { toast.error(errMsg(error)); } finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-4xl px-4 py-8">
    <PageHead k="HUMAN REVIEW" title="Agent approval request" sub={orgs.find((o) => o.id === orgId)?.name ?? "Organization-scoped review"} />
    {approval.isError ? <p role="alert" className="text-destructive">{errMsg(approval.error)}</p> : !event ? <p>Loading request…</p> : <>
      <div className="space-y-3 border-y border-border py-5 font-mono text-sm">
        <p className="text-primary">{event.agent_id} · risk {event.risk} · <DecisionTag d={status === "pending" ? "approval" : event.decision === "allow" ? "allow" : "denied"} /></p>
        <p className="break-words">{event.task}</p>
        {Array.isArray(event.reasons) && event.reasons.includes("Possible injection (+35)") && <RiskFactors reasons={["Possible injection (+35)"]} input={event.task} injection={scanInjection(event.task)} />}
        <p className="text-muted-foreground">Deadline: {event.approval_deadline ? new Date(event.approval_deadline).toLocaleString() : "Expired"}</p>
        {status !== "pending" && <p>{event.reviewer_email ?? "system"} · {event.decided_at ? new Date(event.decided_at).toLocaleString() : "Deadline reached"} · {event.decision_reason ?? "Approval timeout — denied by default"}</p>}
      </div>
      {status === "pending" && role && CAN.approve([role]) && <section className="mt-5 space-y-3">
        <label className="block text-sm" htmlFor="review-reason">Review reason</label>
        <Textarea id="review-reason" value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
        <div className="flex flex-wrap gap-2"><Button disabled={busy || reason.trim().length < 3} onClick={() => review(true)} variant={search.choice === "deny" ? "outline" : "default"} className="rounded-full"><Check />Approve</Button><Button disabled={busy || reason.trim().length < 3} onClick={() => review(false)} variant="destructive" className="rounded-full"><X />Deny</Button></div>
      </section>}
      <section className="mt-8 border-t border-border pt-5"><h2 className="mb-3 font-mono text-xs text-primary">ALERT DELIVERY</h2><p className="text-sm text-muted-foreground">Email: sender domain required · Slack webhook: not connected</p>
        <Button variant="outline" size="sm" className="mt-3 rounded-full" onClick={() => { void navigator.clipboard.writeText(JSON.stringify(approval.data?.slackPayload, null, 2)); toast.success("Slack placeholder payload copied"); }}><Copy />Copy Slack payload</Button>
      </section>
      {approval.data?.receipt && <pre className="mt-5 max-h-64 overflow-auto rounded border border-border p-3 font-mono text-xs">{JSON.stringify(approval.data.receipt, null, 2)}</pre>}
    </>}
  </main>;
}