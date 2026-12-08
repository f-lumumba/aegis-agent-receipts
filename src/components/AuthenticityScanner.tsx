import { useRef, useState } from "react";
import { FileSearch, ScanLine, ShieldCheck, Upload } from "lucide-react";
import { Panel, Pill } from "@/components/kit";
import { PasteButton } from "@/components/PasteButton";
import { Button } from "@/components/ui/button";
import { analyzeArtifact, analyzeText, MAX_BYTES, type AuthenticityResult, type Verdict } from "@/lib/authenticity";
import { tryParseReceipt, type Receipt } from "@/lib/receipt-core";
import { SAMPLES } from "@/lib/authenticity-samples";
import { useServerFn } from "@tanstack/react-start";
import { runDemo } from "@/lib/demo.functions";

const VERDICT_STYLE: Record<Verdict, string> = {
  genuine: "border-accent/40 text-accent",
  review: "border-warning/40 text-warning",
  forged: "border-destructive/40 text-destructive",
};

const SEVERITY_STYLE = { info: "text-muted-foreground", warn: "text-warning", high: "text-destructive" } as const;

export function VerdictTag({ v }: { v: Verdict }) {
  return <span className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${VERDICT_STYLE[v]}`}>{v === "genuine" ? "likely genuine" : v === "review" ? "needs review" : "likely forged"}</span>;
}

/** Text of a small file, so pasted-style receipt JSON dropped as a file is recognised too. */
const decode = (b: Uint8Array) => (b.length <= 20_000 ? new TextDecoder("utf-8", { fatal: false }).decode(b) : "");

const AGENT_SAMPLES = [
  { id: "agent-sql", label: "Agent SQL delete — fresh signed receipt", task: "DELETE FROM customers" },
  { id: "agent-refund", label: "Agent refund $5,000 — fresh signed receipt", task: "Refund $5,000 to customer cus_demo_1042" },
];

export function AuthenticityScanner({ trustedKey, onSave, onReceipt, agentOnly }: {
  trustedKey?: string;
  /** Homepage mode: only AI agent execution receipts as samples. */
  agentOnly?: boolean;
  onSave?: (r: AuthenticityResult) => Promise<void>;
  onReceipt?: (r: Receipt | null) => void;
}) {
  const [result, setResult] = useState<AuthenticityResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pasted, setPasted] = useState("");
  const [saved, setSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const pasteRef = useRef<HTMLTextAreaElement>(null);

  async function run(work: () => Promise<AuthenticityResult>, source = "") {
    setBusy(true); setError(""); setSaved(false);
    onReceipt?.(source ? tryParseReceipt(source) : null);
    try { setResult(await work()); }
    catch (e) { setResult(null); setError(e instanceof Error ? e.message : "The check failed."); }
    finally { setBusy(false); }
  }

  async function takeFile(file: File) {
    if (file.size > MAX_BYTES) { setError(`Too large: ${(file.size / 1048576).toFixed(1)} MB. The limit is 8 MB.`); return; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    await run(() => analyzeArtifact(bytes, file.name, trustedKey ? { trustedKey } : {}), decode(bytes));
  }

  const demo = useServerFn(runDemo);
  const [agentNote, setAgentNote] = useState("");

  async function loadAgentSample(task: string) {
    setBusy(true); setError("");
    try {
      const r = await demo({ data: { customTask: task } });
      if (!r.ok) { setError(`Demo limit reached. Try again in ${r.retryAfter}s.`); setBusy(false); return; }
      const body = JSON.stringify(r.receipt, null, 2);
      setAgentNote(`Signed just now by the live engine (decision: ${r.decision}). Simulated action — nothing was executed.`);
      await run(() => analyzeText(body, "agent-receipt.json", trustedKey ? { trustedKey } : {}), body);
    } catch (e) { setError(e instanceof Error ? e.message : "The check failed."); setBusy(false); }
  }

  function loadSample(id: string) {
    setAgentNote("");
    const s = SAMPLES.find((x) => x.id === id);
    if (!s) return;
    if (s.file) {
      const bytes = s.file.bytes();
      void run(() => analyzeArtifact(bytes, s.file!.name, trustedKey ? { trustedKey } : {}), decode(bytes));
      return;
    }
    const body = s.text?.body() ?? "";
    void run(() => analyzeText(body, s.text?.name ?? id, trustedKey ? { trustedKey } : {}), body);
  }

  return (
    <div className="grid items-start gap-4 md:grid-cols-[1fr_1.3fr]">
      <div className="min-w-0 space-y-4">
        <Panel title="Drop an artifact" right={<span className="font-mono text-[10px] text-accent">{busy ? "● reading" : result ? "● done" : "● ready"}</span>}>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) void takeFile(f); }}
            onClick={() => inputRef.current?.click()}
            className="grid cursor-pointer place-items-center gap-2 border border-dashed border-border bg-background px-4 py-8 text-center transition-colors hover:border-primary"
          >
            <Upload className="h-5 w-5 text-primary" />
            <p className="font-mono text-xs">Drop a PDF, image, .eml or receipt file — or click to browse</p>
            <p className="font-mono text-[10px] text-muted-foreground">up to 8 MB · analysed in this browser, never uploaded</p>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void takeFile(f); e.target.value = ""; }}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="artifact-paste" className="font-mono text-xs text-muted-foreground">Paste a receipt, email, text or screenshot</label>
            <PasteButton onBlocked={() => pasteRef.current?.focus()} onFile={(file) => void takeFile(file)} onText={(t) => { setPasted(t); void run(() => analyzeText(t, "pasted-input", trustedKey ? { trustedKey } : {}), t); }} />
          </div>
          <textarea
            id="artifact-paste"
            ref={pasteRef}
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            onPaste={(event) => {
              const file = event.clipboardData.files[0];
              if (!file) return;
              event.preventDefault();
              void takeFile(file);
            }}
            rows={6}
            autoFocus={false}
            spellCheck={false}
            placeholder="A receipt JSON body, or an email: Received: from … / From: …"
            className="relative z-10 mt-1 min-h-32 w-full cursor-text rounded border border-input bg-background p-3 font-mono text-sm outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/40"
          />
          <Button
            disabled={busy || !pasted.trim()}
            onClick={() => void run(() => analyzeText(pasted, "pasted-input", trustedKey ? { trustedKey } : {}), pasted)}
            className="mt-2 w-full rounded-full font-mono text-sm font-bold"
          >
            Check pasted text
          </Button>
        </Panel>

        <Panel title="Built-in samples" right={<span className="font-mono text-[10px] text-muted-foreground">synthetic fixtures</span>}>
          <div className="flex flex-wrap gap-2">
            {agentOnly && AGENT_SAMPLES.map((s) => <Pill key={s.id} onClick={() => void loadAgentSample(s.task)}>{s.label}</Pill>)}
            {SAMPLES.filter((s) => !agentOnly || s.kind === "Receipt").map((s) => <Pill key={s.id} onClick={() => loadSample(s.id)}>{agentOnly && s.id === "receipt-tampered" ? "Tampered agent receipt — broken seal" : s.label}</Pill>)}
          </div>
          {result && <p className="mt-3 font-mono text-[10px] text-muted-foreground">{agentNote || (SAMPLES.find((s) => s.label === result.name || s.text?.name === result.name)?.note ?? "Your own file — nothing here is a fixture.")}</p>}
        </Panel>
      </div>

      <div className="min-w-0">
        <Panel title="Verdict console" className="min-w-0" right={<span className="font-mono text-[10px] text-accent">{busy ? "● scanning" : result ? "● complete" : "● awaiting"}</span>}>
          <div className="min-h-80 min-w-0 space-y-4" aria-live="polite" aria-busy={busy}>
            {error && <p role="alert" className="break-words border border-destructive/40 p-3 font-mono text-xs text-destructive">{error}</p>}
            {busy && <p className="font-mono text-xs text-primary">$ reading bytes<span className="caret">_</span></p>}
            {!busy && !result && !error && <p className="font-mono text-xs text-muted-foreground">$ awaiting artifact<span className="caret">_</span></p>}
            {!busy && result && <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                <div className="min-w-0">
                  <p className="break-all font-mono text-xs text-primary">{result.name}</p>
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground">{result.kind} · {result.size.toLocaleString("en-US")} bytes</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-3xl font-bold">{result.score}<span className="text-sm text-muted-foreground"> / 100</span></span>
                  <VerdictTag v={result.verdict} />
                </div>
              </div>

              <div>
                <p className="mb-2 font-mono text-xs text-primary">Evidence</p>
                {result.findings.length === 0
                  ? <p className="font-mono text-xs text-accent">Nothing in the file contradicts itself.</p>
                  : <ul className="space-y-3">
                    {result.findings.map((f) => (
                      <li key={f.id} className="border-l-2 border-border pl-3">
                        <p className={`font-mono text-xs ${SEVERITY_STYLE[f.severity]}`}>{f.severity === "high" ? "▲" : f.severity === "warn" ? "△" : "○"} {f.label}{f.weight > 0 && <span className="text-muted-foreground"> +{f.weight}</span>}</p>
                        <p className="mt-1 text-sm [overflow-wrap:anywhere]">{f.detail}</p>
                        {f.evidence && <p className="mt-1 [overflow-wrap:anywhere] font-mono text-[10px] text-muted-foreground">{f.evidence}</p>}
                      </li>
                    ))}
                  </ul>}
              </div>

              <div className="border-t border-border pt-3">
                <p className="mb-2 font-mono text-xs text-primary">What the file says about itself</p>
                <dl className="grid gap-x-4 gap-y-1 font-mono text-[11px] sm:grid-cols-2">
                  {result.facts.map((f) => (
                    <div key={f.label} className="flex min-w-0 justify-between gap-2">
                      <dt className="shrink-0 text-muted-foreground">{f.label}</dt>
                      <dd className="min-w-0 break-words text-right">{f.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              {result.text.trim() && (
                <details className="min-w-0 border-t border-border pt-3">
                  <summary className="cursor-pointer font-mono text-xs text-primary">Extracted text</summary>
                  <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded border border-border bg-background p-3 font-mono text-[11px]">{result.text}</pre>
                </details>
              )}

              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <p className="mr-auto flex items-center gap-2 font-mono text-[10px] text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5 text-accent" />Analysed locally — the file never left this browser</p>
                {onSave && (
                  <button
                    onClick={() => void onSave(result).then(() => setSaved(true)).catch((e) => setError(e instanceof Error ? e.message : "Could not save"))}
                    className="rounded-full border border-border px-3 py-1.5 font-mono text-xs hover:border-primary"
                  >
                    {saved ? "Saved to history" : "Save to org history"}
                  </button>
                )}
              </div>
            </>}
          </div>
        </Panel>
      </div>
    </div>
  );
}

export const ScannerIcon = FileSearch;
export const ScannerGlyph = ScanLine;
