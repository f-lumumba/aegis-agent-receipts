import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthenticityScanner } from "@/components/AuthenticityScanner";
import { useRef, useState } from "react";
import { Panel, PageHead } from "@/components/kit";
import { PasteButton } from "@/components/PasteButton";
import { CheckRows, type CheckResult } from "@/components/ReceiptCheck";
import { getPublicKey } from "@/lib/receipts.functions";
import { parseReceipt, verifyReceipt, GENESIS, type Receipt } from "@/lib/receipt-core";

export const Route = createFileRoute("/verify")({
  validateSearch: (search: Record<string, unknown>): { mode?: "json" } => (search["mode"] === "json" ? { mode: "json" } : {}),
  loader: () => getPublicKey(),
  head: () => ({ meta: [
    { title: "Verify a Receipt — Montclair LMK Holdings, LLC" },
    { name: "description", content: "Drop or paste a document, receipt or email for a forgery verdict, or paste raw receipt JSON to check its SHA-256 hash, Ed25519 signature and chain link." },
    { property: "og:title", content: "Verify a Receipt — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "Paste or drop a receipt and verify it independently — no sign-up." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: VerifyPage,
});

const pillCls = "whitespace-nowrap rounded-full px-3 py-1.5 font-mono text-xs text-muted-foreground hover:text-foreground";
const pillActive = { className: "bg-primary text-primary-foreground hover:text-primary-foreground" };
const area = "w-full rounded border border-input bg-background p-3 font-mono text-xs outline-none focus:border-primary";

function VerifyPage() {
  const { publicKey } = Route.useLoaderData();
  const { mode } = Route.useSearch();
  const [text, setText] = useState("");
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const [prevText, setPrevText] = useState("");
  const [res, setRes] = useState<CheckResult | { error: string } | null>(null);
  const [detected, setDetected] = useState<Receipt | null>(null);
  const [crypto, setCrypto] = useState<CheckResult | null>(null);

  async function check(r: Receipt, prev?: Receipt): Promise<CheckResult> {
    const v = await verifyReceipt(r, prev);
    return { ...v, genesis: r.body.prevHash === GENESIS, trustedKey: r.publicKey === publicKey };
  }

  async function verify(raw = text, prevRaw = prevText) {
    try {
      const r = parseReceipt(raw);
      const prev = prevRaw.trim() ? parseReceipt(prevRaw) : undefined;
      setRes(await check(r, prev));
    } catch (e) { setRes({ error: e instanceof Error ? e.message : "Invalid JSON" }); }
  }

  async function onReceipt(r: Receipt | null) {
    setDetected(r);
    setCrypto(r ? await check(r) : null);
  }

  return (
    <main className="lk-page mx-auto max-w-4xl px-4 py-8">
      <PageHead k="VERIFY" title="Verify a receipt or document" sub="Runs entirely in your browser. Nothing you upload or paste is sent anywhere." />
      <div className="mb-4 inline-flex gap-1 rounded-full border border-border bg-card p-1">
        <Link to="/verify" search={{}} className={pillCls} activeOptions={{ includeSearch: true }} activeProps={pillActive}>Drop or paste document / receipt</Link>
        <Link to="/verify" search={{ mode: "json" }} className={pillCls} activeOptions={{ includeSearch: true }} activeProps={pillActive}>Raw receipt JSON</Link>
      </div>
      {mode !== "json" ? (
        <div className="space-y-4">
          <AuthenticityScanner trustedKey={publicKey} onReceipt={(r) => void onReceipt(r)} />
          {crypto && detected && (
            <Panel title="Cryptographic check" right={<span className="break-all font-mono text-[10px] text-accent">{detected.body.receiptId}</span>}>
              <CheckRows res={crypto} />
              <p className="mt-2 break-words font-mono text-[10px] text-muted-foreground">
                Paste the previous receipt in the “Raw receipt JSON” view to check the chain link.
              </p>
            </Panel>
          )}
        </div>
      ) : (
      <Panel>
        <label className="mb-3 flex cursor-pointer items-center justify-center rounded border border-dashed border-primary/60 p-4 font-mono text-xs text-primary hover:bg-primary/5">
          Upload receipt file (.json)
          <input type="file" accept=".json,application/json,text/plain" className="sr-only" aria-label="Upload receipt file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="receipt-paste" className="font-mono text-xs text-muted-foreground">Receipt JSON — paste it here</label>
          <PasteButton onBlocked={() => pasteRef.current?.focus()} onText={(t) => { setText(t); void verify(t); }} />
        </div>
        <textarea id="receipt-paste" ref={pasteRef} value={text} onChange={(e) => setText(e.target.value)} rows={10} className={area} placeholder='{"body": {...}, "hash": "...", "signature": "...", "publicKey": "..."}' />
        <label className="mt-3 block font-mono text-xs text-muted-foreground">Previous receipt JSON (optional, checks the chain link)</label>
        <textarea value={prevText} onChange={(e) => setPrevText(e.target.value)} rows={4} className={area} />
        <button onClick={() => void verify()} className="mt-3 w-full rounded-full bg-primary py-2 font-mono text-sm font-bold text-primary-foreground">Verify receipt</button>
        {res && <div className="mt-4">{"error" in res ? <p className="break-words font-mono text-xs text-destructive">✗ {res.error}</p> : <CheckRows res={res} />}</div>}
      </Panel>
      )}
    </main>
  );
}
