import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Play, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel, Pill } from "@/components/kit";
import { runDemo } from "@/lib/demo.functions";
import { verifyReceipt, type Receipt } from "@/lib/receipt-core";

const TEST_ACTION = "DELETE FROM customers";

/** Sends the quickstart payload for real: to /api/v1/check with the visitor's key, or to the keyless public sandbox (same engine). */
export function LiveTest() {
  const demo = useServerFn(runDemo);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ target: string; status: string; body: string; verified?: string } | null>(null);

  async function run() {
    setBusy(true);
    try {
      if (key.trim()) {
        const r = await fetch("/api/v1/check", { method: "POST", headers: { Authorization: `Bearer ${key.trim()}`, "Content-Type": "application/json" }, body: JSON.stringify({ action: TEST_ACTION }) });
        const text = await r.text();
        let body = text;
        try { body = JSON.stringify(JSON.parse(text), null, 2); } catch { /* keep raw */ }
        setOut({ target: "POST /api/v1/check", status: `HTTP ${r.status}`, body });
      } else {
        const r = await demo({ data: { customTask: TEST_ACTION } });
        if (!r.ok) { setOut({ target: "Public sandbox", status: "Rate limited", body: JSON.stringify({ retryAfter: r.retryAfter }, null, 2) }); return; }
        const v = await verifyReceipt(r.receipt as Receipt);
        setOut({ target: "Public sandbox (keyless, same engine)", status: "200 OK", verified: v.hashOk && v.sigOk ? "Receipt hash and Ed25519 signature verified in this browser" : "Receipt failed verification", body: JSON.stringify({ decision: r.decision, riskScore: r.score, checks: r.checks, executed: false, receipt: r.receipt }, null, 2) });
      }
    } catch (e) {
      setOut({ target: "Request", status: "Network error", body: e instanceof Error ? e.message : "Request failed" });
    } finally { setBusy(false); }
  }

  return (
    <div className="mt-4 rounded border border-border bg-background p-4">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Optional: paste an agent key (ak_live_…) to call /api/v1/check" aria-label="Agent key for live test" className="font-mono text-xs" />
        <Button onClick={() => void run()} disabled={busy} className="rounded-full font-mono">{busy ? <Loader2 className="animate-spin" /> : <Play />}Run live test</Button>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">Sends <span className="font-mono text-foreground">{`{ "action": "${TEST_ACTION}" }`}</span>. Nothing executes. Without a key it runs in the public sandbox, which uses the same engine and signs a demo receipt. Your key stays in this tab and is sent only to Montclair LMK Holdings, LLC.</p>
      {out && (
        <div className="mt-4" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]"><span className="text-muted-foreground">{out.target}</span><span className="text-primary">{out.status}</span></div>
          {out.verified && <p className="mt-2 flex items-center gap-2 text-xs text-accent"><ShieldCheck className="h-4 w-4" />{out.verified}</p>}
          <pre aria-label="Live test response" className="mt-2 max-h-96 overflow-auto rounded border border-border bg-card p-3 font-mono text-xs leading-6">{out.body}</pre>
        </div>
      )}
    </div>
  );
}

