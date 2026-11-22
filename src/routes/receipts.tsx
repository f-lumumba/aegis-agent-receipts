import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Panel, PageHead, DecisionTag } from "@/components/kit";
import { useStore } from "@/lib/store";
import { verifyReceipt, GENESIS, type Receipt } from "@/lib/receipt-core";

export const Route = createFileRoute("/receipts")({
  ssr: false,
  head: () => ({ meta: [
    { title: "Verify Receipts — AegisCore Engine" },
    { name: "description", content: "Check the SHA-256 hash, Ed25519 signature and hash-chain link of any AegisCore execution receipt." },
    { property: "og:title", content: "Verify Receipts — AegisCore" },
    { property: "og:description", content: "Tamper-evident execution receipts." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Receipts,
});

type V = Awaited<ReturnType<typeof verifyReceipt>> & { prevFound: boolean; genesis: boolean };

function Receipts() {
  const receipts = useStore((s) => s.receipts);
  const [text, setText] = useState("");
  const [res, setRes] = useState<V | { error: string } | null>(null);

  async function verify() {
    try {
      if (text.length > 20000) throw new Error("Input too large");
      const r = JSON.parse(text) as Receipt;
      if (!r?.body || !r.hash || !r.signature || !r.publicKey) throw new Error("Not a receipt: missing body/hash/signature/publicKey");
      const prev = receipts.find((x) => x.hash === r.body.prevHash);
      const v = await verifyReceipt(r, prev);
      setRes({ ...v, prevFound: !!prev, genesis: r.body.prevHash === GENESIS });
    } catch (e) { setRes({ error: (e as Error).message }); }
  }
  const Row = ({ ok, label, note }: { ok: boolean | null; label: string; note?: string }) => (
    <li className="flex justify-between gap-3 border-b border-border/60 py-2"><span>{label}</span><span className={ok === null ? "text-muted-foreground" : ok ? "text-accent" : "text-destructive"}>{ok === null ? note : ok ? "VALID" : "INVALID"}</span></li>
  );

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="RECEIPTS" title="Verify receipt" sub="Paste a receipt JSON to recompute its SHA-256 hash, check the Ed25519 signature, and confirm its chain link." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Paste receipt">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} placeholder='{"body": {...}, "hash": "...", "signature": "...", "publicKey": "..."}'
            className="w-full rounded border border-input bg-background p-3 font-mono text-xs outline-none focus:border-primary" />
          <button onClick={verify} className="mt-3 w-full rounded-full bg-primary py-2 font-mono text-sm font-bold text-primary-foreground">Verify receipt</button>
          {res && <div className="mt-4 font-mono text-xs">
            {"error" in res ? <p className="text-destructive">✗ {res.error}</p> : (
              <ul>
                <Row ok={res.hashOk} label="SHA-256 hash matches body" />
                <Row ok={res.sigOk} label="Ed25519 signature" />
                <Row ok={res.genesis ? true : res.chainOk} label="Chain link (prevHash)" note={res.prevFound ? "" : "previous receipt not in local ledger"} />
                <li className="pt-2 text-muted-foreground break-all">computed: {res.computedHash}</li>
              </ul>
            )}
          </div>}
        </Panel>
        <Panel title={`Receipt chain · ${receipts.length}`}>
          <div className="max-h-[480px] space-y-2 overflow-y-auto font-mono text-[11px]">
            {receipts.length === 0 && <p className="text-muted-foreground">No receipts yet — run a task in the Sandbox.</p>}
            {receipts.map((r, i) => (
              <button key={r.hash} onClick={() => setText(JSON.stringify(r, null, 2))} className="block w-full rounded border border-border p-2 text-left hover:border-primary">
                <div className="flex justify-between"><span className="text-primary">{r.body.receiptId}</span><DecisionTag d={r.body.decision as "allow"} /></div>
                <p className="truncate">{r.body.task}</p>
                <p className="text-muted-foreground">hash {r.hash.slice(0, 16)}… ← prev {r.body.prevHash.slice(0, 16)}… {i === receipts.length - 1 && r.body.prevHash === GENESIS ? "(genesis)" : ""}</p>
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </main>
  );
}
