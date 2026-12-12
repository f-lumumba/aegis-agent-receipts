import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Check, Copy, KeyRound, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel, Pill, PageHead } from "@/components/kit";
import { FrameworkExamples, LiveTest, ReceiptSpec } from "@/components/DocsExtras";
import { API_RATE_PER_MIN, API_MAX_BODY_BYTES, MAX_TASK_LEN } from "@/lib/engine";

export const Route = createFileRoute("/docs")({
  head: () => ({ meta: [
    { title: "Agent Check API Quickstart — Montclair LMK Holdings, LLC" },
    { name: "description", content: "Integrate Montclair LMK Holdings, LLC with five lines of Python or Node.js. Check agent actions before execution and return a signed receipt." },
    { property: "og:title", content: "Agent Check API Quickstart — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "Five-line Python and Node.js integration for pre-execution AI agent policy checks." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Docs,
});

const ENDPOINT = "https://montclairlmk.com/api/v1/check";
const snippets = {
  js: `const r = await fetch("${ENDPOINT}", { method: "POST", headers: { Authorization: \`Bearer \${process.env.LUSPA_CREST_KEY}\`, "Content-Type": "application/json" }, body: JSON.stringify({ action: "DELETE FROM customers" }) });\nif (!r.ok) throw new Error(\`Check failed: HTTP \${r.status}\`);\nconst result = await r.json();\nif (result.decision !== "allow") throw new Error(\`Action \${result.decision}: \${result.reasons.join(", ")}\`);\nconsole.log(result.riskScore, result.receipt.signature);`,
  py: `import os, requests\nr = requests.post("${ENDPOINT}", headers={"Authorization": f"Bearer {os.environ['LUSPA_CREST_KEY']}"}, json={"action": "DELETE FROM customers"}, timeout=10)\nr.raise_for_status()\nresult = r.json()\nprint(result["decision"], result["riskScore"], result["receipt"]["signature"])`,
};
const sample = `{\n  "id": "9b1c…",\n  "agentId": "agt_billing_07",\n  "action": { "type": "sql", "verb": "DELETE", "target": "customers" },\n  "riskScore": 70,\n  "riskLevel": "high",\n  "decision": "block",\n  "status": "done",\n  "reasons": ["Destructive operation (+40)", "Unbounded data scope: no WHERE clause (+25)"],\n  "executed": false,\n  "receipt": { "hash": "…", "signature": "…", "alg": "Ed25519+SHA-256" }\n}`;

function Docs() {
  const [tab, setTab] = useState<"js" | "py">("js");
  const [copied, setCopied] = useState(false);

  async function copySnippet() {
    try {
      await navigator.clipboard.writeText(snippets[tab]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className="lk-page mx-auto max-w-6xl px-4 py-10">
      <PageHead k="DEVELOPER QUICKSTART" title="Five lines to your first check." sub="Send the intended action. Enforce the decision. Keep the signed evidence. Montclair LMK Holdings, LLC evaluates only—it never executes your agent's action." />

      <section aria-labelledby="quickstart-title" className="mt-8 grid min-w-0 gap-4 lg:grid-cols-[0.72fr_1.28fr]">
        <Panel title="Before you run it" className="min-w-0">
          <ol className="space-y-5 text-sm">
            <li className="flex gap-3"><span className="font-mono text-xs text-primary">01</span><div><b className="text-foreground">Create an agent and scope</b><p className="mt-1 leading-6 text-muted-foreground">Admins define its allowed actions, APIs, tables, files and spending limit. New agents start with no permissions.</p></div></li>
            <li className="flex gap-3"><span className="font-mono text-xs text-primary">02</span><div><b className="text-foreground">Issue an agent key</b><p className="mt-1 leading-6 text-muted-foreground">Create it in Admin. Copy it once; Montclair LMK Holdings, LLC stores only its SHA-256 hash.</p></div></li>
            <li className="flex gap-3"><span className="font-mono text-xs text-primary">03</span><div><b className="text-foreground">Set the server environment variable</b><pre className="mt-2 overflow-x-auto rounded border border-border bg-background p-3 font-mono text-xs text-accent">export LUSPA_CREST_KEY=ak_live_…</pre><p className="mt-2 leading-6 text-muted-foreground">Node.js 18+ includes fetch. Python uses <span className="font-mono text-foreground">pip install requests</span>. Never expose the key in browser code.</p></div></li>
          </ol>
          <Button asChild variant="outline" className="mt-6 rounded-full font-mono"><Link to="/auth" search={{ redirect: "/admin", mode: "up" }}>Create your agent key<KeyRound /></Link></Button>
        </Panel>

        <Panel title="02 / Run the quickstart" className="min-w-0" right={<div className="flex gap-1"><Pill active={tab === "js"} onClick={() => { setTab("js"); setCopied(false); }}>Node.js</Pill><Pill active={tab === "py"} onClick={() => { setTab("py"); setCopied(false); }}>Python</Pill></div>}>
          <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
            <p className="font-mono text-[11px] text-muted-foreground">POST {ENDPOINT}</p>
            <Button variant="ghost" size="sm" onClick={() => void copySnippet()} className="shrink-0 rounded-full font-mono" aria-label={`Copy ${tab === "js" ? "Node.js" : "Python"} quickstart`}>
              {copied ? <Check className="text-accent" /> : <Copy />}{copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <pre aria-label={`${tab === "js" ? "Node.js" : "Python"} five-line quickstart`} className="mt-4 max-w-full overflow-x-auto rounded border border-border bg-background p-4 font-mono text-xs leading-7 text-foreground"><code>{snippets[tab]}</code></pre>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">This quickstart stops on any non-allow decision. In production, handle <span className="font-mono text-warning">202 / pending</span> by polling before execution, as described below.</p>
          <LiveTest />
        </Panel>
      </section>

      <section aria-labelledby="bench-title" className="mt-4 rounded border border-border bg-card p-4">
        <h2 id="bench-title" className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Measured benchmark · 1,000 signed checks</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 font-mono sm:grid-cols-4">
          {[["p50", "536 ms"], ["p95", "673 ms"], ["p99", "705 ms"], ["Signed", "1,000 / 1,000"]].map(([k, v]) => (
            <div key={k} className="rounded border border-border bg-background p-3"><dt className="text-[10px] uppercase text-muted-foreground">{k}</dt><dd className="mt-1 text-lg text-foreground">{v}</dd></div>
          ))}
        </dl>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">Full round trip over the public internet to POST /api/v1/check, including key lookup, scope and policy evaluation, and Ed25519 receipt signing. Run as labelled load-test traffic, excluded from live Assurance figures.</p>
      </section>

      <FrameworkExamples />

      <section aria-label="API contract" className="mt-4 grid gap-4 md:grid-cols-2">
        <Panel title="Decision contract">
          <ul className="space-y-3 text-sm leading-6">
            <li><span className="font-mono text-accent">allow</span><p className="text-muted-foreground">Your application may execute through its own systems. Montclair LMK Holdings, LLC never executes for you.</p></li>
            <li><span className="font-mono text-destructive">block</span><p className="text-muted-foreground">Do not execute. Read the reasons, matched policies and signed receipt.</p></li>
            <li><span className="font-mono text-warning">approval / 202 pending</span><p className="text-muted-foreground">Do not execute. Poll the same endpoint with the same key and <span className="font-mono text-foreground">{'{ "requestId": "id-from-response" }'}</span> every five seconds. Expired requests deny by default.</p></li>
          </ul>
        </Panel>
        <Panel title="Request limits & controls">
          <dl className="space-y-3 font-mono text-xs leading-6">
            <div><dt className="text-primary">Authentication</dt><dd className="text-muted-foreground">Authorization: Bearer ak_live_…</dd></div>
            <div><dt className="text-primary">Input</dt><dd className="text-muted-foreground">JSON action string, 1–{MAX_TASK_LEN} characters; body ≤ {API_MAX_BODY_BYTES} bytes</dd></div>
            <div><dt className="text-primary">Rate limit</dt><dd className="text-muted-foreground">{API_RATE_PER_MIN} checks/minute/key; 429 includes Retry-After</dd></div>
            <div><dt className="text-primary">Enforcement order</dt><dd className="text-muted-foreground">Emergency stops → injection scan and agent scopes → active policies → decision → signed receipt</dd></div>
          </dl>
        </Panel>
      </section>

      <Panel title="Example blocked response" className="mt-4"><pre className="overflow-x-auto font-mono text-xs leading-6">{sample}</pre></Panel>

      <ReceiptSpec />

      <section className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
        <div><p className="font-semibold">See the decision before you connect a key.</p><p className="mt-1 text-sm text-muted-foreground">Write a custom simulated action in the public playground or inspect the security architecture.</p></div>
        <div className="flex flex-wrap gap-2"><Button asChild variant="outline" className="rounded-full font-mono"><Link to="/security">Security architecture</Link></Button><Button asChild className="rounded-full font-mono"><Link to="/demo">Open live playground<ArrowRight /></Link></Button></div>
      </section>
      <p className="mt-6 flex items-start gap-2 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />Receipts can be verified independently on the <Link to="/verify" className="text-primary underline">Verify page</Link>. API errors use 400 invalid input, 401 invalid/expired/revoked key, 404 unknown approval, 413 oversized payload and 429 rate limit.</p>
    </main>
  );
}
