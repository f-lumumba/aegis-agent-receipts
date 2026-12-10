import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { getPublicKeyAsync, signAsync } from '@noble/ed25519';
import { LuspaGuard } from '../../packages/guard/src/index.js';
import { canonical, sha256Hex } from './receipt-core';

const action = 'SELECT * FROM orders WHERE id = 42';
const seed = new Uint8Array(32).fill(7);
async function receipt() {
  const body = { receiptId: 'test', timestamp: '2026-12-10T16:50:00Z', task: action, agentId: 'test', decision: 'allow', riskScore: 0, prevHash: '0'.repeat(64) };
  const hash = await sha256Hex(canonical(body));
  const encoded = Uint8Array.from(hash.match(/../g) ?? [], (pair) => parseInt(pair, 16));
  const toHex = (data: Uint8Array) => Array.from(data, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return { body, hash, signature: toHex(await signAsync(encoded, seed)), publicKey: toHex(await getPublicKeyAsync(seed)), alg: 'Ed25519+SHA-256' };
}
beforeEach(() => { vi.stubGlobal('crypto', webcrypto); });
afterEach(() => vi.unstubAllGlobals());
describe('SDK fail-closed execution', () => {
  it('executes once after an exact signed allow receipt', async () => {
    const signed = await receipt();
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ decision: 'allow', receipt: signed })));
    vi.stubGlobal('fetch', fetcher);
    const execute = vi.fn().mockResolvedValue('mock-order');
    const result = await new LuspaGuard({ apiKey: 'test', trustedPublicKey: signed.publicKey }).protect({ action }, execute);
    expect(result.result).toBe('mock-order'); expect(execute).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetcher.mock.calls[0]?.[1].body)).toEqual({ action });
  });
  for (const decision of ['block', 'approval']) it(`never executes ${decision}`, async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ decision, reasons: ['policy'] }), { status: decision === 'approval' ? 202 : 200 })));
    const execute = vi.fn(); await expect(new LuspaGuard({ apiKey: 'test' }).protect({ action }, execute)).rejects.toThrow(); expect(execute).not.toHaveBeenCalled();
  });
  it('rejects 501 characters without truncating or sending', async () => {
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher); const execute = vi.fn();
    await expect(new LuspaGuard({ apiKey: 'test' }).protect({ action: 'x'.repeat(501) }, execute)).rejects.toThrow('never truncated');
    expect(fetcher).not.toHaveBeenCalled(); expect(execute).not.toHaveBeenCalled();
  });
  for (const problem of ['missing', 'tampered', 'wrong-action', 'wrong-key', '202-allow', 'network', 'invalid-json', '401']) it(`never executes on ${problem}`, async () => {
    const signed = await receipt();
    if (problem === 'tampered') signed.signature = '0'.repeat(128);
    if (problem === 'wrong-action') signed.body.task = 'DELETE FROM orders';
    const fetcher = problem === 'network' ? vi.fn().mockRejectedValue(new Error('network')) : vi.fn().mockResolvedValue(new Response(problem === 'invalid-json' ? '{' : JSON.stringify({ decision: 'allow', ...(problem === 'missing' ? {} : { receipt: signed }) }), { status: problem === '202-allow' ? 202 : problem === '401' ? 401 : 200 }));
    vi.stubGlobal('fetch', fetcher); const execute = vi.fn();
    await expect(new LuspaGuard({ apiKey: 'test', ...(problem === 'wrong-key' ? { trustedPublicKey: 'f'.repeat(64) } : {}) }).protect({ action }, execute)).rejects.toThrow(); expect(execute).not.toHaveBeenCalled();
  });
  it('never executes after a request timeout', async () => {
    vi.stubGlobal('fetch', vi.fn((_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))))));
    const execute = vi.fn(); await expect(new LuspaGuard({ apiKey: 'test', timeoutMs: 5 }).protect({ action }, execute)).rejects.toThrow('aborted'); expect(execute).not.toHaveBeenCalled();
  });
});