export interface GuardOptions {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
}

export interface CheckPayload {
  action: string;
  agentId?: string;
  [key: string]: unknown;
}

export interface ExecutionReceipt {
  hash: string;
  signature: string;
  publicKey: string;
  alg: "Ed25519+SHA-256";
  body: {
    receiptId: string;
    timestamp: string;
    decision: "allow" | "block" | "approval";
    riskScore: number;
    prevHash: string;
  };
}

export class LuspaGuardBlockedError extends Error {
  constructor(
    public readonly decision: string,
    public readonly reasons: string[],
    public readonly receipt: ExecutionReceipt | null
  ) {
    super(`Luspa Crest policy blocked action [${decision}]: ${reasons.join("; ")}`);
    this.name = "LuspaGuardBlockedError";
  }
}

export class LuspaGuard {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(options: GuardOptions = {}) {
    this.apiKey =
      options.apiKey ||
      (typeof process !== "undefined" ? process.env.LUSPA_CREST_KEY || "" : "");
    this.baseUrl = options.baseUrl || "https://luspacrest.com/api/v1/check";
    this.timeoutMs = options.timeoutMs || 5000;

    if (!this.apiKey) {
      throw new Error(
        "LuspaGuard: Missing API key. Pass { apiKey } or export LUSPA_CREST_KEY."
      );
    }
  }

  /**
   * Intercepts an autonomous tool action before execution.
   * Strictly evaluates policies and executes target code ONLY if Luspa Crest returns 'allow'.
   */
  async protect<T>(
    payload: CheckPayload,
    execute: () => Promise<T> | T
  ): Promise<{ result: T; receipt: ExecutionReceipt }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const resp = await fetch(this.baseUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: payload.action.slice(0, 500) }),
        signal: controller.signal,
      });

      if (!resp.ok) {
        throw new Error(`Luspa Crest API error: HTTP ${resp.status}`);
      }

      const verdict = await resp.json();

      if (verdict.decision !== "allow") {
        throw new LuspaGuardBlockedError(
          verdict.decision,
          verdict.reasons || ["Policy block"],
          verdict.receipt || null
        );
      }

      const result = await execute();

      return {
        result,
        receipt: verdict.receipt,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