const frameworks = {
  openai: { label: "OpenAI tool_calls", code: `import OpenAI from "openai";
const openai = new OpenAI();

const ACTION_OF = { run_sql: (a) => a.query, issue_refund: (a) => \`refund $\${a.amount_usd} to order \${a.order_id}\` };

// Drop-in wrapper: intercept OpenAI tool_calls before execution
async function executeWithLuspaCrest(toolCall) {
  // Send the action itself (SQL, "METHOD /path", "refund $X", "read file"), not the tool name
  const args = JSON.parse(toolCall.function.arguments);
  const actionPayload = ACTION_OF[toolCall.function.name]?.(args) ?? \`\${toolCall.function.name}(\${toolCall.function.arguments})\`; // unknown tools fail closed
  if (!actionPayload || actionPayload.length > 500) throw new Error("Action must contain 1–500 characters; never truncate");
  const check = await fetch("https://montclairlmk.com/api/v1/check", {
    method: "POST",
    headers: { Authorization: \`Bearer \${process.env.LUSPA_CREST_KEY}\`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: actionPayload }),
  });
  if (!check.ok) throw new Error(\`Montclair LMK Holdings, LLC API error: \${check.status}\`);
  const verdict = await check.json(); // 202 = pending human approval, also not "allow"
  if (verdict.decision !== "allow") {
    throw new Error(\`Blocked by Montclair LMK Holdings, LLC [\${verdict.id}]: \${verdict.reasons.join(", ")}\`);
  }
  return { allowed: true, receipt: verdict.receipt }; // safe to run your tool; keep the receipt
}

// In your loop
for (const call of msg.tool_calls ?? []) {
  const { receipt } = await executeWithLuspaCrest(call);
  const output = await tools[call.function.name](JSON.parse(call.function.arguments));
  messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(output) });
  audit.log(receipt);
}` },
  anthropic: { label: "Anthropic tool_use", code: `import os, json, requests
from anthropic import Anthropic

client = Anthropic()

# Drop-in guard for Anthropic tool_use blocks before execution
# Map each tool to the concrete action it performs, so scopes can check it
ACTION_OF = {
    "run_sql": lambda i: i["query"],
    "issue_refund": lambda i: f"refund \${i['amount_usd']} to order {i['order_id']}",
}

def guard_tool_use(tool_block) -> dict:
    to_action = ACTION_OF.get(tool_block.name)
    # Unknown tools fall back to name + JSON, which default-deny scopes block (fail closed)
    action_str = (to_action(tool_block.input) if to_action else f"{tool_block.name}: {json.dumps(tool_block.input)}")
    if not action_str or len(action_str) > 500:
        raise ValueError("Action must contain 1–500 characters; never truncate")
    resp = requests.post(
        "https://montclairlmk.com/api/v1/check",
        headers={"Authorization": f"Bearer {os.environ['LUSPA_CREST_KEY']}",
                 "Content-Type": "application/json"},
        json={"action": action_str},
        timeout=5,
    )
    resp.raise_for_status()
    verdict = resp.json()  # 202 = pending human approval, also not "allow"
    if verdict["decision"] != "allow":
        raise PermissionError(f"Montclair LMK Holdings, LLC blocked action ({verdict['decision']}): {verdict['reasons']}")
    return verdict["receipt"]  # signed Ed25519 receipt alongside execution permission

# In your loop
for block in message.content:
    if block.type == "tool_use":
        receipt = guard_tool_use(block)
        result = tools[block.name](**block.input)` },
  mcp: { label: "MCP server", code: `// Wrap an MCP server's tool handler so every call is checked first
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

const server = new McpServer({ name: "billing-tools", version: "1.0.0" });

server.tool("run_sql", { query: z.string() }, async ({ query }) => {
  const check = await luspaCheck(query); // POST /api/v1/check, returns the verdict JSON
  if (check.decision !== "allow") {
    return { isError: true, content: [{ type: "text",
      text: \`Blocked by Montclair LMK Holdings, LLC (\${check.decision}): \${check.reasons.join("; ")}\` }] };
  }
  return { content: [{ type: "text", text: JSON.stringify(await db.query(query)) }] };
});
// Claude (tool_use) or any MCP client now goes through the checkpoint.` },
  langchain: { label: "LangChain", code: `# Wrap any LangChain tool so it is checked before it runs
import os, requests
from langchain_core.tools import tool

def luspa_check(action: str) -> dict:
    # Send the exact action your tool will run; reject overlength input, never truncate
    if not action or len(action) > 500:
        raise ValueError("Action must contain 1-500 characters; never truncate")
    r = requests.post("https://montclairlmk.com/api/v1/check",
        headers={"Authorization": f"Bearer {os.environ['LUSPA_CREST_KEY']}"},
        json={"action": action}, timeout=10)
    r.raise_for_status()
    return r.json()  # 202 = pending human approval, also not "allow"

@tool
def issue_refund(order_id: str, amount_usd: float) -> str:
    """Refund an order."""
    check = luspa_check(f"refund \${amount_usd} to order {order_id}")
    if check["decision"] != "allow":
        return f"Blocked ({check['decision']}): {'; '.join(check['reasons'])}"
    return payments.refund(order_id, amount_usd)` },
  crewai: { label: "CrewAI", code: `# Guard a CrewAI tool: the check runs inside _run, before the side effect
import os, requests
from crewai.tools import BaseTool

def luspa_check(action: str) -> dict:
    # Send the exact action your tool will run; reject overlength input, never truncate
    if not action or len(action) > 500:
        raise ValueError("Action must contain 1-500 characters; never truncate")
    r = requests.post("https://montclairlmk.com/api/v1/check",
        headers={"Authorization": f"Bearer {os.environ['LUSPA_CREST_KEY']}"},
        json={"action": action}, timeout=10)
    r.raise_for_status()
    return r.json()  # 202 = pending human approval, also not "allow"

class RunSQL(BaseTool):
    name: str = "run_sql"
    description: str = "Run a SQL query against the billing database."

    def _run(self, query: str) -> str:
        verdict = luspa_check(query)  # the exact SQL that will run
        if verdict["decision"] != "allow":
            # pending and blocked never authorize execution
            return f"Blocked ({verdict['decision']}): {'; '.join(verdict['reasons'])}"
        audit.log(verdict["receipt"])
        return str(db.execute(query))

agent = Agent(role="Billing analyst", goal="Answer billing questions", tools=[RunSQL()])` },
  autogen: { label: "AutoGen", code: `# Guard an AutoGen function tool before it executes
import os, requests
from autogen_core.tools import FunctionTool

def luspa_check(action: str) -> dict:
    # Send the exact action your tool will run; reject overlength input, never truncate
    if not action or len(action) > 500:
        raise ValueError("Action must contain 1-500 characters; never truncate")
    r = requests.post("https://montclairlmk.com/api/v1/check",
        headers={"Authorization": f"Bearer {os.environ['LUSPA_CREST_KEY']}"},
        json={"action": action}, timeout=10)
    r.raise_for_status()
    return r.json()  # 202 = pending human approval, also not "allow"

async def issue_refund(order_id: str, amount_usd: float) -> str:
    """Refund an order."""
    verdict = luspa_check(f"refund \${amount_usd} to order {order_id}")
    if verdict["decision"] != "allow":
        # pending and blocked never authorize execution
        return f"Blocked ({verdict['decision']}): {'; '.join(verdict['reasons'])}"
    audit.log(verdict["receipt"])
    return await payments.refund(order_id, amount_usd)

refund_tool = FunctionTool(issue_refund, description="Refund an order")
agent = AssistantAgent("billing", model_client=model_client, tools=[refund_tool])` },
} as const;
type Fw = keyof typeof frameworks;

