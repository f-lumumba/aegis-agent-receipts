import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowDown, ArrowUpRight, ShieldCheck, Fingerprint, Radar, LockKeyhole, Power } from "lucide-react";
import { DemoModal } from "@/components/DemoModal";
import { Button } from "@/components/ui/button";
import { ComplianceMapping, ExposureCalculator } from "@/components/EnterpriseReadiness";
import migration from "@/assets/migration.jpg.asset.json";
import lion from "@/assets/lion.jpg.asset.json";
import elephant from "@/assets/elephant.jpg.asset.json";
import leopard from "@/assets/leopard.jpg.asset.json";
import buffalo from "@/assets/buffalo.jpg.asset.json";
import rhino from "@/assets/rhino.jpg.asset.json";
import credits from "@/assets/wildlife-credits.json";
import logo from "@/assets/luspa-crest-logo-clean.webp.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Luspa Crest — Govern the next migration of intelligence" },
    { name: "description", content: "AI agent security built for the next migration of intelligence. Scope controls, policy checks, human approvals and independently verifiable receipts." },
    { property: "og:title", content: "Luspa Crest — AI agent security" },
    { property: "og:description", content: "Five pillars of protection. One command centre for autonomous AI agents." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
    { property: "og:image", content: migration.url },
    { name: "twitter:image", content: migration.url },
  ] }),
  component: Landing,
});

const guardians = [
  { name: "Lion", image: lion, icon: ShieldCheck, title: "Authority, defined.", label: "Policy & human oversight", text: "Set the rules before an agent acts. Allow, block or require human approval — with a named reviewer and an immutable deadline.", detail: "Structured policies · Audited approvals", redirect: "/policies" },
  { name: "Elephant", image: elephant, icon: Fingerprint, title: "A record that endures.", label: "Verifiable receipts", text: "Every evaluated action leaves a signed receipt. Verify its hash and Ed25519 signature independently, with a tamper-evident chain of evidence.", detail: "Ed25519 signatures · SHA-256 hashes", redirect: "/receipts" },
  { name: "Leopard", image: leopard, icon: Radar, title: "See the hidden risk.", label: "Risk & injection detection", text: "Inspect action inputs for instruction overrides, exfiltration attempts and permission escalation. Surface suspicious text alongside the risk score.", detail: "Injection evidence · Live telemetry", redirect: "/dashboard" },
  { name: "Buffalo", image: buffalo, icon: LockKeyhole, title: "Strength in boundaries.", label: "Agent scopes & team isolation", text: "Give each agent an explicit allow-list of actions, APIs and tables, with spending limits. Keep each organisation’s data within its own boundary.", detail: "Default-deny scopes · Organisation isolation", redirect: "/admin" },
  { name: "Rhinoceros", image: rhino, icon: Power, title: "Hold the line.", label: "Emergency control", text: "Stop one agent or all agents with a confirmed kill switch. Emergency controls take precedence over scopes and policies, and every use is audited.", detail: "Agent stops · Organisation-wide stops", redirect: "/admin" },
] as const;

