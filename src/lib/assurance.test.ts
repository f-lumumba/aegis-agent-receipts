import { describe, expect, it } from "vitest";
import { summarize, type AssuranceEvent } from "./assurance";
const ev = (p: Partial<AssuranceEvent>): AssuranceEvent => ({ decision: "allow", status: "done", risk: 10, risk_level: "low", agent_id: "a", simulated: false, decided_by: null, reviewer_email: null, violations: [], reasons: [], created_at: "2026-01-01", ...p });
describe("assurance summary", () => {
  it("counts interventions, reviews and injections only from recorded events", () => {
    const s = summarize([ev({}), ev({ decision: "block", risk: 90, risk_level: "critical", violations: ["no-delete"], reasons: ["Possible injection"] }), ev({ decision: "approval", decided_by: "u1", agent_id: "b" }), ev({ decision: "approval", status: "denied" })], 4);
    expect(s).toMatchObject({ total: 4, allowed: 1, blocked: 1, approvalRequired: 2, humanReviewed: 1, expiredDenied: 1, injectionFlags: 1, highRisk: 1, interventionRate: 75, agents: 2, receipts: 4 });
    expect(s.topViolations).toEqual([["no-delete", 1]]);
  });
  it("reports zero on an empty period instead of inventing figures", () => {
    expect(summarize([], 0)).toMatchObject({ total: 0, interventionRate: 0, avgRisk: 0, from: null });
  });
});
