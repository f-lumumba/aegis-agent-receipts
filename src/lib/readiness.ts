/** Self-reported discussion prompts, not an audit or a security risk score. */
export const READINESS_CONTROLS = [
  { id: "gate", title: "Gate actions before execution", question: "Do tool calls wait for an explicit allow decision?", evidence: "Demonstrate an unsafe action denied before its callback runs.", to: "/demo" },
  { id: "scope", title: "Define each agent’s authority", question: "Are operations, targets and spending limits explicitly bounded?", evidence: "Review an agent’s allow-list and an out-of-scope denial.", to: "/docs" },
  { id: "receipt", title: "Keep verifiable decision evidence", question: "Can a reviewer independently verify signed decision records?", evidence: "Verify a signed demo receipt, then change it and check again.", to: "/verify" },
  { id: "stop", title: "Retain human intervention", question: "Can reviewers deny requests and activate an emergency stop?", evidence: "Review approval deadlines, default denial and emergency-stop boundaries.", to: "/security" },
] as const;
export function readinessGaps(confirmed: readonly string[]) {
  return READINESS_CONTROLS.filter(control => !confirmed.includes(control.id));
}
