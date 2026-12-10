import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Download, FileCheck2, Printer } from "lucide-react";
import { PageHead, Pill } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { eventsQuery, receiptsQuery, useOrg } from "@/hooks/use-console";
import { summarize } from "@/lib/assurance";

export const Route = createFileRoute("/_authenticated/assurance")({
  head: () => ({ meta: [
    { title: "Executive Assurance Deck — Montclair LMK Holdings, LLC" },
    { name: "description", content: "Board-ready AI agent oversight evidence mapped to EU AI Act Article 14 and ISO/IEC 42001." },
    { property: "og:title", content: "Executive Assurance Deck — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "Exportable, evidence-backed AI governance reporting." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Assurance,
});

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—");

function Assurance() {
  const { orgId, org } = useOrg();
  const [live, setLive] = useState(true);
  const { data: events = [], isLoading } = useQuery({ ...eventsQuery(orgId ?? ""), enabled: !!orgId });
  const { data: receipts = [] } = useQuery({ ...receiptsQuery(orgId ?? ""), enabled: !!orgId });
  const s = useMemo(() => summarize(events.filter((e) => !live || !e.simulated), receipts.length), [events, receipts, live]);
  const generated = new Date().toISOString();

  const controls = [
    { fw: "EU AI Act · Art. 14(4)(d)", control: "Human intervention on high-impact actions", evidence: `${s.approvalRequired} actions routed to human approval · ${s.humanReviewed} decided by a named reviewer · ${s.expiredDenied} denied by default at deadline` },
    { fw: "EU AI Act · Art. 14(4)(e)", control: "Ability to interrupt and stop", evidence: `${s.blocked} actions stopped before execution · organisation and per-agent kill switches enforced first` },
    { fw: "EU AI Act · Art. 14(4)(a)", control: "Monitoring of anomalies", evidence: `${s.injectionFlags} possible prompt-injection attempts flagged · ${s.highRisk} high/critical risk actions` },
    { fw: "ISO/IEC 42001 · Operational control", control: "Defined operating boundaries per agent", evidence: `${s.agents} agents governed by default-deny scopes and structured policies` },
    { fw: "ISO/IEC 42001 · Documented evidence", control: "Traceable, tamper-evident records", evidence: `${s.receipts} Ed25519-signed, hash-chained receipts independently verifiable` },
  ];

  function exportJson() {
    const blob = new Blob([JSON.stringify({ report: "Montclair LMK Holdings, LLC Executive Assurance Deck", organization: org?.name, generated, scope: live ? "live" : "live+simulated", summary: s, controls }, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `luspa-crest-assurance-${generated.slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href);
  }

  const kpis: [string, string | number, string][] = [
    ["Actions governed", s.total, "text-foreground"], ["Intervention rate", `${s.interventionRate}%`, "text-primary"],
    ["Stopped pre-execution", s.blocked, "text-destructive"], ["Human-reviewed", s.humanReviewed, "text-warning"],
    ["Injection flags", s.injectionFlags, "text-destructive"], ["Signed receipts", s.receipts, "text-primary"],
  ];

  return (
    <main className="assurance-deck mx-auto max-w-7xl px-4 py-8">
      <PageHead k="EXECUTIVE ASSURANCE" title="Executive Assurance Deck" sub={`${org?.name ?? "…"} · evidence period ${fmt(s.from)} – ${fmt(s.to)} · generated ${fmt(generated)}`} />
      <div className="mb-6 flex flex-wrap items-center gap-2 print:hidden">
        <Pill active={live} onClick={() => setLive(true)}>Live evidence only</Pill>
        <Pill active={!live} onClick={() => setLive(false)}>Include simulated</Pill>
        <div className="ml-auto flex gap-2">
          <Button size="sm" className="rounded-full font-mono" onClick={() => window.print()}><Printer size={14} /> Save as PDF</Button>
          <Button size="sm" variant="outline" className="rounded-full font-mono" onClick={exportJson}><Download size={14} /> Export JSON</Button>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {kpis.map(([l, v, c]) => (
          <div key={l} className="rounded-lg border border-border bg-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{l}</p>
            <p className={`mt-2 font-mono text-2xl font-bold ${c}`}>{isLoading ? "…" : v}</p>
          </div>
        ))}
      </section>

      <section className="mt-6 rounded-lg border border-border bg-card p-6">
        <p className="font-mono text-[10px] uppercase tracking-widest text-primary">Board summary</p>
        <p className="mt-3 max-w-4xl text-lg leading-8">
          Across <b>{s.agents}</b> autonomous agents, Montclair LMK Holdings, LLC evaluated <b>{s.total}</b> actions before execution. <b>{s.interventionRate}%</b> required
          intervention: <b>{s.blocked}</b> were stopped outright and <b>{s.approvalRequired}</b> were escalated to human oversight. Every decision is sealed in a
          cryptographically signed receipt — <b>{s.receipts}</b> on record — that any auditor can verify independently.
        </p>
      </section>

      <section className="mt-6 rounded-lg border border-border bg-card p-6">
        <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-primary"><FileCheck2 size={14} /> Control evidence map</p>
        <div className="mt-4 divide-y divide-border">
          {controls.map((c) => (
            <div key={c.fw} className="grid gap-2 py-4 md:grid-cols-[220px_1fr_1.4fr]">
              <span className="font-mono text-xs text-primary">{c.fw}</span>
              <span className="text-sm font-semibold">{c.control}</span>
              <span className="text-sm text-muted-foreground">{c.evidence}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-6">
          <p className="font-mono text-[10px] uppercase tracking-widest text-primary">Top policy interventions</p>
          {s.topViolations.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No policy violations recorded in this period.</p> : (
            <ul className="mt-3 space-y-2">{s.topViolations.map(([k, v]) => <li key={k} className="flex justify-between font-mono text-sm"><span>{k}</span><span className="text-destructive">{v}</span></li>)}</ul>
          )}
        </div>
        <div className="rounded-lg border border-border bg-card p-6">
          <p className="font-mono text-[10px] uppercase tracking-widest text-primary">Risk posture</p>
          <ul className="mt-3 space-y-2 font-mono text-sm">
            <li className="flex justify-between"><span>Average risk score</span><span>{s.avgRisk}/100</span></li>
            <li className="flex justify-between"><span>High / critical actions</span><span className="text-destructive">{s.highRisk}</span></li>
            <li className="flex justify-between"><span>Awaiting review</span><span className="text-warning">{s.pending}</span></li>
            <li className="flex justify-between"><span>Default-deny at deadline</span><span>{s.expiredDenied}</span></li>
          </ul>
        </div>
      </section>
      <p className="mt-6 font-mono text-[10px] text-muted-foreground">Figures are counted directly from this organisation's recorded events and signed receipts. Framework mapping supports oversight evidence; certification requires an accredited assessor.</p>
    </main>
  );
}
