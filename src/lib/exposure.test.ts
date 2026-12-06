import { describe, expect, it } from "vitest";
import { calculateExposure } from "./exposure";

const inputs = { agents: 5, actionsPerAgent: 1000, incidentPercent: 0.1, costPerIncident: 100 };

describe("buyer-supplied exposure scenarios", () => {
  it("uses agent count and per-agent monthly volume", () => {
    expect(calculateExposure(inputs)?.monthlyActions).toBe(5000);
  });
  it("uses the supplied incident percentage without a hidden risk multiplier", () => {
    expect(calculateExposure(inputs)?.monthlyIncidents).toBe(5);
  });
  it("multiplies assumed incidents by supplied cost and annualizes by 12", () => {
    expect(calculateExposure(inputs)).toMatchObject({ monthlyExposure: 500, annualExposure: 6000 });
  });
  it("supports a zero incident assumption", () => {
    expect(calculateExposure({ ...inputs, incidentPercent: 0 })?.annualExposure).toBe(0);
  });
  it("rejects invalid, fractional counts and nonfinite inputs", () => {
    for (const patch of [{ agents: 0 }, { agents: 1.5 }, { actionsPerAgent: -1 }, { incidentPercent: 101 }, { incidentPercent: -1 }, { costPerIncident: -1 }, { costPerIncident: Infinity }]) {
      expect(calculateExposure({ ...inputs, ...patch })).toBeNull();
    }
  });
});