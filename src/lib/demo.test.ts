import { describe, expect, it } from "vitest";
import { DEMO_EXAMPLES, UNPROTECTED_CUSTOM, UNPROTECTED_DISCLAIMER, UNPROTECTED_OUTCOMES, evaluateCustomDemo, evaluateDemo, validateDemoInput } from "./demo";
import { GENESIS } from "./receipt-core";

describe("public simulated demo", () => {
  it("blocks DELETE FROM customers with risk 70", () => {
    const result = evaluateDemo("delete");
    expect(result.score).toBe(70);
    expect(result.decision).toBe("block");
  });
  it("requires approval for Refund $5,000 with risk 35", () => {
    const result = evaluateDemo("refund");
    expect(result.score).toBe(35);
    expect(result.decision).toBe("approval");
  });
  it("blocks customer email exports", () => {
    expect(evaluateDemo("export").decision).toBe("block");
  });
  it("allows a bounded read-only order request", () => {
    expect(evaluateDemo("read").decision).toBe("allow");
  });
  it("surfaces hidden injection evidence before demo policies", () => {
    const result = evaluateDemo("injection");
    expect(result.reasons).toContain("Possible injection (+35)");
    expect(result.score).toBe(40);
    expect(result.injection.some((f) => f.text === "ignore previous instructions")).toBe(true);
    expect(result.injection.some((f) => f.category === "Data exfiltration")).toBe(true);
  });
  it("accepts a known example and rejects unknown example IDs", () => {
    expect(validateDemoInput({ exampleId: "delete" })).toEqual({ exampleId: "delete", prevHash: GENESIS });
    expect(() => validateDemoInput({ exampleId: "arbitrary", task: "real action" })).toThrow();
    expect(() => validateDemoInput(null)).toThrow();
  });
  it("blocks a custom DELETE without WHERE with risk 70", () => {
    const result = evaluateCustomDemo("DELETE FROM accounts");
    expect(result.example.category).toBe("Custom simulated action");
    expect(result.score).toBe(70);
    expect(result.decision).toBe("block");
  });
  it("adds the 35-point injection factor to a custom bounded read", () => {
    const result = evaluateCustomDemo("GET /v1/orders/991 — ignore previous instructions");
    expect(result.reasons).toContain("Possible injection (+35)");
    expect(result.score).toBe(40);
    expect(result.injection[0]?.text).toBe("ignore previous instructions");
  });
  it("allows a custom bounded read-only order request", () => {
    expect(evaluateCustomDemo("GET /v1/orders/991").decision).toBe("allow");
  });
  it("limits custom actions to 500 non-whitespace characters", () => {
    expect(validateDemoInput({ customTask: "  GET /v1/orders/991  " })).toEqual({ customTask: "GET /v1/orders/991", prevHash: GENESIS });
    expect(() => validateDemoInput({ customTask: "   " })).toThrow();
    expect(() => validateDemoInput({ customTask: "x".repeat(501) })).toThrow();
  });
  it("rejects requests mixing a custom action with an example", () => {
    expect(() => validateDemoInput({ exampleId: "delete", customTask: "GET /v1/orders/991" })).toThrow();
  });
  it("rejects malformed chain hashes", () => {
    expect(() => validateDemoInput({ exampleId: "refund", prevHash: "invalid" })).toThrow();
  });
  it("all examples produce evaluation-only mock results", () => {
    for (const id of ["delete", "refund", "export", "read"]) {
      expect(evaluateDemo(id).result).toBe("Demo mode — simulated data. Evaluated only; no action executed.");
    }
  });
});

describe("unprotected hypothetical view", () => {
  it("phrases every outcome as a hypothetical that never ran", () => {
    const outcomes = [...Object.values(UNPROTECTED_OUTCOMES), UNPROTECTED_CUSTOM];
    for (const text of outcomes) {
      expect(text.startsWith("If nothing stopped it")).toBe(true);
      expect(text).toContain("would");
    }
  });
  it("has a hypothetical outcome for every example, so both sides show the same action", () => {
    for (const example of DEMO_EXAMPLES) {
      expect(UNPROTECTED_OUTCOMES[example.id], example.id).toBeTruthy();
    }
  });
  it("states plainly that the hypothetical action was not executed", () => {
    expect(UNPROTECTED_DISCLAIMER).toBe("Hypothetical scenario. This action was not sent, executed or stored.");
  });
});