export function FrameworkExamples() {
  const [fw, setFw] = useState<Fw>("openai");
  return (
    <Panel title="Framework drop-ins" className="mt-4 min-w-0" right={<div className="flex flex-wrap gap-1">{(Object.keys(frameworks) as Fw[]).map((k) => <Pill key={k} active={fw === k} onClick={() => setFw(k)}>{frameworks[k].label}</Pill>)}</div>}>
      <p className="text-sm leading-6 text-muted-foreground">The pattern is the same everywhere: before your code runs a tool the model chose, send the intended action to the Check API and run it only on <span className="font-mono text-accent">allow</span>.</p>
      <pre aria-label={`${frameworks[fw].label} example`} className="mt-4 max-w-full overflow-x-auto rounded border border-border bg-background p-4 font-mono text-xs leading-6"><code>{frameworks[fw].code}</code></pre>
    </Panel>
  );
}

const schema: [string, string, string][] = [
  ["body.receiptId", "string", "Unique receipt identifier (matches the event id)"],
  ["body.timestamp", "ISO 8601", "When the decision was signed (UTC)"],
  ["body.agentId", "string", "Agent whose key made the request"],
  ["body.task", "string", "The exact action text that was evaluated"],
  ["body.checks[]", "{name, outcome, detail}", "Every check run: emergency stop, scope, injection scan, each matched policy by name"],
  ["body.riskScore", "0–100", "Computed risk score"],
  ["body.decision", "allow | block | approval", "The enforced decision"],
  ["body.result", "string", "Human-readable outcome; actions are never executed by Montclair LMK Holdings, LLC"],
  ["body.prevHash", "hex (64)", "Hash of the organization's previous receipt; zeros for the first"],
  ["hash", "hex (64)", "SHA-256 of the canonical body (keys sorted, no whitespace)"],
  ["signature", "hex (128)", "Ed25519 signature over the hash bytes"],
  ["publicKey", "hex (64)", "Ed25519 public key that signed it; compare with the published key on /security"],
  ["alg", "\"Ed25519+SHA-256\"", "Algorithm identifier"],
];

