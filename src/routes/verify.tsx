import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthenticityScanner } from "@/components/AuthenticityScanner";
import { useState } from "react";
import { Panel, PageHead } from "@/components/kit";
import { CheckRows, type CheckResult } from "@/components/ReceiptCheck";
import { getPublicKey } from "@/lib/receipts.functions";
import { verifyReceipt, GENESIS, type Receipt } from "@/lib/receipt-core";

export const Route = createFileRoute("/verify")({
  validateSearch: (search: Record<string, unknown>): { mode?: "json" } => (search["mode"] === "json" ? { mode: "json" } : {}),
  loader: () => getPublicKey(),
  head: () => ({ meta: [
    { title: "Verify a Receipt — AegisCore Engine" },
    { name: "description", content: "Paste an AegisCore execution receipt to check its SHA-256 hash, Ed25519 signature and chain link." },
    { property: "og:title", content: "Verify a Receipt — AegisCore" },
    { property: "og:description", content: "Independently verify tamper-evident agent receipts." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: VerifyPage,
});

function parse(t: string): Receipt {
  if (t.length > 20000) throw new Error("Input too large");
  const r = JSON.parse(t) as Receipt;
  if (!r?.body || !r.hash || !r.signature || !r.publicKey) throw new Error("Not a receipt: missing body/hash/signature/publicKey");
  return r;
}

const pillCls = "whitespace-nowrap rounded-full px-3 py-1.5 font-mono text-xs text-muted-foreground hover:text-foreground";
const pillActive = { className: "bg-primary text-primary-foreground hover:text-primary-foreground" };

function VerifyPage() {
  const { publicKey } = Route.useLoaderData();
  const { mode } = Route.useSearch();
  const [text, setText] = useState("");
  const [prevText, setPrevText] = useState("");
  const [res, setRes] = useState<CheckResult | { error: string } | null>(null);
  async function verify() {
    try {
      const r = parse(text);
      const prev = prevText.trim() ? parse(prevText) : undefined;
      const v = await verifyReceipt(r, prev);
      setRes({ ...v, genesis: r.body.prevHash === GENESIS, trustedKey: r.publicKey === publicKey });
    } catch (e) { setRes({ error: e instanceof Error ? e.message : "Invalid JSON" }); }
  }
  const area = "w-full rounded border border-input bg-background p-3 font-mono text-xs outline-none focus:border-primary";
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <PageHead k="VERIFY" title="Verify a receipt or document" sub="Runs entirely in your browser. Nothing you upload or paste is sent anywhere." />
      <div className="mb-4 inline-flex gap-1 rounded-full border border-border bg-card p-1">
        <Link to="/verify" search={{}} className={pillCls} activeOptions={{ includeSearch: true }} activeProps={pillActive}>Upload document / receipt</Link>
        <Link to="/verify" search={{ mode: "json" }} className={pillCls} activeOptions={{ includeSearch: true }} activeProps={pillActive}>Raw receipt JSON</Link>
      </div>
      {mode !== "json" ? <AuthenticityScanner /> : (
      <Panel>
        <label className="mb-3 flex cursor-pointer items-center justify-center rounded border border-dashed border-primary/60 p-4 font-mono text-xs text-primary hover:bg-primary/5">
          Upload receipt file (.json)
          <input type="file" accept=".json,application/json,text/plain" className="sr-only" aria-label="Upload receipt file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} />
        </label>
        <label className="font-mono text-xs text-muted-foreground">Receipt JSON</label>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} className={area} placeholder='{"body": {...}, "hash": "...", "signature": "...", "publicKey": "..."}' />
        <label className="mt-3 block font-mono text-xs text-muted-foreground">Previous receipt JSON (optional, checks the chain link)</label>
        <textarea value={prevText} onChange={(e) => setPrevText(e.target.value)} rows={4} className={area} />
        <button onClick={verify} className="mt-3 w-full rounded-full bg-primary py-2 font-mono text-sm font-bold text-primary-foreground">Verify receipt</button>
        {res && <div className="mt-4">{"error" in res ? <p className="font-mono text-xs text-destructive">✗ {res.error}</p> : <CheckRows res={res} />}</div>}
      </Panel>
      )}
    </main>
  );
}
