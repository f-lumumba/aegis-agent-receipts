import { sendTemplateEmail } from './email-templates/send-email';

/** Only membership-derived, confirmed Admin/Engineer addresses may receive org details. */
export async function organizationReviewers(admin: any, orgId: string): Promise<{ id: string; email: string }[]> {
  const reviewers: { id: string; email: string }[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await admin.from('org_memberships').select('user_id').eq('org_id', orgId).in('role', ['admin', 'engineer']).order('id').range(offset, offset + 99);
    if (error) throw new Error('Could not load organization reviewers');
    for (const member of data ?? []) {
      const { data: account, error: accountError } = await admin.auth.admin.getUserById(member.user_id);
      if (accountError) throw new Error('Could not verify reviewer account');
      const user = account?.user;
      if (user?.email && user.email_confirmed_at) reviewers.push({ id: user.id, email: user.email });
    }
    if ((data ?? []).length < 100) return reviewers;
  }
}

export async function notifyLead(submissionId: string) {
  try {
    return await sendTemplateEmail('lead-alert', '', { templateData: { submissionId }, idempotencyKey: `lead-alert-${submissionId}` });
  } catch {
    // Never log contact fields, encrypted envelopes, credentials, or provider responses.
    console.error('Owner lead notification failed; submission retained');
    return { sent: false as const, reason: 'send_failed' as const };
  }
}