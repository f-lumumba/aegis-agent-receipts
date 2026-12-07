// Pure, evidence-only metrics for the Executive Assurance Deck. Every figure is counted from recorded events/receipts.
export interface AssuranceEvent {
  decision: string; status: string; risk: number; risk_level: string; agent_id: string; simulated: boolean;
  decided_by: string | null; reviewer_email: string | null; violations: unknown; reasons: unknown; created_at: string;
}
export interface AssuranceSummary {
  total: number; allowed: number; blocked: number; approvalRequired: number; humanReviewed: number; expiredDenied: number;
  pending: number; injectionFlags: number; avgRisk: number; highRisk: number; interventionRate: number; agents: number;
  receipts: number; from: string | null; to: string | null; topViolations: [string, number][];
}
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function summarize(events: AssuranceEvent[], receipts: number): AssuranceSummary {
  const viol: Record<string, number> = {};
  let blocked = 0, approvalRequired = 0, humanReviewed = 0, expiredDenied = 0, pending = 0, injectionFlags = 0, highRisk = 0, riskSum = 0;
  for (const e of events) {
    if (e.decision === "block") blocked++;
    if (e.decision === "approval") approvalRequired++;
    if (e.decision === "approval" && e.decided_by) humanReviewed++;
    if (e.decision === "approval" && e.status === "denied" && !e.decided_by) expiredDenied++; // default-deny at deadline
    if (e.status === "pending") pending++;
    if (list(e.reasons).some((r) => /injection/i.test(r))) injectionFlags++;
    if (e.risk_level === "high" || e.risk_level === "critical") highRisk++;
    riskSum += e.risk;
    for (const v of list(e.violations)) viol[v] = (viol[v] ?? 0) + 1;
  }
  const total = events.length;
  const times = events.map((e) => e.created_at).sort();
  return {
    total, allowed: total - blocked - approvalRequired, blocked, approvalRequired, humanReviewed, expiredDenied, pending, injectionFlags,
    avgRisk: total ? Math.round(riskSum / total) : 0, highRisk,
    interventionRate: total ? Math.round(((blocked + approvalRequired) / total) * 1000) / 10 : 0,
    agents: new Set(events.map((e) => e.agent_id)).size, receipts,
    from: times[0] ?? null, to: times[times.length - 1] ?? null,
    topViolations: Object.entries(viol).sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
}
