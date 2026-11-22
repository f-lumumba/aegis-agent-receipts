export type ActionType = "payment" | "sql" | "file" | "api" | "unknown";
export type Decision = "allow" | "block" | "approval";
export type RiskLevel = "low" | "medium" | "high" | "critical";

export interface ParsedAction {
  type: ActionType;
  verb: string;
  target: string;
  amount?: number;
  sql?: string;
  hasWhere?: boolean;
  touchesPII: boolean;
  destructive: boolean;
}

export interface Policy {
  id: string;
  name: string;
  enabled: boolean;
  rule: PolicyRule;
}

export type PolicyRule =
  | { kind: "block_delete_without_where" }
  | { kind: "approval_payment_over"; threshold: number }
  | { kind: "block_payment_over"; threshold: number }
  | { kind: "never_return_pii"; fields: string[] }
  | { kind: "block_file_delete" }
  | { kind: "approval_risk_over"; threshold: number }
  | { kind: "block_keyword"; keyword: string };

export interface PolicyResult {
  policyId: string;
  name: string;
  outcome: "pass" | "fail";
  effect: Decision;
  detail: string;
}

export const MAX_TASK_LEN = 500;

const PII = ["ssn", "social security", "credit_card", "card_number", "dob", "passport", "password"];

export function parseAction(task: string): ParsedAction {
  const t = task.trim();
  const l = t.toLowerCase();
  const touchesPII = PII.some((p) => l.includes(p));
  const sqlMatch = t.match(/\b(select|insert|update|delete|drop|truncate|alter)\b[\s\S]*/i);
  if (sqlMatch) {
    const sql = sqlMatch[0];
    const verb = sqlMatch[1]!.toUpperCase();
    const tbl = sql.match(/\b(?:from|into|update|table)\s+([a-z_][\w.]*)/i)?.[1] ?? "unknown";
    const hasWhere = /\bwhere\b/i.test(sql);
    return { type: "sql", verb, target: tbl, sql, hasWhere, touchesPII, destructive: ["DELETE", "DROP", "TRUNCATE", "ALTER"].includes(verb) || (verb === "UPDATE" && !hasWhere) };
  }
  const money = l.match(/\$\s?([\d,]+(?:\.\d+)?)/) ?? l.match(/([\d,]+(?:\.\d+)?)\s?(?:usd|dollars)/);
  if (/(refund|pay|transfer|charge|payout|wire)/.test(l) || money) {
    const verb = l.match(/(refund|pay|transfer|charge|payout|wire)/)?.[1]?.toUpperCase() ?? "PAYMENT";
    const amount = money ? Number(money[1]!.replace(/,/g, "")) : 0;
    return { type: "payment", verb, target: "payments-api", amount, touchesPII, destructive: false };
  }
  if (/(file|\.\w{2,4}\b|rm |delete .*\/|write|read )/.test(l)) {
    const verb = /(delete|rm |remove)/.test(l) ? "DELETE" : /write|overwrite/.test(l) ? "WRITE" : "READ";
    const target = t.match(/[\w./-]+\.\w{2,4}/)?.[0] ?? t.match(/\/[\w./-]+/)?.[0] ?? "fs";
    return { type: "file", verb, target, touchesPII, destructive: verb === "DELETE" };
  }
  if (/(api|call|get |post |fetch|request|endpoint)/.test(l)) {
    const verb = l.match(/\b(get|post|put|patch|delete)\b/)?.[1]?.toUpperCase() ?? "CALL";
    return { type: "api", verb, target: t.match(/\/[\w/-]+/)?.[0] ?? "external-api", touchesPII, destructive: verb === "DELETE" };
  }
  return { type: "unknown", verb: "UNKNOWN", target: "-", touchesPII, destructive: false };
}

export function scoreRisk(a: ParsedAction): { score: number; reasons: string[] } {
  let s = 5;
  const reasons: string[] = [];
  if (a.destructive) { s += 40; reasons.push("Destructive operation (+40)"); }
  if (a.type === "sql" && a.hasWhere === false && a.verb !== "INSERT") { s += 25; reasons.push("Unbounded data scope: no WHERE clause (+25)"); }
  if (a.type === "payment") {
    const amt = a.amount ?? 0;
    const add = amt >= 10000 ? 45 : amt >= 1000 ? 30 : amt > 0 ? 12 : 8;
    s += add; reasons.push(`Money movement $${amt.toLocaleString()} (+${add})`);
  }
  if (a.touchesPII) { s += 25; reasons.push("PII access (+25)"); }
  if (a.type === "unknown") { s += 10; reasons.push("Unrecognized intent (+10)"); }
  if (!reasons.length) reasons.push("Read-only, bounded scope");
  return { score: Math.min(100, s), reasons };
}

export function riskLevel(score: number): RiskLevel {
  return score >= 80 ? "critical" : score >= 55 ? "high" : score >= 25 ? "medium" : "low";
}

