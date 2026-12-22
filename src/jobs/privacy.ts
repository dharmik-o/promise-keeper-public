// Atlassian personal data reporting: every stored accountId is reported weekly; closed accounts are erased.
import { privacy } from '@forge/api';
import { exec, q } from '../db/db';
import { ensureSchema } from '../db/migrations';

type Seen = { id: string | null; at: unknown };

/** Latest time we stored or refreshed each accountId, in the shape the reporting API wants. */
export function latestPerAccount(seen: Seen[]) {
  const latest = new Map<string, number>();
  for (const s of seen) {
    if (!s.id || s.id === 'unknown') continue;
    const t = s.at ? new Date(s.at as string).getTime() : NaN;
    const ms = Number.isFinite(t) ? t : Date.now();
    latest.set(s.id, Math.max(latest.get(s.id) ?? 0, ms));
  }
  return [...latest].map(([accountId, ms]) => ({ accountId, updatedAt: new Date(ms).toISOString() }));
}

const parseIds = (json: unknown): string[] => {
  try { const v = JSON.parse(String(json ?? '[]')); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
};

async function storedAccounts() {
  const rows = await q<Seen>(
    `SELECT owner_account_id AS id, updated_at AS at FROM commitments WHERE owner_account_id IS NOT NULL
     UNION ALL SELECT created_by, updated_at FROM commitments WHERE created_by IS NOT NULL
     UNION ALL SELECT eng_by, eng_at FROM commitments WHERE eng_by IS NOT NULL
     UNION ALL SELECT actor, at FROM commitment_events WHERE actor IS NOT NULL
     UNION ALL SELECT actor, at FROM checks WHERE actor IS NOT NULL
     UNION ALL SELECT fetched_by, fetched_at FROM epic_evidence WHERE fetched_by IS NOT NULL`);
  const teams = await q<{ team_members_json: string | null; fetched_at: unknown }>(
    'SELECT team_members_json, fetched_at FROM epic_evidence WHERE team_members_json IS NOT NULL');
  for (const t of teams) for (const id of parseIds(t.team_members_json)) rows.push({ id, at: t.fetched_at });
  return latestPerAccount(rows);
}

/** Removes a closed account from every column that holds an accountId. Promises themselves are kept. */
async function eraseAccount(id: string) {
  await exec('UPDATE commitments SET owner_account_id = NULL WHERE owner_account_id = ?', id);
  await exec('UPDATE commitments SET created_by = NULL WHERE created_by = ?', id);
  await exec('UPDATE commitments SET eng_by = NULL WHERE eng_by = ?', id);
  await exec('UPDATE commitment_events SET actor = NULL WHERE actor = ?', id);
  await exec('UPDATE checks SET actor = NULL WHERE actor = ?', id);
  await exec('UPDATE epic_evidence SET fetched_by = NULL WHERE fetched_by = ?', id);
  const teams = await q<{ epic_key: string; team_members_json: string }>(
    'SELECT epic_key, team_members_json FROM epic_evidence WHERE team_members_json LIKE ?', `%${id}%`);
  for (const t of teams) {
    await exec('UPDATE epic_evidence SET team_members_json = ? WHERE epic_key = ?',
      JSON.stringify(parseIds(t.team_members_json).filter((m) => m !== id)), t.epic_key);
  }
}

// shortcut: fixed weekly trigger, ignores a Cycle-Period header other than the 7-day default (the @forge/api helper hides it).
export async function runPrivacyReport() {
  await ensureSchema();
  const accounts = await storedAccounts();
  const updates = await privacy.reportPersonalData(accounts);
  const closed = updates.filter((u) => u.status === 'closed').map((u) => u.accountId);
  for (const id of closed) await eraseAccount(id);
  // 'updated' needs no action: names and avatars are never stored, they are fetched live.
  const result = { reported: accounts.length, closed: closed.length, updated: updates.length - closed.length };
  console.log('privacy report done', JSON.stringify(result));
  return result;
}
