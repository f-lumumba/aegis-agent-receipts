import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { OctagonX, Play } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useOrg, errMsg } from "@/hooks/use-console";
import { CAN } from "@/lib/engine";
import { setKillSwitch } from "@/lib/console.functions";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";

export function KillSwitch({ agentId = null }: { agentId?: string | null }) {
  const { orgId, org, roles } = useOrg();
  const control = useQuery({ queryKey: ["kill-switch", orgId, agentId], enabled: Boolean(orgId), refetchInterval: 3000, queryFn: async () => {
    if (!orgId) throw new Error("Select an organization");
    const { data: organization, error } = await supabase.from("organizations").select("actions_blocked").eq("id", orgId).single();
    if (error) throw error;
    if (!agentId) return { ownBlocked: organization.actions_blocked, globalBlocked: false };
    const { data: agent, error: agentError } = await supabase.from("agent_scopes").select("actions_blocked").eq("org_id", orgId).eq("agent_id", agentId).single();
    if (agentError) throw agentError;
    return { ownBlocked: agent.actions_blocked, globalBlocked: organization.actions_blocked };
  } });
  const [confirmation, setConfirmation] = useState<{ orgId: string; blocked: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const change = useServerFn(setKillSwitch), qc = useQueryClient();
  const target = agentId ?? `all agents in ${org?.name ?? "this organization"}`;
  const blocked = control.data?.ownBlocked ?? false;
  async function submit() {
    if (!confirmation || !orgId || orgId !== confirmation.orgId) return;
    setSaving(true);
    try {
      await change({ data: { orgId, agentId, blocked: confirmation.blocked, confirmed: true } });
      setConfirmation(null);
      await Promise.all(["kill-switch", "events", "audit", "approval", "agent-scope"].map((key) => qc.invalidateQueries({ queryKey: [key] })));
      toast.success(confirmation.blocked ? "Kill switch active — actions blocked" : "Kill switch restored — normal checks resumed");
    } catch (error) { toast.error(errMsg(error)); } finally { setSaving(false); }
  }
  return <section className="mb-6 flex flex-wrap items-center justify-between gap-3 border-y border-destructive/40 py-4">
    <div className="min-w-0 space-y-1">
      <h2 className="flex items-center gap-2 font-mono text-sm font-semibold"><OctagonX className="size-4 shrink-0 text-destructive" />{agentId ? "Agent kill switch" : "Organization kill switch"}</h2>
      <p role="status" className={`font-mono text-xs ${blocked || control.data?.globalBlocked ? "text-destructive" : "text-muted-foreground"}`}>
        {control.isLoading ? "Checking emergency state…" : control.isError ? "Emergency state unavailable" : control.data?.globalBlocked ? "Organization kill switch active — all actions blocked" : blocked ? "STOPPED — all actions blocked" : "Not stopped"}
      </p>
    </div>
    {CAN.manageKeys(roles) && <Button variant={blocked ? "outline" : "destructive"} className="rounded-full" disabled={!control.data || control.isError || saving || Boolean(control.data.globalBlocked)} onClick={() => { if (orgId) setConfirmation({ orgId, blocked: !blocked }); }}>
      {blocked ? <Play /> : <OctagonX />}{blocked ? "Restore actions" : agentId ? "Stop agent" : "Stop all agents"}
    </Button>}
    {control.isError && <p role="alert" className="w-full text-sm text-destructive">{errMsg(control.error)}</p>}
    <AlertDialog open={Boolean(confirmation && confirmation.orgId === orgId)} onOpenChange={(open) => { if (!open && !saving) setConfirmation(null); }}>
      <AlertDialogContent className="max-w-[min(32rem,calc(100%-2rem))]">
        <AlertDialogHeader><AlertDialogTitle>{confirmation?.blocked ? "Activate kill switch?" : "Restore actions?"}</AlertDialogTitle><AlertDialogDescription className="break-words">
          {confirmation?.blocked ? `Stop ${target}? All new actions will be blocked and pending approvals denied immediately. This change is recorded in the audit log.` : `Restore ${target}? Existing scopes and policies still apply. Denied requests stay denied. This change is recorded in the audit log.`}
        </AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel><Button variant={confirmation?.blocked ? "destructive" : "default"} disabled={saving || confirmation?.orgId !== orgId} onClick={submit}>{saving ? "Saving…" : confirmation?.blocked ? "Confirm stop" : "Confirm restore"}</Button></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}