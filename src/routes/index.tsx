import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowDown, ArrowUpRight, Boxes, Crosshair, Fingerprint, ScanText, ShieldCheck, UserRoundCheck } from "lucide-react";
import { DemoModal } from "@/components/DemoModal";
import { HomeTelemetry } from "@/components/HomeTelemetry";
import { HomeVerifier } from "@/components/HomeVerifier";
import { Button } from "@/components/ui/button";
import { ComplianceMapping, ExposureCalculator } from "@/components/EnterpriseReadiness";

const logo = { url: "/brand/luspa-crest-logo-clean.webp" };

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Montclair LMK Holdings, LLC — The Cryptographic Checkpoint for Autonomous AI" },
    { name: "description", content: "Intercept AI agent actions before execution with default-deny scopes, policy controls, human approvals and independently verifiable signed receipts." },
    { property: "og:title", content: "Montclair LMK Holdings, LLC — The Cryptographic Checkpoint for Autonomous AI" },
    { property: "og:description", content: "A pre-execution control plane for AI agent security, oversight and cryptographic evidence." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Landing,
});

const controls = [
  {
    name: "Pre-Execution Proxy", icon: Crosshair, label: "01 / PRE-EXECUTION PROXY", title: "Decide before anything executes.",
    text: "Inspect tool payloads in real time before they touch production databases or external APIs. Submit API calls, database queries and file operations to the Check API. Montclair LMK Holdings, LLC evaluates the intended action and returns allow, block or require approval; your system retains execution control.",
    detail: "Evaluation only · Per-agent credentials · Bounded requests", redirect: "/sandbox",
    readouts: [["GATE POSITION", "Before execution"], ["DECISIONS", "Allow / Block / Approval"], ["REQUEST AUTH", "Hashed agent key"], ["ACTION EXECUTION", "Never by Montclair LMK Holdings, LLC"]],
  },
  {
    name: "Deterministic Guardrails", icon: ScanText, label: "02 / DETERMINISTIC GUARDRAILS", title: "Strict boundaries on every agent key.",
    text: "Enforce strict parameter boundaries, pattern rules and role-based scopes on every agent key. Unicode-normalized scanning detects instruction overrides, impersonation, exfiltration, privilege escalation and hidden commands. Original-text evidence offsets show reviewers exactly what triggered the signal.",
    detail: "Possible injection · Quoted evidence · Advisory risk factor", redirect: "/dashboard",
    readouts: [["SCAN POSITION", "Before risk policies"], ["NORMALIZATION", "Unicode-aware"], ["EVIDENCE", "Original-text offsets"], ["RISK FACTOR", "Possible injection"]],
  },
  {
    name: "Human-in-the-Loop", icon: UserRoundCheck, label: "03 / HUMAN-IN-THE-LOOP ESCALATION", title: "Human judgment. Bounded by time.",
    text: "Automatically pause high-risk actions and route them to named reviewers with immutable deadlines. Route consequential actions to authorized reviewers. Approval deadlines are immutable, decisions require a reason, and unanswered requests deny by default when the deadline expires.",
    detail: "Named reviewer · Decision reason · Default-deny expiry", redirect: "/dashboard",
    readouts: [["REVIEW ACCESS", "Admin / Engineer"], ["DEADLINE", "Immutable"], ["DEFAULT OUTCOME", "Deny on expiry"], ["AUDIT RECORD", "Who / When / Why"]],
  },
  {
    name: "Instant Kill Switches", icon: Boxes, label: "04 / INSTANT KILL SWITCHES", title: "Stop one agent. Or all of them.",
    text: "Terminate compromised agents or revoke organization-wide execution in one confirmed action. Give every agent an explicit allow-list of operations, endpoints, database tables, file paths and USD spending limits. Emergency stops and scopes run before policies, with organization boundaries around every record.",
    detail: "Per-agent scopes · Organization isolation · Kill switches", redirect: "/admin",
    readouts: [["SCOPE DEFAULT", "Deny"], ["TARGET CHECKS", "Every action target"], ["TENANT BOUNDARY", "Organization ID + RLS"], ["STOP PRECEDENCE", "Before scope + policy"]],
  },
  {
    name: "Verifiable Audit Receipts", icon: Fingerprint, label: "05 / VERIFIABLE AUDIT RECEIPTS", title: "Evidence that can verify itself.",
    text: "Generate tamper-evident, cryptographically signed JSON receipts for every allowed or blocked action. The server signs each decision with Ed25519 over a SHA-256 receipt hash. Organization-scoped previous-hash links make sequence tampering visible, and anyone can validate the receipt locally.",
    detail: "Ed25519 signatures · SHA-256 hashes · Linked receipts", redirect: "/receipts",
    readouts: [["SIGNATURE", "Ed25519"], ["BODY DIGEST", "SHA-256"], ["CHAIN LINK", "Previous receipt hash"], ["VERIFICATION", "Public + browser-local"]],
  },
] as const;

