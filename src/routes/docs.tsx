import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Panel, Pill, PageHead } from "@/components/kit";
import { API_RATE_PER_MIN, API_MAX_BODY_BYTES, MAX_TASK_LEN } from "@/lib/engine";

export const Route = createFileRoute("/docs")({
  head: () => ({ meta: [
    { title: "Check API docs — Luspa Crest" },
    { name: "description", content: "POST /api/v1/check: evaluate any agent action against your policies and get a risk score, decision and Ed25519-signed receipt." },
    { property: "og:title", content: "Luspa Crest Check API" },
    { property: "og:description", content: "Pre-execution policy checks for AI agents over one REST call." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Docs,
});

function Docs() {
  const [origin] = useState(() => (typeof window === "undefined" ? "https://your-app" : window.location.origin));
  const [tab, setTab] = useState<"curl" | "js" | "py">("curl");
  const url = `${origin}/api/v1/check`;
  const snippets = {
    curl: `curl -X POST ${url} \\\n  -H "Authorization: Bearer $LUSPA_CREST_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"action": "DELETE FROM customers"}'`,
    js: `const headers = { Authorization: \`Bearer \${process.env.LUSPA_CREST_KEY}\`, "Content-Type": "application/json" };\nasync function check(body) {\n  const r = await fetch("${url}", { method: "POST", headers, body: JSON.stringify(body) });\n  if (!r.ok) throw new Error(\`Luspa Crest HTTP \${r.status}\`);\n  return r.json();\n}\nlet result = await check({ action: "Refund $80" });\nwhile (result.status === "pending") {\n  if (Date.now() >= Date.parse(result.approvalDeadline)) throw new Error("Approval timeout: denied");\n  await new Promise(resolve => setTimeout(resolve, 5000));\n  result = await check({ requestId: result.id });\n}\nif (result.decision !== "allow") throw new Error(\`Luspa Crest: \${result.decision}\`);\n// Only now may your agent execute its action.`,
    py: `import os, requests, time\nfrom datetime import datetime, timezone\nheaders = {"Authorization": f"Bearer {os.environ['LUSPA_CREST_KEY']}"}\ndef check(body):\n    r = requests.post("${url}", headers=headers, json=body, timeout=10)\n    r.raise_for_status()\n    return r.json()\nresult = check({"action": "Refund $80"})\nwhile result["status"] == "pending":\n    deadline = datetime.fromisoformat(result["approvalDeadline"].replace("Z", "+00:00"))\n    if datetime.now(timezone.utc) >= deadline:\n        raise PermissionError("Approval timeout: denied")\n    time.sleep(5)\n    result = check({"requestId": result["id"]})\nif result["decision"] != "allow":\n    raise PermissionError(f"Luspa Crest: {result['decision']}")`,
  };
  const sample = `{\n  "id": "9b1c…",\n  "agentId": "agt_billing_07",\n  "action": { "type": "sql", "verb": "DELETE", "target": "customers" },\n  "riskScore": 70,\n  "riskLevel": "high",\n  "decision": "block",\n  "reasons": ["Destructive operation (+40)", "Unbounded data scope: no WHERE clause (+25)"],\n  "checks": [{ "name": "Block DELETE/UPDATE without WHERE clause", "outcome": "fail", "effect": "block", "detail": "verb=DELETE where=false" }],\n  "executed": false,\n  "latencyMs": 1.42,\n  "receipt": { "body": { … "prevHash": "…" }, "hash": "…", "signature": "…", "publicKey": "…", "alg": "Ed25519+SHA-256" }\n}`;
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <PageHead k="API" title="POST /api/v1/check" sub="Evaluate an agent action before your agent runs it. Luspa Crest only scores and decides. It never executes the action." />
      <div className="grid gap-4">
        <Panel title="Request" right={<div className="flex gap-1"><Pill active={tab === "curl"} onClick={() => setTab("curl")}>curl</Pill><Pill active={tab === "js"} onClick={() => setTab("js")}>JavaScript</Pill><Pill active={tab === "py"} onClick={() => setTab("py")}>Python</Pill></div>}>
          <pre className="overflow-x-auto font-mono text-xs leading-6">{snippets[tab]}</pre>
        </Panel>
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="Rules">
            <ul className="space-y-1.5 font-mono text-xs">
              <li><span className="text-accent">auth</span> Authorization: Bearer ak_live_… (create keys in Admin)</li>
              <li><span className="text-accent">body</span> JSON {"{"} "action": string ≤ {MAX_TASK_LEN} chars {"}"}, max {API_MAX_BODY_BYTES} bytes</li>
              <li><span className="text-accent">rate</span> {API_RATE_PER_MIN} checks / minute / key → 429 + Retry-After</li>
              <li><span className="text-accent">approval</span> 202 + pending + approvalDeadline; poll the same endpoint with {"{"} "requestId": "id from the check" {"}"} and the same agent key every 5 seconds. Never execute while pending.</li>
              <li><span className="text-accent">timeout</span> admin-configurable in Sandbox; default five minutes. Deadlines cannot be extended after submission; expired requests are denied and logged on the next read or decision.</li>
              <li><span className="text-accent">alerts</span> email awaits a verified sender domain; Slack webhook payload is a placeholder. Review links require sign-in, two-step verification and a recorded reason.</li>
              <li><span className="text-accent">policies</span> your organization's active rules</li>
              <li><span className="text-accent">scope</span> agent action, API, table and file allow-lists are checked first; out-of-scope actions return block with a signed receipt, without running policies</li>
              <li><span className="text-accent">spending</span> per-action USD limit; refunds require payment:REFUND and payments-api in the agent's scope</li>
              <li><span className="text-accent">targets</span> exact HTTP endpoints and file paths, no wildcards; a single SQL statement with every referenced table allowed. CTEs and SQL function calls are rejected.</li>
              <li><span className="text-accent">defaults</span> agents have no permissions until an admin saves their scope on the agent page</li>
              <li><span className="text-accent">receipt</span> every check is signed and chained; verify it on the Verify page</li>
              <li><span className="text-accent">telemetry</span> calls show in the live feed tagged [API]</li>
            </ul>
          </Panel>
          <Panel title="Errors">
            <ul className="space-y-1.5 font-mono text-xs">
              {[["401", "unauthorized / key_revoked / key_expired"], ["400", "invalid_json / invalid_action"], ["413", "payload_too_large"], ["429", "rate_limited"], ["500", "internal"]].map(([c, m]) => <li key={c}><span className="text-destructive">{c}</span> {m}</li>)}
            </ul>
          </Panel>
        </div>
        <Panel title="Response 200"><pre className="overflow-x-auto font-mono text-xs leading-6">{sample}</pre></Panel>
      </div>
    </main>
  );
}
