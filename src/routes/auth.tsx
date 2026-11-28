import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Panel } from "@/components/kit";

const safe = (r: unknown) => (typeof r === "string" && r.startsWith("/") && !r.startsWith("//") ? r : "/dashboard");

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string; mode?: "up" } => ({ ...(typeof s["redirect"] === "string" ? { redirect: s["redirect"] } : {}), ...(s["mode"] === "up" ? { mode: "up" as const } : {}) }),
  head: () => ({ meta: [
    { title: "Sign in — AegisCore Engine" },
    { name: "description", content: "Sign in to the AegisCore agent security console." },
    { property: "og:title", content: "Sign in — AegisCore" },
    { property: "og:description", content: "Access your agent security console." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: AuthPage,
});

function AuthPage() {
  const { redirect, mode: initialMode } = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">(initialMode ?? "in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const dest = safe(redirect);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) { toast.error("Enter a valid email"); return; }
    if (password.length < 8 || password.length > 72) { toast.error("Password must be 8–72 characters"); return; }
    setBusy(true);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) { toast.error(error.message); return; }
      navigate({ to: dest });
    } else {
      const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + dest } });
      setBusy(false);
      if (error) { toast.error(error.message); return; }
      toast.success("Check your email to confirm your account");
    }
  }
  async function oauth(p: "google" | "lovable") {
    sessionStorage.setItem("aegis.redirect", dest);
    const r = await lovable.auth.signInWithOAuth(p, { redirect_uri: window.location.origin + "/auth" });
    if (r.error) { toast.error(r.error.message ?? "Sign-in failed"); return; }
    if (r.redirected) return;
    navigate({ to: dest });
  }
  // Returning from a full-page OAuth redirect
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      const saved = sessionStorage.getItem("aegis.redirect");
      if (data.session && saved) { sessionStorage.removeItem("aegis.redirect"); navigate({ to: safe(saved) }); }
    });
  }, [navigate]);

  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Panel title={mode === "in" ? "Sign in" : "Create account"}>
        <div className="space-y-2">
          <button onClick={() => oauth("google")} className="flex w-full items-center justify-center gap-2.5 rounded-full border border-[#8E918F] bg-[#131314] px-3 py-2.5 text-sm font-medium text-[#E3E3E3]">
            <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
            Continue with Google
          </button>
          <button onClick={() => oauth("lovable")} className="flex w-full items-center justify-center gap-2.5 rounded-full border border-border px-3 py-2.5 text-sm font-medium">
            <LovableMark className="h-[18px] w-[18px]" /> Continue with Lovable
          </button>
        </div>
        <div className="my-4 flex items-center gap-3 font-mono text-[10px] text-muted-foreground"><span className="h-px flex-1 bg-border" />OR<span className="h-px flex-1 bg-border" /></div>
        <form onSubmit={submit} className="space-y-3">
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="w-full rounded border border-input bg-background p-2.5 font-mono text-sm outline-none focus:border-primary" />
          <input type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (8+ chars)" className="w-full rounded border border-input bg-background p-2.5 font-mono text-sm outline-none focus:border-primary" />
          <button disabled={busy} className="w-full rounded-full bg-primary py-2.5 font-mono text-sm font-bold text-primary-foreground disabled:opacity-50">{mode === "in" ? "Sign in" : "Create account"}</button>
        </form>
        <button onClick={() => setMode(mode === "in" ? "up" : "in")} className="mt-4 w-full text-center font-mono text-xs text-muted-foreground hover:text-foreground">
          {mode === "in" ? "No account? Create one" : "Have an account? Sign in"}
        </button>
        <p className="mt-4 font-mono text-[10px] text-muted-foreground">Two-step verification with an authenticator app is required for every account.</p>
      </Panel>
    </main>
  );
}
