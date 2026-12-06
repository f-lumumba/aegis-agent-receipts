export type ExposureInputs = {
  agents: number;
  actionsPerAgent: number;
  incidentPercent: number;
  costPerIncident: number;
};

// A financial scenario, not the security engine's risk score or a loss prediction.
export function calculateExposure(input: ExposureInputs) {
  const { agents, actionsPerAgent, incidentPercent, costPerIncident } = input;
  if (![agents, actionsPerAgent, incidentPercent, costPerIncident].every(Number.isFinite)
    || !Number.isInteger(agents) || agents < 1 || agents > 1_000_000
    || !Number.isInteger(actionsPerAgent) || actionsPerAgent < 0 || actionsPerAgent > 1_000_000_000
    || incidentPercent < 0 || incidentPercent > 100
    || costPerIncident < 0 || costPerIncident > 1_000_000_000) return null;
  const monthlyActions = agents * actionsPerAgent;
  const monthlyIncidents = monthlyActions * incidentPercent / 100;
  const monthlyExposure = monthlyIncidents * costPerIncident;
  return { monthlyActions, monthlyIncidents, monthlyExposure, annualExposure: monthlyExposure * 12 };
}