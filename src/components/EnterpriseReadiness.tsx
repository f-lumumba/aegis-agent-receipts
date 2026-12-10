import { useState } from "react";
import { ArrowUpRight, Download, FileCheck2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { calculateExposure, type ExposureInputs } from "@/lib/exposure";

const frameworks = [
  {
    name: "EU AI Act", title: "Human oversight. With an evidence trail.", reference: "Article 14 · High-risk AI systems",
    source: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj", sourceName: "Read the regulation",
    rows: [
      ["Human intervention", "Require approval with a named reviewer, reason and deadline.", "Assign competent reviewers and define when intervention is required."],
      ["Stop capability", "Confirmed agent and organisation kill switches with audited changes.", "Connect the agent to the check API and make execution respect its decision."],
      ["Interpretation & monitoring", "Risk factors, quoted injection evidence and signed evaluation receipts.", "Assess system classification, limitations and all applicable obligations."],
    ],
  },
  {
    name: "SOC 2", title: "Controls your auditor can examine.", reference: "Security · Access · Monitoring",
    source: "https://www.aicpa-cima.com/news/article/aicpa-proposes-update-of-soc-2-r-trust-services-criteria-to-enhance-the-relevance-usability-and-value-of-cpas-reports", sourceName: "Read AICPA guidance",
    rows: [
      ["Access boundaries", "Mandatory two-step verification, organisation roles and default-deny agent scopes.", "Document access reviews, personnel responsibilities and your system boundary."],
      ["Monitoring evidence", "Shared action history and independently verifiable signed receipts.", "Define retention, incident response and ongoing control monitoring."],
      ["Change accountability", "Audit entries for key lifecycle changes, approvals and emergency stops.", "Engage an independent CPA to assess controls and operating effectiveness."],
    ],
  },
  {
    name: "ISO/IEC 42001", title: "Governance is a system. Evidence is its foundation.", reference: "AI management system · Supporting capabilities",
    source: "https://www.iso.org/standard/42001", sourceName: "Read the ISO standard overview",
    rows: [
      ["Operational boundaries", "Structured allow, block and approval policies with per-agent scopes.", "Establish the AI management system, objectives, ownership and policies."],
      ["Risk visibility", "Action-level risk factors and suspicious input evidence.", "Perform broader AI risk and impact assessments throughout the lifecycle."],
      ["Traceability", "Signed receipts, reviewer attribution and organisation-scoped history.", "Maintain documentation, internal audits and continual improvement."],
    ],
  },
] as const;

export function ComplianceMapping({ onBookDemo }: { onBookDemo: () => void }) {
  const [selected, setSelected] = useState(0);
  const framework = frameworks[selected] ?? frameworks[0];
  return (
    <section className="border-t border-border py-16 md:py-24" aria-labelledby="compliance-title">
      <div className="crest-shell">
        <p className="crest-eyebrow"><FileCheck2 size={15} /> ENTERPRISE ASSURANCE / CONTROL MAPPING</p>
        <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
          <h2 id="compliance-title" className="crest-heading">Make governance tangible.<br /><span className="text-primary">Bring the evidence.</span></h2>
          <p className="max-w-md text-sm leading-7 text-muted-foreground">Map existing Montclair LMK Holdings, LLC controls to oversight and assurance needs. Turn agent decisions into evidence your review team can inspect.</p>
        </div>
        <div className="crest-tabs" role="tablist" aria-label="Compliance frameworks">
          {frameworks.map((item, index) => (
            <Button key={item.name} variant="ghost" role="tab" id={`framework-${index}`} aria-selected={index === selected} aria-controls="framework-panel" tabIndex={index === selected ? 0 : -1}
              className={`crest-tab rounded-full ${index === selected ? "crest-tab-active" : ""}`} onClick={() => setSelected(index)}
              onKeyDown={(event) => {
                if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                event.preventDefault();
                const next = event.key === "Home" ? 0 : event.key === "End" ? 2 : (index + (event.key === "ArrowRight" ? 1 : 2)) % 3;
                setSelected(next); document.getElementById(`framework-${next}`)?.focus();
              }}>{item.name}</Button>
          ))}
        </div>
        <div id="framework-panel" role="tabpanel" aria-labelledby={`framework-${selected}`}>
          <p className="font-mono text-xs text-primary">{framework.reference}</p>
          <h3 className="mt-3 text-2xl">{framework.title}</h3>
          <div className="mt-8 space-y-6">
            {framework.rows.map(([control, evidence, responsibility]) => (
              <div key={control} className="grid gap-4 border-t border-border pt-5 md:grid-cols-[1fr_2fr_2fr]">
                <h4 className="flex items-start gap-2 text-sm"><ShieldCheck size={17} className="shrink-0 text-primary" />{control}</h4>
                <div><p className="mb-2 font-mono text-[10px] text-primary">LUSPA CREST EVIDENCE</p><p className="text-sm leading-6">{evidence}</p></div>
                <div><p className="mb-2 font-mono text-[10px] text-muted-foreground">YOUR ORGANISATION’S RESPONSIBILITY</p><p className="text-sm leading-6 text-muted-foreground">{responsibility}</p></div>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button className="crest-primary rounded-full" onClick={onBookDemo}>Discuss your controls <ArrowUpRight size={16} /></Button>
            <Button asChild variant="link" className="h-auto whitespace-normal p-0 text-primary"><a href={framework.source} target="_blank" rel="noreferrer">{framework.sourceName} <ArrowUpRight size={14} /></a></Button>
          </div>
        </div>
        <p className="mt-6 max-w-3xl text-xs leading-6 text-muted-foreground">Capability mapping, not a certification or compliance determination. Montclair LMK Holdings, LLC does not confer SOC 2 attestation, ISO certification or EU AI Act compliance. Agent integrations must honour check decisions; Montclair LMK Holdings, LLC evaluates actions but never executes them.</p>
      </div>
    </section>
  );
}

const fields: { key: keyof ExposureInputs; label: string; max: number; min: number; step: string }[] = [
  { key: "agents", label: "Number of production agents", min: 1, max: 1_000_000, step: "1" },
  { key: "actionsPerAgent", label: "Monthly actions per agent", min: 0, max: 1_000_000_000, step: "1" },
  { key: "incidentPercent", label: "Assumed costly-action rate (%)", min: 0, max: 100, step: "any" },
  { key: "costPerIncident", label: "Average cost per costly action (USD)", min: 0, max: 1_000_000_000, step: "any" },
];
const usd = (amount: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(amount);
const number = (amount: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(amount);

export function ExposureCalculator({ onBookDemo }: { onBookDemo: () => void }) {
  const [values, setValues] = useState<Record<keyof ExposureInputs, string>>({ agents: "", actionsPerAgent: "", incidentPercent: "", costPerIncident: "" });
  const complete = fields.every(({ key }) => values[key].trim() !== "");
  const inputs: ExposureInputs = { agents: Number(values.agents), actionsPerAgent: Number(values.actionsPerAgent), incidentPercent: Number(values.incidentPercent), costPerIncident: Number(values.costPerIncident) };
  const result = complete ? calculateExposure(inputs) : null;
  function download() {
    if (!result) return;
    const summary = ["LUSPA CREST — AI AGENT EXPOSURE SCENARIO", "", ...fields.map(({ key, label }) => `${label}: ${values[key]}`), "", `Monthly actions: ${number(result.monthlyActions)}`, `Assumed costly actions per month: ${number(result.monthlyIncidents)}`, `Monthly scenario exposure: ${usd(result.monthlyExposure)}`, `Annual scenario exposure: ${usd(result.annualExposure)}`, "", "Formula: agents × monthly actions per agent × (assumed costly-action rate / 100) × average cost × 12.", "User-supplied assumptions only. Not a measured risk, legal liability, loss prediction or guaranteed savings. No regulatory fines are included."].join("\n");
    const url = URL.createObjectURL(new Blob([summary], { type: "text/plain" }));
    const link = document.createElement("a"); link.href = url; link.download = "luspa-crest-exposure-scenario.txt"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="border-y border-border bg-card py-16 md:py-24" aria-labelledby="exposure-title">
      <div className="crest-shell">
        <p className="crest-eyebrow">EXECUTIVE EXPOSURE / YOUR ASSUMPTIONS. YOUR SCENARIO.</p>
        <h2 id="exposure-title" className="crest-heading mt-5">Put a number on<br /><span className="text-primary">uncontrolled actions.</span></h2>
        <div className="mt-10 grid gap-10 lg:grid-cols-2 lg:gap-16">
          <form className="grid content-start gap-5 sm:grid-cols-2" onSubmit={(event) => event.preventDefault()}>
            {fields.map(({ key, label, min, max, step }) => (
              <div key={key} className="min-w-0">
                <label htmlFor={`exposure-${key}`} className="mb-2 block text-sm">{label}</label>
                <Input id={`exposure-${key}`} type="number" min={min} max={max} step={step} required value={values[key]} placeholder="Enter your figure" className="h-11 bg-background" onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))} />
              </div>
            ))}
            <p className="text-xs leading-6 text-muted-foreground sm:col-span-2">Use your observed costly-action rate or a clearly chosen planning assumption. Figures stay in this browser and are not saved or submitted.</p>
          </form>
          <div className="min-w-0 border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
            <p className="font-mono text-xs text-primary">ANNUAL SCENARIO EXPOSURE / USD</p>
            <div aria-live="polite" aria-atomic="true" className="mt-4">
              <p data-testid="annual-exposure" className="break-all text-4xl leading-tight tabular-nums">{result ? usd(result.annualExposure) : "—"}</p>
              <p className="mt-4 min-h-12 text-sm leading-6 text-muted-foreground">{result ? `${number(result.monthlyActions)} actions/month × ${values.incidentPercent}% assumed costly actions × ${usd(inputs.costPerIncident)} × 12 months.` : complete ? "Use whole-number agent and action counts, a rate from 0–100%, and non-negative costs within the field limits." : "Enter all four figures to calculate your scenario."}</p>
              {result && <dl className="mt-5 grid grid-cols-2 gap-5 border-t border-border pt-5"><div><dt className="text-xs text-muted-foreground">Assumed costly actions / month</dt><dd className="mt-2 break-all text-lg tabular-nums">{number(result.monthlyIncidents)}</dd></div><div><dt className="text-xs text-muted-foreground">Monthly scenario exposure</dt><dd className="mt-2 break-all text-lg tabular-nums">{usd(result.monthlyExposure)}</dd></div></dl>}
            </div>
            <div className="mt-6 flex flex-wrap gap-3"><Button className="crest-primary rounded-full" onClick={onBookDemo}>Review your agent controls <ArrowUpRight size={16} /></Button><Button variant="outline" className="crest-outline rounded-full" onClick={download} disabled={!result}><Download size={16} /> Save scenario</Button></div>
            <p className="mt-5 text-xs leading-6 text-muted-foreground">Planning scenario, not measured risk, legal liability or predicted loss. No assumed regulatory fines, automatic risk multipliers or guaranteed savings.</p>
          </div>
        </div>
      </div>
    </section>
  );
}