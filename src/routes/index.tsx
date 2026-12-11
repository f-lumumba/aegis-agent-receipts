import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowUpRight, Cpu, Fingerprint, FlaskConical, Landmark, Mail, ShieldCheck, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Montclair LMK Holdings, LLC — Frontier Industrial Technology & Strategic Asset Governance" },
    { name: "description", content: "Directing capital and technological sovereignty across autonomous AI infrastructure, advanced diagnostics, and Industry 4.0 manufacturing." },
    { property: "og:title", content: "Montclair LMK Holdings, LLC — Frontier Industrial Technology & Strategic Asset Governance" },
    { property: "og:description", content: "Directing capital and technological sovereignty across autonomous AI infrastructure, advanced diagnostics, and Industry 4.0 manufacturing." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Landing,
});

type PortalLink = { label: string; to: "/demo" | "/docs" | "/verify" | "/security" };

const verticals = [
  {
    name: "Autonomous Systems",
    icon: Cpu,
    label: "01 / AUTONOMOUS SYSTEMS",
    asset: "Luspa Crest Core",
    title: "Cryptographic AI agent pre-execution control engine.",
    text: "Intercepts high-consequence API calls, database queries, and file operations before execution. Enforces default-deny scopes, human-in-the-loop escalation, instant kill switches, and Ed25519-signed audit receipts.",
    detail: "Pre-execution proxy · Default-deny scopes · Verifiable Ed25519 receipts",
    readouts: [
      ["OPERATING ASSET", "Luspa Crest Core"],
      ["CONTROL MODEL", "Pre-execution evaluation"],
      ["EVIDENCE LAYER", "Ed25519 + SHA-256"],
      ["PORTAL ACCESS", "Sandbox / Docs / Verify"],
    ],
    stages: ["INTENT", "BOUNDARY", "DECISION", "EVIDENCE"],
    links: [
      { label: "Live Sandbox", to: "/demo" },
      { label: "API Docs", to: "/docs" },
      { label: "Verify Receipt", to: "/verify" },
    ] as readonly PortalLink[],
  },
  {
    name: "Diagnostic Technologies",
    icon: FlaskConical,
    label: "02 / DIAGNOSTIC TECHNOLOGIES",
    asset: "Rapid Production & Field Diagnostic Systems",
    title: "Next-generation kit deployment for Industry 4.0 manufacturing.",
    text: "Scalable production architecture and modular field diagnostic kit systems engineered for precision assembly, resilient distribution, and rapid institutional deployment across high-demand operating environments.",
    detail: "Modular kit systems · Industry 4.0 production · Rapid field deployment",
    readouts: [
      ["OPERATING ASSET", "Field Diagnostic Systems"],
      ["PRODUCTION MODEL", "Industry 4.0 modular kits"],
      ["DEPLOYMENT", "Rapid field readiness"],
      ["BRIEFINGS", "office@montclairlmk.com"],
    ],
    stages: ["DESIGN", "PRODUCE", "VALIDATE", "DEPLOY"],
    links: [] as readonly PortalLink[],
  },
  {
    name: "Strategic Ventures",
    icon: Landmark,
    label: "03 / STRATEGIC VENTURES",
    asset: "Institutional Risk & Sovereign Compliance",
    title: "Zero-trust oversight architecture for critical operations.",
    text: "Multi-tenant governance frameworks, cryptographic assurance standards, and strategic asset structures built for enterprise buyers, institutional capital partners, and sovereign compliance mandates.",
    detail: "Zero-trust oversight · Multi-tenant isolation · Sovereign compliance",
    readouts: [
      ["OPERATING ASSET", "Sovereign Compliance"],
      ["GOVERNANCE", "Multi-tenant isolation"],
      ["ASSURANCE", "Audit-ready architecture"],
      ["ENGAGEMENT", "Executive & institutional"],
    ],
    stages: ["GOVERN", "ISOLATE", "VERIFY", "SCALE"],
    links: [{ label: "Security Architecture", to: "/security" }] as readonly PortalLink[],
  },
] as const;