const offline = {
  js: `// npm i @noble/ed25519   — runs fully offline
import * as ed from "@noble/ed25519";
import { createHash } from "node:crypto";
const canon = (v) => Array.isArray(v) ? \`[\${v.map(canon).join(",")}]\`
  : v && typeof v === "object" ? \`{\${Object.keys(v).sort().map((k) => \`\${JSON.stringify(k)}:\${canon(v[k])}\`).join(",")}}\`
  : JSON.stringify(v);
const hex = (h) => Uint8Array.from(Buffer.from(h, "hex"));

const hash = createHash("sha256").update(canon(receipt.body)).digest("hex");
const ok = hash === receipt.hash
  && await ed.verifyAsync(hex(receipt.signature), hex(receipt.hash), hex(TRUSTED_PUBLIC_KEY));
console.log(ok ? "VALID" : "TAMPERED");`,
  py: `# pip install pynacl   — runs fully offline
import hashlib, json
from nacl.signing import VerifyKey

canon = json.dumps(receipt["body"], sort_keys=True, separators=(",", ":"), ensure_ascii=False)
hash_ok = hashlib.sha256(canon.encode()).hexdigest() == receipt["hash"]
VerifyKey(bytes.fromhex(TRUSTED_PUBLIC_KEY)).verify(
    bytes.fromhex(receipt["hash"]), bytes.fromhex(receipt["signature"]))  # raises if forged
print("VALID" if hash_ok else "TAMPERED")`,
};

export function ReceiptSpec() {
  const [lang, setLang] = useState<"js" | "py">("js");
  return (
    <section id="receipt-spec" aria-labelledby="receipt-spec-title" className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
      <Panel title="Receipt schema" className="min-w-0">
        <h2 id="receipt-spec-title" className="sr-only">Receipt schema and offline verification</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="font-mono text-[10px] text-muted-foreground"><tr><th className="py-2 pr-3">FIELD</th><th className="py-2 pr-3">TYPE</th><th className="py-2">MEANING</th></tr></thead>
            <tbody>{schema.map(([f, t, m]) => <tr key={f} className="border-t border-border align-top"><td className="py-2 pr-3 font-mono text-primary">{f}</td><td className="py-2 pr-3 font-mono text-muted-foreground">{t}</td><td className="py-2 leading-5 text-muted-foreground">{m}</td></tr>)}</tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Verify offline — no call to Montclair LMK Holdings, LLC" className="min-w-0" right={<div className="flex gap-1"><Pill active={lang === "js"} onClick={() => setLang("js")}>Node.js</Pill><Pill active={lang === "py"} onClick={() => setLang("py")}>Python</Pill></div>}>
        <ol className="space-y-2 text-sm leading-6 text-muted-foreground">
          <li><b className="text-foreground">1.</b> Pin the trusted public key once from <Link to="/security" className="text-primary underline">Security</Link>.</li>
          <li><b className="text-foreground">2.</b> Recompute SHA-256 over the canonical body and compare with <span className="font-mono">hash</span>.</li>
          <li><b className="text-foreground">3.</b> Verify the Ed25519 <span className="font-mono">signature</span> over the hash bytes.</li>
          <li><b className="text-foreground">4.</b> For sequences, check each <span className="font-mono">prevHash</span> equals the previous receipt's <span className="font-mono">hash</span>.</li>
        </ol>
        <pre aria-label="Offline verification code" className="mt-4 max-w-full overflow-x-auto rounded border border-border bg-background p-4 font-mono text-xs leading-6"><code>{offline[lang]}</code></pre>
        <p className="mt-3 text-xs text-muted-foreground">Prefer no code? The <Link to="/verify" className="text-primary underline">Verify page</Link> runs the same checks inside your browser.</p>
      </Panel>
    </section>
  );
}
