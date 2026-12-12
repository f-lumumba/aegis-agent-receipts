import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoModal } from "@/components/DemoModal";
import { ContactEmail } from "@/components/ContactEmail";
import { PublicFooter } from "@/components/PublicFooter";
const title = "Contact — Luspa Crest | Montclair LMK Holdings, LLC";
const description = "Contact Montclair LMK Holdings, LLC for Luspa Crest demos, pricing and security questions at office@montclairlmk.com.";
export const Route = createFileRoute("/contact")({
  head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }), component: Contact,
});
function Contact() {
  const [open, setOpen] = useState(false);
  return <main className="lk-home">
    <section className="lk-hero"><div className="lk-shell text-center"><p className="lk-eyebrow">Contact</p><h1 className="lk-title">Let’s discuss<br /><span className="lk-gradient-text">your control layer.</span></h1><p className="lk-lead">Product evaluation, pricing or security review — connect directly with Montclair LMK Holdings, LLC.</p></div></section>
    <section className="lk-light lk-section lk-section-tight"><div className="lk-shell lk-buyer-grid">
      <article className="lk-card lk-buyer-card"><p className="lk-kicker">Product & pricing</p><h2 className="lk-h2">Request a conversation.</h2><p>Tell us what your agents do, what they can access and which actions need human oversight.</p><Button className="lk-btn-primary mt-8 rounded-full" onClick={() => setOpen(true)}>Book a demo <ArrowRight size={16} /></Button><p className="lk-buyer-note">Use the enquiry form for demo and pricing discussions. Do not include credentials or private customer data.</p></article>
      <article className="lk-card lk-buyer-card"><p className="lk-kicker">Executive Office</p><h2 className="lk-h2">Send a direct message.</h2><p>For security questions, commercial discussions and company enquiries.</p><ContactEmail className="lk-contact-address">office@montclairlmk.com</ContactEmail><p className="lk-buyer-note">Choose Gmail, Outlook, your email app, or copy the address. You review and send the message from your own account.</p></article>
    </div></section>
    <section className="lk-section lk-section-tight"><div className="lk-shell lk-heading-center"><p className="lk-kicker">Explore first</p><h2 className="lk-h2">See what happens before an action runs.</h2><div className="mt-8 flex flex-wrap justify-center gap-3"><Button asChild className="lk-btn-primary rounded-full"><Link to="/demo">Try Live Demo <ArrowRight size={16} /></Link></Button><Button asChild variant="outline" className="lk-btn-ghost rounded-full"><Link to="/docs">Read the docs</Link></Button></div></div></section>
    <PublicFooter /><DemoModal open={open} onOpenChange={setOpen} />
  </main>;
}
