import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useOrg, setCurrentOrg, errMsg } from "@/hooks/use-console";
import { createOrganization } from "@/lib/console.functions";

export function OrgSwitcher() {
  const { orgs, org } = useOrg();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const qc = useQueryClient();
  const create = useServerFn(createOrganization);
  if (!org) return null;
  async function make(e: React.FormEvent) {
    e.preventDefault();
    try { const r = await create({ data: { name } }); await qc.invalidateQueries({ queryKey: ["me"] }); setCurrentOrg(r.id); setName(""); setOpen(false); toast.success("Organization created"); }
    catch (err) { toast.error(errMsg(err)); }
  }
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="flex max-w-[200px] items-center gap-2 rounded-full border border-border px-3 py-1.5 font-mono text-xs">
        <span className="h-2 w-2 shrink-0 rounded-full bg-accent" /><span className="truncate">{org.name}</span><span className="text-muted-foreground">▾</span>
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-72 rounded-lg border border-border bg-popover p-2 shadow-lg">
          <p className="px-2 pb-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Organizations</p>
          {orgs.map((o) => (
            <button key={o.id} onClick={() => { setCurrentOrg(o.id); setOpen(false); }}
              className={`flex w-full items-center justify-between rounded-full px-3 py-1.5 font-mono text-xs ${o.id === org.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
              <span className="truncate">{o.name}</span><span className="opacity-70">{o.role}</span>
            </button>
          ))}
          <form onSubmit={make} className="mt-2 flex gap-1 border-t border-border pt-2">
            <input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="New organization" className="min-w-0 flex-1 rounded border border-input bg-background px-2 py-1 font-mono text-xs outline-none focus:border-primary" />
            <button className="rounded-full bg-primary px-3 font-mono text-xs font-bold text-primary-foreground">+</button>
          </form>
        </div>
      )}
    </div>
  );
}
