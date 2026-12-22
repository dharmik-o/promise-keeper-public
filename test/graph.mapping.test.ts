import { describe, expect, it } from 'vitest';
import type { Commitment } from '../src/db/commitments';
import { toGraphObjects } from '../src/graph/mapping';

const c = {
  id: 'c1', customer_id: 'cu1', customer_name: 'Acme Corp', title: 'SSO for all workspaces', epic_key: 'PKDEMO-1', epic_id: '1',
  promised_date: '2027-01-22', value_usd: 120000, deal_type: 'renewal', deal_date: null, owner_account_id: 'u1', status: 'open',
  verdict: 'DRIFTING', risk: 55, projected_finish: '2027-01-20', safe_date: '2027-02-05', last_scored_at: null,
  last_alerted_verdict: null, source: 'ui', notes: null, is_demo: 1,
} as Commitment;
const objs = (over: Partial<Commitment> = {}) => toGraphObjects({
  c: { ...c, ...over }, customer: { id: 'cu1', name: 'Acme Corp', segment: 'Enterprise', jsmOrgId: null },
  customerOpenTotal: 145000, siteUrl: 'https://x.atlassian.net', ownerName: 'Asha', now: new Date('2027-01-04T10:00:00Z'),
}) as any[];

describe('graph mapping (SPEC 6.6, SPEC 10)', () => {
  it('stable ids per customer and promise', () => {
    expect(objs().map((o) => o.id)).toEqual(['customer-cu1', 'deal-c1', 'commitment-c1']);
  });
  it('only the Document is associated with the epic', () => {
    const [org, deal, doc] = objs();
    expect(doc.associations.set).toEqual([{ associationType: 'issueIdOrKeys', values: ['PKDEMO-1'] }]);
    expect(deal.associations).toBeUndefined();
    expect(org.associations).toBeUndefined();
  });
  it('required fields are present on every object', () => {
    for (const o of objs()) {
      for (const k of ['schemaVersion', 'id', 'displayName', 'url', 'createdAt', 'lastUpdatedAt', 'updateSequenceNumber', 'permissions']) expect(o).toHaveProperty(k);
    }
    const [org, deal, doc] = objs();
    expect(org['atlassian:customer-org'].customerOrgLifeTimeValue).toEqual({ value: 145000, currencyCode: 'USD' });
    expect(deal['atlassian:deal']).toMatchObject({ accountName: 'Acme Corp', status: 'Drifting', isClosed: false });
    expect(doc['atlassian:document'].type.category).toBe('FORM');
    expect(doc.displayName).toBe('Promise: Acme Corp – SSO for all workspaces by Fri 22 Jan 2027 ($120k)');
  });
  it('a withdrawn promise closes the deal', () => {
    expect(objs({ status: 'withdrawn' })[1]['atlassian:deal']).toMatchObject({ status: 'Withdrawn', isClosed: true });
  });
});
