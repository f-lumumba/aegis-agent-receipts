import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
const send = vi.hoisted(() => vi.fn());
vi.mock('./email-templates/send-email', () => ({ sendTemplateEmail: send }));
import { organizationReviewers, notifyLead } from './notifications.server';
import { recordApprovalAlert } from './approvals.server';
import { template } from './email-templates/lead-alert';

function database() {
  const members = [
    { user_id: 'admin-a', org_id: 'a', role: 'admin' },
    { user_id: 'engineer-a', org_id: 'a', role: 'engineer' },
    { user_id: 'viewer-a', org_id: 'a', role: 'viewer' },
    { user_id: 'admin-b', org_id: 'b', role: 'admin' },
    { user_id: 'unconfirmed', org_id: 'a', role: 'engineer' },
  ];
  return { auth: { admin: { getUserById: vi.fn(async (id: string) => ({ data: { user: { id, email: `${id}@example.com`, email_confirmed_at: id === 'unconfirmed' ? null : '2026-12-10' } }, error: null })) } },
    from: (table: string) => table === 'audit_log' ? { insert: vi.fn(async () => ({ error: null })) } : {
      select: () => ({ eq: (_: string, org: string) => ({ in: (_: string, roles: string[]) => ({ order: () => ({ range: async () => ({ data: members.filter((m) => m.org_id === org && roles.includes(m.role)), error: null }) }) }) }) }),
    } };
}
beforeEach(() => { send.mockReset(); send.mockResolvedValue({ sent: true }); });
describe('feature notifications', () => {
  it('requires aal2 before loading privileged lead data', () => {
    const handler = readFileSync('src/lib/leads.functions.ts', 'utf8').split('export const listLeads =')[1] ?? '';
    const mfa = handler.indexOf("context.claims['aal'] !== 'aal2'");
    expect(mfa).toBeGreaterThanOrEqual(0);
    expect(handler.indexOf('import("@/integrations/supabase/client.server")')).toBeGreaterThan(mfa);
  });
  it('lead alerts have the fixed office recipient', () => { expect(template.to).toBe('office@montclairlmk.com'); });
  it('lead delivery is deduplicated by submission, not contact details', async () => {
    await notifyLead('submission-123');
    expect(send).toHaveBeenCalledWith('lead-alert', '', { templateData: { submissionId: 'submission-123' }, idempotencyKey: 'lead-alert-submission-123' });
  });
  it('only confirmed admins and engineers in the requesting organization receive details', async () => {
    expect(await organizationReviewers(database(), 'a')).toEqual([{ id: 'admin-a', email: 'admin-a@example.com' }, { id: 'engineer-a', email: 'engineer-a@example.com' }]);
  });
  it('sends the pending event only to its own reviewers with per-reviewer deduplication', async () => {
    const result = await recordApprovalAlert(database(), 'a', { id: 'event-1', org_id: 'a', status: 'pending', decision: 'approval', agent_id: 'support', risk: 50, approval_deadline: '2026-12-10T17:00:00Z' }, 'https://montclairlmk.com');
    expect(result.email).toBe('sent');
    expect(send.mock.calls.map((call) => call[1])).toEqual(['admin-a@example.com', 'engineer-a@example.com']);
    expect(send.mock.calls[0]?.[2].idempotencyKey).toBe('approval-alert-event-1-admin-a');
  });
  it('rejects an event from another organization before any email', async () => {
    await expect(recordApprovalAlert(database(), 'a', { org_id: 'b', status: 'pending', decision: 'approval' }, 'https://montclairlmk.com')).rejects.toThrow('scope');
    expect(send).not.toHaveBeenCalled();
  });
  it('does not report failed or suppressed emails as sent', async () => {
    send.mockResolvedValue({ sent: false, reason: 'recipient_suppressed' });
    const event = { id: 'event-1', org_id: 'a', status: 'pending', decision: 'approval', agent_id: 'support', risk: 50, approval_deadline: '2026-12-10T17:00:00Z' };
    expect((await recordApprovalAlert(database(), 'a', event, 'https://montclairlmk.com')).email).toBe('recipient_suppressed');
    send.mockRejectedValue(new Error('unavailable'));
    expect((await recordApprovalAlert(database(), 'a', event, 'https://montclairlmk.com')).email).toBe('send_failed');
  });
});