import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHead } from "@/components/kit";
import { AuthenticityScanner } from "@/components/AuthenticityScanner";

export const Route = createFileRoute("/authenticity")({
  head: () => ({ meta: [
    { title: "Authenticity Check — Montclair LMK Holdings, LLC" },
    { name: "description", content: "Drop a PDF receipt, payment screenshot, email or signed receipt and get a forgery verdict with the evidence behind it. Runs in your browser." },
    { property: "og:title", content: "Authenticity Check — Montclair LMK Holdings, LLC" },
    { property: "og:description", content: "Document, receipt and email forgery triage: edit traces, broken checksums, spoofed senders, hidden instructions." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: AuthenticityPage,
});

const CHECKS = [
  ["Edit traces", "Producer and metadata strings that name an image or PDF editor, Photoshop resource blocks, XMP edit histories and ancestor documents."],
  ["Byte-level tampering", "PNG chunk checksums, PDF cross-reference offsets, object counts, appended data past the end of the file and RIFF size mismatches."],
  ["Sender identity", "SPF, DKIM and DMARC verdicts, Reply-To and envelope redirection, brand look-alike domains, hop timestamps and Message-ID gaps."],
  ["Payload and intent", "Hidden link destinations, double extensions, executable attachments, payment-pressure language and prompt-injection phrases aimed at AI readers."],
];

function AuthenticityPage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex items-center gap-2 border-y border-accent/40 bg-accent/10 px-4 py-3 font-mono text-xs text-accent">
        <ShieldCheck className="h-4 w-4 shrink-0" />Local analysis — the artifact never leaves this browser.
      </div>
      <PageHead k="FORENSICS" title="Authenticity check" sub="Put a document, receipt, payment screenshot or email in. Montclair LMK Holdings, LLC reads what the file says about itself and returns a verdict with the evidence." />
      <AuthenticityScanner />

      <section className="mt-10">
        <p className="font-mono text-xs text-accent">// WHAT IT READS</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {CHECKS.map(([t, d]) => (
            <div key={t} className="rounded-lg border border-border bg-card p-4">
              <h3 className="font-mono text-sm font-bold uppercase tracking-widest">{t}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border py-6">
        <p className="text-lg font-bold">Same engine, on every agent action.</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="rounded-full font-mono"><Link to="/demo">Try Live Demo</Link></Button>
          <Button asChild className="rounded-full font-mono"><Link to="/auth" search={{ redirect: "/forensics", mode: "up" }}>Sign up free<ArrowRight /></Link></Button>
        </div>
      </div>
    </main>
  );
}
