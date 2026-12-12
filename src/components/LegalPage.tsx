import type { ReactNode } from "react";
import { PageHead } from "@/components/kit";

export function LegalPage({ k, title, sub, updated, children }: { k: string; title: string; sub: string; updated: string; children: ReactNode }) {
  return (
    <main className="lk-page mx-auto max-w-3xl px-4 py-10">
      <PageHead k={k} title={title} sub={sub} />
      <p className="mb-8 font-mono text-xs text-muted-foreground">Last updated {updated}</p>
      <div className="space-y-6 text-sm leading-relaxed text-muted-foreground [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-foreground [&_a]:text-primary [&_a]:underline">{children}</div>
    </main>
  );
}
