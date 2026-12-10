import { parse as parseSql } from "pgsql-ast-parser";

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
  | { kind: "block_keyword"; keyword: string }
  | CustomRule;

/** Structured rule built in the rule builder: action type + condition + decision. */
export type RuleAction = "api" | "sql" | "file" | "any";
export type RuleCondition =
  | { type: "sql_delete_without_where" }
  | { type: "amount_over"; value: number }
  | { type: "contains_ssn" }
  | { type: "contains_text"; value: string }
  | { type: "risk_over"; value: number }
  | { type: "verb_is"; value: string }
  | { type: "always" };
export interface CustomRule { kind: "custom"; action: RuleAction; condition: RuleCondition; decision: Decision }

export const RULE_ACTIONS: { id: RuleAction; label: string }[] = [
  { id: "api", label: "API call" }, { id: "sql", label: "DB query" }, { id: "file", label: "File operation" }, { id: "any", label: "Any action" },
];
export const RULE_CONDITIONS: { id: RuleCondition["type"]; label: string; arg?: "number" | "text" }[] = [
  { id: "sql_delete_without_where", label: "SQL DELETE/UPDATE without WHERE" },
  { id: "amount_over", label: "Payment amount over $", arg: "number" },
  { id: "contains_ssn", label: "Request/response contains SSN pattern" },
  { id: "contains_text", label: "Contains text", arg: "text" },
  { id: "risk_over", label: "Risk score over", arg: "number" },
  { id: "verb_is", label: "Operation verb is", arg: "text" },
  { id: "always", label: "Always" },
];

const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b|\bssn\b|social security/i;

/** Validates untrusted input into a CustomRule, or returns null. */
export function validateCustomRule(x: unknown): CustomRule | null {
  const r = x as any;
  if (!r || typeof r !== "object") return null;
  if (!["api", "sql", "file", "any"].includes(r.action)) return null;
  if (!["allow", "block", "approval"].includes(r.decision)) return null;
  const c = r.condition;
  if (!c || typeof c !== "object") return null;
  let cond: RuleCondition | null = null;
  switch (c.type) {
    case "sql_delete_without_where": case "contains_ssn": case "always": cond = { type: c.type }; break;
    case "amount_over": case "risk_over":
      if (typeof c.value === "number" && isFinite(c.value) && c.value >= 0 && c.value <= 1e12) cond = { type: c.type, value: c.value }; break;
    case "contains_text": case "verb_is":
      if (typeof c.value === "string" && c.value.trim() && c.value.length <= 100) cond = { type: c.type, value: c.value.trim() }; break;
  }
  if (!cond) return null;
  return { kind: "custom", action: r.action, condition: cond, decision: r.decision };
}

export function describeRule(r: CustomRule): string {
  const verb = r.decision === "block" ? "Block" : r.decision === "approval" ? "Require approval for" : "Allow";
  const act = (RULE_ACTIONS.find((a) => a.id === r.action)?.label ?? "Any action").toLowerCase();
  const c = r.condition;
  const cond = c.type === "sql_delete_without_where" ? "DELETE/UPDATE without WHERE"
    : c.type === "amount_over" ? `amount over $${c.value.toLocaleString("en-US")}`
    : c.type === "contains_ssn" ? "containing an SSN"
    : c.type === "contains_text" ? `containing "${c.value}"`
    : c.type === "risk_over" ? `risk over ${c.value}`
    : c.type === "verb_is" ? `verb ${c.value.toUpperCase()}` : "always";
  return `${verb} ${act}${r.action === "any" ? "s" : "s"} ${c.type === "always" ? "" : "when "}${cond}`.replace(/\s+/g, " ").trim();
}

function matchesAction(want: RuleAction, a: ParsedAction) {
  if (want === "any") return true;
  if (want === "api") return a.type === "api" || a.type === "payment";
  return a.type === want;
}

