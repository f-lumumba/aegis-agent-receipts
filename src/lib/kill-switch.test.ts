import { describe, expect, it } from "vitest";
import { EMPTY_SCOPE, evaluateScopedAction, killSwitchCheck, type Policy } from "./engine";

const scope = { ...EMPTY_SCOPE, operations: ["sql:SELECT"] as typeof EMPTY_SCOPE.operations, tables: ["orders"] };
const state = (organizationBlocked: boolean, agentBlocked: boolean) => ({ organizationBlocked, agentBlocked });
describe("kill switch precedes all scopes and policies", () => {
  it("blocks every action for a stopped agent", () => {
    for (const task of ["SELECT * FROM orders", "Refund $5,000", "DELETE FROM customers", "GET /v1/orders", "read logs/app.log"]) {
      const result = evaluateScopedAction(task, scope, [], state(false, true));
      expect(result.decision).toBe("block");
      expect(result.checks.map((c) => c.policyId)).toEqual(["kill_switch"]);
    }
  });
  it("blocks all agents even when their individual switches are restored", () => {
    expect(evaluateScopedAction("SELECT * FROM orders", scope, [], state(true, false)).decision).toBe("block");
  });
  it("does not stop an unaffected agent", () => {
    expect(evaluateScopedAction("SELECT * FROM orders", scope, [], state(false, false)).decision).toBe("allow");
  });
  it("does not evaluate policies while stopped", () => {
    const policy: Policy = { get rule(): Policy["rule"] { throw new Error("policy must not run"); }, enabled: true, id: "p", name: "allow" };
    expect(evaluateScopedAction("SELECT * FROM orders", scope, [policy], state(false, true)).decision).toBe("block");
  });
  it("restoring a switch cannot override default-deny scopes", () => {
    expect(evaluateScopedAction("SELECT * FROM orders", EMPTY_SCOPE, [], state(false, false)).decision).toBe("block");
  });
  it("organization stop takes priority over agent stop", () => {
    expect(killSwitchCheck(state(true, true))?.detail).toBe("Kill switch active: all agents blocked");
  });
});