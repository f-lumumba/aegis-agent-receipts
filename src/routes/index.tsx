import { ContactEmail } from "@/components/ContactEmail";
import { DemoModal } from "@/components/DemoModal";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, ArrowUpRight, FileCheck2, Gauge, KeyRound, Power, ScanSearch, ShieldCheck, UserCheck, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEMO_EXAMPLES, evaluateDemo } from "@/lib/demo";
import demoVideo from "@/assets/luspa-crest-demo.mp4.asset.json";
import demoPoster from "@/assets/luspa-crest-demo-cover-blocked.jpg.asset.json";

const TITLE = "Luspa Crest — Control AI agent actions before they execute";
const DESCRIPTION = "Luspa Crest intercepts every AI agent action, decides allow, block or approve against your policies, and signs a verifiable receipt. A Montclair LMK Holdings, LLC company.";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: TITLE },
    { name: "description", content: DESCRIPTION },
    { property: "og:title", content: TITLE },
    { property: "og:description", content: DESCRIPTION },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Landing,
});

const pillars = [
  { icon: ScanSearch, step: "Intercept", title: "Every action stops at the gate.", text: "Database queries, payments, data exports and API calls are checked the moment an agent chooses them — before anything runs." },
  { icon: Gauge, step: "Decide", title: "Allow, block or ask a human.", text: "Default-deny scopes, injection scanning, risk scoring and your own policies produce one clear decision with the reasons behind it." },
  { icon: FileCheck2, step: "Prove", title: "A signed receipt for every decision.", text: "Each verdict is sealed with an Ed25519 signature in a hash-linked chain that anyone can verify offline." },
] as const;

const capabilities = [
  { id: "policies", label: "Policy Engine", icon: Workflow, title: "Write the rules in plain English.", text: "Draft a rule in plain language, confirm it, and it is live across the sandbox and the API. Test any rule against sample actions before you switch it on.", points: ["Structured allow, block and approval rules", "AI drafts — a human always confirms", "Test against sample actions first"], to: "/docs" as const, cta: "Read the docs" },
  { id: "scopes", label: "Agent Scopes", icon: KeyRound, title: "Each agent gets only what it needs.", text: "Every agent has an explicit allow-list of actions, APIs, tables and spending limits. Anything outside it is blocked before policies even run.", points: ["Default deny for every agent", "Per-agent API, table and spend limits", "Rechecked at approval time"], to: "/docs" as const, cta: "See how scopes work" },
  { id: "kill", label: "Kill Switch", icon: Power, title: "Stop one agent or all of them — instantly.", text: "One confirmed action halts a single agent or the whole organization. Pending requests are denied and every use is logged.", points: ["Per-agent and organization-wide", "Pending approvals denied at once", "Every activation audited"], to: "/security" as const, cta: "Security architecture" },
  { id: "approval", label: "Human Approval", icon: UserCheck, title: "High-stakes actions wait for a reviewer.", text: "Risky actions are held for an Admin or Engineer to approve or deny. If nobody answers before the deadline, the action is denied by default.", points: ["Email and Slack review alerts", "Configurable deadlines, deny on timeout", "Who, when and why — recorded"], to: "/docs" as const, cta: "Approval flow" },
  { id: "receipts", label: "Signed Receipts", icon: ShieldCheck, title: "Evidence your auditors can check themselves.", text: "Receipts are signed on the server and verified in the browser. Change a single character and verification fails.", points: ["Ed25519 signatures, SHA-256 chain", "Public verification, no account needed", "Tampering detected immediately"], to: "/verify" as const, cta: "Verify a receipt" },
] as const;

const snippet = `const res = await fetch("https://montclairlmk.com/api/v1/check", {
  method: "POST",
  headers: { Authorization: \`Bearer \${process.env.LUSPA_CREST_KEY}\` },
  body: JSON.stringify({ action: "DELETE FROM customers" }),
});
const { decision, reasons, receipt } = await res.json();
if (decision !== "allow") throw new Error(reasons.join("; "));`;

const portfolio = [
  ["Autonomous Systems", "Luspa Crest — pre-execution control for AI agents."],
  ["Diagnostic Technologies", "Modular field diagnostic kits for Industry 4.0 production."],
  ["Strategic Ventures", "Governance and compliance architecture for critical operations."],
] as const;

const decisionLabel = { block: "Blocked before execution", approval: "Held for human approval", allow: "Allowed" } as const;

