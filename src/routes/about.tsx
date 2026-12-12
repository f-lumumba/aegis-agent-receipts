import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicFooter } from "@/components/PublicFooter";
const title = "About Luspa Crest — Montclair LMK Holdings, LLC";
const description = "Luspa Crest by Montclair LMK Holdings, LLC: pre-execution security, human oversight and verifiable evidence for autonomous AI agents.";
export const Route = createFileRoute("/about")({
  head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }), component: About,
});
function About() {
  return <main className="lk-home">
    <section className="lk-hero"><div className="lk-shell text-center"><p className="lk-eyebrow">Montclair LMK Holdings, LLC</p><h1 className="lk-title">Autonomy needs<br /><span className="lk-gradient-text">accountability.</span></h1><p className="lk-lead">Luspa Crest is the AI-agent security product of Montclair LMK Holdings, LLC. Its focus is precise: control an agent’s intended action before execution, then preserve the evidence.</p></div></section>
    <section className="lk-light lk-section lk-section-tight"><div className="lk-shell"><div className="lk-heading-center"><p className="lk-kicker">Our product focus</p><h2 className="lk-h2">A decision you can explain.<br />A receipt you can verify.</h2><p className="lk-sub">As AI agents gain access to operational systems, oversight must move from after-the-fact observation to explicit boundaries at the point of action.</p></div>
      <div className="lk-pillars">{[
        ["Explicit authority", "An agent’s scope defines which operations and targets it may access. Out-of-scope actions are denied before policy evaluation."],
        ["Human control", "Policies can require review. Deadlines deny by default, and emergency stops override scopes and policies."],
        ["Inspectable evidence", "Server-signed receipts record decisions. Public verification lets a reviewer inspect integrity without signing in."],
      ].map(([heading, text]) => <article key={heading} className="lk-card"><h3>{heading}</h3><p>{text}</p></article>)}</div>
    </div></section>
    <section className="lk-section"><div className="lk-shell lk-heading-center"><p className="lk-kicker">Direct engagement</p><h2 className="lk-h2">Talk to the company behind the product.</h2><p className="lk-sub">For product evaluations, commercial discussions or security questions, contact the Executive Office of Montclair LMK Holdings, LLC.</p><Button asChild className="lk-btn-primary mt-8 rounded-full"><Link to="/contact">Contact the Executive Office <ArrowRight size={16} /></Link></Button></div></section>
    <PublicFooter />
  </main>;
}
