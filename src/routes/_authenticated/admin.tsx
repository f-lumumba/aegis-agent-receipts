import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Panel, Pill, PageHead } from "@/components/kit";
import { RoleNote } from "@/components/RoleNote";
import { supabase } from "@/integrations/supabase/client";
import { useOrg, errMsg } from "@/hooks/use-console";
import { Link } from "@tanstack/react-router";
import { createAgentKey, rotateAgentKey, revokeAgentKey, setUserRole, addMember, removeMember } from "@/lib/console.functions";
import { AGENT_IDS, CAN, keyStatus, type Role } from "@/lib/engine";
import { Button } from "@/components/ui/button";
import { KillSwitch } from "@/components/KillSwitch";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [
    { title: "Admin — Montclair LMK Holdings, LLC" },
    { name: "description", content: "Team roles, per-agent API keys with rotation, and the full audit log." },
    { property: "og:title", content: "Admin — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "Roles, keys and audit trail." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Admin,
});

function Admin() {
  const { me, org, orgId, roles } = useOrg();
  const add = useServerFn(addMember);
  const remove = useServerFn(removeMember);
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<Role>("viewer");
  const isAdmin = CAN.manageTeam(roles);
  const qc = useQueryClient();
  const rotate = useServerFn(rotateAgentKey);
  const createKey = useServerFn(createAgentKey);
  const revoke = useServerFn(revokeAgentKey);
  const [draft, setDraft] = useState<{ agent: string; name: string; days: string } | null>(null);
  const setRole = useServerFn(setUserRole);
  const [fresh, setFresh] = useState<{ agent: string; key: string } | null>(null);

  const audit = useQuery({ queryKey: ["audit", orgId], enabled: !!orgId, refetchInterval: 6000, queryFn: async () => (await supabase.from("audit_log").select("*").eq("org_id", orgId!).order("created_at", { ascending: false }).limit(300)).data ?? [] });
  const team = useQuery({ queryKey: ["team", orgId], enabled: isAdmin && !!orgId, queryFn: async () => {
    const { data: m } = await supabase.from("org_memberships").select("user_id,role").eq("org_id", orgId!).order("created_at");
    const ids = (m ?? []).map((x) => x.user_id);
    const { data: p } = ids.length ? await supabase.from("profiles").select("id,email").in("id", ids) : { data: [] };
    return (m ?? []).map((x) => ({ id: x.user_id, role: x.role as Role, email: (p ?? []).find((y) => y.id === x.user_id)?.email ?? x.user_id }));
  } });
  const keys = useQuery({ queryKey: ["keys", orgId], enabled: isAdmin && !!orgId, queryFn: async () => (await supabase.from("agent_keys").select("agent_id,key_prefix,rotated_at,name,expires_at,revoked_at,last_used_at").eq("org_id", orgId!)).data ?? [] });

  const keysChanged = () => { void qc.invalidateQueries({ queryKey: ["keys"] }); void qc.invalidateQueries({ queryKey: ["audit"] }); };
  async function doRotate(agent: string) {
    try { const r = await rotate({ data: { orgId: orgId!, agentId: agent } }); setFresh({ agent, key: r.key }); keysChanged(); }
    catch (e) { toast.error(errMsg(e)); }
  }
  async function doCreate(e: React.FormEvent) {
    e.preventDefault(); if (!draft) return;
    try { const r = await createKey({ data: { orgId: orgId!, agentId: draft.agent, name: draft.name, expiresInDays: draft.days === "never" ? null : Number(draft.days) } }); setFresh({ agent: draft.agent, key: r.key }); setDraft(null); keysChanged(); }
    catch (err) { toast.error(errMsg(err)); }
  }
  async function doRevoke(agent: string) {
    if (!confirm(`Revoke the key for ${agent}? Calls using it fail immediately.`)) return;
    try { await revoke({ data: { orgId: orgId!, agentId: agent } }); toast.success("Key revoked"); keysChanged(); }
    catch (e) { toast.error(errMsg(e)); }
  }
  async function doRole(userId: string, role: Role) {
    try { await setRole({ data: { orgId: orgId!, userId, role } }); toast.success("Role updated"); void qc.invalidateQueries({ queryKey: ["team"] }); void qc.invalidateQueries({ queryKey: ["audit"] }); }
    catch (e) { toast.error(errMsg(e)); }
  }

  async function doAdd(e: React.FormEvent) {
    e.preventDefault();
    try { await add({ data: { orgId: orgId!, email: newEmail, role: newRole } }); setNewEmail(""); toast.success("Member added"); void qc.invalidateQueries({ queryKey: ["team"] }); void qc.invalidateQueries({ queryKey: ["audit"] }); }
    catch (err) { toast.error(errMsg(err)); }
  }
  async function doRemove(userId: string) {
    try { await remove({ data: { orgId: orgId!, userId } }); toast.success("Member removed"); void qc.invalidateQueries({ queryKey: ["team"] }); void qc.invalidateQueries({ queryKey: ["audit"] }); }
    catch (err) { toast.error(errMsg(err)); }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <PageHead k="ADMIN" title="Organization & access" sub={`${org?.name ?? "…"} · signed in as ${me.data?.email ?? "…"} · your role: ${roles.join(", ") || "…"} · two-step verified`} />
      {!me.isLoading && !isAdmin && <div className="mb-4"><RoleNote need="Admin" /></div>}
      <KillSwitch key={orgId} />
      <div className="grid gap-4 lg:grid-cols-2">
        {isAdmin && (
          <Panel title="Members">
            <ul className="space-y-2 font-mono text-xs">
              {(team.data ?? []).map((u) => (
                <li key={u.id} className="flex flex-wrap items-center gap-2 rounded border border-border p-2">
                  <span className="min-w-0 flex-1 truncate">{u.email}</span>
                  {(["admin", "engineer", "viewer"] as Role[]).map((r) => <Pill key={r} active={u.role === r} onClick={() => u.role !== r && doRole(u.id, r)}>{r}</Pill>)}
                  {u.id !== me.data?.userId && <button onClick={() => doRemove(u.id)} className="text-muted-foreground hover:text-destructive">remove</button>}
                </li>
              ))}
            </ul>
            <form onSubmit={doAdd} className="mt-3 flex flex-wrap gap-2">
              <input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="teammate@company.com" className="min-w-0 flex-1 rounded border border-input bg-background px-2 py-1.5 font-mono text-xs outline-none focus:border-primary" />
              {(["admin", "engineer", "viewer"] as Role[]).map((r) => <Pill key={r} active={newRole === r} onClick={() => setNewRole(r)}>{r}</Pill>)}
              <button className="rounded-full bg-primary px-3 py-1 font-mono text-xs font-bold text-primary-foreground">Add</button>
            </form>
            <p className="mt-2 font-mono text-[10px] text-muted-foreground">Teammates need an Montclair LMK Holdings, LLC account first. Everyone who signs up gets their own organization.</p>
          </Panel>
        )}
        {isAdmin && (
          <Panel title="Agent API keys">
            {fresh && (
              <div className="mb-3 rounded border border-accent/50 p-3 font-mono text-xs">
                <p className="text-accent">New key for {fresh.agent}. Copy it now, it won't be shown again.</p>
                <p className="mt-1 break-all">{fresh.key}</p>
                <button onClick={() => { void navigator.clipboard.writeText(fresh.key); toast.success("Copied"); }} className="mt-2 rounded-full border border-border px-3 py-1">Copy</button>
              </div>
            )}
            <ul className="space-y-2 font-mono text-xs">
              {AGENT_IDS.map((a) => { const k = keys.data?.find((x) => x.agent_id === a); const st = k ? keyStatus(k) : null; return (
                <li key={a} className="rounded border border-border p-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p><Link to="/agents/$agentId" params={{ agentId: a }} className="text-primary underline">{a}</Link>{k && <> · {k.name} <span className={st === "active" ? "text-accent" : "text-destructive"}>[{st}]</span></>}</p>
                      <p className="truncate text-muted-foreground">{k ? `${k.key_prefix}•••• · expires ${k.expires_at ? new Date(k.expires_at).toLocaleDateString() : "never"} · last used ${k.last_used_at ? new Date(k.last_used_at).toLocaleString() : "never"}` : "no key issued"}</p>
                    </div>
                    <button onClick={() => setDraft({ agent: a, name: k?.name ?? "production", days: "90" })} className="rounded-full border border-border px-3 py-1 hover:border-primary">{k ? "New" : "Create"}</button>
                    {k && <button onClick={() => doRotate(a)} className="rounded-full border border-border px-3 py-1 hover:border-primary">Rotate</button>}
                    {k && st === "active" && <button onClick={() => doRevoke(a)} className="rounded-full border border-destructive/60 px-3 py-1 text-destructive">Revoke</button>}
                  </div>
                  {draft?.agent === a && (
                    <form onSubmit={doCreate} className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-2">
                      <input value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Key name" className="min-w-0 flex-1 rounded border border-input bg-background px-2 py-1 outline-none focus:border-primary" />
                      {["30", "90", "365", "never"].map((d) => <Pill key={d} active={draft.days === d} onClick={() => setDraft({ ...draft, days: d })}>{d === "never" ? "no expiry" : `${d}d`}</Pill>)}
                      <button className="rounded-full bg-primary px-3 py-1 font-bold text-primary-foreground">Issue key</button>
                      <button type="button" onClick={() => setDraft(null)} className="text-muted-foreground">cancel</button>
                    </form>
                  )}
                </li>
              ); })}
            </ul>
            <p className="mt-2 font-mono text-[10px] text-muted-foreground">Issuing a new key replaces the agent's previous one. Use keys with the <Link to="/docs" className="text-primary underline">check API</Link>.</p>
            <p className="mt-3 font-mono text-[10px] text-muted-foreground">Only a SHA-256 hash of each key is stored.</p>
          </Panel>
        )}
        {!isAdmin && <section className="lg:col-span-2"><h2 className="mb-3 font-mono text-xs uppercase text-primary">Agent scopes</h2><div className="flex flex-wrap gap-2">{AGENT_IDS.map((agentId) => <Button key={agentId} asChild variant="outline" size="sm" className="rounded-full"><Link to="/agents/$agentId" params={{ agentId }}>{agentId}</Link></Button>)}</div></section>}
        <Panel title={`Audit log · ${audit.data?.length ?? 0}`} className="lg:col-span-2">
          <div className="max-h-96 overflow-y-auto font-mono text-xs">
            {(audit.data ?? []).length === 0 && <p className="text-muted-foreground">No entries yet. Policy changes, approvals, role changes and key rotations appear here.</p>}
            {(audit.data ?? []).map((e) => (
              <div key={e.id} className="grid grid-cols-[140px_130px_1fr] gap-2 border-b border-border/60 py-1.5">
                <span className="text-muted-foreground">{new Date(e.created_at).toLocaleString([], { hour12: false })}</span>
                <span className="text-primary">{e.action}</span><span className="truncate">{e.actor_email} · {e.detail}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </main>
  );
}
