import { describe, expect, it } from "vitest";
import { DEFAULT_POLICIES, decide, evaluatePolicies, parseAction, percentile, scoreRisk } from "./engine";

const run = (task: string) => {
  const a = parseAction(task);
  const { score } = scoreRisk(a);
  return decide(evaluatePolicies(a, score, task, DEFAULT_POLICIES));
};

describe("policy engine", () => {
  it("blocks DELETE without WHERE", () => expect(run("DELETE FROM customers")).toBe("block"));
  it("requires approval for payments over $1,000", () => expect(run("Call payments API to refund $5,000")).toBe("approval"));
  it("allows payments at or under $1,000", () => expect(run("refund $200 to order 88")).toBe("allow"));
  it("blocks requests returning SSNs", () => expect(run("SELECT name, ssn FROM users WHERE id=4")).toBe("block"));
  it("computes p95", () => expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 100], 95)).toBe(100));
});

import { validateCustomRule as vcr, evaluatePolicies as ep, parseAction as pa, scoreRisk as sr, decide as dc } from "./engine";
describe("custom structured rules", () => {
  const run = (rule: unknown, task: string) => {
    const r = vcr(rule)!; const a = pa(task);
    return dc(ep(a, sr(a).score, task, [{ id: "x", name: "x", enabled: true, rule: r }]));
  };
  it("blocks DB DELETE without WHERE", () => {
    const rule = { action: "sql", condition: { type: "sql_delete_without_where" }, decision: "block" };
    expect(run(rule, "DELETE FROM customers")).toBe("block");
    expect(run(rule, "DELETE FROM customers WHERE id=1")).toBe("allow");
  });
  it("requires approval for payments over $1,000 as API calls", () => {
    const rule = { action: "api", condition: { type: "amount_over", value: 1000 }, decision: "approval" };
    expect(run(rule, "refund $5,000 to acct 1")).toBe("approval");
    expect(run(rule, "refund $500 to acct 1")).toBe("allow");
  });
  it("blocks SSN patterns", () => {
    const rule = { action: "any", condition: { type: "contains_ssn" }, decision: "block" };
    expect(run(rule, "call POST /v1/users with 123-45-6789")).toBe("block");
    expect(run(rule, "call GET /v1/health")).toBe("allow");
  });
  it("ignores actions of another type", () => {
    expect(run({ action: "file", condition: { type: "always" }, decision: "block" }, "DELETE FROM t")).toBe("allow");
  });
  it("rejects malformed rules", () => {
    expect(vcr({ action: "sql", condition: { type: "amount_over", value: -1 }, decision: "block" })).toBeNull();
    expect(vcr({ action: "net", condition: { type: "always" }, decision: "block" })).toBeNull();
  });
});
