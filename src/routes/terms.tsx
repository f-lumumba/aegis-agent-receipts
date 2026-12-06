import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: "Terms of Service — Luspa Crest" }, { name: "description", content: "Terms governing use of the Luspa Crest platform." }, { property: "og:title", content: "Terms of Service — Luspa Crest" }, { property: "og:description", content: "Terms for using Luspa Crest." }] }),
  component: () => (
    <LegalPage k="LEGAL" title="Terms of Service" sub="The rules for using Luspa Crest." updated="December 6, 2026">
      <section><h2>The service</h2><p>Luspa Crest checks AI agent actions against your organization's scopes and policies, returns a decision, and issues a signed receipt. It does not execute actions; your systems remain responsible for acting on the decision.</p></section>
      <section><h2>Accounts</h2><p>You are responsible for your account, two-step verification device and agent keys. Keep keys secret and revoke any key you believe is exposed.</p></section>
      <section><h2>Acceptable use</h2><p>Do not attempt to access another organization's data, overload the service, bypass rate limits or use it for unlawful activity.</p></section>
      <section><h2>Your data</h2><p>You own the policies, actions and records you submit. Handling is described in the <a href="/privacy">Privacy Policy</a>.</p></section>
      <section><h2>Assessments</h2><p>Risk scores, authenticity verdicts and compliance mappings support human judgment; they are not legal, audit or certification opinions.</p></section>
      <section><h2>Contact</h2><p>Questions: <a href="mailto:franciscan.lumumba@gmail.com">franciscan.lumumba@gmail.com</a>.</p></section>
    </LegalPage>
  ),
});
