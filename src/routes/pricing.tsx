import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoModal } from "@/components/DemoModal";
import { PublicFooter } from "@/components/PublicFooter";

const title = "Pricing — Luspa Crest";
const description = "Contact Montclair LMK Holdings, LLC for Luspa Crest pricing. Explore the public demo and discuss your agent-security requirements.";
export const Route = createFileRoute("/pricing")({
  head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Pricing,
});

function Pricing() {
  const [open, setOpen] = useState(false);
  return <main className="lk-home">
    <section className="lk-hero"><div className="lk-shell text-center">
      <p className="lk-eyebrow">Pricing</p><h1 className="lk-title">Control built around<br /><span className="lk-gradient-text">your agents.</span></h1>
      <p className="lk-lead">Explore the engine first. Then discuss the actions, systems and review requirements your team needs to protect.</p>
    </div></section>
    <section className="lk-light lk-section lk-section-tight"><div className="lk-shell lk-buyer-grid">
      <article className="lk-card lk-buyer-card"><p className="lk-kicker">Explore the product</p><h2 className="lk-h2">Start with the evidence.</h2><p>Try simulated actions and inspect a signed demo receipt without creating an account. The public demo does not execute actions.</p>
        <ul className="lk-buyer-list">{["Preloaded and custom simulated actions", "Allow, block and approval decisions", "Independently verifiable demo receipts"].map(text => <li key={text}><Check size={18} aria-hidden="true" />{text}</li>)}</ul>
        <Button asChild className="lk-btn-primary rounded-full"><Link to="/demo">Try Live Demo <ArrowRight size={16} /></Link></Button>
      </article>
      <article className="lk-card lk-buyer-card"><p className="lk-kicker">For your organization</p><h2 className="lk-h2">Contact for pricing.</h2><p>No public rate card is listed. Share your intended use so we can discuss scope and pricing directly.</p>
        <ul className="lk-buyer-list">{["Agent count and expected action volume", "Systems, tables and spending boundaries", "Reviewer workflow and security requirements"].map(text => <li key={text}><Check size={18} aria-hidden="true" />{text}</li>)}</ul>
        <Button className="lk-btn-primary rounded-full" onClick={() => setOpen(true)}>Discuss pricing <ArrowRight size={16} /></Button>
        <p className="lk-buyer-note">Opens our demo enquiry form. Mention your pricing requirements in the use-case field.</p>
      </article>
    </div></section>
    <section className="lk-section lk-section-tight"><div className="lk-shell lk-heading-center"><p className="lk-kicker">Before you decide</p><h2 className="lk-h2">Inspect the control boundary.</h2><p className="lk-sub">The Check API evaluates actions; your integration executes only an allowed action. A pending approval is not permission to execute.</p><Button asChild variant="outline" className="lk-btn-ghost mt-8 rounded-full"><Link to="/security">Read security architecture <ArrowRight size={16} /></Link></Button></div></section>
    <PublicFooter /><DemoModal open={open} onOpenChange={setOpen} />
  </main>;
}
