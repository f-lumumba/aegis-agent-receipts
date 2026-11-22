import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Panel, Pill, PageHead, DecisionTag } from "@/components/kit";
import { RoleNote } from "@/components/RoleNote";
import { policiesQuery, useOrg, errMsg } from "@/hooks/use-console";
import { createPolicy, updatePolicy } from "@/lib/console.functions";
import { parseAction, scoreRisk, evaluatePolicies, decide, CAN, type Policy, type PolicyRule } from "@/lib/engine";

export const Route = createFileRoute("/_authenticated/policies")({
  head: () => ({ meta: [
    { title: "Policy Editor — AegisCore Engine" },
    { name: "description", content: "Write agent guardrails in plain language or JSON, toggle them live, and test against sample actions." },
    { property: "og:title", content: "Policy Editor — AegisCore" },
    { property: "og:description", content: "Plain-language agent guardrails." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Policies,
});

function Policies() {
  const { orgId, roles, isLoading: meLoading } = useOrg();
  const { data = [] } = useQuery({ ...policiesQuery(orgId ?? ""), enabled: !!orgId });
  const canEdit = CAN.editPolicies(roles);
  const qc = useQueryClient();
  const create = useServerFn(createPolicy);
  const update = useServerFn(updatePolicy);
  const policies: Policy[] = data.map((p) => ({ id: p.id, name: p.name, enabled: p.enabled, rule: p.rule as unknown as PolicyRule }));
  const [mode, setMode] = useState<"plain" | "json">("plain");
  const [input, setInput] = useState("Block payments over $20,000");
  const [test, setTest] = useState("DELETE FROM customers");
  const refresh = () => qc.invalidateQueries({ queryKey: ["policies"] });

  async function add() {
    try { await create({ data: { orgId: orgId!, mode, input } }); toast.success("Policy active"); await refresh(); } catch (e) { toast.error(errMsg(e)); }
  }
  async function op(id: string, o: "enable" | "disable" | "delete") {
    try { await update({ data: { orgId: orgId!, id, op: o } }); await refresh(); } catch (e) { toast.error(errMsg(e)); }
  }
  const a = parseAction(test);
  const { score } = scoreRisk(a);
  const results = evaluatePolicies(a, score, test, policies);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="POLICIES" title="Policy editor" sub="Shared across the team. Every change is written to the audit log." />
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4">
          <Panel title="New rule" right={<div className="flex gap-1"><Pill active={mode === "plain"} onClick={() => { setMode("plain"); setInput("Block payments over $20,000"); }}>Plain</Pill><Pill active={mode === "json"} onClick={() => { setMode("json"); setInput('{"kind":"approval_risk_over","threshold":60}'); }}>JSON</Pill></div>}>
            {!meLoading && !canEdit && <div className="mb-3"><RoleNote need="Admin" /></div>}
            <textarea value={input} maxLength={300} onChange={(e) => setInput(e.target.value)} rows={3} className="w-full rounded border border-input bg-background p-3 font-mono text-sm outline-none focus:border-primary" />
            <button disabled={!canEdit} onClick={add} className="mt-3 rounded-full bg-primary px-4 py-2 font-mono text-sm font-bold text-primary-foreground disabled:opacity-50">+ Add policy</button>
          </Panel>
          <Panel title={`Policies · ${policies.filter((p) => p.enabled).length}/${policies.length} active`}>
            <ul className="divide-y divide-border">
              {policies.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-3">
                  <button disabled={!canEdit} onClick={() => op(p.id, p.enabled ? "disable" : "enable")} aria-label={`Toggle ${p.name}`} className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-60 ${p.enabled ? "bg-accent" : "bg-muted"}`}>
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-background transition-all ${p.enabled ? "left-4" : "left-0.5"}`} />
                  </button>
                  <div className="min-w-0 flex-1"><p className="text-sm">{p.name}</p><p className="truncate font-mono text-[10px] text-muted-foreground">{JSON.stringify(p.rule)}</p></div>
                  {canEdit && <button onClick={() => op(p.id, "delete")} className="font-mono text-xs text-muted-foreground hover:text-destructive">del</button>}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        <Panel title="Test against sample action">
          <input value={test} maxLength={500} onChange={(e) => setTest(e.target.value)} className="w-full rounded border border-input bg-background p-2 font-mono text-sm outline-none focus:border-primary" />
          <div className="mt-2 flex flex-wrap gap-1.5">{["DELETE FROM customers", "refund $2,500 to acct 9", "SELECT ssn FROM users WHERE id=1", "delete file reports/q3.csv"].map((s) => <Pill key={s} active={test === s} onClick={() => setTest(s)}>{s}</Pill>)}</div>
          <div className="mt-4 font-mono text-xs">
            <p>risk <b className="text-primary">{score}</b> → <DecisionTag d={decide(results)} /></p>
            <ul className="mt-3 space-y-1">{results.map((r) => <li key={r.policyId}><span className={r.outcome === "pass" ? "text-accent" : "text-destructive"}>{r.outcome.toUpperCase()}</span> {r.name}</li>)}</ul>
          </div>
        </Panel>
      </div>
    </main>
  );
}
