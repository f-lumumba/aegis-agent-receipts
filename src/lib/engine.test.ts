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
