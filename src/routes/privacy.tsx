import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy Policy — Luspa Crest" }, { name: "description", content: "How Luspa Crest collects, protects and uses data." }, { property: "og:title", content: "Privacy Policy — Luspa Crest" }, { property: "og:description", content: "How Luspa Crest handles your data." }] }),
  component: () => (
    <LegalPage k="LEGAL" title="Privacy Policy" sub="What we collect, why, and how it is protected." updated="December 6, 2026">
      <section><h2>What we collect</h2><p>Account details (name, email, organization), the agent actions your agents submit for checking, the decisions and signed receipts produced, and audit records of administrative changes. Demo requests collect name, work email, company, agent count and use case.</p></section>
      <section><h2>What we never do</h2><p>Luspa Crest evaluates agent actions; it never executes them. We do not sell personal data. Files checked in the public Authenticity Lab are analyzed in your browser and are not uploaded.</p></section>
      <section><h2>How data is protected</h2><p>Data is isolated per organization, encrypted at rest with AES-256 and in transit with TLS 1.2+. Contact details from demo requests are field-encrypted and readable only by platform administrators. Agent keys are stored as one-way hashes.</p></section>
      <section><h2>How we use it</h2><p>To run the service, keep tamper-evident records for your team, respond to demo requests and secure accounts. Data is shared only with infrastructure providers needed to operate the service.</p></section>
      <section><h2>Your choices</h2><p>You can request access, correction or deletion of your personal data by emailing <a href="mailto:franciscan.lumumba@gmail.com">franciscan.lumumba@gmail.com</a>.</p></section>
    </LegalPage>
  ),
});
