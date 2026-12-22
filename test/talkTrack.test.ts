import { describe, expect, it } from 'vitest';
import { assessEpic, scorePromise } from '../src/engine/check';
import { customerReasons, reasons, talkTrack } from '../src/engine/talkTrack';
import { DEFAULT_SETTINGS, type PromiseVerdict } from '../src/engine/types';
import { addWorkdays } from '../src/engine/workdays';
import { fmtDate, fmtMoney } from '../src/format';
import { ssoEpic, TODAY } from './fixtures/epics';

describe('formats (SPEC 4)', () => {
  it.each([[950, '$950'], [45_000, '$45k'], [120_000, '$120k'], [999_600, '$1M'], [1_500_000, '$1.5M'], [12_000_000, '$12M']])(
    '%i → %s', (n, s) => expect(fmtMoney(n)).toBe(s));
  it('dates read like Fri 8 Jan', () => {
    expect(fmtDate('2027-01-08')).toBe('Fri 8 Jan');
    expect(fmtDate('2027-02-13', true)).toBe('Sat 13 Feb 2027');
  });
});

describe('talk tracks (SPEC 6.8)', () => {
  const e = ssoEpic(3);
  const a = assessEpic(e, null, DEFAULT_SETTINGS, TODAY);
  const P = addWorkdays(TODAY, 14);
  const s = scorePromise(a, e, null, TODAY, P, 'open');
  const why = reasons(s.signals, a.forecast, e, null, P);

  it('reasons are strongest first and name the blockers', () => {
    expect(why[0]).toMatch(/projected finish/);
    expect(why.join(' ')).toContain('3 open blockers (B-1, B-2, B-3)');
  });
  it.each(['ON_PACE', 'DRIFTING', 'WILL_MISS', 'MISSED', 'DELIVERED', 'NO_PLAN'] as PromiseVerdict[])(
    '%s renders with no placeholder left', (verdict) => {
      const t = talkTrack({ today: TODAY, customer: 'Acme Corp', title: 'SSO', verdict, promised: P, projectedFinish: a.forecast.projectedFinish,
        safe: a.safeDate, reasons: customerReasons(s.signals), dealType: 'renewal', dealDate: null });
      expect(t).not.toMatch(/[{}]|undefined|null|NaN/);
      expect(t.length).toBeGreaterThan(20);
      expect(t).not.toMatch(/[A-Z]+-\d+|blocker/); // customers never see issue keys
    });

  // Verdicts come from risk points, so the text has to follow the dates.
  const base = { today: '2026-12-21', customer: 'Acme', title: 'SSO', reasons: [] as string[] };
  it('Will miss with a finish before the promise never says the forecast is after it', () => {
    const t = talkTrack({ ...base, verdict: 'WILL_MISS', promised: '2027-01-08', projectedFinish: '2027-01-06', safe: '2027-01-15' });
    expect(t).not.toMatch(/is after/);
    expect(t).toMatch(/serious risk/);
  });
  it('Will miss does not offer a safe date that is before the promise', () => {
    const t = talkTrack({ ...base, verdict: 'WILL_MISS', promised: '2027-01-29', projectedFinish: '2027-01-06', safe: '2027-01-15' });
    expect(t).not.toContain('15 Jan');
  });
  it('Drifting with a late finish gives the late date instead of "still targeting"', () => {
    const t = talkTrack({ ...base, verdict: 'DRIFTING', promised: '2027-01-08', projectedFinish: '2027-01-12', safe: '2027-01-22' });
    expect(t).toContain('12 Jan');
    expect(t).not.toMatch(/still targeting/);
  });
  it.each([['2026-12-24', 'Tue 22 Dec'], ['2026-12-21', 'Mon 21 Dec'], ['2027-01-15', 'Fri 8 Jan']])(
    'Drifting for %s confirms by %s, never in the past', (promised, by) => {
      const t = talkTrack({ ...base, verdict: 'DRIFTING', promised, projectedFinish: promised, safe: promised });
      expect(t).toContain(`confirm by ${by}`);
    });
  it('work delivered after the promise is announced, with no future date', () => {
    const t = talkTrack({ ...base, verdict: 'MISSED', deliveredLate: true, promised: '2026-12-10', projectedFinish: '2026-12-21', safe: '2026-12-25' });
    expect(t).toMatch(/now live/);
    expect(t).not.toContain('25 Dec');
  });
  it('a new deal reads as "new deal"', () => {
    const t = talkTrack({ ...base, verdict: 'WILL_MISS', dealType: 'new', promised: '2027-01-08', projectedFinish: '2027-01-12', safe: '2027-01-22' });
    expect(t).toContain('your new deal');
  });
});
