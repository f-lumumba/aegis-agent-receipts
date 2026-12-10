import { Body, Container, Head, Heading, Html, Preview, Text } from '@react-email/components';
import type { TemplateEntry } from './registry';

function LeadAlert({ submissionId = '' }: { submissionId?: string }) {
  return <Html lang="en"><Head /><Preview>A new demo request is ready for review.</Preview><Body style={{ backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }}><Container style={{ padding: '24px' }}><Heading>New demo request</Heading><Text>A request was saved to your protected Leads page. Sign in with two-step verification to review the contact details.</Text><Text>Reference: {submissionId}</Text><Text>Montclair LMK Holdings, LLC</Text></Container></Body></Html>;
}
export const template = { component: LeadAlert, subject: 'New Luspa Crest demo request', to: 'office@montclairlmk.com', displayName: 'Owner demo-request alert' } satisfies TemplateEntry;