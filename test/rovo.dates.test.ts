import { describe, expect, it } from 'vitest';
import { parsePromiseDate } from '../src/rovo/dates';
import { acronymMatch } from '../src/jira/parse';

describe('Rovo date input (SPEC 6.9)', () => {
  const T = '2026-12-15';
  it.each([
    ['2027-01-20', '2027-01-20'], ['20 Jan 2027', '2027-01-20'], ['20 January 2027', '2027-01-20'], ['20 Jan', '2027-01-20'],
    ['January 20', '2027-01-20'], ['Jan 20, 2027', '2027-01-20'], ['20th January', '2027-01-20'], ['18 Dec', '2026-12-18'],
    ['15 Dec', '2026-12-15'], ['14 Dec', '2027-12-14'],
  ])('%s → %s', (s, want) => expect(parsePromiseDate(s, T)).toBe(want));
  it.each(['next Friday', '2027-02-30', '20/01/2027', '32 Jan', 'Janx 20', ''])('rejects %s', (s) => expect(parsePromiseDate(s, T)).toBeNull());
});

describe('epic acronym matching', () => {
  it.each([['SSO', 'Single sign-on (SAML/OIDC)', true], ['sso', 'Single sign-on (SAML/OIDC)', true], ['EU', 'EU data residency', true],
    ['SSO', 'Audit log export', false], ['A', 'Audit log export', false]])('%s vs %s', (t, s, want) => expect(acronymMatch(s, t)).toBe(want));
});