const principles = [
  ["01", "Technological Sovereignty", "Own the critical control plane, cryptographic keys, and production architecture outright — eliminating opaque vendor dependencies across every operating company."],
  ["02", "Zero-Execution Drift", "Enforce deterministic boundaries before capital, autonomous software, or physical manufacturing lines execute. Every high-stakes decision produces verifiable proof."],
  ["03", "Capital Efficiency", "Concentrate engineering discipline and institutional capital on high-leverage Industry 4.0 systems engineered for durable commercial and strategic longevity."],
] as const;

function Landing() {
  const [selected, setSelected] = useState(0);
  const vertical = verticals[selected] ?? verticals[0];
  const Icon = vertical.icon;

  return (
    <main className="crest-home">
      <section className="institutional-hero" aria-labelledby="hero-title">
        <div className="crest-shell flex min-h-[70vh] flex-col items-center justify-center gap-8 py-24 text-center">
          <Link to="/demo" className="crest-eyebrow inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 transition-colors hover:border-primary">
            <span className="crest-signal" /> Try the live sandbox <ArrowUpRight size={14} />
          </Link>
          <h1 id="hero-title" className="hero-title max-w-4xl text-balance">
            Control what your AI agents do <span>before they do it.</span>
          </h1>
          <p className="hero-description max-w-2xl text-pretty">
            Luspa Crest sits in front of every API call, database query, and file operation your agents attempt. It enforces default-deny scopes, escalates high-consequence actions to a human, and signs each decision with an Ed25519 receipt you can verify.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button asChild className="crest-primary rounded-full"><Link to="/demo">Open the sandbox <ArrowUpRight size={16} /></Link></Button>
            <Button asChild variant="outline" className="crest-outline rounded-full"><a href="mailto:office@montclairlmk.com">Talk to sales <Mail size={16} /></a></Button>
          </div>
          <ul aria-label="Key capabilities" className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 font-mono text-xs text-muted-foreground">
            <li className="flex items-center gap-2"><ShieldCheck size={16} className="text-primary" aria-hidden="true" /> Default-deny scopes</li>
            <li className="flex items-center gap-2"><UserCheck size={16} className="text-primary" aria-hidden="true" /> Human-in-the-loop escalation</li>
            <li className="flex items-center gap-2"><Fingerprint size={16} className="text-primary" aria-hidden="true" /> Verifiable Ed25519 receipts</li>
          </ul>
        </div>
      </section>

      <section id="portfolio" className="control-pillars border-t border-border" aria-labelledby="portfolio-title">
        <div className="crest-shell">
          <div className="section-heading-row">
            <div>
              <p className="crest-eyebrow">PORTFOLIO VERTICALS</p>
              <h2 id="portfolio-title" className="crest-heading">Operating verticals.<br /><span className="text-muted-foreground">Built for institutional scale.</span></h2>
            </div>
            <span className="section-index">01 — 03 / HOLDING DOCKET</span>
          </div>
          <div className="crest-tabs" role="tablist" aria-label="Portfolio verticals">
            {verticals.map((item, index) => (
              <Button
                key={item.name}
                id={`portfolio-tab-${index}`}
                variant="ghost"
                role="tab"
                aria-selected={selected === index}
                aria-controls="portfolio-panel"
                tabIndex={selected === index ? 0 : -1}
                onClick={() => setSelected(index)}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const count = verticals.length;
                  const next = event.key === "Home" ? 0 : event.key === "End" ? count - 1 : (index + (event.key === "ArrowRight" ? 1 : count - 1)) % count;
                  setSelected(next);
                  document.getElementById(`portfolio-tab-${next}`)?.focus();
                }}
                className={`crest-tab rounded-full ${selected === index ? "crest-tab-active" : ""}`}
              >
                <span>0{index + 1}</span>{item.name}
              </Button>
            ))}
          </div>
          <div id="portfolio-panel" role="tabpanel" aria-labelledby={`portfolio-tab-${selected}`} className="control-console">
            <div className="control-copy">
              <Icon size={30} strokeWidth={1.3} className="text-primary" />
              <p className="crest-eyebrow mt-6">{vertical.label} · {vertical.asset.toUpperCase()}</p>
              <h3>{vertical.title}</h3>
              <p className="control-description">{vertical.text}</p>
              <p className="control-detail">{vertical.detail}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                {vertical.links.map((item) => (
                  <Button key={item.to} asChild variant="outline" className="crest-outline rounded-full">
                    <Link to={item.to}>{item.label} <ArrowUpRight size={16} /></Link>
                  </Button>
                ))}
                <Button asChild variant="outline" className="crest-outline rounded-full">
                  <a href="mailto:office@montclairlmk.com">Executive inquiry <Mail size={16} /></a>
                </Button>
              </div>
            </div>
            <div className="control-hud">
              <div className="telemetry-bar">
                <span>VERTICAL DOSSIER / 0{selected + 1}</span>
                <span className="status-chip"><span className="status-dot" /> ACTIVE MANDATE</span>
              </div>
              <dl className="control-readouts">
                {vertical.readouts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
              <div className="control-path" aria-label="Operating sequence">
                {vertical.stages.map((step, index) => <div key={step}><span>0{index + 1}</span><b>{step}</b></div>)}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="crest-shell crest-process" aria-labelledby="principles-title">
        <div className="section-heading-row">
          <div>
            <p className="crest-eyebrow">INVESTMENT &amp; OPERATING PRINCIPLES</p>
            <h2 id="principles-title" className="crest-heading">Disciplined capital.<br /><span className="text-muted-foreground">Sovereign execution.</span></h2>
          </div>
          <span className="section-index">01 — 03 / GOVERNANCE DOCTRINE</span>
        </div>
        <div className="process-grid">
          {principles.map(([number, title, text]) => <div key={number}><p>{number}</p><h3>{title}</h3><p>{text}</p></div>)}
        </div>
      </section>

      <section className="crest-shell crest-close border-t border-border" aria-labelledby="office-title">
        <p className="crest-eyebrow">OFFICE OF THE MANAGING PRINCIPAL</p>
        <h2 id="office-title" className="crest-heading">Institutional inquiries &amp;<br /><span className="text-primary">strategic partnerships.</span></h2>
        <p className="hero-description">Direct correspondence for capital allocation, industrial deployments, and portfolio briefings.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild className="crest-primary rounded-full"><a href="mailto:office@montclairlmk.com">office@montclairlmk.com <ArrowUpRight size={16} /></a></Button>
          <Button asChild variant="outline" className="crest-outline rounded-full"><Link to="/demo">Access Luspa Crest Portal <ArrowUpRight size={16} /></Link></Button>
        </div>
      </section>

      <footer className="crest-footer">
        <div className="crest-shell">
          <div className="footer-main">
            <div>
              <p className="font-mono text-xs tracking-widest text-foreground">MONTCLAIR LMK HOLDINGS, LLC</p>
              <p className="mt-1 font-mono text-[10px] text-muted-foreground">Office of the Managing Principal · office@montclairlmk.com</p>
            </div>
            <nav aria-label="Company" className="footer-links">
              <Link to="/demo">Luspa Crest</Link>
              <Link to="/docs">API Docs</Link>
              <Link to="/verify">Verify</Link>
              <Link to="/security">Security</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms</Link>
              <a href="mailto:office@montclairlmk.com">Contact</a>
            </nav>
          </div>
          <p className="footer-legal">© 2026 Montclair LMK Holdings, LLC. All rights reserved. · Frontier Industrial Technology &amp; Strategic Asset Governance.</p>
        </div>
      </footer>
    </main>
  );
}