function Landing() {
  const [demo, setDemo] = useState(false);
  const [selected, setSelected] = useState(0);
  const control = controls[selected] ?? controls[0];
  const Icon = control.icon;

  return (
    <main className="crest-home">
      <DemoModal open={demo} onOpenChange={setDemo} />
      <section className="institutional-hero" aria-labelledby="crest-title">
        <div className="crest-shell">
          <div className="hero-intro">
            <div>
              <p className="crest-eyebrow"><span className="crest-signal" /> PRE-EXECUTION AI GOVERNANCE · ZERO-EXECUTION PROXY</p>
              <h1 id="crest-title" className="hero-title">The cryptographic checkpoint<br /><span>for autonomous AI.</span></h1>
              <p className="hero-description">Intercept, evaluate, and sign every API call, database query, and file operation before your agents execute. Built for EU AI Act Article 14 and SOC 2 compliance.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild className="crest-primary rounded-full"><Link to="/demo">Test Live Sandbox <ArrowUpRight size={16} /></Link></Button>
                <Button asChild variant="outline" className="crest-outline rounded-full"><a href="#verify">Verify a receipt <ShieldCheck size={16} /></a></Button>
                <Button asChild variant="outline" className="crest-outline rounded-full"><Link to="/docs">Read API Docs <ArrowUpRight size={16} /></Link></Button>
              </div>
            </div>
            <dl className="hero-spec">
              <div><dt>CONTROL SEQUENCE</dt><dd>Stop → Scope → Scan → Policy</dd></div>
              <div><dt>DECISION OUTPUT</dt><dd>Allow / Block / Approval</dd></div>
              <div><dt>EVIDENCE OUTPUT</dt><dd>Ed25519 + SHA-256 receipt</dd></div>
            </dl>
          </div>
        </div>
      </section>

      <HomeVerifier />
      <div className="crest-shell pb-16"><HomeTelemetry /></div>

      <section className="crest-proof" aria-label="Security foundations">
        <div className="crest-shell proof-grid">
          <span className="crest-eyebrow">CONTROL BEFORE EXECUTION. EVIDENCE AFTER EVERY DECISION.</span>
          <span><b>Ed25519</b> signed receipts</span>
          <span><b>AES-256-GCM</b> field encryption</span>
          <span><b>Zero-Execution</b> proxy</span>
          <span><b>Mandatory 2FA</b> console access</span>
        </div>
      </section>

      <section className="control-pillars" aria-labelledby="controls-title">
        <div className="crest-shell">
          <div className="section-heading-row">
            <div><p className="crest-eyebrow">THE 5 ENFORCEMENT LAYERS</p><h2 id="controls-title" className="crest-heading">Five enforcement layers.<br /><span className="text-muted-foreground">Zero blind trust.</span></h2></div>
            <span className="section-index">01 — 05 / CONTROL ARCHITECTURE</span>
          </div>
          <div className="crest-tabs" role="tablist" aria-label="Five enforcement layers">
            {controls.map((item, index) => (
              <Button key={item.name} id={`control-tab-${index}`} variant="ghost" role="tab" aria-selected={selected === index} aria-controls="control-panel" tabIndex={selected === index ? 0 : -1}
                onClick={() => setSelected(index)}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const next = event.key === "Home" ? 0 : event.key === "End" ? 4 : (index + (event.key === "ArrowRight" ? 1 : 4)) % 5;
                  setSelected(next); document.getElementById(`control-tab-${next}`)?.focus();
                }}
                className={`crest-tab rounded-full ${selected === index ? "crest-tab-active" : ""}`}
              ><span>0{index + 1}</span>{item.name}</Button>
            ))}
          </div>
          <div id="control-panel" role="tabpanel" aria-labelledby={`control-tab-${selected}`} className="control-console">
            <div className="control-copy">
              <Icon size={30} strokeWidth={1.3} className="text-primary" />
              <p className="crest-eyebrow mt-6">{control.label}</p>
              <h3>{control.title}</h3>
              <p className="control-description">{control.text}</p>
              <p className="control-detail">{control.detail}</p>
              <Button asChild variant="outline" className="crest-outline mt-7 rounded-full"><Link to="/auth" search={{ redirect: control.redirect }}>Open the console <ArrowUpRight size={16} /></Link></Button>
            </div>
            <div className="control-hud">
              <div className="telemetry-bar"><span>CONTROL MODULE / 0{selected + 1}</span><span className="status-chip"><span className="status-dot" /> ENFORCEMENT LAYER</span></div>
              <dl className="control-readouts">{control.readouts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
              <div className="control-path" aria-label="Control decision path">
                {["INTENT", "BOUNDARY", "DECISION", "EVIDENCE"].map((step, index) => <div key={step}><span>0{index + 1}</span><b>{step}</b></div>)}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="crest-shell crest-process">
        <div className="section-heading-row"><div><p className="crest-eyebrow">INTEGRATION / FROM INTENT TO EVIDENCE</p><h2 className="crest-heading">Connect. Govern. Verify.</h2></div><ArrowDown className="text-primary" strokeWidth={1} size={32} /></div>
        <div className="process-grid">{[
          ["01", "Connect your agent", "Submit an action through the Check API using a per-agent key. Evaluation only — Montclair LMK Holdings, LLC never executes the action."],
          ["02", "Enforce your boundaries", "Emergency stops and scopes come first. Injection signals and active policies then allow, block or request a human decision."],
          ["03", "Keep the proof", "Read the decision, inspect the risk factors and verify the signed receipt. Accountability follows every check."],
        ].map(([number, title, text]) => <div key={number}><p>{number}</p><h3>{title}</h3><p>{text}</p></div>)}</div>
        <Button asChild variant="link" className="mt-8 h-auto p-0 text-primary"><Link to="/docs">Read the five-line integration <ArrowUpRight size={16} /></Link></Button>
      </section>

      <ComplianceMapping onBookDemo={() => setDemo(true)} />
      <ExposureCalculator onBookDemo={() => setDemo(true)} />

      <section className="crest-shell crest-close">
        <p className="crest-eyebrow">DEPLOY CONTROL. PRESERVE VELOCITY.</p>
        <h2 className="crest-heading">Move autonomously.<br /><span className="text-primary">Remain accountable.</span></h2>
        <div className="mt-8 flex flex-wrap gap-3"><Button asChild className="crest-primary rounded-full"><Link to="/auth" search={{ redirect: "/sandbox", mode: "up" }}>Sign up free <ArrowUpRight size={16} /></Link></Button><Button variant="outline" className="crest-outline rounded-full" onClick={() => setDemo(true)}>Talk to us <ArrowUpRight size={16} /></Button></div>
      </section>

      <footer className="crest-footer">
        <div className="crest-shell">
          <div className="footer-telemetry">
            <div><span>CONTROL MODEL</span><b>Pre-execution evaluation</b></div>
            <div><span>RECEIPT ANCHOR</span><b>Ed25519 / SHA-256</b></div>
            <div><span>PUBLIC INTERFACE</span><b>Check API / v1</b></div>
            <div><span>ASSURANCE</span><b>SOC 2 readiness support</b></div>
          </div>
          <div className="footer-main">
            <Link to="/" aria-label="Montclair LMK Holdings, LLC home"><img src={logo.url} alt="Montclair LMK Holdings, LLC" width={880} height={284} className="h-auto w-64 max-w-full object-contain" loading="lazy" /></Link>
            <nav aria-label="Company" className="footer-links"><Link to="/security">Security</Link><Link to="/docs">API docs</Link><Link to="/verify">Verify</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><a href="mailto:franciscan.lumumba@gmail.com">Contact</a></nav>
          </div>
          <p className="footer-legal">© 2026 Montclair LMK Holdings, LLC. All rights reserved. · AI agent security, oversight and verifiable evidence.</p>
        </div>
      </footer>
    </main>
  );
}
