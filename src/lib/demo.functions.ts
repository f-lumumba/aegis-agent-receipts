import { createServerFn } from "@tanstack/react-start";
import { evaluateDemo, validateDemoInput } from "./demo";

/** Public, fixed mock examples only. No tenant reads, writes, or execution. */
export const runDemo = createServerFn({ method: "POST" })
  .inputValidator(validateDemoInput)
  .handler(async ({ data }) => {
    const { consumeDemoLimit } = await import("./demo-rate-limit.server");
    const limit = await consumeDemoLimit();
    if (!limit.allowed) return { ok: false as const, retryAfter: limit.retry_after };
    const evaluation = evaluateDemo(data.exampleId);
    const { signReceiptBody } = await import("./receipt-sign.server");
    const receipt = await signReceiptBody({
      receiptId: `demo_${crypto.randomUUID()}`,
      task: evaluation.example.task,
      agentId: "demo_agent_simulated",
      checks: evaluation.checks.map((c) => ({ name: c.name, outcome: c.outcome, detail: c.detail })),
      riskScore: evaluation.score,
      decision: evaluation.decision,
      result: evaluation.result,
      timestamp: new Date().toISOString(),
      prevHash: data.prevHash,
    });
    return { ok: true as const, ...evaluation, receipt, remaining: limit.remaining };
  });