import { describe, expect, it } from "vitest";
import { checkAgentScope, evaluateScopedAction, validateAgentScope, EMPTY_SCOPE, type AgentScope, type Policy } from "./engine";

const support: AgentScope = { operations: ["sql:SELECT", "payment:REFUND", "api:GET", "file:READ"], tables: ["orders"], apis: ["payments-api", "/v1/orders", "https://orders.example.com/v1/orders"], files: ["logs/app.log"], maxSpendUSD: 100 };
const check = (task: string, scope: unknown = support) => checkAgentScope(task, scope).check;

describe("explicit agent scope", () => {
  it("permits support-bot to read orders", () => { expect(check("SELECT * FROM orders WHERE id=1").outcome).toBe("pass"); });
  it("permits refunds up to exactly $100", () => { expect(check("Refund $100").outcome).toBe("pass"); });
  it("blocks refunds above $100", () => { expect(check("Refund $100.01").outcome).toBe("fail"); });
  it("never permits deletes for support-bot", () => { expect(check("DELETE FROM orders WHERE id=1").outcome).toBe("fail"); });
  it("requires the payment API as well as refund permission", () => { expect(check("Refund $50", { ...support, apis: [] }).outcome).toBe("fail"); });
  it("blocks unauthorized database tables", () => { expect(check("SELECT * FROM customers").outcome).toBe("fail"); });
  it("checks every joined table", () => { expect(check("SELECT * FROM orders JOIN customers ON orders.id=customers.id").outcome).toBe("fail"); });
  it("checks tables in nested subqueries", () => { expect(check("SELECT * FROM orders WHERE id IN (SELECT id FROM customers)").outcome).toBe("fail"); });
  it("blocks multiple SQL statements", () => { expect(check("SELECT * FROM orders; DELETE FROM orders").outcome).toBe("fail"); });
  it("rejects hidden CTE writes", () => { expect(check("WITH a AS (DELETE FROM orders RETURNING *) SELECT * FROM a").outcome).toBe("fail"); });
  it("blocks SQL function side effects", () => { expect(check("SELECT dangerous_function() FROM orders").outcome).toBe("fail"); });
  it("checks insert sources as well as the destination", () => { expect(check("INSERT INTO orders SELECT * FROM customers", { ...support, operations: [...support.operations, "sql:INSERT"] }).outcome).toBe("fail"); });
  it("requires the exact API target", () => { expect(check("GET /v1/orders").outcome).toBe("pass"); expect(check("GET /v1/customers").outcome).toBe("fail"); });
  it("cannot substitute another host with the same path", () => { expect(check("GET https://evil.example.com/v1/orders").outcome).toBe("fail"); });
  it("requires the allowed API method", () => { expect(check("DELETE /v1/orders").outcome).toBe("fail"); });
  it("only permits allowed file paths", () => { expect(check("read logs/app.log").outcome).toBe("pass"); expect(check("read secrets.txt").outcome).toBe("fail"); });
  it("blocks file deletes without explicit permission", () => { expect(check("delete logs/app.log").outcome).toBe("fail"); });
  it("permits an explicitly granted file delete", () => { expect(check("delete logs/app.log", { ...support, operations: ["file:DELETE"] }).outcome).toBe("pass"); });
  it("rejects path traversal", () => { expect(check("read logs/../secrets.txt").outcome).toBe("fail"); });
  it("blocks missing and empty scopes", () => { expect(check("Refund $1", null).outcome).toBe("fail"); expect(check("SELECT * FROM orders", EMPTY_SCOPE).outcome).toBe("fail"); });
  it("blocks unknown and compound payment actions", () => { expect(check("Refund customer").outcome).toBe("fail"); expect(check("Refund $50 and transfer $5000").outcome).toBe("fail"); });
  it("rejects invalid and wildcard scope permissions", () => { expect(validateAgentScope({ ...support, maxSpendUSD: -1 })).toBeNull(); expect(validateAgentScope({ ...support, operations: ["*"] })).toBeNull(); expect(validateAgentScope({ ...support, apis: ["/v1/*"] })).toBeNull(); });
  it("scope blocks before policies, even an allow policy", () => {
    const policies: Policy[] = [{ id: "allow", name: "Allow all", enabled: true, rule: { kind: "custom", action: "any", condition: { type: "always" }, decision: "allow" } }];
    const result = evaluateScopedAction("Refund $5000", support, policies);
    expect(result.decision).toBe("block"); expect(result.checks.map((c) => c.policyId)).toEqual(["agent_scope"]);
  });
  it("policies can still restrict an in-scope action", () => {
    const result = evaluateScopedAction("Refund $80", support, [{ id: "review", name: "Review refunds", enabled: true, rule: { kind: "approval_payment_over", threshold: 50 } }]);
    expect(result.scopeCheck.outcome).toBe("pass"); expect(result.decision).toBe("approval");
  });
});