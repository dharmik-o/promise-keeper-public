import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/twg/evidence', () => ({
  twg: vi.fn(async (q: string) => {
    if (q === 'deploys') return [];
    throw new Error('goals: 200 [{"message":"Permission checks are temporarily unavailable.","extensions":{"code":"PERMISSION_RATE_LIMITED"}}]');
  }),
}));
import { twgHealth } from '../src/twg/health';

describe('Teamwork Graph health checks', () => {
  it('shows a rate limit as a plain warning, not a red error with raw JSON', async () => {
    const out = await twgHealth('c', { issueId: '1', projectId: '2' }, null);
    const by = Object.fromEntries(out.map((h) => [h.name, h]));
    expect(by['Goals linked to work items'].status).toBe('Warning');
    expect(by['Goals linked to work items'].detail).not.toContain('{');
    expect(by['Goal updates'].status).toBe('Warning'); // not "No linked goal", which would be a guess
    expect(by['Team members'].status).toBe('Warning');
    expect(by['Deployments'].status).toBe('Empty');
  });
});
