import { useSyncExternalStore } from "react";
import { DEFAULT_POLICIES, type Decision, type Policy, type ActionType, type RiskLevel } from "./engine";
import type { Receipt } from "./receipt-core";

export interface AgentEvent {
  id: string; ts: number; agentId: string; task: string; type: ActionType; risk: number; level: RiskLevel;
  decision: Decision; latencyMs: number; violations: string[]; simulated: boolean; status: "done" | "pending" | "denied";
}
export interface AuditEntry { id: string; ts: number; actor: string; action: string; detail: string }
interface State { events: AgentEvent[]; receipts: Receipt[]; policies: Policy[]; audit: AuditEntry[] }

const KEY = "aegiscore.v1";
const AGENTS = ["agt_billing_07", "agt_support_12", "agt_dataops_03", "agt_devops_21"];
const SAMPLES: [string, ActionType][] = [
  ["SELECT * FROM orders WHERE id=991", "sql"], ["refund $120 to order 4412", "payment"], ["DELETE FROM sessions", "sql"],
  ["GET /v1/customers/88", "api"], ["refund $7,800 to acct 22", "payment"], ["read logs/app.log", "file"], ["SELECT ssn FROM users WHERE id=2", "sql"],
];

function seedEvents(): AgentEvent[] {
  const now = Date.now();
  return Array.from({ length: 24 }, (_, i) => {
    const [task, type] = SAMPLES[i % SAMPLES.length]!;
    const risk = [12, 22, 75, 8, 50, 6, 45][i % 7]!;
    const decision: Decision = [ "allow", "allow", "block", "allow", "approval", "allow", "block"][i % 7] as Decision;
    const v = decision === "block" ? [type === "sql" && task.includes("ssn") ? "PII exposure" : "Unbounded delete"] : decision === "approval" ? ["Payment threshold"] : [];
    return { id: `sim_${i}`, ts: now - (24 - i) * 95000, agentId: AGENTS[i % 4]!, task, type, risk, level: risk >= 55 ? "high" : risk >= 25 ? "medium" : "low", decision, latencyMs: 4 + ((i * 7) % 19), violations: v, simulated: true, status: "done" };
  });
}

let state: State = { events: seedEvents(), receipts: [], policies: DEFAULT_POLICIES, audit: [] };
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try { const raw = localStorage.getItem(KEY); if (raw) state = { ...state, ...JSON.parse(raw) }; } catch { /* ignore */ }
}
function emit() { if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify(state)); listeners.forEach((l) => l()); }

export function setState(fn: (s: State) => Partial<State>) { load(); state = { ...state, ...fn(state) }; emit(); }
export function getState() { load(); return state; }
const serverSnap = state;
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => sel(getState()), () => sel(serverSnap));
}
export function audit(action: string, detail: string, actor = "admin@local") {
  setState((s) => ({ audit: [{ id: crypto.randomUUID(), ts: Date.now(), actor, action, detail }, ...s.audit].slice(0, 300) }));
}
export const AGENT_IDS = AGENTS;
