import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { OrgSwitcher } from "@/components/OrgSwitcher";
import { Button } from "@/components/ui/button";
import { DemoModal } from "@/components/DemoModal";
const logo = { url: "/brand/montclair-lmk-logo.png" };

const pub = [{ to: "/", label: "Platform" }, { to: "/demo", label: "Sandbox" }, { to: "/security", label: "Compliance" }, { to: "/verify", label: "Verify Receipt" }, { to: "/docs", label: "API Docs" }] as const;
const app = [
  { to: "/dashboard", label: "Telemetry" }, { to: "/sandbox", label: "Sandbox" }, { to: "/receipts", label: "Receipts" },
  { to: "/policies", label: "Policies" }, { to: "/assurance", label: "Assurance" }, { to: "/forensics", label: "Forensics" }, { to: "/admin", label: "Admin" }, { to: "/leads", label: "Leads" },
] as const;
const pill = "whitespace-nowrap rounded-full px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground";
const active = { className: "bg-primary text-primary-foreground hover:text-primary-foreground" };

export function Nav() {
  const home = useRouterState({ select: (s) => ["/", "/demo", "/docs", "/verify", "/security", "/privacy", "/terms", "/auth", "/pricing", "/about", "/contact", "/readiness"].includes(s.location.pathname) });
  const [email, setEmail] = useState<string | null>(null);
  const qc = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setEmail(s?.user.email ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  async function signOut() {
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  const [platformAdmin, setPlatformAdmin] = useState(false);
  useEffect(() => {
    if (!email) { setPlatformAdmin(false); return; }
    void supabase.from("platform_admins").select("user_id").limit(1).then(({ data }) => setPlatformAdmin(!!data?.length));
  }, [email]);
  const items = email ? [...app.filter((i) => i.to !== "/leads" || platformAdmin), ...pub.slice(1).filter((i) => i.to !== "/demo")] : pub;
  if (home && !email) return <PublicHeader />;
  return (
    <header className={`sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur ${home ? "crest-nav" : ""}`}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
        <Link to="/" aria-label="Montclair LMK Holdings, LLC home" className="flex shrink-0 items-center">
          <img src={logo.url} alt="Montclair LMK Holdings, LLC — DBA Luspa Crest" width={1035} height={252} className="h-11 w-auto object-contain sm:h-14" />
        </Link>
        <nav className="ml-auto flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-card p-1">
          {items.map((i) => <Link key={i.to} to={i.to} activeOptions={{ exact: i.to === "/" }} className={pill} activeProps={active}>{i.label}</Link>)}
        </nav>
        {email && <AalOrgSwitcher />}
        {!email && <Button asChild size="sm" className="rounded-full font-mono font-bold"><Link to="/auth" search={{ redirect: "/admin", mode: "up" }}>Get API Key</Link></Button>}
        {email ? (
          <button onClick={signOut} title={email} className="rounded-full border border-border px-3 py-1.5 font-mono text-xs text-muted-foreground hover:text-foreground">Sign out</button>
        ) : (
          <Link to="/auth" className="rounded-full border border-border px-3 py-1.5 font-mono text-xs text-muted-foreground hover:text-foreground">Sign in</Link>
        )}
      </div>
    </header>
  );
}

// Only show the switcher once the session passed two-step verification (org data needs it).
function AalOrgSwitcher() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const check = () => void supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => setOk(data?.currentLevel === "aal2"));
    check();
    const { data } = supabase.auth.onAuthStateChange(() => check());
    return () => data.subscription.unsubscribe();
  }, []);
  return ok ? <OrgSwitcher /> : null;
}

const publicLinks = [{ to: "/", label: "Platform" }, { to: "/demo", label: "Live Demo" }, { to: "/verify", label: "Verify" }, { to: "/security", label: "Security" }, { to: "/docs", label: "Developers" }, { to: "/pricing", label: "Pricing" }, { to: "/readiness", label: "Readiness" }] as const;

// Buyer-facing header: announcement bar plus a floating rounded bar.
function PublicHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="lk-header sticky top-0 z-40">
      <Link to="/readiness" className="lk-announce">Before agents act, know who is in control. Explore the AI security readiness playbook →</Link>
      <div className="lk-header-wrap">
        <div className="lk-header-bar">
          <Link to="/" aria-label="Montclair LMK Holdings, LLC home" className="flex shrink-0 items-center">
            <img src={logo.url} alt="Montclair LMK Holdings, LLC — DBA Luspa Crest" width={1035} height={252} className="h-10 w-auto object-contain sm:h-12" />
          </Link>
          <nav aria-label="Main" className="lk-header-links">
            {publicLinks.map((i) => <Link key={i.to} to={i.to} activeOptions={{ exact: i.to === "/" }} activeProps={{ className: "lk-header-active" }}>{i.label}</Link>)}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Link to="/auth" className="lk-login">Log in</Link>
            <button type="button" onClick={() => setOpen(true)} className="lk-book">Book a demo</button>
          </div>
        </div>
      </div>
      <DemoModal open={open} onOpenChange={setOpen} />
    </header>
  );
}
