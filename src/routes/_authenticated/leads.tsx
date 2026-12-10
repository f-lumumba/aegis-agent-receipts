import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Panel, PageHead } from "@/components/kit";
import { supabase } from "@/integrations/supabase/client";
import { listLeads } from "@/lib/leads.functions";

export const Route = createFileRoute("/_authenticated/leads")({
  head: () => ({ meta: [
    { title: "Leads — Montclair LMK Holdings, LLC" },
    { name: "description", content: "Demo requests from the Montclair LMK Holdings, LLC landing page." },
    { property: "og:title", content: "Leads — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "Inbound demo requests." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Leads,
});

function Leads() {
  const admin = useQuery({ queryKey: ["platform-admin"], queryFn: async () => !!(await supabase.from("platform_admins").select("user_id").limit(1)).data?.length });
  const fetchLeads = useServerFn(listLeads);
  const leads = useQuery({ queryKey: ["leads"], enabled: admin.data === true, refetchInterval: 15000, queryFn: () => fetchLeads() });
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="LEADS" title="Demo requests" sub="Submitted through Book a demo on the landing page. Visible to platform admins only." />
      {admin.data === false && <Panel><p className="font-mono text-xs text-muted-foreground">Only platform admins can view leads.</p></Panel>}
      {admin.data === true && leads.isError && <Panel><p className="font-mono text-xs text-muted-foreground">Only platform admins can view demo requests.</p></Panel>}
      {admin.data === true && !leads.isError && (
        <Panel title={`Leads · ${leads.data?.leads.length ?? 0}`}>
          {!leads.isPending && leads.data?.leads.length === 0 && <p className="py-6 text-center font-mono text-xs text-muted-foreground">No demo requests yet.</p>}
          <div className="divide-y divide-border">
            {(leads.data?.leads ?? []).map((l) => (
              <div key={l.id} className="grid gap-1 py-3 font-mono text-xs md:grid-cols-[150px_1fr_1fr_80px]">
                <span className="text-muted-foreground">{new Date(l.created_at).toLocaleString([], { hour12: false })}</span>
                <span><b className="text-foreground">{l.name || "unreadable"}</b> · <a href={`mailto:${l.email}`} className="text-primary">{l.email || "unreadable"}</a></span>
                <span>{l.company}</span>
                <span className="text-accent">{l.agents} agents</span>
                <p className="text-muted-foreground md:col-span-4">{l.use_case}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </main>
  );
}
