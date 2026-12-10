import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Panel, Pill, PageHead, DecisionTag } from "@/components/kit";
import { RoleNote } from "@/components/RoleNote";
import { RiskFactors } from "@/components/RiskFactors";
import { policiesQuery, useOrg, errMsg } from "@/hooks/use-console";
import { createPolicy, updatePolicy, draftRule } from "@/lib/console.functions";
import {
  parseAction, scoreRisk, evaluatePolicies, decide, describeRule, validateCustomRule, CAN, RULE_ACTIONS, RULE_CONDITIONS,
  type Policy, type PolicyRule, type RuleAction, type RuleCondition, type Decision,
} from "@/lib/engine";

export const Route = createFileRoute("/_authenticated/policies")({
  head: () => ({ meta: [
    { title: "Policy Editor — Montclair LMK Holdings, LLC" },
    { name: "description", content: "Build agent guardrails from action, condition and decision, or describe them in plain English and let AI structure them." },
    { property: "og:title", content: "Policy Editor — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "Structured agent guardrail rule builder." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Policies,
});

const SAMPLES = ["DELETE FROM customers", "refund $2,500 to acct 9", "SELECT ssn FROM users WHERE id=1", "call POST /v1/users with 123-45-6789", "delete file reports/q3.csv"];
const input = "w-full rounded border border-input bg-background p-2 font-mono text-sm outline-none focus:border-primary";

type Draft = { action: RuleAction; cond: RuleCondition["type"]; num: string; text: string; decision: Decision; name: string };
const EMPTY: Draft = { action: "sql", cond: "sql_delete_without_where", num: "1000", text: "", decision: "block", name: "" };

function toRule(d: Draft) {
  const meta = RULE_CONDITIONS.find((c) => c.id === d.cond)!;
  const condition = meta.arg === "number" ? { type: d.cond, value: Number(d.num) } : meta.arg === "text" ? { type: d.cond, value: d.text } : { type: d.cond };
  return validateCustomRule({ action: d.action, condition, decision: d.decision });
}
function fromRule(r: NonNullable<ReturnType<typeof validateCustomRule>>, name: string): Draft {
  const c = r.condition as { type: RuleCondition["type"]; value?: number | string };
  return { action: r.action, cond: c.type, num: typeof c.value === "number" ? String(c.value) : "1000", text: typeof c.value === "string" ? c.value : "", decision: r.decision, name };
}
function evalOne(p: Policy, sample: string) {
  const a = parseAction(sample);
  return evaluatePolicies(a, scoreRisk(a, sample).score, sample, [{ ...p, enabled: true }])[0];
}

function Policies() {
  const { orgId, roles, isLoading: meLoading } = useOrg();
  const { data = [] } = useQuery({ ...policiesQuery(orgId ?? ""), enabled: !!orgId });
  const canEdit = CAN.editPolicies(roles);
  const qc = useQueryClient();
  const create = useServerFn(createPolicy);
  const update = useServerFn(updatePolicy);
  const draftFn = useServerFn(draftRule);
  const policies: Policy[] = data.map((p) => ({ id: p.id, name: p.name, enabled: p.enabled, rule: p.rule as unknown as PolicyRule }));
  const [english, setEnglish] = useState("Require approval for payments over $1,000");
  const [aiBusy, setAiBusy] = useState(false);
  const [fromAi, setFromAi] = useState(false);
  const [d, setD] = useState<Draft>(EMPTY);
  const [test, setTest] = useState("DELETE FROM customers");
  const [tested, setTested] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["policies"] });
  const rule = toRule(d);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  async function convert() {
    setAiBusy(true);
    try { const r = await draftFn({ data: { orgId: orgId!, text: english } }); setD(fromRule(r.rule, r.name)); setFromAi(true); toast.success("Rule drafted. Review and confirm below."); }
    catch (e) { toast.error(errMsg(e)); } finally { setAiBusy(false); }
  }
  async function save() {
    if (!rule) { toast.error("Complete the rule first"); return; }
    try { await create({ data: { orgId: orgId!, mode: "rule", rule, name: d.name || describeRule(rule) } }); toast.success("Rule active"); setD(EMPTY); setFromAi(false); await refresh(); }
    catch (e) { toast.error(errMsg(e)); }
  }
  async function op(id: string, o: "enable" | "disable" | "delete") {
    try { await update({ data: { orgId: orgId!, id, op: o } }); await refresh(); } catch (e) { toast.error(errMsg(e)); }
  }
  const a = parseAction(test);
  const { score, reasons, injection } = scoreRisk(a, test);
  const results = evaluatePolicies(a, score, test, policies);
  const draftResult = rule ? evalOne({ id: "draft", name: "Draft", enabled: true, rule }, test) : null;
  const condMeta = RULE_CONDITIONS.find((c) => c.id === d.cond)!;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="POLICIES" title="Policy editor" sub="Action + condition + decision. The live sandbox enforces exactly these rules. Every change is audited." />
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4">
          <Panel title="Describe in plain English · AI">
            {!meLoading && !canEdit && <div className="mb-3"><RoleNote need="Admin" /></div>}
            <textarea value={english} maxLength={300} onChange={(e) => setEnglish(e.target.value)} rows={2} className={input} />
            <button disabled={!canEdit || aiBusy || !english.trim()} onClick={convert} className="mt-2 rounded-full border border-primary px-4 py-1.5 font-mono text-xs text-primary disabled:opacity-50">{aiBusy ? "Converting…" : "Convert to rule →"}</button>
          </Panel>

          <Panel title={fromAi ? "Confirm AI draft" : "Rule builder"} right={fromAi ? <span className="font-mono text-[10px] text-accent">AI DRAFT · REVIEW</span> : undefined}>
            <div className="space-y-3 font-mono text-xs">
              <div><p className="mb-1 text-muted-foreground">1 · ACTION TYPE</p><div className="flex flex-wrap gap-1.5">{RULE_ACTIONS.map((x) => <Pill key={x.id} active={d.action === x.id} onClick={() => set({ action: x.id })}>{x.label}</Pill>)}</div></div>
              <div><p className="mb-1 text-muted-foreground">2 · CONDITION</p>
                <div className="flex flex-wrap gap-2">
                  <select value={d.cond} onChange={(e) => set({ cond: e.target.value as RuleCondition["type"] })} className={`${input} sm:w-auto`}>{RULE_CONDITIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
                  {condMeta.arg === "number" && <input type="number" min={0} value={d.num} onChange={(e) => set({ num: e.target.value })} className={`${input} sm:w-32`} />}
                  {condMeta.arg === "text" && <input value={d.text} maxLength={100} onChange={(e) => set({ text: e.target.value })} className={`${input} sm:w-48`} placeholder={d.cond === "verb_is" ? "DROP" : "text"} />}
                </div>
              </div>
              <div><p className="mb-1 text-muted-foreground">3 · DECISION</p><div className="flex gap-1.5">{(["allow", "block", "approval"] as Decision[]).map((x) => <Pill key={x} active={d.decision === x} onClick={() => set({ decision: x })}>{x === "approval" ? "Require approval" : x[0]!.toUpperCase() + x.slice(1)}</Pill>)}</div></div>
              <div><p className="mb-1 text-muted-foreground">NAME</p><input value={d.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} placeholder={rule ? describeRule(rule) : ""} className={input} /></div>
              <div className="rounded border border-border bg-background p-2">
                <p className="text-muted-foreground">PREVIEW</p>
                <p className="mt-1 break-all">{rule ? JSON.stringify(rule) : <span className="text-destructive">incomplete rule</span>}</p>
                {draftResult && <p className="mt-1">vs “{test}”: <span className={draftResult.outcome === "pass" ? "text-accent" : "text-destructive"}>{draftResult.outcome.toUpperCase()}</span> · {draftResult.detail}</p>}
              </div>
              <div className="flex gap-2">
                <button disabled={!canEdit || !rule} onClick={save} className="rounded-full bg-primary px-4 py-2 font-bold text-primary-foreground disabled:opacity-50">{fromAi ? "Confirm & activate" : "+ Add rule"}</button>
                {fromAi && <button onClick={() => { setD(EMPTY); setFromAi(false); }} className="rounded-full border border-border px-4 py-2 text-muted-foreground">Discard</button>}
              </div>
            </div>
          </Panel>

          <Panel title={`Rules · ${policies.filter((p) => p.enabled).length}/${policies.length} active`}>
            <ul className="divide-y divide-border">
              {policies.map((p) => {
                const r = tested === p.id ? evalOne(p, test) : null;
                return (
                  <li key={p.id} className="py-3">
                    <div className="flex items-center gap-3">
                      <button disabled={!canEdit} onClick={() => op(p.id, p.enabled ? "disable" : "enable")} aria-label={`Toggle ${p.name}`} className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-60 ${p.enabled ? "bg-accent" : "bg-muted"}`}>
                        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-background transition-all ${p.enabled ? "left-4" : "left-0.5"}`} />
                      </button>
                      <div className="min-w-0 flex-1"><p className="text-sm">{p.name}</p><p className="truncate font-mono text-[10px] text-muted-foreground">{JSON.stringify(p.rule)}</p></div>
                      <button onClick={() => setTested(tested === p.id ? null : p.id)} className="font-mono text-xs text-primary">test</button>
                      {canEdit && <button onClick={() => op(p.id, "delete")} className="font-mono text-xs text-muted-foreground hover:text-destructive">del</button>}
                    </div>
                    {r && <p className="mt-1 pl-12 font-mono text-[11px]">vs “{test}”: <span className={r.outcome === "pass" ? "text-accent" : "text-destructive"}>{r.outcome.toUpperCase()}</span>{r.outcome === "fail" && <> → <DecisionTag d={r.effect} /></>} · {r.detail}</p>}
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
        <Panel title="Sample action · all active rules">
          <input value={test} maxLength={500} onChange={(e) => setTest(e.target.value)} className={input} />
          <div className="mt-2 flex flex-wrap gap-1.5">{SAMPLES.map((s) => <Pill key={s} active={test === s} onClick={() => setTest(s)}>{s}</Pill>)}</div>
          <div className="mt-4 font-mono text-xs">
            <p>parsed <b>{a.type}</b> {a.verb} · risk <b className="text-primary">{score}</b> → <DecisionTag d={decide(results)} /></p>
            {injection.length > 0 && <RiskFactors reasons={reasons} input={test} injection={injection} />}
            <ul className="mt-3 space-y-1">{results.map((r) => <li key={r.policyId}><span className={r.outcome === "pass" ? "text-accent" : "text-destructive"}>{r.outcome.toUpperCase()}</span> {r.name} <span className="text-muted-foreground">· {r.detail}</span></li>)}</ul>
            <p className="mt-4 text-[10px] text-muted-foreground">Same engine the live sandbox runs on the server.</p>
          </div>
        </Panel>
      </div>
    </main>
  );
}
