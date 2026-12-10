import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Panel, PageHead, DecisionTag } from "@/components/kit";
import { receiptsQuery, useOrg } from "@/hooks/use-console";
import { verifyReceipt, GENESIS, type Receipt, type ReceiptBody } from "@/lib/receipt-core";

export const Route = createFileRoute("/_authenticated/receipts")({
  head: () => ({ meta: [
    { title: "Receipt Ledger — Montclair LMK Holdings, LLC" },
    { name: "description", content: "The team's tamper-evident chain of signed agent execution receipts." },
    { property: "og:title", content: "Receipt Ledger — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "Signed, hash-chained agent receipts." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Ledger,
});

function Ledger() {
  const { orgId } = useOrg();
  const { data = [] } = useQuery({ ...receiptsQuery(orgId ?? ""), enabled: !!orgId });
  const receipts: Receipt[] = data.map((r) => ({ body: r.body as unknown as ReceiptBody, hash: r.hash, signature: r.signature, publicKey: r.public_key, alg: "Ed25519+SHA-256" }));
  const [status, setStatus] = useState<Record<string, boolean>>({});
  useEffect(() => {
    void (async () => {
      const out: Record<string, boolean> = {};
      for (let i = 0; i < receipts.length; i++) {
        const r = receipts[i]!; const prev = receipts[i + 1];
        const v = await verifyReceipt(r, prev);
        out[r.hash] = v.hashOk && v.sigOk && (prev ? v.chainOk === true : r.body.prevHash === GENESIS || receipts.length >= 200);
      }
      setStatus(out);
    })();
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const broken = Object.values(status).filter((x) => !x).length;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="RECEIPTS" title="Receipt ledger" sub={`${receipts.length} receipts · every row re-verified in your browser · ${broken === 0 ? "chain intact" : `${broken} broken link(s)`}`} />
      <Panel>
        <div className="space-y-2 font-mono text-[11px]">
          {receipts.length === 0 && <p className="text-muted-foreground">No receipts yet. Run a task in the Sandbox.</p>}
          {receipts.map((r) => (
            <div key={r.hash} className="grid gap-2 rounded border border-border p-2 md:grid-cols-[1fr_auto]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><span className="text-primary">{r.body.receiptId}</span><DecisionTag d={(r.body.decision === "approved" ? "allow" : r.body.decision) as "allow"} /><span className="text-muted-foreground">{r.body.agentId} · {new Date(r.body.timestamp).toLocaleString()}</span></div>
                <p className="truncate">{r.body.task}</p>
                <p className="truncate text-muted-foreground">hash {r.hash.slice(0, 20)}… ← prev {r.body.prevHash.slice(0, 20)}…</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={status[r.hash] === undefined ? "text-muted-foreground" : status[r.hash] ? "text-accent" : "text-destructive"}>{status[r.hash] === undefined ? "…" : status[r.hash] ? "✓ verified" : "✗ invalid"}</span>
                <button onClick={() => { void navigator.clipboard.writeText(JSON.stringify(r)); toast.success("Receipt copied"); }} className="rounded-full border border-border px-3 py-1">Copy</button>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </main>
  );
}
