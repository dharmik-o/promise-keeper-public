import type { CommitmentStatus, PromiseVerdict } from '../engine/types';
import { exec, isoDay, newId, q } from './db';

export interface Commitment {
  id: string;
  customer_id: string;
  customer_name: string;
  title: string;
  epic_key: string;
  epic_id: string | null;
  promised_date: string;
  value_usd: number;
  deal_type: string | null;
  deal_date: string | null;
  owner_account_id: string | null;
  status: CommitmentStatus;
  verdict: PromiseVerdict | null;
  risk: number | null;
  projected_finish: string | null;
  safe_date: string | null;
  last_scored_at: string | null;
  last_alerted_verdict: PromiseVerdict | null;
  source: string;
  notes: string | null;
  is_demo: number;
  created_at: string;
  eng_status: 'accepted' | 'declined' | null;
  eng_by: string | null;
  eng_note: string | null;
  eng_at: string | null;
}

const SELECT = 'SELECT c.*, cu.name AS customer_name FROM commitments c JOIN customers cu ON cu.id = c.customer_id';

const norm = (r: any): Commitment => ({
  ...r,
  promised_date: isoDay(r.promised_date)!,
  deal_date: isoDay(r.deal_date),
  projected_finish: isoDay(r.projected_finish),
  safe_date: isoDay(r.safe_date),
  value_usd: Number(r.value_usd),
  risk: r.risk == null ? null : Number(r.risk),
});

export const getCommitment = async (id: string) => (await q(`${SELECT} WHERE c.id = ?`, id)).map(norm)[0] ?? null;

export const listOpenByEpic = async (epicKey: string) =>
  (await q(`${SELECT} WHERE c.epic_key = ? AND c.status = 'open' ORDER BY c.promised_date`, epicKey)).map(norm);

export const listOpenEpicKeys = async () =>
  (await q<{ epic_key: string }>("SELECT DISTINCT epic_key FROM commitments WHERE status = 'open'")).map((r) => r.epic_key);

export const hasOpenForEpic = async (epicKey: string) =>
  (await q("SELECT 1 AS x FROM commitments WHERE epic_key = ? AND status = 'open' LIMIT 1", epicKey)).length > 0;

export interface NewCommitment {
  customerId: string;
  title: string;
  epicKey: string;
  epicId?: string | null;
  promisedDate: string;
  valueUsd: number;
  dealType?: string | null;
  dealDate?: string | null;
  ownerAccountId?: string | null;
  source: 'ui' | 'rovo' | 'demo';
  notes?: string | null;
  createdBy?: string | null;
  isDemo?: boolean;
}

export async function insertCommitment(c: NewCommitment): Promise<string> {
  const id = newId();
  await exec(
    `INSERT INTO commitments (id, customer_id, title, epic_key, epic_id, promised_date, value_usd, currency, deal_type, deal_date,
      owner_account_id, status, source, notes, created_by, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, 'open', ?, ?, ?, ?)`,
    id, c.customerId, c.title, c.epicKey, c.epicId ?? null, c.promisedDate, c.valueUsd, c.dealType ?? null, c.dealDate ?? null,
    c.ownerAccountId ?? null, c.source, c.notes ?? null, c.createdBy ?? null, c.isDemo ? 1 : 0,
  );
  return id;
}

export const updateScore = (
  id: string, s: { verdict: PromiseVerdict | null; risk: number; projectedFinish: string; safeDate: string; status: CommitmentStatus },
) => exec(
  'UPDATE commitments SET verdict = ?, risk = ?, projected_finish = ?, safe_date = ?, status = ?, last_scored_at = CURRENT_TIMESTAMP WHERE id = ?',
  s.verdict, s.risk, s.projectedFinish, s.safeDate, s.status, id,
);

export const setAlerted = (id: string, verdict: PromiseVerdict) =>
  exec('UPDATE commitments SET last_alerted_verdict = ? WHERE id = ?', verdict, id);

/** Every promise for the Register (all statuses; the UI filters). Newest promise date last. */
export const listAll = async () => (await q(`${SELECT} ORDER BY c.promised_date, cu.name`)).map(norm);

/** SPEC 4.1 summary tiles, straight from SQL so they always equal the table. */
export async function registerTiles() {
  const [t] = await q<any>(`SELECT
      SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_count,
      SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered_count,
      COALESCE(SUM(CASE WHEN (status = 'open' AND verdict IN ('DRIFTING','WILL_MISS','NO_PLAN')) OR status = 'missed' THEN value_usd END), 0) AS at_risk,
      COALESCE(SUM(CASE WHEN status = 'open' AND verdict = 'ON_PACE' THEN value_usd END), 0) AS on_pace
    FROM commitments`);
  const next = (await q<any>(`${SELECT} WHERE c.status = 'open' ORDER BY c.promised_date LIMIT 1`)).map(norm)[0] ?? null;
  return {
    open: Number(t?.open_count ?? 0), delivered: Number(t?.delivered_count ?? 0),
    atRisk: Number(t?.at_risk ?? 0), onPace: Number(t?.on_pace ?? 0),
    next: next ? { customer: next.customer_name, date: next.promised_date, valueUsd: Number(next.value_usd) } : null,
  };
}

export interface CommitmentEdit {
  customerId: string; title: string; epicKey: string; epicId: string | null; promisedDate: string; valueUsd: number;
  dealType: string | null; dealDate: string | null; ownerAccountId: string | null; notes: string | null;
}
/** An edit makes the new verdict the baseline: verdict and last alert are cleared so the user's own change never posts an alert. */
export const updateCommitment = (id: string, e: CommitmentEdit) => exec(
  `UPDATE commitments SET customer_id = ?, title = ?, epic_key = ?, epic_id = ?, promised_date = ?, value_usd = ?, deal_type = ?,
    deal_date = ?, owner_account_id = ?, notes = ?, verdict = NULL, last_alerted_verdict = NULL, status = 'open' WHERE id = ?`,
  e.customerId, e.title, e.epicKey, e.epicId, e.promisedDate, e.valueUsd, e.dealType, e.dealDate, e.ownerAccountId, e.notes, id,
);

/** Engineering sign-off; status null resets it to awaiting (after the date or epic changed). */
export const setEngineering = (id: string, status: 'accepted' | 'declined' | null, by: string | null, note: string | null) =>
  exec('UPDATE commitments SET eng_status = ?, eng_by = ?, eng_note = ?, eng_at = CURRENT_TIMESTAMP WHERE id = ?', status, by, note, id);

export const setStatus = (id: string, status: CommitmentStatus) => exec('UPDATE commitments SET status = ? WHERE id = ?', status, id);

export const setGraphSync = (id: string, status: 'pending' | 'ok' | 'failed' | 'off') =>
  exec(`UPDATE commitments SET graph_sync_status = ?, graph_synced_at = ${status === 'ok' ? 'CURRENT_TIMESTAMP' : 'graph_synced_at'} WHERE id = ?`, status, id);

/** Open promises for a customer name (case-insensitive substring, SPEC 6.9 list_promises_for_customer). */
export const listByCustomerName = async (name: string) =>
  (await q(`${SELECT} WHERE LOWER(cu.name) LIKE ? AND c.status IN ('open','missed') ORDER BY c.promised_date`, `%${name.toLowerCase()}%`)).map(norm);

/** Sum of a customer's open promise values (graph Customer org lifetime value). */
export const customerOpenTotal = async (customerId: string) =>
  Number((await q<{ s: number | null }>("SELECT SUM(value_usd) AS s FROM commitments WHERE customer_id = ? AND status = 'open'", customerId))[0]?.s ?? 0);
