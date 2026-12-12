import { createFileRoute, Link, useHydrated } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Download, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicFooter } from "@/components/PublicFooter";
import { DemoModal } from "@/components/DemoModal";
import { READINESS_CONTROLS, readinessGaps } from "@/lib/readiness";
const title = "AI Security Readiness — Luspa Crest";
const description = "Prepare for agents that act: an executive playbook, a self-reported control checklist and inspectable Luspa Crest security evidence.";
export const Route = createFileRoute("/readiness")({
  head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Readiness,
});
function Readiness() {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const gaps = readinessGaps(confirmed);
  return <main className="lk-home">
    <section className="lk-hero"><div className="lk-shell text-center">
      <p className="lk-eyebrow">Executive briefing · AI security readiness</p>
      <h1 className="lk-title">Before agents act,<br /><span className="lk-gradient-text">know who is in control.</span></h1>
      <p className="lk-lead">Moving from AI answers to operational action changes the security question. Define the authority, the decision gate and the evidence before connecting agents to your business.</p>
      <div className="lk-readiness-actions">
        <Button asChild className="lk-btn-primary rounded-full"><a href="/downloads/luspa-crest-ai-readiness-playbook.txt" download="luspa-crest-ai-readiness-playbook.txt">Get the executive playbook <Download size={16} /></a></Button>
        <Button variant="outline" className="lk-btn-ghost rounded-full" onClick={() => setOpen(true)}>Discuss your deployment <ArrowRight size={16} /></Button>
      </div>
      <p className="lk-readiness-note">An original Luspa Crest briefing. Free text download · No sign-up required.</p>
    </div></section>
    <section className="lk-light lk-section"><div className="lk-shell">
      <div className="lk-heading-center"><p className="lk-kicker">Map the exposure</p><h2 className="lk-h2">One business. Different AI boundaries.</h2><p className="lk-sub">Separate how people use AI, how applications consume context and how agents exercise authority. Each needs its own control owner.</p></div>
      <div className="lk-pillars">{[
        ["01 / People", "Information enters AI tools", "Identify approved tools, sensitive information and who sets the rules for employee use. Start with visibility and data-handling boundaries."],
        ["02 / Applications", "Context influences behavior", "Map user inputs, retrieved content and tool responses. Treat untrusted instructions as data, and test how injection attempts affect the application."],
        ["03 / Agents", "Authority becomes action", "Inventory APIs, database targets and spending permissions. Put a decision gate before the operation, with scoped access and human intervention."],
      ].map(([label, heading, text]) => <article className="lk-card" key={label}><p className="lk-kicker">{label}</p><h3>{heading}</h3><p>{text}</p></article>)}</div>
      <p className="lk-readiness-note">Luspa Crest focuses on agent action checks. These planning prompts do not claim employee-tool discovery or full application protection.</p>
    </div></section>
    <section className="lk-section" aria-labelledby="readiness-check-title"><div className="lk-shell">
      <div className="lk-heading-center"><p className="lk-kicker">Your control review</p><h2 className="lk-h2" id="readiness-check-title">Four questions before deployment.</h2><p className="lk-sub">Mark only controls your team has confirmed. This self-reported checklist does not inspect your systems, certify readiness or calculate risk. Answers are not saved or submitted.</p></div>
      <div className="lk-readiness-review">
        <div className="lk-readiness-controls">{READINESS_CONTROLS.map(control => <label className="lk-readiness-control" key={control.id}>
          <input type="checkbox" checked={confirmed.includes(control.id)} onChange={e => setConfirmed(previous => e.target.checked ? [...previous, control.id] : previous.filter(id => id !== control.id))} />
          <span><strong>{control.title}</strong><span>{control.question}</span></span>
        </label>)}</div>
        <aside className="lk-readiness-summary" aria-label="Control review summary" aria-live="polite">
          <ShieldCheck size={28} aria-hidden="true" /><p className="lk-kicker">Based on your answers</p>
          <h3>{gaps.length ? `${gaps.length} controls to discuss` : "All four marked confirmed"}</h3>
          {gaps.length ? <ul>{gaps.map(control => <li key={control.id}>{control.title}</li>)}</ul> : <p>Collect evidence for each control and test the integrated execution path. Confirmation is not independent verification.</p>}
          <button className="lk-pill" type="button" disabled={!hydrated} onClick={() => setConfirmed([])}>Reset checklist</button>
        </aside>
      </div>
    </div></section>
    <section className="lk-light lk-section"><div className="lk-shell">
      <div className="lk-heading-center"><p className="lk-kicker">Evidence over assurances</p><h2 className="lk-h2">Turn each question into a check.</h2><p className="lk-sub">Use the public demo and documentation to examine the product. Then validate your own integration before granting operational access.</p></div>
      <div className="lk-readiness-evidence">{READINESS_CONTROLS.map((control, index) => <article className="lk-card" key={control.id}><p className="lk-kicker">Control 0{index + 1}</p><h3>{control.title}</h3><p>{control.evidence}</p><Link to={control.to} className="lk-readiness-link">Explore the evidence <ArrowRight size={16} /></Link></article>)}</div>
    </div></section>
    <section className="lk-section"><div className="lk-shell lk-heading-center"><p className="lk-kicker">Plan the next step</p><h2 className="lk-h2">Bring a real workflow to the conversation.</h2><p className="lk-sub">Identify the action, its target, its permitted scope and who can authorize an exception. Use the playbook to prepare a focused discussion with Montclair LMK Holdings, LLC.</p><div className="lk-readiness-actions"><Button onClick={() => setOpen(true)} className="lk-btn-primary rounded-full">Book a readiness demo <ArrowRight size={16} /></Button><Button asChild variant="outline" className="lk-btn-ghost rounded-full"><Link to="/demo">Try the Live Demo</Link></Button></div></div></section>
    <PublicFooter /><DemoModal open={open} onOpenChange={setOpen} />
  </main>;
}
