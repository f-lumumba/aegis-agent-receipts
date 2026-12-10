import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Save, ArrowLeft, ShieldCheck, FlaskConical } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { KillSwitch } from "@/components/KillSwitch";
import { PageHead, DecisionTag } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { useOrg, errMsg } from "@/hooks/use-console";
import { saveAgentScope } from "@/lib/console.functions";
import { AGENT_IDS, CAN, EMPTY_SCOPE, SCOPE_OPERATIONS, evaluateScopedAction, validateAgentScope, type AgentScope } from "@/lib/engine";

export const Route = createFileRoute("/_authenticated/agents/$agentId")({
  head: ({ params }) => ({ meta: [
    { title: `${params.agentId} scope — Montclair LMK Holdings, LLC` },
    { name: "description", content: "Explicit agent action permissions, API and database allow-lists, and spending limits." },
    { property: "og:title", content: `${params.agentId} — Agent scope` },
    { property: "og:description", content: "Pre-policy agent permissions and spending controls in Montclair LMK Holdings, LLC." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: AgentPage,
});

function AgentPage() {
  const { agentId } = Route.useParams();
  const { orgId, roles } = useOrg();
  const scopes = useQuery({ queryKey: ["agent-scope", orgId, agentId], enabled: Boolean(orgId) && AGENT_IDS.includes(agentId), queryFn: async () => {
    if (!orgId) throw new Error("Select an organization");
    const { data, error } = await supabase.from("agent_scopes").select("scope,updated_at").eq("org_id", orgId).eq("agent_id", agentId).maybeSingle();
    if (error) throw error;
    return { scope: validateAgentScope(data?.scope) ?? EMPTY_SCOPE, updatedAt: data?.updated_at ?? null };
  } });
  return <main className="mx-auto max-w-5xl px-4 py-8">
    <Button asChild variant="ghost" size="sm" className="mb-4 rounded-full"><Link to="/admin"><ArrowLeft /> Organization & access</Link></Button>
    <PageHead k="AGENT SCOPE" title={agentId} sub="Explicit permissions · scope checked before policies · USD spending ceiling per action" />
    {AGENT_IDS.includes(agentId) && <KillSwitch key={`${orgId}:${agentId}`} agentId={agentId} />}
    {!AGENT_IDS.includes(agentId) ? <p className="text-destructive">Unknown agent</p> : scopes.isError ? <p role="alert" className="text-destructive">{errMsg(scopes.error)}</p> : !scopes.data || !orgId ? <p className="text-muted-foreground">Loading agent scope…</p> : <ScopeEditor key={`${orgId}:${agentId}:${scopes.data.updatedAt}`} orgId={orgId} agentId={agentId} initial={scopes.data.scope} canEdit={CAN.manageKeys(roles)} />}
  </main>;
}

function ScopeEditor({ orgId, agentId, initial, canEdit }: { orgId: string; agentId: string; initial: AgentScope; canEdit: boolean }) {
  const [scope, setScope] = useState<AgentScope>(initial);
  const [targets, setTargets] = useState({ apis: initial.apis.join(", "), tables: initial.tables.join(", "), files: initial.files.join(", ") });
  const [spending, setSpending] = useState(String(initial.maxSpendUSD));
  const [saving, setSaving] = useState(false);
  const [sample, setSample] = useState("SELECT * FROM orders WHERE id=1");
  const [testResult, setTestResult] = useState<ReturnType<typeof evaluateScopedAction> | null>(null);
  const save = useServerFn(saveAgentScope), qc = useQueryClient();
  const draft = () => validateAgentScope({ ...scope, ...Object.fromEntries(Object.entries(targets).map(([k, v]) => [k, v.split(",").map((t) => t.trim()).filter(Boolean)])), maxSpendUSD: spending.trim() === "" ? NaN : Number(spending) });
  async function submit(e: React.FormEvent) {
    e.preventDefault(); const value = draft();
    if (!value) { toast.error("Use exact targets, supported actions and a non-negative USD amount"); return; }
    setSaving(true);
    try { await save({ data: { orgId, agentId, scope: value } }); toast.success("Agent scope saved"); await qc.invalidateQueries({ queryKey: ["agent-scope", orgId, agentId] }); void qc.invalidateQueries({ queryKey: ["audit", orgId] }); }
    catch (error) { toast.error(errMsg(error)); }
    finally { setSaving(false); }
  }
  return <>
    <div className="mb-6 flex flex-wrap items-center gap-2 border-y border-border py-3 font-mono text-xs">
      <ShieldCheck className="size-4 text-primary" /><span className={initial.operations.length ? "text-accent" : "text-destructive"}>{initial.operations.length ? `${initial.operations.length} allowed operations` : "No permissions — all actions blocked"}</span>
      <span className="text-muted-foreground">· saved ceiling ${initial.maxSpendUSD.toLocaleString("en-US")} USD / action</span>
    </div>
    <form onSubmit={submit} className="space-y-6">
      <fieldset disabled={!canEdit || saving}>
        <legend className="mb-3 font-mono text-xs uppercase text-primary">Allowed actions</legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {["sql", "payment", "api", "file"].map((kind) => <div key={kind}>
            <h2 className="mb-2 text-sm font-semibold">{{ sql: "Database", payment: "Spending", api: "API", file: "Files" }[kind]}</h2>
            <div className="space-y-2">{SCOPE_OPERATIONS.filter((op) => op.startsWith(`${kind}:`)).map((op) => <label key={op} className="flex items-center gap-2 font-mono text-xs">
              <Checkbox checked={scope.operations.includes(op)} onCheckedChange={(checked) => { setScope((old) => ({ ...old, operations: checked === true ? [...old.operations, op] : old.operations.filter((v) => v !== op) })); setTestResult(null); }} />{op.split(":")[1]}
            </label>)}</div>
          </div>)}
        </div>
      </fieldset>
      <fieldset disabled={!canEdit || saving} className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
        {([ ["tables", "Database tables", "orders, public.sessions"], ["apis", "APIs / endpoints", "payments-api, /v1/orders, https://api.example.com/orders"], ["files", "File paths", "logs/app.log" ] ] as const).map(([key, label, placeholder]) => <label key={key} className="space-y-2 text-sm"><span>{label}</span><Input aria-label={label} value={targets[key]} placeholder={placeholder} onChange={(e) => { setTargets((old) => ({ ...old, [key]: e.target.value })); setTestResult(null); }} className="font-mono text-xs" /></label>)}
        <label className="space-y-2 text-sm"><span>Maximum spending per action (USD)</span><Input aria-label="Maximum spending per action (USD)" type="number" min="0" max="1000000000000" step="0.01" value={spending} onChange={(e) => { setSpending(e.target.value); setTestResult(null); }} /></label>
      </fieldset>
      {canEdit && <Button type="submit" disabled={saving} className="rounded-full font-mono"><Save />{saving ? "Saving…" : "Save scope"}</Button>}
    </form>
    <section className="mt-8 border-t border-border pt-5">
      <h2 className="mb-3 font-mono text-xs uppercase text-primary">Scope-only sample check</h2>
      <div className="flex flex-wrap gap-2"><Input aria-label="Sample action" value={sample} maxLength={500} onChange={(e) => { setSample(e.target.value); setTestResult(null); }} className="min-w-0 flex-1 font-mono text-xs" /><Button variant="outline" className="rounded-full" disabled={!sample.trim()} onClick={() => { const value = canEdit ? draft() : initial; if (!value) { toast.error("Correct the scope fields first"); return; } setTestResult(evaluateScopedAction(sample, value, [])); }}><FlaskConical />Test {canEdit ? "draft" : "scope"}</Button></div>
      {testResult && <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs" role="status"><DecisionTag d={testResult.decision} /><span>{testResult.scopeCheck.detail}</span></div>}
    </section>
  </>;
}