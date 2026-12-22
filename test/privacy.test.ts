import { describe, expect, it, vi } from 'vitest';
vi.mock('@forge/api', () => ({ privacy: {} }));
vi.mock('../src/db/db', () => ({}));
vi.mock('../src/db/migrations', () => ({}));
import { latestPerAccount } from '../src/jobs/privacy';

describe('latestPerAccount', () => {
  it('keeps one entry per account with its latest time, skipping empty and unknown ids', () => {
    const out = latestPerAccount([
      { id: 'a', at: '2026-12-01T10:00:00Z' },
      { id: 'a', at: '2026-12-10T10:00:00Z' },
      { id: 'b', at: new Date('2026-11-05T00:00:00Z') },
      { id: null, at: '2026-12-01T00:00:00Z' },
      { id: 'unknown', at: '2026-12-01T00:00:00Z' },
    ]);
    expect(out).toEqual([
      { accountId: 'a', updatedAt: '2026-12-10T10:00:00.000Z' },
      { accountId: 'b', updatedAt: '2026-11-05T00:00:00.000Z' },
    ]);
  });
  it('uses now when the stored time is missing', () => {
    const [r] = latestPerAccount([{ id: 'c', at: null }]);
    expect(Date.now() - Date.parse(r.updatedAt)).toBeLessThan(5000);
  });
});
