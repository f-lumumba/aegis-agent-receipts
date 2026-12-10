import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Panel } from "@/components/kit";

type Stage = { s: "loading" } | { s: "error"; msg: string } | { s: "ok" } | { s: "challenge"; factorId: string } | { s: "enroll"; factorId: string; qr: string; secret: string };

export function MfaGate({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<Stage>({ s: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();

  async function check() {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel === "aal2") return setStage({ s: "ok" });
    const { data: f } = await supabase.auth.mfa.listFactors();
    const verified = f?.totp.find((x) => x.status === "verified");
    if (verified) return setStage({ s: "challenge", factorId: verified.id });
    for (const x of f?.all ?? []) if (x.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: x.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Montclair LMK Holdings, LLC ${Date.now()}` });
    if (error || !data) { setStage({ s: "error", msg: error?.message || "Could not start two-step setup" }); return; }
    setStage({ s: "enroll", factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  useEffect(() => { void check(); }, []);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (stage.s !== "enroll" && stage.s !== "challenge") return;
    if (!/^\d{6}$/.test(code)) { toast.error("Enter the 6-digit code"); return; }
    setBusy(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: stage.factorId, code });
    setBusy(false);
    if (error) { toast.error("Code didn't match, try again"); return; }
    setCode("");
    await qc.invalidateQueries();
    setStage({ s: "ok" });
  }

  if (stage.s === "ok") return <>{children}</>;
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Panel title="Two-step verification">
        {stage.s === "loading" && <p className="font-mono text-xs text-muted-foreground">Checking session<span className="caret">_</span></p>}
        {stage.s === "error" && (
          <div className="space-y-3 font-mono text-xs"><p className="text-destructive">Two-step setup failed: {stage.msg}</p>
            <button onClick={() => { setStage({ s: "loading" }); void check(); }} className="rounded-full border border-border px-4 py-1.5">Try again</button></div>
        )}
        {stage.s !== "loading" && stage.s !== "error" && (
          <form onSubmit={verify} className="space-y-4">
            {stage.s === "enroll" ? (
              <>
                <p className="text-sm">Scan this with an authenticator app (Google Authenticator, 1Password, Authy), then enter the 6-digit code.</p>
                <div className="grid place-items-center rounded bg-foreground p-3"><img src={stage.qr} alt="Two-step QR code" className="h-44 w-44" /></div>
                <p className="break-all font-mono text-[10px] text-muted-foreground">Manual key: {stage.secret}</p>
              </>
            ) : <p className="text-sm">Enter the 6-digit code from your authenticator app.</p>}
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="w-full rounded border border-input bg-background p-3 text-center font-mono text-2xl tracking-[0.5em] outline-none focus:border-primary" placeholder="000000" />
            <button disabled={busy} className="w-full rounded-full bg-primary py-2.5 font-mono text-sm font-bold text-primary-foreground disabled:opacity-50">{busy ? "Verifying…" : "Verify"}</button>
          </form>
        )}
      </Panel>
    </main>
  );
}
