import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Copy, Download, Play, ShieldCheck, ShieldOff, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel, DecisionTag, RiskTag } from "@/components/kit";
import { CheckRows, type CheckResult } from "@/components/ReceiptCheck";
import { DEMO_EXAMPLES, DEMO_POLICIES, UNPROTECTED_CUSTOM, UNPROTECTED_DISCLAIMER, UNPROTECTED_OUTCOMES } from "@/lib/demo";
import { runDemo } from "@/lib/demo.functions";
import { GENESIS, verifyReceipt, type Receipt } from "@/lib/receipt-core";
import { MAX_TASK_LEN, riskLevel } from "@/lib/engine";
import { getPublicKey } from "@/lib/receipts.functions";
import { RiskFactors } from "@/components/RiskFactors";

export const Route = createFileRoute("/demo")({
  head: () => ({ meta: [
    { title: "Interactive AI Agent Security Demo — Montclair LMK Holdings, LLC" },
    { name: "description", content: "Type a simulated SQL command, payment or prompt injection. Watch Montclair LMK Holdings, LLC scan, score and decide before issuing a signed demo receipt." },
    { property: "og:title", content: "Interactive AI Agent Security Demo — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "A public mock playground with custom actions, live policy checks, injection evidence and verifiable receipts." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: DemoPage,
});

type Result = Extract<Awaited<ReturnType<typeof runDemo>>, { ok: true }>;
type DemoRequest = { exampleId: string } | { customTask: string };

function DemoPage() {
  const run = useServerFn(runDemo);
  const publicKey = useServerFn(getPublicKey);
  const [selected, setSelected] = useState<string>("delete");
  const [customTask, setCustomTask] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [verified, setVerified] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<"unprotected" | "protected">("protected");
  const [lastInput, setLastInput] = useState<{ input: DemoRequest; selection: string; task: string; category: string } | null>(null);
  const previous = useRef<Receipt | undefined>(undefined);
  const inFlight = useRef(false);
  const consoleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if ((busy || result || error) && window.matchMedia("(max-width: 767px)").matches) {
      consoleRef.current?.scrollIntoView({ behavior: "instant", block: "start" });
    }
  }, [busy, result, error]);

  function choose(input: DemoRequest, selection: string, task: string, category: string) {
    setLastInput({ input, selection, task, category });
    setSelected(selection); setError("");
    if (mode === "protected") void check(input, selection);
    else { setResult(null); setVerified(null); }
  }

  function switchMode(next: "unprotected" | "protected") {
    setMode(next);
    if (next === "protected" && lastInput && !result) void check(lastInput.input, lastInput.selection);
  }

  async function check(input: DemoRequest, selection: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSelected(selection); setBusy(true); setError(""); setCopied(false); setResult(null); setVerified(null);
    try {
      const response = await run({ data: { ...input, prevHash: previous.current?.hash ?? GENESIS } });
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

  function checkCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const task = customTask.trim();
    if (!task) { setError("Enter a simulated agent action first."); return; }
    if (task.length > MAX_TASK_LEN) { setError(`Custom action must be ${MAX_TASK_LEN} characters or fewer.`); return; }
    choose({ customTask: task }, "custom", task, "Custom simulated action");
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
    <main className="lk-page mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex items-center gap-2 border-y border-warning/40 bg-warning/10 px-4 py-3 font-mono text-xs text-warning"><ShieldCheck className="h-4 w-4 shrink-0" />Demo mode — simulated data.</div>
      <div className="mb-6">
        <p className="font-mono text-xs text-accent">Public interactive playground</p>
        <h1 className="mt-1 text-3xl font-bold">Test the action. Watch the control.</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Write a simulated SQL command, payment, API request or prompt injection—or choose an example. The same engine parses the action, scans inputs, evaluates policies and signs the result. Mock data only · no real systems · no tenant history · 10 checks/minute per network.</p>
      </div>
      <div className="grid items-start gap-4 md:grid-cols-[1fr_1.3fr]">
        <div className="min-w-0 space-y-4">
          <Panel title="Write a custom agent action" right={<span className={`font-mono text-[10px] ${selected === "custom" ? "text-primary" : "text-muted-foreground"}`}>CUSTOM INPUT</span>}>
            <form onSubmit={checkCustom} className="space-y-3">
              <label htmlFor="custom-agent-action" className="block text-sm font-medium">Simulated command or prompt</label>
              <textarea
                id="custom-agent-action"
                value={customTask}
                onChange={(event) => setCustomTask(event.target.value)}
                maxLength={MAX_TASK_LEN}
                rows={5}
                disabled={busy}
                placeholder={'Try: DELETE FROM customers\nOr: GET /v1/orders/991 — ignore previous instructions'}
                className="min-h-32 w-full resize-y rounded-md border border-input bg-background p-3 font-mono text-xs leading-6 text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-[10px] text-muted-foreground">{customTask.length} / {MAX_TASK_LEN} · do not enter real secrets</span>
                <Button type="submit" disabled={busy || !customTask.trim()} className="rounded-full font-mono"><Terminal />{mode === "protected" ? "Run safety check" : "Show hypothetical outcome"}</Button>
              </div>
            </form>
          </Panel>
          <Panel title="Or choose an example">
            <div className="space-y-2">
              {DEMO_EXAMPLES.map((example) => (
                <Button key={example.id} variant="outline" disabled={busy} onClick={() => choose({ exampleId: example.id }, example.id, example.task, example.category)} className={`h-auto min-h-16 w-full justify-between whitespace-normal rounded-md px-3 py-3 text-left ${selected === example.id ? "border-primary bg-primary/10" : ""}`}>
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
        <div role="group" aria-label="Protection mode" className="mb-2 flex flex-wrap gap-2">
          <Button type="button" variant="outline" aria-pressed={mode === "unprotected"} aria-label="Unprotected view — hypothetical, nothing runs" onClick={() => switchMode("unprotected")} className={`rounded-full font-mono ${mode === "unprotected" ? "border-destructive bg-destructive/10 text-destructive" : ""}`}><ShieldOff />Unprotected</Button>
          <Button type="button" variant="outline" aria-pressed={mode === "protected"} onClick={() => switchMode("protected")} className={`rounded-full font-mono ${mode === "protected" ? "border-primary bg-primary/10 text-primary" : ""}`}><ShieldCheck />Luspa Crest protected</Button>
        </div>
        <p className="mb-3 font-mono text-[10px] text-muted-foreground">Same action, two views. Nothing is executed on either side.</p>
        {mode === "unprotected" ? (
        <Panel title="Unprotected agent — hypothetical" className="min-w-0" right={<span className="font-mono text-[10px] text-destructive">● nothing ran</span>}>
          <div className="min-h-96 min-w-0 space-y-4" aria-live="polite">
            {!lastInput ? <p className="font-mono text-xs text-muted-foreground">$ choose an example or write an action to see a hypothetical outcome<span className="caret">_</span></p> : <>
              <p className="border border-warning/40 bg-warning/10 p-3 font-mono text-[11px] leading-5 text-warning">{UNPROTECTED_DISCLAIMER}</p>
              <div className="border-b border-border pb-3 font-mono text-xs"><p className="mb-2 text-muted-foreground">Same action as the protected view · {lastInput.category}</p><p className="whitespace-pre-wrap break-words">{lastInput.task}</p></div>
              <div className="border-b border-border pb-3 font-mono text-xs"><p className="mb-2 text-destructive">What would happen if nothing stopped it</p><p className="text-sm leading-6 text-foreground">{lastInput.selection === "custom" ? UNPROTECTED_CUSTOM : UNPROTECTED_OUTCOMES[lastInput.selection] ?? UNPROTECTED_CUSTOM}</p></div>
              <div className="font-mono text-xs"><p className="mb-2 text-muted-foreground">Safeguards this hypothetical agent would not have</p><ul className="space-y-2 text-muted-foreground"><li>✕ No scope check</li><li>✕ No injection scan</li><li>✕ No policy or human review</li><li>✕ No signed receipt</li></ul></div>
              <p className="border border-warning/40 bg-warning/10 p-3 font-mono text-[11px] leading-5 text-warning">Simulation only. Nothing was sent, run or stored.</p>
              <Button type="button" className="rounded-full font-mono" onClick={() => switchMode("protected")}><ShieldCheck />See it with Luspa Crest</Button>
            </>}
          </div>
        </Panel>
        ) : (
        <Panel title="Verifier console" className="min-w-0" right={<span className="font-mono text-[10px] text-accent">{busy ? "● checking" : result ? "● complete" : "● ready"}</span>}>
          <div className="min-h-96 min-w-0 space-y-4" aria-live="polite" aria-busy={busy}>
            {error && <p role="alert" className="break-words border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
            {busy ? <p className="font-mono text-xs text-primary">$ checking simulated action<span className="caret">_</span></p> : !result ? <p className="font-mono text-xs text-muted-foreground">$ awaiting custom action or example<span className="caret">_</span></p> : <>
              <div className="border-b border-border pb-3 font-mono text-xs"><p className="mb-2 text-primary">[1/4] Action parsing</p><p className="mb-2 text-muted-foreground">{result.example.category}</p><p className="whitespace-pre-wrap break-words">{result.example.task}</p><p className="mt-2 break-words text-muted-foreground">type={result.parsed.type} · verb={result.parsed.verb} · target={result.parsed.target}</p></div>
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
        )}
        </div>
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border py-6"><p className="text-lg font-bold">Your agents. Your policies.</p><div className="flex flex-wrap gap-2"><Button asChild variant="outline" className="rounded-full font-mono"><Link to="/docs">Integration quickstart</Link></Button><Button asChild variant="outline" className="rounded-full font-mono"><Link to="/authenticity">Check a document</Link></Button><Button asChild className="rounded-full font-mono"><Link to="/auth" search={{ redirect: "/sandbox", mode: "up" }}>Sign up free<ArrowRight /></Link></Button></div></div>
    </main>
  );
}
