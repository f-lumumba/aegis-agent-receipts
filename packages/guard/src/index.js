import { verifyAsync } from '@noble/ed25519';

const MAX_ACTION_LENGTH = 500;
const canonical = (value) => Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
  : value && typeof value === 'object' ? `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
  : JSON.stringify(value);
const bytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
const hex = (data) => Array.from(new Uint8Array(data), (byte) => byte.toString(16).padStart(2, '0')).join('');

export class LuspaGuardBlockedError extends Error {
  constructor(decision, reasons, receipt) {
    super(`Luspa Crest action ${decision}: ${reasons.join('; ')}`);
    this.name = 'LuspaGuardBlockedError';
    this.decision = decision;
    this.reasons = reasons;
    this.receipt = receipt;
  }
}

export class LuspaGuard {
  constructor(options = {}) {
    this.apiKey = options.apiKey ?? (typeof process !== 'undefined' ? process.env['LUSPA_CREST_KEY'] : '');
    if (!this.apiKey) throw new Error('LuspaGuard requires a server-side API key');
    this.baseUrl = options.baseUrl ?? 'https://montclairlmk.com/api/v1/check';
    const url = new URL(this.baseUrl);
    if (url.protocol !== 'https:') throw new Error('LuspaGuard requires an HTTPS endpoint');
    this.timeoutMs = options.timeoutMs ?? 5000;
    if (!Number.isFinite(this.timeoutMs) || this.timeoutMs <= 0) throw new Error('Invalid timeout');
    this.trustedPublicKey = options.trustedPublicKey;
    if (this.trustedPublicKey !== undefined && !/^[0-9a-f]{64}$/i.test(this.trustedPublicKey)) throw new Error('Invalid trusted public key');
  }

  async protect(payload, execute) {
    const action = payload?.action;
    if (typeof action !== 'string' || !action.trim() || action.length > MAX_ACTION_LENGTH) throw new Error('Action must contain 1–500 characters; it is never truncated');
    if (action !== action.trim()) throw new Error('Remove surrounding whitespace so the evaluated action exactly matches execution');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let receipt;
    try {
      const response = await fetch(this.baseUrl, {
        method: 'POST', redirect: 'error',
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }), signal: controller.signal,
      });
      if (response.status !== 200 && response.status !== 202) throw new Error(`Check failed: HTTP ${response.status}`);
      const verdict = await response.json();
      if (response.status === 202 || verdict.decision !== 'allow') throw new LuspaGuardBlockedError(verdict.decision ?? 'invalid', Array.isArray(verdict.reasons) ? verdict.reasons.filter((reason) => typeof reason === 'string') : ['Not authorized'], verdict.receipt ?? null);
      receipt = verdict.receipt;
      if (!receipt || receipt.alg !== 'Ed25519+SHA-256' || !/^[0-9a-f]{64}$/i.test(receipt.hash ?? '') || !/^[0-9a-f]{128}$/i.test(receipt.signature ?? '') || !/^[0-9a-f]{64}$/i.test(receipt.publicKey ?? '') || receipt.body?.decision !== 'allow' || receipt.body?.task !== action) throw new Error('Receipt does not authorize the exact action');
      if (this.trustedPublicKey && receipt.publicKey.toLowerCase() !== this.trustedPublicKey.toLowerCase()) throw new Error('Untrusted receipt signing key');
      const digest = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(receipt.body))));
      if (digest !== receipt.hash || !await verifyAsync(bytes(receipt.signature), bytes(receipt.hash), bytes(receipt.publicKey))) throw new Error('Receipt integrity verification failed');
    } finally { clearTimeout(timer); }
    return { result: await execute(), receipt };
  }
}