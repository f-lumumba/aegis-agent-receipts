import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Panel, PageHead } from "@/components/kit";
import { getPublicKey } from "@/lib/receipts.functions";
import { useStore, audit, AGENT_IDS } from "@/lib/store";

export const Route = createFileRoute("/security")({
  loader: () => getPublicKey(),
  head: () => ({ meta: [
    { title: "Security & Public Key — AegisCore Engine" },
    { name: "description", content: "AegisCore's Ed25519 receipt-signing public key, agent API keys, access roles and audit log." },
    { property: "og:title", content: "Security — AegisCore" },
    { property: "og:description", content: "Published signing key and security posture." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Security,
});

const newKey = () => "ak_live_" + Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, "0")).join("");

function Security() {
  const { publicKey } = Route.useLoaderData();
  const log = useStore((s) => s.audit);
  const [keys, setKeys] = useState<Record<string, { key: string; rotated: number }>>({});
  useEffect(() => { setKeys(Object.fromEntries([...AGENT_IDS, "agt_sandbox_01"].map((a) => [a, { key: newKey(), rotated: Date.now() }]))); }, []);
  const rotate = (a: string) => { setKeys((k) => ({ ...k, [a]: { key: newKey(), rotated: Date.now() } })); audit("apikey.rotated", a); toast.success(`Key rotated for ${a}`); };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="SECURITY" title="Security posture" sub="Signing key, agent credentials, roles and a full audit trail." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Receipt signing public key · Ed25519" className="lg:col-span-2">
          <p className="break-all rounded border border-accent/40 bg-background p-3 font-mono text-sm text-accent">{publicKey}</p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">Receipts: SHA-256 over canonical JSON body (sorted keys), signature = Ed25519(hash). Private seed is held only in server environment secrets.</p>
        </Panel>
        <Panel title="Agent API keys">
          <ul className="space-y-2 font-mono text-xs">
            {Object.entries(keys).map(([a, k]) => (
              <li key={a} className="flex items-center gap-2 rounded border border-border p-2">
                <div className="min-w-0 flex-1"><p className="text-primary">{a}</p><p className="truncate text-muted-foreground">{k.key.slice(0, 14)}••••••••{k.key.slice(-4)} · rotated {new Date(k.rotated).toLocaleTimeString()}</p></div>
                <button onClick={() => rotate(a)} className="rounded-full border border-border px-3 py-1 hover:border-primary">Rotate</button>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Roles">
          <table className="w-full font-mono text-xs">
            <thead className="text-muted-foreground"><tr><th className="text-left">Capability</th><th>Admin</th><th>Engineer</th><th>Viewer</th></tr></thead>
            <tbody className="text-center">
              {[["View telemetry & receipts", 1, 1, 1], ["Run sandbox tasks", 1, 1, 0], ["Approve / deny actions", 1, 1, 0], ["Edit policies", 1, 0, 0], ["Rotate API keys", 1, 0, 0]].map(([c, ...r]) => (
                <tr key={c as string} className="border-t border-border"><td className="py-2 text-left">{c}</td>{r.map((v, i) => <td key={i} className={v ? "text-accent" : "text-muted-foreground"}>{v ? "●" : "–"}</td>)}</tr>
              ))}
            </tbody>
          </table>
          <ul className="mt-4 space-y-1 font-mono text-xs text-muted-foreground">
            <li><span className="text-accent">✓</span> Input validation on every task and receipt (length + schema)</li>
            <li><span className="text-accent">✓</span> Sandbox rate limit 10 tasks/min, 10s timeout, no outbound network</li>
            <li><span className="text-accent">✓</span> Secrets in environment variables only</li>
          </ul>
        </Panel>
        <Panel title={`Audit log · ${log.length}`} className="lg:col-span-2">
          <div className="max-h-80 overflow-y-auto font-mono text-xs">
            {log.length === 0 && <p className="text-muted-foreground">No entries yet. Policy changes, approvals and key rotations appear here.</p>}
            {log.map((e) => (
              <div key={e.id} className="grid grid-cols-[80px_150px_1fr] gap-2 border-b border-border/60 py-1.5">
                <span className="text-muted-foreground">{new Date(e.ts).toLocaleTimeString([], { hour12: false })}</span>
                <span className="text-primary">{e.action}</span><span className="truncate">{e.actor} · {e.detail}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </main>
  );
}
