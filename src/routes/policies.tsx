import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Panel, Pill, PageHead, DecisionTag } from "@/components/kit";
import { useStore, setState, audit } from "@/lib/store";
import { parsePlainPolicy, parseAction, scoreRisk, evaluatePolicies, decide, type PolicyRule } from "@/lib/engine";

export const Route = createFileRoute("/policies")({
  ssr: false,
  head: () => ({ meta: [
    { title: "Policy Editor — AegisCore Engine" },
    { name: "description", content: "Write agent guardrails in plain language or JSON, toggle them live, and test against sample actions." },
    { property: "og:title", content: "Policy Editor — AegisCore" },
    { property: "og:description", content: "Plain-language agent guardrails." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Policies,
});

const KINDS = ["block_delete_without_where", "approval_payment_over", "block_payment_over", "never_return_pii", "block_file_delete", "approval_risk_over", "block_keyword"];

function Policies() {
  const policies = useStore((s) => s.policies);
  const [mode, setMode] = useState<"plain" | "json">("plain");
  const [input, setInput] = useState("Require approval for payments over $1,000");
  const [test, setTest] = useState("DELETE FROM customers");

  function add() {
    let rule: PolicyRule | null = null;
    let name = input.trim();
    if (!name || name.length > 300) return void toast.error("Policy must be 1–300 characters");
    if (mode === "plain") rule = parsePlainPolicy(name);
    else {
      try {
        const j = JSON.parse(name);
        if (!KINDS.includes(j?.kind)) throw new Error();
        rule = j; name = `${j.kind}${j.threshold ? ` > ${j.threshold}` : ""}${j.keyword ? ` "${j.keyword}"` : ""}`;
      } catch { return void toast.error(`Invalid JSON. kind must be one of: ${KINDS.join(", ")}`); }
    }
    if (!rule) return void toast.error("Couldn't understand that rule. Try e.g. \"Block payments over $20,000\"");
    const p = { id: `pol_${crypto.randomUUID().slice(0, 6)}`, name, enabled: true, rule };
    setState((s) => ({ policies: [...s.policies, p] }));
    audit("policy.created", `${p.id} ${name} ${JSON.stringify(rule)}`);
    toast.success("Policy active");
  }
  function toggle(id: string) {
    const p = policies.find((x) => x.id === id)!;
    setState((s) => ({ policies: s.policies.map((x) => x.id === id ? { ...x, enabled: !x.enabled } : x) }));
    audit(p.enabled ? "policy.disabled" : "policy.enabled", `${id} ${p.name}`);
  }
  function remove(id: string) {
    const p = policies.find((x) => x.id === id)!;
    setState((s) => ({ policies: s.policies.filter((x) => x.id !== id) }));
    audit("policy.deleted", `${id} ${p.name}`);
  }
  const a = parseAction(test);
  const { score } = scoreRisk(a);
  const results = evaluatePolicies(a, score, test, policies);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="POLICIES" title="Policy editor" sub="Every change is written to the audit log." />
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4">
          <Panel title="New rule" right={<div className="flex gap-1"><Pill active={mode === "plain"} onClick={() => { setMode("plain"); setInput("Block payments over $20,000"); }}>Plain</Pill><Pill active={mode === "json"} onClick={() => { setMode("json"); setInput('{"kind":"approval_risk_over","threshold":60}'); }}>JSON</Pill></div>}>
            <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={3} className="w-full rounded border border-input bg-background p-3 font-mono text-sm outline-none focus:border-primary" />
            <button onClick={add} className="mt-3 rounded-full bg-primary px-4 py-2 font-mono text-sm font-bold text-primary-foreground">+ Add policy</button>
          </Panel>
          <Panel title={`Active policies · ${policies.filter((p) => p.enabled).length}/${policies.length}`}>
            <ul className="divide-y divide-border">
              {policies.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-3">
                  <button onClick={() => toggle(p.id)} aria-label="toggle" className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${p.enabled ? "bg-accent" : "bg-muted"}`}>
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-background transition-all ${p.enabled ? "left-4" : "left-0.5"}`} />
                  </button>
                  <div className="min-w-0 flex-1"><p className="text-sm">{p.name}</p><p className="truncate font-mono text-[10px] text-muted-foreground">{p.id} · {JSON.stringify(p.rule)}</p></div>
                  <button onClick={() => remove(p.id)} className="font-mono text-xs text-muted-foreground hover:text-destructive">del</button>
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