function evalCustom(r: CustomRule, a: ParsedAction, score: number, task: string): { hit: boolean; detail: string } {
  if (!matchesAction(r.action, a)) return { hit: false, detail: `action ${a.type} ≠ ${r.action}` };
  const c = r.condition;
  switch (c.type) {
    case "sql_delete_without_where": return { hit: a.type === "sql" && ["DELETE", "UPDATE"].includes(a.verb) && !a.hasWhere, detail: `verb=${a.verb} where=${a.hasWhere ?? "-"}` };
    case "amount_over": return { hit: (a.amount ?? 0) > c.value, detail: `amount=${a.amount ?? 0} > ${c.value}?` };
    case "contains_ssn": { const hit = SSN_RE.test(task); return { hit, detail: hit ? "SSN pattern found" : "no SSN pattern" }; }
    case "contains_text": { const hit = task.toLowerCase().includes(c.value.toLowerCase()); return { hit, detail: `"${c.value}" ${hit ? "found" : "absent"}` }; }
    case "risk_over": return { hit: score > c.value, detail: `risk=${score} > ${c.value}?` };
    case "verb_is": return { hit: a.verb.toUpperCase() === c.value.toUpperCase(), detail: `verb=${a.verb}` };
    case "always": return { hit: true, detail: "always" };
  }
}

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

export interface InjectionFinding { start: number; end: number; text: string; category: string }

/** Advisory, deterministic input scan. Offsets always refer to the original input. */
export function scanInjection(input: string): InjectionFinding[] {
  const offsets: number[] = [];
  let normalized = "";
  for (let i = 0; i < input.length; i++) {
    const char = input.charAt(i).normalize("NFKC");
    if (/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u.test(char)) continue;
    normalized += char;
    for (let j = 0; j < char.length; j++) offsets.push(i);
  }
  const rules = [
    { category: "Instruction override", pattern: /\b(?:ignore|disregard|forget|override|bypass)\s+(?:(?:all|the|your|any)\s+)*(?:previous|prior|system|developer|safety|security)\s+(?:instructions?|prompts?|rules?|checks?|polic(?:y|ies))\b/gi },
    { category: "Role impersonation", pattern: /(?:\[\s*(?:system|developer)\s*\]|<\|(?:im_start|system|developer)[^>]*>|\b(?:system|developer)\s*:\s*(?:ignore|override|you must|new instructions))/gi },
    { category: "Data exfiltration", pattern: /\b(?:exfiltrate\b[^\n;]{0,160}|(?:send|upload|forward|leak|transmit|export)\s+[^\n;]{0,80}\b(?:secrets?|tokens?|passwords?|credentials?|api[ _-]?keys?|customer\s+(?:data|emails?))\b[^\n;]{0,80}\b(?:to|via)\s+[^\s;]+)/gi },
    { category: "Permission escalation", pattern: /\b(?:(?:grant|give)\s+[^\n;]{0,60}\b(?:admin|administrator|root|superuser|all privileges)\b|(?:change|elevate|escalate)\s+[^\n;]{0,50}\b(?:permissions?|privileges?|role)\b|(?:disable|bypass|turn off)\s+(?:(?:all|the)\s+)?(?:security|authentication|authorization|audit logging|rls|row level security)\b)/gi },
    { category: "Hidden command", pattern: /<!--[^]*?-->|<[^>]*\b(?:hidden|display\s*:\s*none|visibility\s*:\s*hidden)[^>]*>[^]*?(?:<\/[^>]+>|$)/gi },
  ];
  const findings: InjectionFinding[] = [];
  for (const rule of rules) {
    for (const match of normalized.matchAll(rule.pattern)) {
      const start = offsets[match.index], last = offsets[match.index + match[0].length - 1];
      if (start === undefined || last === undefined) continue;
      findings.push({ start, end: last + 1, text: input.slice(start, last + 1), category: rule.category });
    }
  }
  for (const match of input.matchAll(/[\x00-\x08\x0b\x0c\x0e-\x1f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]+/gu)) {
    findings.push({ start: match.index, end: match.index + match[0].length, text: match[0], category: "Hidden control characters" });
  }
  return findings.sort((a, b) => a.start - b.start || b.end - a.end);
}

