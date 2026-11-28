import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { saveApprovalTimeout } from "@/lib/console.functions";
import { useOrg, errMsg } from "@/hooks/use-console";
import { CAN } from "@/lib/engine";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ApprovalTimeoutSettings() {
  const { orgId, roles } = useOrg();
  const settings = useQuery({ queryKey: ["approval-timeout", orgId], enabled: Boolean(orgId), queryFn: async () => {
    if (!orgId) throw new Error("Select an organization");
    const { data, error } = await supabase.from("organizations").select("approval_timeout_seconds").eq("id", orgId).single();
    if (error) throw error; return data.approval_timeout_seconds;
  } });
  const [draft, setDraft] = useState<{ orgId: string; value: string } | null>(null), [saving, setSaving] = useState(false);
  const save = useServerFn(saveApprovalTimeout), qc = useQueryClient();
  const value = draft?.orgId === orgId ? draft.value : String(settings.data ?? 300);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (!orgId) return; setSaving(true);
    try { await save({ data: { orgId, seconds: Number(value) } }); await qc.invalidateQueries({ queryKey: ["approval-timeout", orgId] }); toast.success("Timeout saved for new requests"); }
    catch (error) { toast.error(errMsg(error)); } finally { setSaving(false); }
  }
  return <section className="border-t border-border pt-3 font-mono text-xs">
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <label className="space-y-2"><span className="block text-muted-foreground">Approval timeout (seconds)</span><Input aria-label="Approval timeout (seconds)" type="number" min={30} max={86400} step={1} value={value} disabled={!CAN.manageTeam(roles) || settings.isLoading} onChange={(e) => { if (orgId) setDraft({ orgId, value: e.target.value }); }} className="w-36" /></label>
      {CAN.manageTeam(roles) && <Button type="submit" size="sm" className="rounded-full" disabled={saving || settings.isLoading}><Save />Save</Button>}
    </form>
    {settings.isError && <p role="alert" className="mt-2 text-destructive">{errMsg(settings.error)}</p>}
  </section>;
}