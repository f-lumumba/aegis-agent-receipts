import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Panel, Pill, DecisionTag, RiskTag, SimBadge, PageHead } from "@/components/kit";
import { eventsQuery, useOrg } from "@/hooks/use-console";
import { percentile, scanInjection, AGENT_IDS, type Decision, type RiskLevel } from "@/lib/engine";
import { RiskFactors } from "@/components/RiskFactors";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [
    { title: "Live Telemetry — Montclair LMK Holdings, LLC" },
    { name: "description", content: "Real-time verification latency, blocks, approvals and policy violations across your agents." },
    { property: "og:title", content: "Live Telemetry — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "Real-time agent security telemetry." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Dashboard,
});

function Dashboard() {
  const { orgId, org } = useOrg();
  const { data: events = [], isLoading } = useQuery({ ...eventsQuery(orgId ?? ""), enabled: !!orgId });
  const [showSim, setShowSim] = useState(true);
  const [agent, setAgent] = useState("all");
  const [risk, setRisk] = useState("all");
  const [type, setType] = useState("all");

  const base = useMemo(() => events.filter((e) => showSim || !e.simulated), [events, showSim]);
  const m = useMemo(() => {
    const lat = base.map((e) => e.latency_ms);
    const viol: Record<string, number> = {};
    base.forEach((e) => (e.violations as string[]).forEach((v) => (viol[v] = (viol[v] ?? 0) + 1)));
    return {
      p50: percentile(lat, 50), p95: percentile(lat, 95), total: base.length,
      blocked: base.filter((e) => e.decision === "block").length,
      approval: base.filter((e) => e.decision === "approval").length,
      pending: base.filter((e) => e.status === "pending").length,
      viol: Object.entries(viol).sort((a, b) => b[1] - a[1]),
      live: events.filter((e) => !e.simulated).length,
    };
  }, [base, events]);
  const feed = base.filter((e) => (agent === "all" || e.agent_id === agent) && (risk === "all" || e.risk_level === risk) && (type === "all" || e.action_type === type));
  const maxV = Math.max(1, ...m.viol.map((v) => v[1]));

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="TELEMETRY" title="Live telemetry" sub={`${org?.name ?? "…"} · ${m.live} live events across the team · refreshes every 4s · ${m.pending} awaiting approval`} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Pill active={showSim} onClick={() => setShowSim(true)}>Include simulated</Pill>
        <Pill active={!showSim} onClick={() => setShowSim(false)}>Live only</Pill>
        {showSim && <SimBadge />}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[["p50 verify latency", `${m.p50.toFixed(2)}ms`, "text-primary"], ["p95 verify latency", `${m.p95.toFixed(2)}ms`, "text-primary"], ["Actions checked", m.total, "text-foreground"], ["Blocked", m.blocked, "text-destructive"], ["Human approval", m.approval, "text-warning"]].map(([l, v, c]) => (
          <div key={l as string} className="rounded-lg border border-border bg-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{l}</p>
            <p className={`mt-2 font-mono text-2xl font-bold ${c}`}>{isLoading ? "…" : v}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Policy violations by type">
          {m.viol.length === 0 ? <p className="font-mono text-xs text-muted-foreground">No violations yet.</p> : (
            <ul className="space-y-3">{m.viol.map(([k, v]) => (
              <li key={k}><div className="flex justify-between font-mono text-xs"><span>{k}</span><span className="text-destructive">{v}</span></div>
                <div className="mt-1 h-1.5 rounded bg-muted"><div className="h-full rounded bg-destructive transition-all" style={{ width: `${(v / maxV) * 100}%` }} /></div></li>
            ))}</ul>
          )}
        </Panel>
        <Panel title="Event feed" className="lg:col-span-2" right={<span className="font-mono text-[10px] text-accent">● live</span>}>
          <div className="mb-3 flex flex-wrap gap-1.5">{["all", ...AGENT_IDS].map((a) => <Pill key={a} active={agent === a} onClick={() => setAgent(a)}>{a}</Pill>)}</div>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {["all", "low", "medium", "high", "critical"].map((a) => <Pill key={a} active={risk === a} onClick={() => setRisk(a)}>risk:{a}</Pill>)}
            {["all", "sql", "payment", "api", "file"].map((a) => <Pill key={a} active={type === a} onClick={() => setType(a)}>type:{a}</Pill>)}
          </div>
          <div className="max-h-[520px] overflow-y-auto font-mono text-xs">
            {feed.map((e) => (
              <div key={e.id} className="animate-stream grid grid-cols-[70px_1fr_auto] items-center gap-2 border-b border-border/60 py-2 md:grid-cols-[70px_130px_1fr_90px_auto]">
                <span className="text-muted-foreground">{new Date(e.created_at).toLocaleTimeString([], { hour12: false })}</span>
                <span className="hidden text-primary md:block">{e.agent_id}</span>
                <span className="truncate">{(e as { source?: string }).source === "api" && <span className="mr-2 text-accent">[API]</span>}{e.task}{e.simulated && <span className="ml-2 text-warning">[sim]</span>}</span>
                <span className="hidden md:block"><RiskTag level={e.risk_level as RiskLevel} score={e.risk} /></span>
                <DecisionTag d={e.status === "denied" ? "denied" : e.status === "pending" ? "approval" : (e.decision as Decision)} />
                {Array.isArray(e.reasons) && e.reasons.includes("Possible injection (+35)") && <div className="col-span-full min-w-0"><RiskFactors reasons={["Possible injection (+35)"]} input={e.task} injection={scanInjection(e.task)} /></div>}
              </div>
            ))}
            {!isLoading && feed.length === 0 && <p className="py-6 text-center text-muted-foreground">No events match. Run a task in the Sandbox.</p>}
          </div>
        </Panel>
      </div>
    </main>
  );
}