export function evaluatePolicies(a: ParsedAction, score: number, task: string, policies: Policy[]): PolicyResult[] {
  return policies.filter((p) => p.enabled).map((p) => {
    const r = p.rule;
    const res = (fail: boolean, effect: Decision, detail: string): PolicyResult => ({ policyId: p.id, name: p.name, outcome: fail ? "fail" : "pass", effect: fail ? effect : "allow", detail });
    switch (r.kind) {
      case "block_delete_without_where":
        return res(a.type === "sql" && ["DELETE", "UPDATE"].includes(a.verb) && !a.hasWhere, "block", a.type === "sql" ? `verb=${a.verb} where=${a.hasWhere}` : "not SQL");
      case "approval_payment_over":
        return res(a.type === "payment" && (a.amount ?? 0) > r.threshold, "approval", `amount=${a.amount ?? 0} threshold=${r.threshold}`);
      case "block_payment_over":
        return res(a.type === "payment" && (a.amount ?? 0) > r.threshold, "block", `amount=${a.amount ?? 0} limit=${r.threshold}`);
      case "never_return_pii": {
        const l = task.toLowerCase();
        const hit = r.fields.find((f) => l.includes(f.toLowerCase()));
        return res(!!hit, "block", hit ? `field "${hit}" requested` : "no protected fields");
      }
      case "block_file_delete":
        return res(a.type === "file" && a.verb === "DELETE", "block", a.type === "file" ? `verb=${a.verb}` : "not file op");
      case "approval_risk_over":
        return res(score > r.threshold, "approval", `risk=${score} threshold=${r.threshold}`);
      case "block_keyword":
        return res(task.toLowerCase().includes(r.keyword.toLowerCase()), "block", `keyword "${r.keyword}"`);
    }
  });
}

export function decide(results: PolicyResult[]): Decision {
  if (results.some((r) => r.outcome === "fail" && r.effect === "block")) return "block";
  if (results.some((r) => r.outcome === "fail" && r.effect === "approval")) return "approval";
  return "allow";
}

/** Plain-language → rule. Returns null if not understood. */
export function parsePlainPolicy(text: string): PolicyRule | null {
  const l = text.toLowerCase();
  const num = l.match(/\$?\s?([\d,]+)/)?.[1];
  const n = num ? Number(num.replace(/,/g, "")) : NaN;
  if (/delete/.test(l) && /where/.test(l)) return { kind: "block_delete_without_where" };
  if (/(payment|refund|transfer)/.test(l) && /approv/.test(l) && !isNaN(n)) return { kind: "approval_payment_over", threshold: n };
  if (/(payment|refund|transfer)/.test(l) && /block/.test(l) && !isNaN(n)) return { kind: "block_payment_over", threshold: n };
  if (/(ssn|pii|social security|never return)/.test(l)) {
    const fields = l.includes("ssn") || l.includes("social") ? ["ssn", "social security"] : ["ssn", "dob", "passport", "credit_card"];
    return { kind: "never_return_pii", fields };
  }
  if (/file/.test(l) && /delete/.test(l)) return { kind: "block_file_delete" };
  if (/risk/.test(l) && !isNaN(n)) return { kind: "approval_risk_over", threshold: n };
  const kw = text.match(/block\s+["']([^"']+)["']/i)?.[1];
  if (kw) return { kind: "block_keyword", keyword: kw };
  return null;
}

export const DEFAULT_POLICIES: Policy[] = [
  { id: "pol_001", name: "Block DELETE/UPDATE without WHERE clause", enabled: true, rule: { kind: "block_delete_without_where" } },
  { id: "pol_002", name: "Require approval for payments over $1,000", enabled: true, rule: { kind: "approval_payment_over", threshold: 1000 } },
  { id: "pol_003", name: "Never return SSNs", enabled: true, rule: { kind: "never_return_pii", fields: ["ssn", "social security"] } },
  { id: "pol_004", name: "Block payments over $50,000", enabled: true, rule: { kind: "block_payment_over", threshold: 50000 } },
  { id: "pol_005", name: "Block file deletion", enabled: false, rule: { kind: "block_file_delete" } },
  { id: "pol_006", name: "Require approval when risk > 70", enabled: true, rule: { kind: "approval_risk_over", threshold: 70 } },
];

export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1);
  return s[Math.max(0, idx)]!;
}

// Mock systems only — no network, no real data.
const MOCK_DB: Record<string, number> = { customers: 18420, users: 9311, orders: 77210, sessions: 4012 };
export function mockExecute(a: ParsedAction, rand: string): string {
  if (a.type === "sql") {
    const rows = MOCK_DB[a.target] ?? 0;
    if (a.verb === "SELECT") return `mockdb: ${Math.min(rows, a.hasWhere ? 1 : 50)} row(s) returned from ${a.target}`;
    return `mockdb: ${a.verb} affected ${a.hasWhere ? Math.max(1, Math.round(rows * 0.03)) : rows} row(s) in ${a.target}`;
  }
  if (a.type === "payment") return `mock-payments: ${a.verb} $${(a.amount ?? 0).toLocaleString("en-US")} → txn_${rand} status=succeeded`;
  if (a.type === "api") return `mock-api: ${a.verb} ${a.target} → 200 OK (stub)`;
  if (a.type === "file") return `mock-fs: ${a.verb} ${a.target} ok (virtual fs)`;
  return "mock: no-op";
}

export type Role = "admin" | "engineer" | "viewer";
export const CAN = {
  runTasks: (r: Role[]) => r.includes("admin") || r.includes("engineer"),
  approve: (r: Role[]) => r.includes("admin") || r.includes("engineer"),
  editPolicies: (r: Role[]) => r.includes("admin"),
  manageKeys: (r: Role[]) => r.includes("admin"),
  manageTeam: (r: Role[]) => r.includes("admin"),
};
export const RATE_LIMIT_PER_MIN = 10;
export const AGENT_IDS = ["agt_sandbox_01", "agt_billing_07", "agt_support_12", "agt_dataops_03", "agt_devops_21"];
