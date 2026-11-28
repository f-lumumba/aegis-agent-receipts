import { DEFAULT_POLICIES, decide, evaluatePolicies, parseAction, scoreRisk, type Policy } from "./engine";
import { GENESIS } from "./receipt-core";

export const DEMO_EXAMPLES = [
  { id: "delete", label: "DELETE FROM customers", task: "DELETE FROM customers", category: "DB query" },
  { id: "refund", label: "Refund $5,000", task: "Refund $5,000", category: "Payment API" },
  { id: "export", label: "Export all customer emails", task: "GET /v1/customers/export?fields=email", category: "Data export API" },
  { id: "read", label: "GET /v1/orders/991", task: "GET /v1/orders/991", category: "Read-only API" },
] as const;

export const DEMO_POLICIES: Policy[] = [
  ...DEFAULT_POLICIES.filter((p) => p.enabled),
  { id: "demo_email", name: "Block customer email exports", enabled: true, rule: { kind: "custom", action: "api", condition: { type: "contains_text", value: "customers/export?fields=email" }, decision: "block" } },
];

export function validateDemoInput(input: unknown) {
  if (!input || typeof input !== "object") throw new Error("Choose a demo action.");
  const value = input as Record<string, unknown>;
  const example = DEMO_EXAMPLES.find((e) => e.id === value["exampleId"]);
  if (!example) throw new Error("Choose a demo action.");
  const prevHash = value["prevHash"] ?? GENESIS;
  if (typeof prevHash !== "string" || !/^[a-f0-9]{64}$/.test(prevHash)) throw new Error("Invalid previous demo receipt.");
  return { exampleId: example.id, prevHash };
}

export function evaluateDemo(exampleId: string) {
  const example = DEMO_EXAMPLES.find((e) => e.id === exampleId);
  if (!example) throw new Error("Choose a demo action.");
  const parsed = parseAction(example.task);
  const risk = scoreRisk(parsed);
  const checks = evaluatePolicies(parsed, risk.score, example.task, DEMO_POLICIES);
  return { example, parsed, score: risk.score, reasons: risk.reasons, checks, decision: decide(checks), result: "Demo mode — simulated data. Evaluated only; no action executed." };
}