function Landing() {
  const [exampleId, setExampleId] = useState<string>(DEMO_EXAMPLES[0].id);
  const [capId, setCapId] = useState<string>(capabilities[0].id);
  const [demoOpen, setDemoOpen] = useState(false);
  const result = evaluateDemo(exampleId);
  const cap = capabilities.find((c) => c.id === capId) ?? capabilities[0];
  const CapIcon = cap.icon;
  const failed = result.checks.filter((c) => c.outcome === "fail");

  return (
    <main className="lk-home">
      <section className="lk-hero" aria-labelledby="hero-title">
        <div className="lk-shell text-center">
          <p className="lk-eyebrow"><span className="lk-dot" /> Pre-execution security for AI agents</p>
          <h1 id="hero-title" className="lk-title">Control every AI agent action<br /><span className="lk-gradient-text">before it executes.</span></h1>
          <p className="lk-lead">Luspa Crest sits between your agents and the systems they touch. It intercepts each action, decides allow, block or approve, and signs a receipt you can prove.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="lk-btn-primary rounded-full"><Link to="/demo">Try Live Demo <ArrowRight size={16} /></Link></Button>
            <Button size="lg" variant="outline" className="lk-btn-ghost rounded-full" onClick={() => setDemoOpen(true)}>Book a Demo</Button>
          </div>

          <div className="lk-console" aria-label="Live engine preview">
            <div className="lk-console-bar">
              <span className="lk-lights" aria-hidden="true"><i /><i /><i /></span>
              <span>luspa-crest · decision engine</span>
              <span className="lk-live"><span className="lk-dot" /> Live engine</span>
            </div>
            <div className="lk-console-tabs" role="tablist" aria-label="Sample agent actions">
              {DEMO_EXAMPLES.map((e) => (
                <button key={e.id} type="button" role="tab" aria-selected={exampleId === e.id} onClick={() => setExampleId(e.id)} className={`lk-pill ${exampleId === e.id ? "lk-pill-active" : ""}`}>{e.category}</button>
              ))}
            </div>
            <div className="lk-console-body" role="tabpanel">
              <div className="lk-console-col text-left">
                <p className="lk-label">Agent wants to run</p>
                <pre className="lk-code"><code>{result.example.task}</code></pre>
                <p className="lk-label mt-6">Risk factors</p>
                <ul className="lk-reasons">{result.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
              </div>
              <div className="lk-console-col text-left">
                <p className="lk-label">Decision</p>
                <p className={`lk-verdict lk-verdict-${result.decision}`} data-testid="home-decision">{decisionLabel[result.decision]}</p>
                <div className="lk-score">
                  <div className="flex items-baseline justify-between"><span className="lk-label">Risk score</span><b>{result.score}<span>/100</span></b></div>
                  <div className="lk-meter"><span style={{ width: `${result.score}%` }} /></div>
                </div>
                <p className="lk-label mt-6">Policies triggered</p>
                {failed.length ? (
                  <ul className="lk-reasons">{failed.map((c) => <li key={c.policyId}>{c.name}</li>)}</ul>
                ) : (
                  <p className="lk-muted">No policy triggered{result.injection.length ? " — injection flagged in the risk score" : ""}.</p>
                )}
              </div>
            </div>
            <div className="lk-console-foot">
              <span>Evaluated by the real engine in your browser. Nothing is executed.</span>
              <Link to="/demo" className="lk-link">Get a signed receipt <ArrowUpRight size={14} /></Link>
            </div>
          </div>
        </div>
      </section>

      <section className="lk-section lk-video-section" aria-labelledby="video-title">
        <div className="lk-shell">
          <div className="lk-heading-center">
            <p className="lk-kicker">See it in 90 seconds</p>
            <h2 id="video-title" className="lk-h2">A risky action blocked. A receipt proven.</h2>
          </div>
          <div className="lk-video">
            <div className="lk-video-stage">
              <video controls preload="none" playsInline poster={demoPoster.url} width={1920} height={1080} aria-label="Luspa Crest 90-second product demo">
                <source src={demoVideo.url} type="video/mp4" />
              </video>
            </div>
          </div>
        </div>
      </section>

      <section className="lk-light lk-section" aria-labelledby="how-title">
        <div className="lk-shell">
          <div className="lk-heading-center">
            <p className="lk-kicker">How it works</p>
            <h2 id="how-title" className="lk-h2">One control layer between your agents and everything they can touch.</h2>
          </div>
          <div className="lk-pillars">
            {pillars.map(({ icon: Icon, step, title, text }, i) => (
              <article key={step} className="lk-card">
                <div className="lk-icon"><Icon size={22} strokeWidth={1.6} /></div>
                <p className="lk-kicker mt-8">0{i + 1} · {step}</p>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="lk-light lk-section lk-section-tight" aria-labelledby="platform-title">
        <div className="lk-shell">
          <div className="lk-heading-center">
            <p className="lk-kicker">The platform</p>
            <h2 id="platform-title" className="lk-h2">Everything a security team needs to let agents act safely.</h2>
          </div>
          <div className="lk-docket" role="tablist" aria-label="Platform capabilities">
            {capabilities.map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={capId === c.id} onClick={() => setCapId(c.id)} className={`lk-pill ${capId === c.id ? "lk-pill-active" : ""}`}>{c.label}</button>
            ))}
          </div>
          <div className="lk-feature" role="tabpanel">
            <div>
              <div className="lk-icon"><CapIcon size={22} strokeWidth={1.6} /></div>
              <h3>{cap.title}</h3>
              <p>{cap.text}</p>
              <Button asChild variant="outline" className="lk-btn-outline mt-8 rounded-full"><Link to={cap.to}>{cap.cta} <ArrowRight size={16} /></Link></Button>
            </div>
            <ul className="lk-points">
              {cap.points.map((p, i) => <li key={p}><span>0{i + 1}</span>{p}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <section className="lk-section" aria-labelledby="dev-title">
        <div className="lk-shell lk-dev">
          <div>
            <p className="lk-kicker">For engineers</p>
            <h2 id="dev-title" className="lk-h2">One API call<br />before every tool runs.</h2>
            <p className="lk-lead text-left">Send the action your agent intends to run. Execute it only when the answer is allow. Works with OpenAI, Anthropic, LangChain, MCP and your own code.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild className="lk-btn-primary rounded-full"><Link to="/docs">Read the docs <ArrowRight size={16} /></Link></Button>
              <Button asChild variant="outline" className="lk-btn-ghost rounded-full"><Link to="/auth" search={{ redirect: "/admin", mode: "up" }}>Get an API key</Link></Button>
            </div>
          </div>
          <div className="lk-code-card">
            <div className="lk-console-bar"><span className="lk-lights" aria-hidden="true"><i /><i /><i /></span><span>agent.ts</span><span /></div>
            <pre><code>{snippet}</code></pre>
          </div>
        </div>
      </section>

      <section className="lk-light lk-section" aria-labelledby="company-title">
        <div className="lk-shell">
          <div className="lk-heading-center">
            <p className="lk-kicker">Montclair LMK Holdings, LLC</p>
            <h2 id="company-title" className="lk-h2">Built and owned by Montclair LMK Holdings.</h2>
            <p className="lk-sub">Luspa Crest is the autonomous-systems company of Montclair LMK Holdings, LLC — a holding company building frontier industrial technology.</p>
          </div>
          <div className="lk-portfolio">
            {portfolio.map(([name, text], i) => (
              <div key={name} className={i === 0 ? "lk-portfolio-active" : ""}><p className="lk-kicker">0{i + 1}</p><h3>{name}</h3><p>{text}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="lk-cta" aria-labelledby="cta-title">
        <div className="lk-shell text-center">
          <h2 id="cta-title" className="lk-h2">Put a control layer in front of your agents.</h2>
          <p className="lk-lead">See a risky action blocked and a receipt verified in under a minute. No sign-up needed.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="lk-btn-primary rounded-full"><Link to="/demo">Try Live Demo <ArrowRight size={16} /></Link></Button>
            <Button size="lg" variant="outline" className="lk-btn-ghost rounded-full" onClick={() => setDemoOpen(true)}>Book a Demo</Button>
          </div>
        </div>
      </section>

      <footer className="lk-footer">
        <div className="lk-shell">
          <div className="lk-footer-main">
            <div>
              <img src="/brand/montclair-lmk-logo.png" alt="Montclair LMK Holdings, LLC — DBA Luspa Crest" width={1035} height={252} loading="lazy" className="h-12 w-auto object-contain" />
              <p className="mt-3 text-xs text-muted-foreground">Office of the Managing Principal · <ContactEmail className="hover:text-primary">office@montclairlmk.com</ContactEmail></p>
            </div>
            <nav aria-label="Company" className="lk-footer-links">
              <Link to="/demo">Live Demo</Link>
              <Link to="/docs">API Docs</Link>
              <Link to="/verify">Verify</Link>
              <Link to="/security">Security</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms</Link>
              <ContactEmail>Contact</ContactEmail>
            </nav>
          </div>
          <p className="lk-legal">© 2026 Montclair LMK Holdings, LLC. All rights reserved. Luspa Crest is a Montclair LMK Holdings, LLC product.</p>
        </div>
      </footer>
      <DemoModal open={demoOpen} onOpenChange={setDemoOpen} />
    </main>
  );
}
