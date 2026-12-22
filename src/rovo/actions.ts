// SPEC 6.9 Rovo actions. All run as the user; accountId comes from the invocation context, never from inputs.
// Each returns compact JSON with `summary` first so the agent can quote it.
import { listAll, listByCustomerName } from '../db/commitments';
import { todayIso } from '../db/db';
import { getEvidence } from '../db/history';
import { ensureSchema } from '../db/migrations';

import { fmtDate, fmtMoney, VERDICT_LABEL } from '../format';
import { epicOfIssue, resolveEpic } from '../jira/epics';
import { checkPromise, InputError } from '../services/checkService';
import { createCommitment } from '../services/commitmentService';
import { explainPromise } from '../services/explain';
import { isStale, refreshEvidence } from '../twg/evidence';
import { parsePromiseDate } from './dates';

const DATE_HELP = 'Please give the date as YYYY-MM-DD';
const RISKY = new Set(['DRIFTING', 'WILL_MISS', 'NO_PLAN', 'MISSED']);

const who = (payload: any, context: any): string | null =>
  context?.principal?.accountId ?? payload?.context?.accountId ?? context?.accountId ?? null;

async function timed<T>(name: string, fn: () => Promise<T>): Promise<T | { summary: string; error: string }> {
  const t0 = Date.now();
  try {
    await ensureSchema();
    return await fn();
  } catch (e: any) {
    console.error(`action ${name} failed`, String(e));
    const msg = e instanceof InputError ? e.message : `Promise Keeper could not finish this (${String(e?.message ?? e).slice(0, 120)}). Use the Check a promise tab in the Promise Keeper app.`;
    return { summary: msg, error: msg };
  } finally {
    console.log(`action ${name} took ${Date.now() - t0} ms`); // SPEC M7: each action under 8 s
  }
}

async function epicFor(feature: string | undefined, payload: any) {
  if (!feature?.trim()) {
    const here = payload?.context?.jira?.issueKey;
    if (here) { const k = await epicOfIssue(here, 'asUser'); if (k) return { key: k }; }
    return { error: 'Which epic or feature? Give an epic key like PKDEMO-1 or words from its name.' };
  }
  const titles = (await listAll()).map((c) => ({ epic_key: c.epic_key, title: c.title }));
  const hits = await resolveEpic(feature, 'asUser', titles);
  if (!hits.length) return { error: `No open epic matches "${feature}". Give the epic key, like PKDEMO-1.` };
  if (hits.length > 1) return { needsChoice: true, candidates: hits };
  return { key: hits[0].key };
}

export async function actionCheck(payload: any, context: any) {
  return timed('check_commitment', async () => {
    const date = parsePromiseDate(payload?.promisedDate, todayIso());
    if (!date) return { summary: DATE_HELP, error: DATE_HELP };
    const epic = await epicFor(payload?.feature, payload);
    if (!('key' in epic)) return { summary: epic.error ?? 'Several epics match: ask the user which one.', ...epic };
    // Refresh Teamwork Graph evidence only when stale; it has its own 6 s timeout and falls back to the cache.
    const cloudId = payload?.context?.cloudId;
    if (cloudId && isStale(await getEvidence(epic.key!))) {
      try { await refreshEvidence(epic.key!, cloudId, who(payload, context)); } catch (e) { console.warn('evidence refresh skipped', String(e)); }
    }
    const r = await checkPromise({ customer: payload?.customer, epicKey: epic.key!, date, value: payload?.value ?? null, source: 'rovo', actor: who(payload, context), mode: 'asUser' });
    const fixes = r.fixes.map((f) => `${f.label} → ${fmtDate(date, true)} becomes safe`);
    return {
      summary: r.summary, verdict: r.verdict, requestedDate: r.requestedDate, projectedFinish: r.projectedFinish, safeDate: r.safeDate,
      epic: r.epic, evidence: r.reasons.slice(0, 4),
      competingPromises: r.competing.map((c) => ({ customer: c.customer, date: c.date, value: fmtMoney(c.valueUsd), verdict: c.verdict ? VERDICT_LABEL[c.verdict] : null })),
      competingTotal: fmtMoney(r.competingTotal), waysToMakeItSafe: fixes, evidenceAsOf: r.evidenceAsOf,
    };
  });
}

export async function actionLog(payload: any, context: any) {
  return timed('log_commitment', async () => {
    const date = parsePromiseDate(payload?.promisedDate, todayIso());
    if (!date) return { summary: DATE_HELP, error: DATE_HELP };
    const epic = await epicFor(payload?.epicKey, payload);
    if (!('key' in epic)) return { summary: epic.error ?? 'Several epics match: ask the user which one.', ...epic };
    const c = await createCommitment(
      { customer: payload?.customer, title: payload?.title, epicKey: epic.key!, promisedDate: date, valueUsd: Number(payload?.value ?? 0) },
      { actor: who(payload, context), source: 'rovo', mode: 'asUser' },
    );
    if (!c) throw new Error('saved but could not be read back');
    return {
      summary: `Logged: ${c.customer_name} – ${c.title} by ${fmtDate(c.promised_date, true)} (${fmtMoney(c.value_usd)}) on ${c.epic_key}. Verdict ${c.verdict ? VERDICT_LABEL[c.verdict] : 'not scored yet'}; projected finish ${c.projected_finish ? fmtDate(c.projected_finish, true) : 'n/a'}, safe date ${c.safe_date ? fmtDate(c.safe_date, true) : 'n/a'}.`,
      id: c.id, verdict: c.verdict, projectedFinish: c.projected_finish, safeDate: c.safe_date,
    };
  });
}

export async function actionList(payload: any) {
  return timed('list_promises_for_customer', async () => {
    const name = String(payload?.customer ?? '').trim();
    const all = !name || ['all', '*', 'everyone', 'any'].includes(name.toLowerCase());
    const rows = all ? (await listAll()).filter((c) => c.status === 'open' || c.status === 'missed') : await listByCustomerName(name);
    if (!rows.length) return { summary: all ? 'There are no open promises.' : `No open promises found for "${name}".`, promises: [] };
    const atRisk = rows.filter((c) => RISKY.has(c.verdict ?? '')).slice(0, 5);
    const tracks = await Promise.all(atRisk.map(async (c) => {
      try { return [c.id, (await explainPromise(c, 'asUser')).talkTrack] as const; } catch { return [c.id, null] as const; }
    }));
    const tt = Object.fromEntries(tracks);
    const riskValue = rows.filter((c) => RISKY.has(c.verdict ?? '')).reduce((s, c) => s + c.value_usd, 0);
    return {
      summary: `${rows.length} open ${rows.length === 1 ? 'promise' : 'promises'}${all ? '' : ` for ${rows[0].customer_name}`}, ${fmtMoney(rows.reduce((s, c) => s + c.value_usd, 0))} in total; ${fmtMoney(riskValue)} at risk.`,
      promises: rows.slice(0, 25).map((c) => ({
        customer: c.customer_name, title: c.title, epic: c.epic_key, promisedDate: c.promised_date, value: fmtMoney(c.value_usd),
        verdict: c.verdict ? VERDICT_LABEL[c.verdict] : null, projectedFinish: c.projected_finish, safeDate: c.safe_date,
        engineering: c.eng_status === 'accepted' ? 'Accepted' : c.eng_status === 'declined' ? `Can't commit: ${c.eng_note}` : 'Awaiting sign-off',
        ...(tt[c.id] ? { talkTrack: tt[c.id] } : {}),
      })),
    };
  });
}