function Landing() {
  const [demo, setDemo] = useState(false);
  const [selected, setSelected] = useState(0);
  const guardian = guardians[selected] ?? guardians[0];
  const Icon = guardian.icon;
  return (
    <main className="crest-home">
      <DemoModal open={demo} onOpenChange={setDemo} />
      <section className="migration-hero" aria-labelledby="crest-title">
        <img className="migration-photo" src={migration.url} alt="A wildebeest herd making the Great Migration across the Mara River" fetchPriority="high" />
        <div className="migration-shade" />
        <div className="crest-shell migration-content">
          <p className="crest-eyebrow"><span className="crest-signal" /> THE NEXT MIGRATION OF INTELLIGENCE</p>
          <h1 id="crest-title">Luspa Crest<span className="crest-title-period">.</span></h1>
          <p className="migration-statement">Intelligence moves.<br /><span>Trust leads.</span></p>
          <p className="migration-description">Govern autonomous AI at every crossing.<br className="hidden sm:block" /> Check the action. Control the risk. Keep the evidence.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild className="crest-primary rounded-full"><Link to="/demo">Try Live Demo <ArrowUpRight size={16} /></Link></Button>
            <Button variant="outline" className="crest-outline rounded-full" onClick={() => setDemo(true)}>Book a demo <ArrowUpRight size={16} /></Button>
          </div>
        </div>
        <div className="migration-caption"><span>01 / THE GREAT MIGRATION</span></div>
      </section>

      <section className="crest-proof" aria-label="Security foundations">
        <div className="crest-shell flex flex-wrap items-center justify-between gap-5">
          <span className="crest-eyebrow">BUILT FOR CONTROL, NOT BLIND TRUST</span>
          <div className="flex flex-wrap gap-x-8 gap-y-3 font-mono text-xs"><span>Ed25519 <span className="text-muted-foreground">signed receipts</span></span><span>AES-256-GCM <span className="text-muted-foreground">field encryption</span></span><span>2FA <span className="text-muted-foreground">protected access</span></span></div>
        </div>
      </section>

      <section className="crest-shell crest-intro">
        <p className="crest-eyebrow">AUTONOMY WITH ACCOUNTABILITY</p>
        <div className="mt-7 grid gap-8 md:grid-cols-2 md:items-end">
          <h2 className="crest-heading">Let intelligence move.<br /><span className="text-muted-foreground">Not beyond your control.</span></h2>
          <div className="max-w-md md:justify-self-end"><p className="leading-7 text-muted-foreground">The migration to autonomous AI demands more than speed. Luspa Crest evaluates API calls, database queries and file operations before execution — giving engineering and security teams a clear decision and verifiable evidence.</p><Button asChild variant="link" className="mt-4 h-auto p-0 text-primary"><Link to="/docs">Explore the check API <ArrowUpRight size={16} /></Link></Button></div>
        </div>
      </section>

      <section className="big-five" aria-labelledby="five-title">
        <div className="crest-shell pt-12">
          <div className="flex items-end justify-between gap-6"><div><p className="crest-eyebrow">FIVE INSTINCTS. ONE SECURITY POSTURE.</p><h2 id="five-title" className="crest-heading mt-4">The Big Five<span className="text-primary">.</span></h2></div><span className="hidden font-mono text-xs text-muted-foreground sm:block">PROTECT / OBSERVE / VERIFY</span></div>
          <div className="guardian-tabs" role="tablist" aria-label="The Big Five security pillars">
            {guardians.map((g, i) => <Button key={g.name} id={`guardian-tab-${i}`} variant="ghost" role="tab" aria-selected={selected === i} aria-controls="guardian-panel" tabIndex={selected === i ? 0 : -1} onClick={() => setSelected(i)} onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "Home" || e.key === "End") { e.preventDefault(); const next = e.key === "Home" ? 0 : e.key === "End" ? 4 : (i + (e.key === "ArrowRight" ? 1 : 4)) % 5; setSelected(next); document.getElementById(`guardian-tab-${next}`)?.focus(); } }} className={`guardian-tab rounded-full ${selected === i ? "guardian-tab-active" : ""}`}><span className="font-mono text-[10px]">0{i + 1}</span>{g.name}</Button>)}
          </div>
        </div>
        <div id="guardian-panel" role="tabpanel" aria-labelledby={`guardian-tab-${selected}`} className="guardian-scene">
          {guardians.map((g, i) => <img key={g.name} className={`guardian-photo ${selected === i ? "guardian-photo-active" : ""}`} src={g.image.url} alt={selected === i ? `African ${g.name.toLowerCase()} in its natural habitat` : ""} aria-hidden={selected !== i} loading="lazy" />)}
          <div className="guardian-shade" />
          <div className="crest-shell relative z-10"><div className="guardian-copy"><Icon className="text-primary" size={28} strokeWidth={1.3} /><p className="crest-eyebrow mt-6">{guardian.label}</p><h3 className="guardian-title mt-4">{guardian.title}</h3><p className="mt-5 max-w-md leading-7 text-muted-foreground">{guardian.text}</p><p className="mt-6 font-mono text-[11px] text-primary">{guardian.detail}</p><Button asChild variant="outline" className="crest-outline mt-7 rounded-full"><Link to="/auth" search={{ redirect: guardian.redirect }}>Open the console <ArrowUpRight size={16} /></Link></Button></div></div>
          <span className="guardian-number" aria-hidden="true">0{selected + 1}</span>
        </div>
      </section>

      <section className="crest-shell crest-process">
        <div className="flex flex-wrap items-end justify-between gap-6"><div><p className="crest-eyebrow">FROM INTENT TO EVIDENCE</p><h2 className="crest-heading mt-4">Connect. Govern. Verify.</h2></div><ArrowDown className="text-primary" strokeWidth={1} size={32} /></div>
        <div className="mt-12 grid gap-8 md:grid-cols-3">{[
          ["01", "Connect your agent", "Submit an action through the check API using a per-agent key. Evaluation only — Luspa Crest never executes the action."],
          ["02", "Enforce your boundaries", "Emergency stops and scopes come first. Active policies then allow, block or request a human decision."],
          ["03", "Keep the proof", "Read the decision, inspect the risk factors and verify the signed receipt. Accountability follows every check."],
        ].map(([number, title, text]) => <div key={number} className="border-t border-border pt-6"><p className="font-mono text-xs text-primary">{number}</p><h3 className="mt-5 text-xl">{title}</h3><p className="mt-3 text-sm leading-7 text-muted-foreground">{text}</p></div>)}</div>
      </section>

      <ComplianceMapping onBookDemo={() => setDemo(true)} />
      <ExposureCalculator onBookDemo={() => setDemo(true)} />

      <section className="crest-forensics"><div className="crest-shell grid gap-8 md:grid-cols-2 md:items-center"><div><p className="crest-eyebrow">TRUST THE EVIDENCE</p><h2 className="crest-heading mt-4">Question the document.<br /><span className="text-muted-foreground">Inspect the signals.</span></h2></div><div className="max-w-md md:justify-self-end"><p className="leading-7 text-muted-foreground">Receipts, PDFs, payment screenshots and emails. Upload or paste an artifact to inspect signs of manipulation — or independently verify a Luspa Crest signed receipt.</p><Button asChild className="crest-primary mt-6 rounded-full"><Link to="/verify">Check a document <ArrowUpRight size={16} /></Link></Button></div></div></section>

      <section className="crest-shell crest-close"><p className="crest-eyebrow">FOR TEAMS BUILDING WHAT COMES NEXT</p><h2 className="crest-heading mt-5">Lead the migration.<br /><span className="text-primary">Keep command.</span></h2><div className="mt-8 flex flex-wrap gap-3"><Button asChild className="crest-primary rounded-full"><Link to="/auth" search={{ redirect: "/sandbox" }}>Start free <ArrowUpRight size={16} /></Link></Button><Button variant="outline" className="crest-outline rounded-full" onClick={() => setDemo(true)}>Talk to us <ArrowUpRight size={16} /></Button></div></section>
      <footer className="crest-footer"><div className="crest-shell"><div className="flex flex-wrap items-center justify-between gap-4"><Link to="/" aria-label="Luspa Crest home"><img src={logo.url} alt="Luspa Crest" width={880} height={284} className="h-auto w-64 max-w-full object-contain" loading="lazy" /></Link><p className="font-mono text-[10px] text-muted-foreground">AI AGENT SECURITY / BUILT FOR ACCOUNTABILITY</p><nav aria-label="Company" className="flex flex-wrap gap-4 font-mono text-xs text-muted-foreground"><Link to="/security" className="hover:text-foreground">Security</Link><Link to="/docs" className="hover:text-foreground">API docs</Link><Link to="/privacy" className="hover:text-foreground">Privacy</Link><Link to="/terms" className="hover:text-foreground">Terms</Link><a href="mailto:franciscan.lumumba@gmail.com" className="hover:text-foreground">Contact</a></nav></div><p className="mt-6 font-mono text-[10px] text-muted-foreground">© 2026 Luspa Crest. All rights reserved.</p><details className="mt-8 text-[11px] text-muted-foreground"><summary className="w-fit cursor-pointer">Wildlife photography credits</summary><ul className="mt-3 space-y-2">{credits.map((c) => <li key={c.animal}><a href={c.source} target="_blank" rel="noreferrer" className="underline">{c.animal}</a> — {c.author}, <a href={c.licenseUrl} target="_blank" rel="noreferrer" className="underline">{c.license}</a>. Resized for display.</li>)}</ul></details></div></footer>
    </main>
  );
}
