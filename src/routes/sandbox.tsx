import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Panel, Pill, DecisionTag, PageHead } from "@/components/kit";
import { parseAction, scoreRisk, evaluatePolicies, decide, riskLevel, MAX_TASK_LEN, type Decision, type ParsedAction, type PolicyResult } from "@/lib/engine";
import { getState, setState, audit } from "@/lib/store";
import { signReceipt } from "@/lib/receipts.functions";
import { GENESIS, type Receipt } from "@/lib/receipt-core";

export const Route = createFileRoute("/sandbox")({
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
const AGENT = "agt_sandbox_01";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Mock systems only — no network, no real data.
const MOCK_DB: Record<string, number> = { customers: 18420, users: 9311, orders: 77210, sessions: 4012 };
function mockExecute(a: ParsedAction): string {
  if (a.type === "sql") {
    const rows = MOCK_DB[a.target] ?? 0;
    if (a.verb === "SELECT") return `mockdb: ${Math.min(rows, a.hasWhere ? 1 : 50)} row(s) returned from ${a.target}`;
    return `mockdb: ${a.verb} affected ${a.hasWhere ? Math.max(1, Math.round(rows * 0.03)) : rows} row(s) in ${a.target}`;
  }
  if (a.type === "payment") return `mock-payments: ${a.verb} $${(a.amount ?? 0).toLocaleString()} → txn_${Math.random().toString(36).slice(2, 10)} status=succeeded`;
  if (a.type === "api") return `mock-api: ${a.verb} ${a.target} → 200 OK (stub)`;
  if (a.type === "file") return `mock-fs: ${a.verb} ${a.target} ok (virtual fs)`;
  return "mock: no-op";
}

type Step = { n: number; label: string; ms: number; body: React.ReactNode };

function Sandbox() {
  const [task, setTask] = useState(EXAMPLES[0]!);
  const [steps, setSteps] = useState<Step[]>([]);
  const [running, setRunning] = useState(false);
  const [pending, setPending] = useState<null | ((approved: boolean) => void)>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const lastRuns = useRef<number[]>([]);

  const push = (s: Step) => setSteps((p) => [...p, s]);

  async function run() {
    const t = task.trim();
    if (!t) return undefined;
    if (t.length > MAX_TASK_LEN) return void toast.error(`Task exceeds ${MAX_TASK_LEN} characters`);
    const now = Date.now();
    lastRuns.current = lastRuns.current.filter((x) => now - x < 60000);
    if (lastRuns.current.length >= 10) return void toast.error("Rate limit: 10 tasks per minute");
    lastRuns.current.push(now);
    setSteps([]); setReceipt(null); setRunning(true);

    const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error("Sandbox timeout (10s)")), 10000));
    try { await Promise.race([pipeline(t), timeout]); } catch (e) { toast.error((e as Error).message); setPending(null); }
    setRunning(false);
    return undefined;
  }

  async function pipeline(t: string) {
    const T0 = performance.now();
    let t0 = performance.now();
    const a = parseAction(t);
    await sleep(250);
    push({ n: 1, label: "Action parsing", ms: performance.now() - t0, body: <span>type=<b className="text-primary">{a.type}</b> verb=<b className="text-primary">{a.verb}</b> target=<b className="text-primary">{a.target}</b>{a.amount ? <> amount=<b className="text-primary">${a.amount.toLocaleString()}</b></> : null}</span> });

    t0 = performance.now();
    const { score, reasons } = scoreRisk(a);
    const level = riskLevel(score);
    await sleep(250);
    push({ n: 2, label: "Risk scoring", ms: performance.now() - t0, body: (
      <div><div className="flex items-center gap-3"><span className="text-2xl font-bold">{score}</span><div className="h-2 flex-1 rounded bg-muted"><div className={`h-full rounded ${score >= 55 ? "bg-destructive" : score >= 25 ? "bg-warning" : "bg-accent"}`} style={{ width: `${score}%` }} /></div><span className="uppercase">{level}</span></div>
        <ul className="mt-2 text-muted-foreground">{reasons.map((r) => <li key={r}>↳ {r}</li>)}</ul></div>
    ) });

    t0 = performance.now();
    const results: PolicyResult[] = evaluatePolicies(a, score, t, getState().policies);
    await sleep(300);
    push({ n: 3, label: "Policy verification", ms: performance.now() - t0, body: (
      <ul>{results.map((r) => <li key={r.policyId}><span className={r.outcome === "pass" ? "text-accent" : "text-destructive"}>{r.outcome === "pass" ? "PASS" : "FAIL"}</span> {r.name} <span className="text-muted-foreground">({r.detail})</span></li>)}</ul>
    ) });
    const verifyMs = performance.now() - T0 - 800; // exclude visual pacing

    let decision: Decision = decide(results);
    let status: "done" | "denied" = "done";
    t0 = performance.now();
    if (decision === "approval") {
      push({ n: 4, label: "Decision", ms: 0, body: <span><DecisionTag d="approval" /> awaiting human reviewer…</span> });
      const approved = await new Promise<boolean>((res) => setPending(() => res));
      setPending(null);
      audit(approved ? "approval.granted" : "approval.denied", t);
      setSteps((p) => p.map((s) => s.n === 4 ? { ...s, ms: performance.now() - t0, body: <span><DecisionTag d={approved ? "allow" : "denied"} /> reviewer {approved ? "approved" : "denied"} the action</span> } : s));
      if (!approved) status = "denied";
    } else {
      push({ n: 4, label: "Decision", ms: performance.now() - t0, body: <DecisionTag d={decision} /> });
    }

    t0 = performance.now();
    const executes = decision === "allow" || (decision === "approval" && status === "done");
    const result = executes ? mockExecute(a) : status === "denied" ? "not executed: denied by reviewer" : "not executed: blocked by policy";
    await sleep(250);
    push({ n: 5, label: "Execution (mock only)", ms: performance.now() - t0, body: <span className={executes ? "text-accent" : "text-destructive"}>{result}</span> });

    t0 = performance.now();
    const prev = getState().receipts[0];
    const r = await signReceipt({ data: {
      receiptId: `rcpt_${crypto.randomUUID().slice(0, 12)}`, task: t, agentId: AGENT,
      checks: results.map((x) => ({ name: x.name, outcome: x.outcome, detail: x.detail })),
      riskScore: score, decision: status === "denied" ? "denied" : decision, result, timestamp: "", prevHash: prev?.hash ?? GENESIS,
    } });
    setReceipt(r);
    push({ n: 6, label: "Execution receipt", ms: performance.now() - t0, body: <span>sha256 <b className="text-primary">{r.hash.slice(0, 24)}…</b> signed Ed25519</span> });

    const violations = results.filter((x) => x.outcome === "fail").map((x) => x.name);
    setState((s) => ({
      receipts: [r, ...s.receipts].slice(0, 200),
      events: [...s.events, { id: r.body.receiptId, ts: Date.now(), agentId: AGENT, task: t, type: a.type, risk: score, level, decision, latencyMs: Math.max(0.1, verifyMs), violations, simulated: false, status }].slice(-500),
    }));
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="SANDBOX" title="Live agent sandbox" sub="Mock API + mock database only · no outbound network · 10s timeout · 500 char limit · 10 tasks/min" />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Panel title="Agent task">
          <textarea value={task} maxLength={MAX_TASK_LEN} onChange={(e) => setTask(e.target.value)} rows={4}
            className="w-full resize-none rounded border border-input bg-background p-3 font-mono text-sm outline-none focus:border-primary" />
          <div className="mt-1 text-right font-mono text-[10px] text-muted-foreground">{task.length}/{MAX_TASK_LEN}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">{EXAMPLES.map((e) => <Pill key={e} active={task === e} onClick={() => setTask(e)}>{e.length > 34 ? e.slice(0, 34) + "…" : e}</Pill>)}</div>
          <button disabled={running} onClick={run} className="mt-4 w-full rounded-full bg-primary py-2.5 font-mono text-sm font-bold text-primary-foreground glow disabled:opacity-50">
            {running ? "Verifying…" : "▶ Submit to verifier"}
          </button>
          <p className="mt-3 font-mono text-[10px] text-muted-foreground">agent: {AGENT}</p>
        </Panel>
        <Panel title="Verifier console" right={running ? <span className="font-mono text-[10px] text-accent">● streaming</span> : null}>
          <div className="min-h-[360px] space-y-3 font-mono text-xs">
            {steps.length === 0 && <p className="text-muted-foreground">$ awaiting task<span className="caret">_</span></p>}
            {steps.map((s) => (
              <div key={s.n} className="animate-stream rounded border border-border bg-background/60 p-3">
                <div className="mb-1.5 flex justify-between"><span className="text-primary">[{s.n}/6] {s.label}</span><span className="text-muted-foreground">{s.ms.toFixed(1)}ms</span></div>
                {s.body}
              </div>
            ))}
            {pending && (
              <div className="flex gap-2">
                <button onClick={() => pending(true)} className="flex-1 rounded-full bg-accent py-2 font-bold text-accent-foreground">Approve</button>
                <button onClick={() => pending(false)} className="flex-1 rounded-full bg-destructive py-2 font-bold text-destructive-foreground">Deny</button>
              </div>
            )}
            {receipt && (
              <div className="animate-stream">
                <pre className="max-h-64 overflow-auto rounded border border-accent/40 bg-background p-3 text-[11px] text-accent">{JSON.stringify(receipt, null, 2)}</pre>
                <div className="mt-2 flex gap-2">
                  <button onClick={() => { navigator.clipboard.writeText(JSON.stringify(receipt)); toast.success("Receipt copied"); }} className="rounded-full border border-border px-3 py-1">Copy</button>
                  <Link to="/receipts" className="rounded-full border border-border px-3 py-1">Verify →</Link>
                </div>
              </div>
            )}
          </div>
        </Panel>
      </div>
    </main>
  );
}
