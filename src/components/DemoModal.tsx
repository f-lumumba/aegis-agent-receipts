import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Pill } from "@/components/kit";
import { submitLead } from "@/lib/leads.functions";
import { AGENT_COUNT_OPTIONS } from "@/lib/engine";

const field = "w-full rounded border border-input bg-background p-2.5 font-mono text-sm outline-none focus:border-primary";

export function DemoModal({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const send = useServerFn(submitLead);
  const [f, setF] = useState({ name: "", email: "", company: "", agents: "", useCase: "", website: "" });
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { await send({ data: { ...f, startedAt } }); setDone(true); }
    catch (err) { toast.error(err instanceof Error ? err.message : "Could not submit"); }
    finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (o) { setStartedAt(Date.now()); setDone(false); } }}>
      <DialogContent className="border-border bg-card">
        <DialogHeader>
          <DialogTitle className="font-mono">Book a demo</DialogTitle>
          <DialogDescription>See Montclair LMK Holdings, LLC intercept your agents' riskiest actions live.</DialogDescription>
        </DialogHeader>
        {done ? (
          <p className="py-6 text-center font-mono text-sm text-accent">Request received. We'll be in touch.</p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <input required maxLength={100} value={f.name} onChange={set("name")} placeholder="Full name" className={field} />
            <input required type="email" maxLength={254} value={f.email} onChange={set("email")} placeholder="Work email" className={field} />
            <input required maxLength={120} value={f.company} onChange={set("company")} placeholder="Company" className={field} />
            <div><p className="mb-1.5 font-mono text-xs text-muted-foreground">AI agents in production</p><div className="flex flex-wrap gap-1.5">{AGENT_COUNT_OPTIONS.map((o) => <Pill key={o} active={f.agents === o} onClick={() => setF({ ...f, agents: o })}>{o}</Pill>)}</div></div>
            <textarea required minLength={5} maxLength={1000} rows={3} value={f.useCase} onChange={set("useCase")} placeholder="Main use case" className={field} />
            <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set("website")} name="website" className="absolute left-[-9999px] h-0 w-0 opacity-0" />
            <button disabled={busy || !f.agents} className="w-full rounded-full bg-primary py-2.5 font-mono text-sm font-bold text-primary-foreground disabled:opacity-50">{busy ? "Sending…" : "Request demo"}</button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
