import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Panel } from "@/components/kit";
import { DemoModal } from "@/components/DemoModal";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Luspa Crest — Stop risky AI agent actions before they execute" },
      { name: "description", content: "Intercept, score and sign every autonomous agent action. Policy verification and cryptographic execution receipts." },
      { property: "og:title", content: "Luspa Crest" },
      { property: "og:description", content: "Pre-execution security and verifiable receipts for production AI agents." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const tiers = [
  { name: "Developer", price: "$0", per: "/mo", feats: ["10k checks / month", "Policy editor", "Signed receipts", "Community support"], cta: "Start free", to: "/auth" as const },
  { name: "Team", price: "$299", per: "/mo", feats: ["1M checks / month", "Human approval queue", "Per-agent API keys", "Audit log + RBAC"], cta: "Start free", to: "/auth" as const, hot: true },
  { name: "Enterprise", price: "Custom", per: "", feats: ["Self-hosted deployment", "SSO / SAML", "99.99% SLA", "Dedicated security engineer"], cta: "Book a demo", to: null },
];

function Landing() {
  const [demo, setDemo] = useState(false);
  return (
    <main className="mx-auto max-w-7xl px-4 pb-24">
      <DemoModal open={demo} onOpenChange={setDemo} />
      <section className="grid items-center gap-10 py-20 lg:grid-cols-2">
        <div className="animate-stream">
          <p className="font-mono text-xs text-accent">// PRE-EXECUTION AGENT FIREWALL</p>
          <h1 className="mt-3 text-5xl font-bold leading-[1.05] tracking-tight md:text-6xl">
            Stop risky agent actions <span className="text-primary">before</span> they execute.
          </h1>
          <p className="mt-5 max-w-lg text-lg text-muted-foreground">
            Luspa Crest intercepts every API call, query and file operation your autonomous agents attempt — scores it, checks it against policy, and issues a signed, tamper-evident receipt.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild className="h-auto rounded-full px-5 py-2.5 font-mono"><Link to="/demo">Try Live Demo →</Link></Button>
            <Link to="/auth" search={{ redirect: "/sandbox" }} className="rounded-full bg-primary px-5 py-2.5 font-mono text-sm font-bold text-primary-foreground glow">Start free →</Link>
            <button onClick={() => setDemo(true)} className="rounded-full border border-border px-5 py-2.5 font-mono text-sm">Book a demo</button>
            <Link to="/authenticity" className="rounded-full border border-border px-5 py-2.5 font-mono text-sm">Check a document →</Link>
          </div>
        </div>
        <Panel title="agent.ts" right={<span className="font-mono text-[10px] text-accent">● 3 lines</span>}>
          <pre className="overflow-x-auto font-mono text-sm leading-7">
<span className="text-muted-foreground">{"// wrap any agent tool runtime"}</span>{"\n"}
<span className="text-primary">import</span> {"{ luspaCrest }"} <span className="text-primary">from</span> <span className="text-accent">"@luspacrest/sdk"</span>;{"\n"}
<span className="text-primary">const</span> guard = luspaCrest({"{"} agentId: <span className="text-accent">"agt_billing_07"</span>, key: process.env.LUSPA_CREST_KEY {"}"});{"\n"}
<span className="text-primary">const</span> tools = guard.wrap(agent.tools); <span className="text-muted-foreground">{"// every call: checked, scored, receipted"}</span>
          </pre>
        </Panel>
      </section>

      <section className="py-10">
        <p className="font-mono text-xs text-accent">// HOW IT WORKS</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {[
            ["01", "Connect via SDK", "Wrap your agent's tools in three lines, or call POST /api/v1/check with a per-agent key."],
            ["02", "Define policies", "Write rules in plain language or JSON — destructive SQL, money movement, PII exposure."],
            ["03", "Checked, scored, receipted", "Risk scored 0–100, verified against policy, allowed, blocked or escalated — then Ed25519-signed."],
          ].map(([n, t, d]) => (
            <Panel key={n}>
              <p className="font-mono text-3xl text-primary">{n}</p>
              <h3 className="mt-2 text-lg font-bold">{t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </Panel>
          ))}
        </div>
      </section>

      <section className="py-10">
        <p className="font-mono text-xs text-accent">// PRICING</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {tiers.map((t) => (
            <div key={t.name} className={`flex flex-col rounded-lg border bg-card p-6 ${t.hot ? "border-primary glow" : "border-border"}`}>
              <h3 className="font-mono text-sm uppercase tracking-widest text-muted-foreground">{t.name}</h3>
              <p className="mt-3 text-4xl font-bold">{t.price}<span className="text-base text-muted-foreground">{t.per}</span></p>
              <ul className="mt-5 flex-1 space-y-2 font-mono text-sm">
                {t.feats.map((f) => <li key={f}><span className="text-accent">✓</span> {f}</li>)}
              </ul>
              {t.to ? <Link to={t.to} className={`mt-6 rounded-full px-4 py-2 text-center font-mono text-sm font-bold ${t.hot ? "bg-primary text-primary-foreground" : "border border-border"}`}>{t.cta}</Link>
                : <button onClick={() => setDemo(true)} className="mt-6 rounded-full border border-border px-4 py-2 text-center font-mono text-sm font-bold">{t.cta}</button>}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