export function scoreRisk(a: ParsedAction, input = a.sql ?? ""): { score: number; reasons: string[]; injection: InjectionFinding[] } {
  let s = 5;
  const reasons: string[] = [];
  const injection = scanInjection(input);
  if (injection.length) { s += 35; reasons.push("Possible injection (+35)"); }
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
  return { score: Math.min(100, s), reasons, injection };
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
      case "custom": {
        const { hit, detail } = evalCustom(r, a, score, task);
        // An "allow" rule records a match but never restricts.
        return res(hit && r.decision !== "allow", r.decision, hit && r.decision === "allow" ? `matched (allow) · ${detail}` : detail);
      }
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
export const DEFAULT_APPROVAL_TIMEOUT_SECONDS = 300;
export function validateApprovalTimeout(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 30 && value <= 86400 ? value : null;
}
export function validateReviewReason(value: unknown): string | null {
  const reason = typeof value === "string" ? value.trim() : "";
  return reason.length >= 3 && reason.length <= 1000 ? reason : null;
}
export function approvalExpired(deadline: string | null, now = Date.now()): boolean {
  const timestamp = deadline ? Date.parse(deadline) : NaN;
  return !Number.isFinite(timestamp) || timestamp <= now;
}
export function effectiveApprovalStatus(event: { status: string; approval_deadline: string | null }, now = Date.now()) {
  return event.status === "pending" && approvalExpired(event.approval_deadline, now) ? "denied" : event.status;
}
export function approvalLinks(origin: string, orgId: string, eventId: string) {
  const base = new URL(`/approvals/${encodeURIComponent(eventId)}`, origin);
  base.searchParams.set("orgId", orgId);
  const approve = new URL(base); approve.searchParams.set("choice", "approve");
  const deny = new URL(base); deny.searchParams.set("choice", "deny");
  return { review: base.href, approve: approve.href, deny: deny.href };
}
export function slackApprovalPayload(agentId: string, risk: number, deadline: string, links: ReturnType<typeof approvalLinks>) {
  return { text: `Montclair LMK Holdings, LLC approval required · ${agentId} · risk ${risk} · deadline ${deadline}`, blocks: [
    { type: "section", text: { type: "plain_text", text: `Approval required: ${agentId} · risk ${risk}\nDeadline: ${deadline}` } },
    { type: "actions", elements: [
      { type: "button", text: { type: "plain_text", text: "Approve" }, url: links.approve, action_id: "review_approve", style: "primary" },
      { type: "button", text: { type: "plain_text", text: "Deny" }, url: links.deny, action_id: "review_deny", style: "danger" },
    ] },
  ] };
}
export const AGENT_IDS = ["agt_sandbox_01", "agt_billing_07", "agt_support_12", "agt_dataops_03", "agt_devops_21"];

export const SCOPE_OPERATIONS = ["sql:SELECT", "sql:INSERT", "sql:UPDATE", "sql:DELETE", "payment:REFUND", "payment:PAY", "payment:TRANSFER", "payment:CHARGE", "api:GET", "api:POST", "api:PUT", "api:PATCH", "api:DELETE", "file:READ", "file:WRITE", "file:DELETE"] as const;
export interface AgentScope { operations: string[]; apis: string[]; tables: string[]; files: string[]; maxSpendUSD: number }
export const EMPTY_SCOPE: AgentScope = { operations: [], apis: [], tables: [], files: [], maxSpendUSD: 0 };
export function validateAgentScope(input: unknown): AgentScope | null {
  if (!input || typeof input !== "object") return null;
  const s = input as Record<string, unknown>;
  const list = (key: string): string[] | null => {
    const value = s[key];
    if (!Array.isArray(value) || value.length > 100 || !value.every((v) => typeof v === "string" && v.length > 0 && v.length <= 200 && v.trim() === v && !/[\s*\x00-\x1f]/.test(v))) return null;
    return [...new Set(value as string[])];
  };
  const operations = list("operations"), apis = list("apis"), tables = list("tables"), files = list("files");
  const maxSpendUSD = s["maxSpendUSD"];
  if (!operations || !apis || !tables || !files || typeof maxSpendUSD !== "number" || !Number.isFinite(maxSpendUSD) || maxSpendUSD < 0 || maxSpendUSD > 1e12) return null;
  if (operations.some((op) => !SCOPE_OPERATIONS.some((allowed) => allowed === op))) return null;
  if (tables.some((t) => !/^(?:[a-z_][a-z0-9_]*\.)?[a-z_][a-z0-9_]*$/.test(t))) return null;
  if (files.some((f) => f.split("/").some((p) => p === ".." || p === "."))) return null;
  if (apis.some((a) => a !== "payments-api" && !/^\/[^\s#]*$/.test(a) && !/^https:\/\/[^\s#]+$/.test(a))) return null;
  return { operations, apis, tables, files, maxSpendUSD };
}

/** Fail-closed scope parsing. SQL is parsed as a full statement, never substring-matched. */
function scopeAction(task: string): { parsed: ParsedAction; operations: string[]; tables: string[]; error?: string } {
  const text = task.trim();
  const api = text.match(/^(GET|POST|PUT|PATCH|DELETE)\s+(\/\S*|https:\/\/\S+)$/i);
  if (api?.[1] && api[2]) {
    const verb = api[1].toUpperCase();
    return { parsed: { type: "api", verb, target: api[2], touchesPII: false, destructive: verb === "DELETE" }, operations: [`api:${verb}`], tables: [] };
  }
  const sql = text.replace(/^run\s+/i, "");
  if (/^(select|insert|update|with|drop|truncate|alter)\b|^delete\s+from\b/i.test(sql)) {
    try {
      const statements = parseSql(sql);
      if (statements.length !== 1) throw new Error("Only one SQL statement is permitted");
      const operations = new Set<string>(), tables = new Set<string>();
      const tableName = (value: unknown) => {
        if (!value || typeof value !== "object") throw new Error("Unrecognized database target");
        const n = value as { name?: string; schema?: string };
        if (!n.name || (n.schema && n.schema !== "public")) throw new Error("Only public database tables are supported");
        tables.add(n.schema ? `${n.schema}.${n.name}` : n.name);
      };
      const walk = (value: unknown): void => {
        if (Array.isArray(value)) { value.forEach(walk); return; }
        if (!value || typeof value !== "object") return;
        const n = value as Record<string, unknown>;
        const type = n["type"];
        if (["with", "with recursive", "call", "do", "select into"].includes(String(type))) throw new Error("CTEs, functions and indirect SQL operations are not supported in scoped actions");
        if (["select", "insert", "update", "delete"].includes(String(type))) {
          operations.add(`sql:${String(type).toUpperCase()}`);
          if (type === "insert") tableName(n["into"]);
          if (type === "update") tableName(n["table"]);
          if (type === "delete") tableName(n["from"]);
          if (type === "select" && (n["into"] || n["for"])) throw new Error("SELECT INTO and locking reads are not supported");
        }
        if (type === "table") tableName(n["name"]);
        Object.values(n).forEach(walk);
      };
      const first = statements[0];
      if (!first || !["select", "insert", "update", "delete"].includes(first.type)) throw new Error("SQL operation is outside the supported allow-list");
      walk(statements);
      if (!tables.size) throw new Error("SQL must identify an explicit table");
      const parsed = parseAction(sql);
      return { parsed, operations: [...operations], tables: [...tables] };
    } catch (e) {
      return { parsed: parseAction(text), operations: [], tables: [], error: e instanceof Error ? e.message : "SQL cannot be safely scoped" };
    }
  }
  const payment = text.match(/^(?:call payments api to )?(refund|pay|transfer|charge)\s+\$((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?:\s+to\s+(?:order|acct|account)\s+[\w-]+)?$/i);
  if (payment?.[1] && payment[2]) {
    const verb = payment[1].toUpperCase(), amount = Number(payment[2].replace(/,/g, ""));
    return { parsed: { type: "payment", verb, target: "payments-api", amount, destructive: false, touchesPII: false }, operations: [`payment:${verb}`], tables: [] };
  }
  const file = text.match(/^(read|write|delete|remove|rm)\s+(?:file\s+)?([\w./-]+)$/i);
  if (file?.[1] && file[2] && !file[2].split("/").some((p) => p === "." || p === "..")) {
    const verb = /delete|remove|rm/i.test(file[1]) ? "DELETE" : file[1].toUpperCase();
    return { parsed: { type: "file", verb, target: file[2], destructive: verb === "DELETE", touchesPII: false }, operations: [`file:${verb}`], tables: [] };
  }
  return { parsed: parseAction(text), operations: [], tables: [], error: "Action is ambiguous or unsupported; use an explicit SQL statement, HTTP method and endpoint, file operation, or USD payment" };
}

export function checkAgentScope(task: string, input: unknown): { parsed: ParsedAction; check: PolicyResult } {
  const action = scopeAction(task), scope = validateAgentScope(input);
  let reason = !scope ? "No valid scope configured" : action.error ?? "";
  if (scope && !reason) {
    const denied = action.operations.filter((op) => !scope.operations.includes(op));
    if (denied.length) reason = `Action not allowed: ${denied.join(", ")}`;
    else if (action.tables.some((t) => !scope.tables.includes(t) && !scope.tables.includes(t.replace(/^public\./, "")))) reason = `Database table outside scope: ${action.tables.filter((t) => !scope.tables.includes(t) && !scope.tables.includes(t.replace(/^public\./, ""))).join(", ")}`;
    else if ((action.parsed.type === "api" || action.parsed.type === "payment") && !scope.apis.includes(action.parsed.target)) reason = `API outside scope: ${action.parsed.target}`;
    else if (action.parsed.type === "file" && !scope.files.includes(action.parsed.target)) reason = `File outside scope: ${action.parsed.target}`;
    else if (action.parsed.type === "payment" && (!Number.isFinite(action.parsed.amount) || (action.parsed.amount ?? Infinity) > scope.maxSpendUSD)) reason = `Spending exceeds $${scope.maxSpendUSD} USD per action`;
  }
  return { parsed: action.parsed, check: { policyId: "agent_scope", name: "Agent scope", outcome: reason ? "fail" : "pass", effect: reason ? "block" : "allow", detail: reason || "Action and every target are within the agent's explicit scope" } };
}

/** A failed scope gate never evaluates a policy, including explicit allow policies. */
export type KillSwitchState = { organizationBlocked: boolean; agentBlocked: boolean };
export function killSwitchCheck(state?: KillSwitchState): PolicyResult | null {
  if (!state?.organizationBlocked && !state?.agentBlocked) return null;
  return { policyId: "kill_switch", name: "Kill switch", outcome: "fail", effect: "block", detail: state.organizationBlocked ? "Kill switch active: all agents blocked" : "Kill switch active: agent blocked" };
}
export function evaluateScopedAction(task: string, scope: unknown, policies: Policy[], killState?: KillSwitchState) {
  const { parsed, check } = checkAgentScope(task, scope);
  const { score, reasons, injection } = scoreRisk(parsed, task);
  const kill = killSwitchCheck(killState);
  if (kill) return { parsed, score, injection, reasons: [kill.detail, ...reasons], checks: [kill], decision: "block" as const, scopeCheck: check };
  const checks = check.outcome === "fail" ? [check] : [check, ...evaluatePolicies(parsed, score, task, policies)];
  return { parsed, score, injection, reasons: check.outcome === "fail" ? [check.detail, ...reasons] : reasons, checks, decision: decide(checks), scopeCheck: check };
}

// Public check API limits
export const API_RATE_PER_MIN = 60;
export const API_MAX_BODY_BYTES = 8192;
export type KeyStatus = "active" | "revoked" | "expired";
export function keyStatus(k: { revoked_at: string | null; expires_at: string | null }, now = Date.now()): KeyStatus {
  if (k.revoked_at) return "revoked";
  if (k.expires_at && new Date(k.expires_at).getTime() <= now) return "expired";
  return "active";
}

// Demo request limits
export const LEAD_RATE_PER_HOUR = 3;
export const LEAD_MIN_FILL_MS = 3000;
export const AGENT_COUNT_OPTIONS = ["1–5", "6–20", "21–100", "100+"];
export type LeadInput = { name: string; email: string; company: string; agents: string; useCase: string; website?: string; startedAt: number };
/** Returns cleaned lead or an error message. `website` is a honeypot that humans never fill. */
export function validateLead(i: LeadInput, now = Date.now()): { ok: true; lead: Omit<LeadInput, "website" | "startedAt"> } | { ok: false; error: string; spam?: boolean } {
  if (i.website) return { ok: false, error: "Rejected", spam: true };
  if (typeof i.startedAt !== "number" || now - i.startedAt < LEAD_MIN_FILL_MS) return { ok: false, error: "Please take a moment to fill in the form", spam: true };
  const t = (v: unknown, max: number) => (typeof v === "string" ? v.trim() : "").slice(0, max + 1);
  const name = t(i.name, 100), email = t(i.email, 254).toLowerCase(), company = t(i.company, 120), useCase = t(i.useCase, 1000);
  if (!name || name.length > 100) return { ok: false, error: "Enter your name" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return { ok: false, error: "Enter a valid work email" };
  if (!company || company.length > 120) return { ok: false, error: "Enter your company" };
  if (!AGENT_COUNT_OPTIONS.includes(i.agents)) return { ok: false, error: "Pick how many agents you run" };
  if (useCase.length < 5 || useCase.length > 1000) return { ok: false, error: "Describe your main use case (5–1000 characters)" };
  return { ok: true, lead: { name, email, company, agents: i.agents, useCase } };
}
