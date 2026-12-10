export interface GuardOptions { apiKey?: string; baseUrl?: string; timeoutMs?: number; trustedPublicKey?: string }
export interface CheckPayload { action: string }
export interface ExecutionReceipt {
  hash: string; signature: string; publicKey: string; alg: 'Ed25519+SHA-256';
  body: { receiptId: string; timestamp: string; task: string; agentId: string; decision: string; riskScore: number; prevHash: string; [key: string]: unknown };
}
export class LuspaGuardBlockedError extends Error {
  readonly decision: string; readonly reasons: string[]; readonly receipt: ExecutionReceipt | null;
  constructor(decision: string, reasons: string[], receipt: ExecutionReceipt | null);
}
export class LuspaGuard {
  constructor(options?: GuardOptions);
  protect<T>(payload: CheckPayload, execute: () => T | Promise<T>): Promise<{ result: T; receipt: ExecutionReceipt }>;
}