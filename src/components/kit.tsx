import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Decision, RiskLevel } from "@/lib/engine";

export function Panel({ title, right, children, className }: { title?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-lg border border-border bg-card", className)}>
      {title && (
        <div className="flex items-center justify-between border-b border-border px-4 py-2">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{title}</h2>
          {right}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}
export function Pill({ active, onClick, children }: { active?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className={cn("rounded-full border px-3 py-1 font-mono text-xs transition-colors", active ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
      {children}
    </button>
  );
}
export function DecisionTag({ d }: { d: Decision | "denied" }) {
  const map = { allow: "text-accent border-accent/40", block: "text-destructive border-destructive/40", approval: "text-warning border-warning/40", denied: "text-destructive border-destructive/40" };
  return <span className={cn("rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase", map[d])}>{d === "approval" ? "needs approval" : d}</span>;
}
export function RiskTag({ level, score }: { level: RiskLevel; score: number }) {
  const map = { low: "text-accent", medium: "text-primary", high: "text-warning", critical: "text-destructive" };
  return <span className={cn("font-mono text-xs", map[level])}>{score.toString().padStart(3, " ")} {level}</span>;
}
export function SimBadge() {
  return <span className="rounded border border-warning/40 px-1.5 py-0.5 font-mono text-[10px] uppercase text-warning">Simulated data</span>;
}
export function PageHead({ k, title, sub }: { k: string; title: string; sub: string }) {
  return (
    <div className="mb-6">
      <p className="font-mono text-xs text-accent">// {k}</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{sub}</p>
    </div>
  );
}
