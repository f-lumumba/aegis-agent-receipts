import { describe, expect, it } from "vitest";
import { readinessGaps } from "./readiness";
describe("Self-reported readiness checklist", () => {
  it("keeps every unconfirmed control open by default", () => {
    expect(readinessGaps([]).map(c => c.id)).toEqual(["gate", "scope", "receipt", "stop"]);
  });
  it("removes only explicitly confirmed controls from the discussion list", () => {
    expect(readinessGaps(["gate", "receipt", "unknown"] ).map(c => c.id)).toEqual(["scope", "stop"]);
  });
  it("has no open prompts when all four controls are confirmed", () => {
    expect(readinessGaps(["gate", "scope", "receipt", "stop"])).toEqual([]);
  });
});
