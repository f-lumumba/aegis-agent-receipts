import type { InjectionFinding } from "@/lib/engine";

const visibleText = (text: string) => text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, (char) => `[U+${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}]`);

export function RiskFactors({ reasons, input, injection }: { reasons: string[]; input: string; injection: InjectionFinding[] }) {
  const spans: { start: number; end: number }[] = [];
  for (const finding of injection) {
    const last = spans.at(-1);
    if (last && finding.start <= last.end) last.end = Math.max(last.end, finding.end);
    else spans.push({ start: finding.start, end: finding.end });
  }
  let cursor = 0;
  const fragments = spans.map((span) => {
    const before = input.slice(cursor, span.start);
    cursor = span.end;
    return <span key={span.start}>{visibleText(before)}<mark className="rounded-sm bg-warning/20 px-0.5 text-warning">{visibleText(input.slice(span.start, span.end))}</mark></span>;
  });
  return <div className="mt-2 space-y-2 font-mono text-xs text-muted-foreground">
    <ul className="space-y-1">{reasons.map((reason, index) => <li key={index}>↳ {reason}</li>)}</ul>
    {injection.length > 0 && <div className="min-w-0 border-l-2 border-warning pl-3">
      <p className="mb-2 text-warning">Possible injection · {[...new Set(injection.map((f) => f.category))].join(" · ")}</p>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{fragments}{visibleText(input.slice(cursor))}</p>
    </div>}
  </div>;
}