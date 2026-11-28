import { createFileRoute } from "@tanstack/react-router";
import { Panel, PageHead } from "@/components/kit";
import { getPublicKey } from "@/lib/receipts.functions";

export const Route = createFileRoute("/security")({
  loader: () => getPublicKey(),
  head: () => ({ meta: [
    { title: "Security & Public Key — AegisCore Engine" },
    { name: "description", content: "AegisCore's published Ed25519 receipt-signing key and security architecture." },
    { property: "og:title", content: "Security — AegisCore" },
    { property: "og:description", content: "Published signing key and security posture." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Security,
});

function Security() {
  const { publicKey } = Route.useLoaderData();
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="SECURITY" title="Security architecture" sub="Every guarantee below is enforced on the server, not in the browser." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Receipt signing public key · Ed25519" className="lg:col-span-2">
          <p className="break-all rounded border border-accent/40 bg-background p-3 font-mono text-sm text-accent">{publicKey}</p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">Receipt hash = SHA-256 over canonical JSON body (sorted keys). Signature = Ed25519(hash). Each body carries the previous receipt's hash, forming a tamper-evident chain. The private seed lives only in server environment secrets.</p>
        </Panel>
        <Panel title="Encryption" className="lg:col-span-2">
          <ul className="space-y-2 font-mono text-xs">
            {[
              ["Data encrypted at rest with AES-256", "Database storage is AES-256 encrypted, and sensitive columns are encrypted field by field before the row is written, so the stored row holds ciphertext only."],
              ["In transit with TLS 1.2+", "Sessions below TLS 1.2 are refused, plaintext public traffic is redirected to HTTPS, and every response pins HTTP Strict Transport Security for one year with includeSubDomains."],
              ["Sensitive secrets encrypted at the field level", "Each secret is sealed with AES-256-GCM and bound to its tenant, table, row and field, so ciphertext cannot be copied between rows or columns and tampering fails the authentication tag."],
              ["Encryption keys stored separately from data", "Keys live only in the server secret manager. The database stores a key identifier and ciphertext, never the key, and no key material is sent to the browser."],
            ].map(([t, d]) => (
              <li key={t}><span className="text-accent">✓</span> <b className="text-foreground">{t}</b> — <span className="text-muted-foreground">{d}</span></li>
            ))}
          </ul>
        </Panel>
        <Panel title="Access roles">
          <table className="w-full font-mono text-xs">
            <thead className="text-muted-foreground"><tr><th className="text-left">Capability</th><th>Admin</th><th>Engineer</th><th>Viewer</th></tr></thead>
            <tbody className="text-center">
              {[["View telemetry, receipts, audit", 1, 1, 1], ["Run sandbox tasks", 1, 1, 0], ["Approve / deny actions", 1, 1, 0], ["Edit policies", 1, 0, 0], ["Rotate agent API keys", 1, 0, 0], ["Manage team roles", 1, 0, 0]].map(([c, ...r]) => (
                <tr key={c as string} className="border-t border-border"><td className="py-2 text-left">{c}</td>{r.map((v, i) => <td key={i} className={v ? "text-accent" : "text-muted-foreground"}>{v ? "●" : "–"}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel title="Controls">
          <ul className="space-y-2 font-mono text-xs">
            {["Two-step verification (authenticator app) required for every account; database access requires a verified session", "Roles stored separately and checked on every server action", "Per-agent API keys, hashed at rest, rotatable by admins", "Audit log of policy changes, approvals, role changes and key rotations", "Input validation on every task, policy and receipt", "Rate limit: 10 sandbox tasks per user per minute, 10s execution timeout", "Sandbox executes against mock API and mock database only; no outbound network", "Secrets held in server environment variables only"].map((x) => <li key={x}><span className="text-accent">✓</span> {x}</li>)}
          </ul>
        </Panel>
      </div>
    </main>
  );
}
