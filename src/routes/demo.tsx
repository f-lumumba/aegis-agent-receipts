import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Copy, Download, Play, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel, DecisionTag, RiskTag } from "@/components/kit";
import { CheckRows, type CheckResult } from "@/components/ReceiptCheck";
import { DEMO_EXAMPLES, DEMO_POLICIES } from "@/lib/demo";
import { runDemo } from "@/lib/demo.functions";
import { GENESIS, verifyReceipt, type Receipt } from "@/lib/receipt-core";
import { riskLevel } from "@/lib/engine";
import { getPublicKey } from "@/lib/receipts.functions";
import { RiskFactors } from "@/components/RiskFactors";

export const Route = createFileRoute("/demo")({
  head: () => ({ meta: [
    { title: "Live Demo — AegisCore Engine" },
    { name: "description", content: "Try simulated agent actions without signing up. Inspect AegisCore policy checks, risk scores, decisions and signed demo receipts." },
    { property: "og:title", content: "Live Demo — AegisCore Engine" },
    { property: "og:description", content: "A public mock agent sandbox with live safety checks and verifiable signed receipts." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: DemoPage,
});

type Result = Extract<Awaited<ReturnType<typeof runDemo>>, { ok: true }>;

function DemoPage() {
  const run = useServerFn(runDemo);
  const publicKey = useServerFn(getPublicKey);
  const [selected, setSelected] = useState<string>("delete");
  const [result, setResult] = useState<Result | null>(null);
  const [verified, setVerified] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const previous = useRef<Receipt | undefined>(undefined);
  const inFlight = useRef(false);
  const consoleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if ((busy || result || error) && window.matchMedia("(max-width: 767px)").matches) {
      consoleRef.current?.scrollIntoView({ behavior: "instant", block: "start" });
    }
  }, [busy, result, error]);

  async function check(exampleId: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSelected(exampleId); setBusy(true); setError(""); setCopied(false);
    try {
      const response = await run({ data: { exampleId, prevHash: previous.current?.hash ?? GENESIS } });
      if (!response.ok) {
        setError(`Demo limit reached: 10 checks per minute per network. Try again in ${response.retryAfter} seconds.`);
        return;
      }
      const verification = await verifyReceipt(response.receipt, previous.current);
      const key = await publicKey();
      setResult(response);
      setVerified({ ...verification, genesis: response.receipt.body.prevHash === GENESIS, trustedKey: response.receipt.publicKey === key.publicKey });
      previous.current = response.receipt;
    } catch (e) {
      setError(e instanceof Error ? e.message : "The demo check failed. Please try again.");
    } finally { setBusy(false); inFlight.current = false; }
  }

  async function copyReceipt() {
    if (!result) return;
    try { await navigator.clipboard.writeText(JSON.stringify(result.receipt, null, 2)); setCopied(true); }
    catch { setError("Could not copy the receipt. You can download it instead."); }
  }

  function downloadReceipt() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(result.receipt, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = `${result.receipt.body.receiptId}.json`; a.click(); URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex items-center gap-2 border-y border-warning/40 bg-warning/10 px-4 py-3 font-mono text-xs text-warning"><ShieldCheck className="h-4 w-4 shrink-0" />Demo mode — simulated data.</div>
      <div className="mb-6">
        <p className="font-mono text-xs text-accent">// PUBLIC SANDBOX</p>
        <h1 className="mt-1 text-3xl font-bold">AegisCore Live Demo</h1>
        <p className="mt-2 text-sm text-muted-foreground">Mock API + mock database only · no real systems · evaluation only · 10 checks/minute per network</p>
      </div>
      <div className="grid items-start gap-4 md:grid-cols-[1fr_1.3fr]">
        <div className="min-w-0 space-y-4">
          <Panel title="Example agent actions">
            <div className="space-y-2">
              {DEMO_EXAMPLES.map((example) => (
                <Button key={example.id} variant="outline" disabled={busy} onClick={() => void check(example.id)} className={`h-auto min-h-16 w-full justify-between whitespace-normal rounded-md px-3 py-3 text-left ${selected === example.id ? "border-primary bg-primary/10" : ""}`}>
                  <span className="min-w-0"><span className="block font-mono text-[10px] text-muted-foreground">{example.category}</span><span className="mt-1 block break-words font-mono text-xs">{example.label}</span></span>
                  <Play className="ml-2 shrink-0 text-primary" />
                </Button>
              ))}
            </div>
          </Panel>
          <Panel title="Active demo policies">
            <ul className="space-y-3 font-mono text-xs">{DEMO_POLICIES.map((policy) => <li key={policy.id} className="flex items-start gap-2"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" /><span>{policy.name}</span></li>)}</ul>
          </Panel>
        </div>
        <div ref={consoleRef} className="min-w-0 scroll-mt-40 md:scroll-mt-20">
        <Panel title="Verifier console" className="min-w-0" right={<span className="font-mono text-[10px] text-accent">{busy ? "● checking" : result ? "● complete" : "● ready"}</span>}>
          <div className="min-h-96 min-w-0 space-y-4" aria-live="polite" aria-busy={busy}>
            {error && <p role="alert" className="break-words border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
            {busy ? <p className="font-mono text-xs text-primary">$ checking simulated action<span className="caret">_</span></p> : !result ? <p className="font-mono text-xs text-muted-foreground">$ awaiting example action<span className="caret">_</span></p> : <>
              <div className="border-b border-border pb-3 font-mono text-xs"><p className="mb-2 text-primary">[1/4] Action parsing</p><p className="break-all">{result.example.task}</p><p className="mt-2 text-muted-foreground">type={result.parsed.type} · verb={result.parsed.verb} · target={result.parsed.target}</p></div>
              <div className="border-b border-border pb-3"><p className="mb-2 font-mono text-xs text-primary">[2/4] Input scan + risk scoring</p><div className="flex items-center justify-between gap-3"><span className="text-3xl font-bold">{result.score}<span className="text-sm text-muted-foreground"> / 100</span></span><RiskTag level={riskLevel(result.score)} score={result.score} /></div><RiskFactors reasons={result.reasons} input={result.example.task} injection={result.injection} /></div>
              <div className="border-b border-border pb-3 font-mono text-xs"><p className="mb-2 text-primary">[3/4] Policy verification</p><ul className="space-y-2">{result.checks.map((c) => <li key={c.policyId}><span className={c.outcome === "pass" ? "text-accent" : c.effect === "approval" ? "text-warning" : "text-destructive"}>{c.outcome === "pass" ? "PASS" : "MATCH"}</span> {c.name}<p className="mt-1 break-words text-muted-foreground">{c.detail}</p></li>)}</ul></div>
              <div className="font-mono text-xs"><p className="mb-2 text-primary">[4/4] Decision + signed receipt</p><DecisionTag d={result.decision} /><p className="mt-3 text-muted-foreground">{result.result}</p></div>
              <p className="font-mono text-[10px] text-muted-foreground">{result.remaining} checks remaining in this minute</p>
              {verified && <CheckRows res={verified} />}
              <details className="min-w-0 border-t border-border pt-3"><summary className="cursor-pointer font-mono text-xs text-primary">Signed receipt JSON</summary><pre className="mt-3 max-h-72 overflow-auto rounded border border-border bg-background p-3 font-mono text-[11px] text-accent">{JSON.stringify(result.receipt, null, 2)}</pre></details>
              <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" className="rounded-full font-mono" onClick={() => void copyReceipt()}><Copy />{copied ? "Copied" : "Copy receipt"}</Button><Button variant="outline" size="sm" className="rounded-full font-mono" onClick={downloadReceipt}><Download />Download</Button><Button asChild variant="ghost" size="sm" className="rounded-full font-mono"><Link to="/verify">Verify independently<ArrowRight /></Link></Button></div>
            </>}
          </div>
        </Panel>
        </div>
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border py-6"><p className="text-lg font-bold">Your agents. Your policies.</p><div className="flex flex-wrap gap-2"><Button asChild variant="outline" className="rounded-full font-mono"><Link to="/authenticity">Check a document</Link></Button><Button asChild className="rounded-full font-mono"><Link to="/auth" search={{ redirect: "/sandbox", mode: "up" }}>Sign up free<ArrowRight /></Link></Button></div></div>
    </main>
  );
}