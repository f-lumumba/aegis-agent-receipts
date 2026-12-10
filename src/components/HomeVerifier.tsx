import { Link } from "@tanstack/react-router";
import { ArrowUpRight, FileSearch, ShieldCheck } from "lucide-react";
import { AuthenticityScanner } from "@/components/AuthenticityScanner";
import { Button } from "@/components/ui/button";

export function HomeVerifier() {
  return (
    <section id="verify" className="home-verifier scroll-mt-20" aria-labelledby="home-verifier-title">
      <div className="crest-shell">
        <div className="home-verifier-heading">
          <div>
            <p className="crest-eyebrow"><FileSearch size={15} /> INSTANT EVIDENCE / BROWSER-LOCAL ANALYSIS</p>
            <h2 id="home-verifier-title" className="crest-heading">Verify in five seconds.<br /><span className="text-primary">No sign-up.</span></h2>
          </div>
          <div className="max-w-md">
            <p>Generate a fresh signed AI agent receipt, try a tampered one, or paste your own Montclair LMK Holdings, LLC receipt. Structural signals and receipt cryptography are checked in this browser; the artifact is not uploaded.</p>
            <p className="mt-3 flex gap-2 text-xs text-muted-foreground"><ShieldCheck size={15} className="shrink-0 text-accent" />Authenticity signals support review; they do not prove legal authenticity on their own.</p>
          </div>
        </div>
        <AuthenticityScanner agentOnly />
        <div className="home-verifier-footer">
          <p>For deployment-key matching, chain validation and document or email forensics, use the full verifier.</p>
          <Button asChild variant="outline" className="crest-outline rounded-full"><Link to="/verify">Open full verifier <ArrowUpRight size={15} /></Link></Button>
        </div>
      </div>
    </section>
  );
}
