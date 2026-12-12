import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Database, FileKey2, LockKeyhole, Network, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel, PageHead } from "@/components/kit";
import { getPublicKey } from "@/lib/receipts.functions";

export const Route = createFileRoute("/security")({
  loader: () => getPublicKey(),
  head: () => ({ meta: [
    { title: "Security Architecture & Data Controls — Montclair LMK Holdings, LLC" },
    { name: "description", content: "Inspect Montclair LMK Holdings, LLC encryption, tenant isolation, agent scopes, receipt signing, retention choices and SOC 2 readiness controls." },
    { property: "og:title", content: "Security Architecture — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "Technical controls for AI-agent governance, evidence and organization isolation." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Security,
});

const pipeline = [
  ["01", "Authenticate", "A per-agent key is matched by SHA-256 hash. Expiry, revocation and per-key rate limits are checked before evaluation."],
  ["02", "Stop & scope", "Organization and agent kill switches run first. Default-deny scopes then check every operation, endpoint, table, file path and spending limit."],
  ["03", "Inspect & decide", "Input-injection signals and policy rules evaluate the intended action. The result is allow, block or time-bound human approval."],
  ["04", "Sign & record", "The server signs the decision with Ed25519 and links it to the organization's receipt chain. Your system alone decides whether to execute an allowed action."],
];

function Security() {
  const { publicKey } = Route.useLoaderData();
  return (
    <main className="lk-page mx-auto max-w-7xl px-4 py-10">
      <PageHead k="TRUST / ARCHITECTURE" title="Security architecture" sub="Control before execution. Evidence after every decision. The enforcement boundary lives on the server, not in the browser." />

      <section aria-labelledby="flow-title" className="mt-8">
        <div className="mb-4 flex items-end justify-between gap-4"><div><p className="font-mono text-xs text-primary">01 / PRE-EXECUTION CONTROL PLANE</p><h2 id="flow-title" className="mt-2 text-2xl">One decision path, independently verifiable.</h2></div><Network className="hidden text-primary sm:block" strokeWidth={1.3} /></div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{pipeline.map(([n, title, text]) => <Panel key={n} title={`${n} / ${title}`}><p className="text-sm leading-6 text-muted-foreground">{text}</p></Panel>)}</div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Encryption & key separation" className="lg:col-span-2">
          <div className="grid gap-5 md:grid-cols-2">
            {[
              ["AES-256 at rest", "Database storage is encrypted with AES-256. Recoverable sensitive contact fields are additionally sealed with AES-256-GCM before persistence."],
              ["TLS 1.2+ in transit", "Older protocol versions are refused, eligible plaintext public requests redirect to HTTPS, and HSTS covers subdomains."],
              ["Authenticated field encryption", "AES-256-GCM envelopes carry random IVs and authentication tags. Context binding ties ciphertext to its tenant, table, row and field."],
              ["Keys outside the database", "Receipt signing seeds and field-encryption keys remain in server-side secret storage. Neither key material nor decrypted sensitive fields are sent to browser logs or audit entries."],
            ].map(([title, text]) => <div key={title} className="border-l border-primary pl-4"><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p></div>)}
          </div>
        </Panel>

        <Panel title="Organization isolation & identity">
          <Users className="mb-4 text-primary" strokeWidth={1.3} />
          <ul className="space-y-3 text-sm leading-6 text-muted-foreground">
            <li><b className="text-foreground">Tenant-scoped rows:</b> policies, events, receipts, agent keys, scopes and audit records carry an organization ID.</li>
            <li><b className="text-foreground">Database enforcement:</b> row-level policies require organization membership and a two-step-verified session.</li>
            <li><b className="text-foreground">Server rechecks:</b> privileged actions verify the caller's current role and organization before an organization-filtered operation.</li>
            <li><b className="text-foreground">Mandatory authenticator 2FA:</b> Admin, Engineer and Viewer sessions require a verified authenticator challenge for console data.</li>
          </ul>
        </Panel>

        <Panel title="Role boundaries">
          <table className="w-full font-mono text-xs">
            <thead className="text-muted-foreground"><tr><th className="text-left">Capability</th><th>Admin</th><th>Engineer</th><th>Viewer</th></tr></thead>
            <tbody className="text-center">
              {[["View telemetry, receipts, audit", 1, 1, 1], ["Run sandbox tasks", 1, 1, 0], ["Approve / deny actions", 1, 1, 0], ["Edit policies", 1, 0, 0], ["Manage scopes and keys", 1, 0, 0], ["Use kill switches / manage roles", 1, 0, 0]].map(([capability, ...roles]) => (
                <tr key={capability as string} className="border-t border-border"><td className="py-3 text-left">{capability}</td>{roles.map((allowed, index) => <td key={index} className={allowed ? "text-accent" : "text-muted-foreground"}>{allowed ? "●" : "–"}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title="Data retention choices">
          <Database className="mb-4 text-primary" strokeWidth={1.3} />
          <div className="space-y-4 text-sm leading-6 text-muted-foreground">
            <p><b className="text-foreground">Production governance:</b> submitted actions, decisions, approvals, receipts and audit records are stored in the organization's shared history. Production zero-retention checking is not currently offered.</p>
            <p><b className="text-foreground">Public demo:</b> custom and preloaded actions are evaluated without creating tenant telemetry or stored receipt history. Separate abuse counters protect the endpoint.</p>
            <p><b className="text-foreground">Authenticity Lab:</b> public files and emails are analyzed locally in the browser. Saving a signed-in Forensics verdict is an explicit, org-scoped history action.</p>
            <p><b className="text-foreground">Data minimization:</b> send only the action text required for evaluation. Never place live credentials or private keys in an action.</p>
          </div>
        </Panel>

        <Panel title="SOC 2 readiness support">
          <ShieldCheck className="mb-4 text-primary" strokeWidth={1.3} />
          <p className="text-sm leading-6 text-muted-foreground">Montclair LMK Holdings, LLC provides technical evidence that can support a customer's SOC 2 control program. It is not a SOC 2 report, certification or compliance determination.</p>
          <ul className="mt-4 space-y-3 text-sm leading-6">
            {[
              ["Access control", "Organization roles, mandatory authenticator verification and revocable per-agent credentials."],
              ["Change & operations evidence", "Audited policy, key, scope, approval and emergency-control events."],
              ["Risk & monitoring", "Pre-execution checks, injection signals, telemetry and default-deny approval deadlines."],
              ["Integrity evidence", "SHA-256 receipt bodies, Ed25519 signatures and organization-specific hash chains."],
            ].map(([title, text]) => <li key={title} className="flex gap-2"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-accent" /><span><b>{title}:</b> <span className="text-muted-foreground">{text}</span></span></li>)}
          </ul>
        </Panel>

        <Panel title="Receipt signing public key · Ed25519" className="lg:col-span-2">
          <div className="flex items-start gap-3"><FileKey2 className="mt-1 shrink-0 text-primary" strokeWidth={1.3} /><div className="min-w-0"><p className="break-all rounded border border-accent/40 bg-background p-3 font-mono text-sm text-accent">{publicKey}</p><p className="mt-3 font-mono text-xs leading-6 text-muted-foreground">Receipt hash = SHA-256 over canonical JSON with sorted keys. Signature = Ed25519(hash). Each body carries the previous receipt hash. Verify receipts independently without an account.</p></div></div>
          <Button asChild variant="outline" className="mt-4 rounded-full font-mono"><Link to="/verify">Verify a receipt<ArrowRight /></Link></Button>
        </Panel>

        <Panel title="Operational safeguards" className="lg:col-span-2">
          <div className="grid gap-x-8 gap-y-3 font-mono text-xs sm:grid-cols-2">
            {[
              "Evaluation only: the Check API never executes actions",
              "Mock-only public demo with per-network rate limits",
              "Per-key API rate limits and bounded request bodies",
              "Approval deadlines deny by default and cannot be extended",
              "Emergency stops override scopes and policies",
              "Agent keys shown once and stored only as hashes",
              "Signed-in approval links require a reviewer reason",
              "Transport security headers and cross-site request protection",
            ].map((item) => <p key={item} className="flex gap-2 border-t border-border pt-3"><LockKeyhole className="h-4 w-4 shrink-0 text-accent" />{item}</p>)}
          </div>
        </Panel>
      </div>

      <section className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
        <div><h2 className="text-xl">Review the full trust posture.</h2><p className="mt-1 text-sm text-muted-foreground">Read the integration contract, privacy practices and service terms.</p></div>
        <div className="flex flex-wrap gap-2"><Button asChild variant="outline" className="rounded-full font-mono"><Link to="/privacy">Privacy</Link></Button><Button asChild variant="outline" className="rounded-full font-mono"><Link to="/terms">Terms</Link></Button><Button asChild className="rounded-full font-mono"><Link to="/docs">Developer quickstart<ArrowRight /></Link></Button></div>
      </section>
    </main>
  );
}
