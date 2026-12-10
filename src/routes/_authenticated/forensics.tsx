import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHead, Panel } from "@/components/kit";
import { AuthenticityScanner, VerdictTag } from "@/components/AuthenticityScanner";
import { useOrg } from "@/hooks/use-console";
import { listAuthenticityChecks, saveAuthenticityCheck } from "@/lib/console.functions";
import { getPublicKey } from "@/lib/receipts.functions";
import type { AuthenticityResult } from "@/lib/authenticity";

export const Route = createFileRoute("/_authenticated/forensics")({
  head: () => ({ meta: [
    { title: "Forensics — Montclair LMK Holdings, LLC" },
    { name: "description", content: "Run authenticity checks on documents, receipts and emails and keep the verdicts in your organization's history." },
    { property: "og:title", content: "Forensics — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "Team history for document, receipt and email forgery triage." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  loader: () => getPublicKey(),
  component: ForensicsPage,
});

interface HistoryRow {
  id: string;
  file_name: string;
  artifact_kind: string;
  score: number;
  verdict: "genuine" | "review" | "forged";
  findings: { label?: string; severity?: string }[] | null;
  created_at: string;
}

const historyQuery = (orgId: string) => queryOptions({
  queryKey: ["authenticity", orgId],
  queryFn: () => listAuthenticityChecks({ data: { orgId } }) as Promise<HistoryRow[]>,
});

function ForensicsPage() {
  const { publicKey } = Route.useLoaderData();
  const { orgId, org } = useOrg();
  const save = useServerFn(saveAuthenticityCheck);
  const qc = useQueryClient();
  const history = useQuery(historyQuery(orgId ?? "none"));

  async function onSave(r: AuthenticityResult) {
    if (!orgId) throw new Error("Pick an organization first");
    await save({ data: { orgId, fileName: r.name, kind: r.kind, score: r.score, verdict: r.verdict, findings: r.findings, facts: r.facts } });
    await qc.invalidateQueries({ queryKey: ["authenticity", orgId] });
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="FORENSICS" title="Authenticity forensics" sub={`Run a check on a document, receipt, payment screenshot or email. Verdicts your team saves are kept in ${org?.name ?? "this organization"} only.`} />
      <AuthenticityScanner trustedKey={publicKey} {...(orgId ? { onSave } : {})} />

      <div className="mt-8">
        <Panel title="Organization history" right={<span className="font-mono text-[10px] text-muted-foreground">{history.data?.length ?? 0} saved</span>}>
          {!orgId ? <p className="font-mono text-xs text-muted-foreground">No organization selected.</p>
            : history.isLoading ? <p className="font-mono text-xs text-primary">$ loading history<span className="caret">_</span></p>
              : !history.data?.length ? <p className="font-mono text-xs text-muted-foreground">Nothing saved yet. Run a check and use “Save to org history”.</p>
                : <ul className="space-y-2">
                  {history.data.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 border border-border p-3">
                      <span className="min-w-0">
                        <span className="block break-all font-mono text-xs">{r.file_name}</span>
                        <span className="mt-1 block break-words font-mono text-[10px] text-muted-foreground">
                          {r.artifact_kind} · {new Date(r.created_at).toLocaleString()} · {Array.isArray(r.findings) ? (r.findings.find((f) => f?.severity === "high")?.label ?? r.findings[0]?.label ?? "no findings") : "no findings"}
                        </span>
                      </span>
                      <span className="flex items-center gap-3">
                        <span className="font-mono text-lg font-bold">{r.score}</span>
                        <VerdictTag v={r.verdict} />
                      </span>
                    </li>
                  ))}
                </ul>}
        </Panel>
      </div>
    </main>
  );
}
