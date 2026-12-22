import { describe, expect, it } from 'vitest';
import { detectCustomer, findPromises } from '../src/engine/callNotes';

const TODAY = '2026-12-16';
const EPICS = [
  { key: 'PKDEMO-1', summary: 'Single sign-on (SAML/OIDC)' },
  { key: 'PKDEMO-14', summary: 'Audit log export' },
  { key: 'PKDEMO-23', summary: 'EU data residency' },
  { key: 'PKDEMO-40', summary: 'Custom roles' },
];

describe('call catcher', () => {
  it('finds a promise by initials and a date with a suffix', () => {
    const r = findPromises("Asha: Yes, we'll have SSO ready by January 20th.", TODAY, EPICS);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ date: '2027-01-20', epic: { key: 'PKDEMO-1' }, dateText: 'January 20th' });
  });
  it('matches summary words, plural forms and explicit years', () => {
    const r = findPromises('The audit logs export should be live on 5 February 2027. Custom role support by 3 Mar.', TODAY, EPICS);
    expect(r.map((x) => [x.epic.key, x.date])).toEqual([['PKDEMO-14', '2027-02-05'], ['PKDEMO-40', '2027-03-03']]);
  });
  it('keeps "Jan. 20" in one sentence and matches the epic key', () => {
    const r = findPromises('PKDEMO-23 lands by Jan. 20. Thanks all.', TODAY, EPICS);
    expect(r.map((x) => [x.epic.key, x.date])).toEqual([['PKDEMO-23', '2027-01-20']]);
  });
  it('uses titles of logged promises for acronyms the summary lacks', () => {
    const r = findPromises('Can the SAML piece land by 2027-02-01?', TODAY, EPICS, [{ epic_key: 'PKDEMO-1', title: 'SAML federation for Acme' }]);
    expect(r[0]?.epic.key).toBe('PKDEMO-1');
  });
  it('drops a title-only match when another epic matches by its own name', () => {
    const r = findPromises('Can you get SSO to us by 2027-01-20?', TODAY, [...EPICS, { key: 'PKSPK-1', summary: 'Spike epic' }],
      [{ epic_key: 'PKSPK-1', title: 'SSO test promise' }]);
    expect(r.map((x) => x.epic.key)).toEqual(['PKDEMO-1']);
  });
  it('ignores past dates, sentences without a feature, and words that only look like months', () => {
    expect(findPromises('We met on 2026-12-01 about SSO. Pricing by 20 Jan is fine. We may decide 20 things.', TODAY, EPICS)).toEqual([]);
  });
  it('dedupes the same epic and date', () => {
    expect(findPromises('SSO by 20 Jan.\nSSO by 20 January, yes.', TODAY, EPICS)).toHaveLength(1);
  });
  it('detects a known customer as a whole word', () => {
    expect(detectCustomer('Weekly sync with GLOBEX team', ['Acme Corp', 'Globex'])).toBe('Globex');
    expect(detectCustomer('Acme Corp asked about SSO', ['Acme Corp', 'Globex'])).toBe('Acme Corp');
    expect(detectCustomer('Globexian partners', ['Globex'])).toBeNull();
  });
});
