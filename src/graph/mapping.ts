// SPEC 6.6: one promise → Customer org, Deal, Document (associated with the epic). Pure; format from the M0 spike (NOTES).
import { fmtDate, fmtMoney, VERDICT_LABEL } from '../format';
import type { Commitment } from '../db/commitments';

export interface MapInput {
  c: Commitment;
  customer: { id: string; name: string; segment: string | null; jsmOrgId: string | null };
  customerOpenTotal: number;
  siteUrl: string;
  ownerName: string | null;
  now: Date;
}

export function toGraphObjects({ c, customer, customerOpenTotal, siteUrl, ownerName, now }: MapInput) {
  const iso = now.toISOString();
  const base = (id: string, displayName: string, url: string) => ({
    schemaVersion: '1.0', id, displayName, url, createdAt: iso, lastUpdatedAt: iso, updateSequenceNumber: now.getTime(),
    permissions: [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' as const }] }] }],
  });
  const register = `${siteUrl}/jira/apps`;
  const epicUrl = `${siteUrl}/browse/${c.epic_key}`;
  const verdict = c.status === 'withdrawn' ? 'Withdrawn' : c.verdict ? VERDICT_LABEL[c.verdict] : 'Not scored';
  const title = `${customer.name} – ${c.title}`;
  return [
    {
      ...base(`customer-${customer.id}`, customer.name, customer.jsmOrgId ? `${siteUrl}/jira/servicedesk/organizations/${customer.jsmOrgId}` : register),
      'atlassian:customer-org': {
        customerSegment: customer.segment ?? 'Unknown', status: 'Active',
        customerOrgLifeTimeValue: { value: customerOpenTotal, currencyCode: 'USD' },
      },
    },
    {
      ...base(`deal-${c.id}`, title, epicUrl),
      'atlassian:deal': {
        accountName: customer.name, stage: c.deal_type ?? 'unknown', status: verdict, isClosed: c.status !== 'open',
        opportunityAmount: { value: c.value_usd, currencyCode: 'USD' },
        ...(c.deal_date ? { dealClosedAt: `${c.deal_date}T00:00:00.000Z` } : {}),
      },
    },
    {
      ...base(`commitment-${c.id}`, `Promise: ${customer.name} – ${c.title} by ${fmtDate(c.promised_date, true)} (${fmtMoney(c.value_usd)})`, epicUrl),
      'atlassian:document': {
        type: { category: 'FORM' },
        content: {
          mimeType: 'text/plain',
          text: [
            `${customer.name} was promised "${c.title}" by ${fmtDate(c.promised_date, true)} (${fmtMoney(c.value_usd)} ${c.deal_type ?? 'deal'}).`,
            `Delivered by Jira epic ${c.epic_key}. Verdict: ${verdict}.`,
            c.projected_finish ? `Projected finish ${fmtDate(c.projected_finish, true)}; safe date ${c.safe_date ? fmtDate(c.safe_date, true) : 'n/a'}.` : '',
            ownerName ? `Owner: ${ownerName}.` : '',
          ].filter(Boolean).join(' '),
        },
      },
      associations: { lastUpdatedAt: iso, set: [{ associationType: 'issueIdOrKeys', values: [c.epic_key] }] },
    },
  ];
}
