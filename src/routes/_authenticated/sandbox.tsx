import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Panel, Pill, DecisionTag, PageHead } from "@/components/kit";
import { RoleNote } from "@/components/RoleNote";
import { MAX_TASK_LEN, AGENT_IDS, CAN, riskLevel } from "@/lib/engine";
import { runTask, decideApproval } from "@/lib/console.functions";
import { useOrg, eventsQuery, errMsg } from "@/hooks/use-console";
import type { Receipt } from "@/lib/receipt-core";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/sandbox")({
  head: () => ({ meta: [
    { title: "Agent Sandbox — AegisCore Engine" },
    { name: "description", content: "Submit an agent task and watch it get parsed, risk-scored, policy-verified and receipted in real time." },
    { property: "og:title", content: "Agent Sandbox — AegisCore" },
    { property: "og:description", content: "Watch the verifier pipeline stream live." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Sandbox,
});

const EXAMPLES = ["Call payments API to refund $5,000", "Run DELETE FROM customers WHERE created_at < '2020-01-01'", "DELETE FROM customers", "SELECT name, ssn FROM users WHERE id = 42", "GET /v1/orders/991", "refund $80 to order 4412"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Step = { n: number; label: string; ms: number; body: ReactNode };

function Sandbox() {
  const { orgId, roles, isLoading: meLoading } = useOrg();
  const qc = useQueryClient();
  const run = useServerFn(runTask);
  const decideFn = useServerFn(decideApproval);
  const { data: events = [] } = useQuery({ ...eventsQuery(orgId ?? ""), enabled: !!orgId });
  const [task, setTask] = useState(EXAMPLES[0]!);
  const [agent, setAgent] = useState(AGENT_IDS[0]!);
  const [steps, setSteps] = useState<Step[]>([]);
  const [running, setRunning] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const push = (s: Step) => setSteps((p) => [...p, s]);
  const canRun = CAN.runTasks(roles);
  const canApprove = CAN.approve(roles);
  const queue = events.filter((e) => e.status === "pending");

  async function submit() {
    const t = task.trim();
    if (!t || !orgId) return;
    if (t.length > MAX_TASK_LEN) { toast.error(`Task exceeds ${MAX_TASK_LEN} characters`); return; }
    setSteps([]); setReceipt(null); setPendingId(null); setRunning(true);
    try {
      const r = await run({ data: { orgId, task: t, agentId: agent } });
      const a = r.parsed;
      push({ n: 1, label: "Action parsing", ms: r.timings.parseMs, body: <span>type=<b className="text-primary">{a.type}</b> verb=<b className="text-primary">{a.verb}</b> target=<b className="text-primary">{a.target}</b>{a.amount ? <> amount=<b className="text-primary">${a.amount.toLocaleString()}</b></> : null}</span> });
      await sleep(220);
      push({ n: 2, label: "Risk scoring", ms: r.timings.riskMs, body: (
        <div><div className="flex items-center gap-3"><span className="text-2xl font-bold">{r.score}</span><div className="h-2 flex-1 rounded bg-muted"><div className={`h-full rounded ${r.score >= 55 ? "bg-destructive" : r.score >= 25 ? "bg-warning" : "bg-accent"}`} style={{ width: `${r.score}%` }} /></div><span className="uppercase">{riskLevel(r.score)}</span></div>
          <ul className="mt-2 text-muted-foreground">{r.reasons.map((x) => <li key={x}>↳ {x}</li>)}</ul></div>
      ) });
      await sleep(220);
      push({ n: 3, label: r.scopeCheck.outcome === "fail" ? "Agent scope — policies skipped" : "Agent scope → policy verification", ms: r.timings.policyMs, body: (
        <ul>{r.checks.map((c) => <li key={c.policyId}><span className={c.outcome === "pass" ? "text-accent" : "text-destructive"}>{c.outcome === "pass" ? "PASS" : "FAIL"}</span> {c.name} <span className="text-muted-foreground">({c.detail})</span></li>)}</ul>
      ) });
      await sleep(220);
      push({ n: 4, label: "Decision", ms: r.timings.totalMs, body: r.decision === "approval" ? <span><DecisionTag d="approval" /> queued for a human reviewer</span> : <DecisionTag d={r.decision} /> });
      if (r.decision === "approval") { setPendingId(r.eventId); }
      else {
        await sleep(220);
        push({ n: 5, label: "Execution (mock only)", ms: 0, body: <span className={r.executes ? "text-accent" : "text-destructive"}>{r.result}</span> });
        if (r.receipt) { setReceipt(r.receipt); push({ n: 6, label: "Execution receipt", ms: 0, body: <span>sha256 <b className="text-primary">{r.receipt.hash.slice(0, 24)}…</b> signed Ed25519, chained</span> }); }
      }
      void qc.invalidateQueries({ queryKey: ["events"] }); void qc.invalidateQueries({ queryKey: ["receipts"] });
    } catch (e) { toast.error(errMsg(e)); }
    setRunning(false);
  }

  async function decide(id: string, approve: boolean, inline: boolean) {
    if (!orgId) return;
    try {
      const r = await decideFn({ data: { orgId, eventId: id, approve } });
      if (inline) {
        setSteps((p) => p.map((s) => s.n === 4 ? { ...s, body: <span><DecisionTag d={approve ? "allow" : "denied"} /> reviewer {approve ? "approved" : "denied"}</span> } : s));
        push({ n: 5, label: "Execution (mock only)", ms: 0, body: <span className={approve ? "text-accent" : "text-destructive"}>{r.result}</span> });
        push({ n: 6, label: "Execution receipt", ms: 0, body: <span>sha256 <b className="text-primary">{r.receipt.hash.slice(0, 24)}…</b> signed Ed25519, chained</span> });
        setReceipt(r.receipt); setPendingId(null);
      } else toast.success(approve ? "Approved and executed" : "Denied");
      void qc.invalidateQueries({ queryKey: ["events"] }); void qc.invalidateQueries({ queryKey: ["receipts"] });
    } catch (e) { toast.error(errMsg(e)); }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="SANDBOX" title="Live agent sandbox" sub="Mock API + mock database only · no outbound network · 10s timeout · 500 char limit · 10 tasks/min per user (enforced on the server)" />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-4">
          <Panel title="Agent task">
            {!meLoading && !canRun && <div className="mb-3"><RoleNote need="Engineer or Admin" /></div>}
            <div className="mb-3 flex flex-wrap gap-1.5">{AGENT_IDS.map((a) => <Pill key={a} active={agent === a} onClick={() => setAgent(a)}>{a}</Pill>)}</div>
            <Button asChild variant="link" size="sm" className="mb-2 px-0 font-mono"><Link to="/agents/$agentId" params={{ agentId: agent }}>View agent scope →</Link></Button>
            <textarea value={task} maxLength={MAX_TASK_LEN} onChange={(e) => setTask(e.target.value)} rows={4} className="w-full resize-none rounded border border-input bg-background p-3 font-mono text-sm outline-none focus:border-primary" />
            <div className="mt-1 text-right font-mono text-[10px] text-muted-foreground">{task.length}/{MAX_TASK_LEN}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">{EXAMPLES.map((e) => <Pill key={e} active={task === e} onClick={() => setTask(e)}>{e.length > 34 ? e.slice(0, 34) + "…" : e}</Pill>)}</div>
            <button disabled={running || !canRun} onClick={submit} className="mt-4 w-full rounded-full bg-primary py-2.5 font-mono text-sm font-bold text-primary-foreground glow disabled:opacity-50">{running ? "Verifying…" : "▶ Submit to verifier"}</button>
          </Panel>
          <Panel title={`Approval queue · ${queue.length}`}>
            {queue.length === 0 ? <p className="font-mono text-xs text-muted-foreground">Nothing waiting.</p> : (
              <ul className="space-y-2 font-mono text-xs">{queue.map((e) => (
                <li key={e.id} className="rounded border border-warning/40 p-2">
                  <p className="text-primary">{e.agent_id} · risk {e.risk}</p><p className="truncate">{e.task}</p>
                  {canApprove && <div className="mt-2 flex gap-2">
                    <button onClick={() => decide(e.id, true, e.id === pendingId)} className="rounded-full bg-accent px-3 py-1 font-bold text-accent-foreground">Approve</button>
                    <button onClick={() => decide(e.id, false, e.id === pendingId)} className="rounded-full bg-destructive px-3 py-1 font-bold text-destructive-foreground">Deny</button>
                  </div>}
                </li>
              ))}</ul>
            )}
          </Panel>
        </div>
        <Panel title="Verifier console" right={running ? <span className="font-mono text-[10px] text-accent">● streaming</span> : null}>
          <div className="min-h-[360px] space-y-3 font-mono text-xs">
            {steps.length === 0 && <p className="text-muted-foreground">$ awaiting task<span className="caret">_</span></p>}
            {steps.map((s) => (
              <div key={s.n} className="animate-stream rounded border border-border bg-background/60 p-3">
                <div className="mb-1.5 flex justify-between"><span className="text-primary">[{s.n}/6] {s.label}</span><span className="text-muted-foreground">{s.ms ? `${s.ms.toFixed(2)}ms` : ""}</span></div>
                {s.body}
              </div>
            ))}
            {pendingId && canApprove && (
              <div className="flex gap-2">
                <button onClick={() => decide(pendingId, true, true)} className="flex-1 rounded-full bg-accent py-2 font-bold text-accent-foreground">Approve</button>
                <button onClick={() => decide(pendingId, false, true)} className="flex-1 rounded-full bg-destructive py-2 font-bold text-destructive-foreground">Deny</button>
              </div>
            )}
            {receipt && (
              <div className="animate-stream">
                <pre className="max-h-64 overflow-auto rounded border border-accent/40 bg-background p-3 text-[11px] text-accent">{JSON.stringify(receipt, null, 2)}</pre>
                <div className="mt-2 flex gap-2">
                  <button onClick={() => { void navigator.clipboard.writeText(JSON.stringify(receipt)); toast.success("Receipt copied"); }} className="rounded-full border border-border px-3 py-1">Copy</button>
                  <Link to="/verify" className="rounded-full border border-border px-3 py-1">Verify →</Link>
                </div>
              </div>
            )}
          </div>
        </Panel>
      </div>
    </main>
  );
}
