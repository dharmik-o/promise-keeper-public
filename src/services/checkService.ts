import { assessEpic, checkDate, scorePromise } from '../engine/check';
import { reasons } from '../engine/talkTrack';
import { evidenceChips } from '../engine/chips';
import { fixesFor } from '../engine/whatIf';
import { deliveredOn } from '../engine/verdict';
import { listOpenByEpic } from '../db/commitments';
import { todayIso } from '../db/db';
import { getEvidence, insertCheck, insertEvent } from '../db/history';
import { ensureSchema } from '../db/migrations';
import { CHECK_LABEL, fmtDate, fmtMoney, VERDICT_LABEL } from '../format';
import type { Mode } from '../jira/client';
import { loadEpicFacts } from '../jira/epics';
import { getSettings } from '../settings';

import { InputError } from '../errors';
export { InputError };

export interface CheckInput {
  customer: string;
  epicKey: string;
  date: string; // YYYY-MM-DD
  value?: number | null;
  source: 'ui' | 'rovo';
  actor: string | null;
  mode: Mode;
}

/** SPEC 6.3 step 5 with I/O. The one function the Check form, the panel and Rovo all call, so numbers always match. */
export async function checkPromise(input: CheckInput) {
  const customer = input.customer?.trim();
  if (!customer) throw new InputError('Customer is required.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date ?? '') || Number.isNaN(Date.parse(input.date))) {
    throw new InputError('Please give the date as YYYY-MM-DD.');
  }
  const today = todayIso();
  if (input.date < today) throw new InputError('The promised date is in the past.');

  await ensureSchema();
  const [settings, { facts, meta }, evidence, open] = await Promise.all([
    getSettings(), loadEpicFacts(input.epicKey, input.mode), getEvidence(input.epicKey), listOpenByEpic(input.epicKey),
  ]);
  const a = assessEpic(facts, evidence, settings, today);
  const r = checkDate(a, facts, evidence, today, input.date);

  const competing = open.map((c) => ({
    id: c.id, customer: c.customer_name, title: c.title, date: c.promised_date, valueUsd: c.value_usd, verdict: c.verdict,
  }));
  const competingTotal = competing.reduce((s, c) => s + c.valueUsd, 0);
  const why = reasons(r.signals, a.forecast, facts, evidence, input.date);
  const delivered = r.alreadyDelivered ? deliveredOn(facts) : null;

  const summary =
    r.verdict === 'CANT_ASSESS' ? `Can't assess ${meta.key}: the epic has no child issues. Break it into issues first; Promise Keeper forecasts from child issues.`
    : r.alreadyDelivered ? `Safe. ${meta.key} was already delivered${delivered ? ` on ${fmtDate(delivered, true)}` : ''}.`
    : `${CHECK_LABEL[r.verdict]} for ${customer} on ${fmtDate(input.date, true)}. Projected finish ${fmtDate(r.projectedFinish, true)}. `
      + `Recommended safe date ${fmtDate(r.safeDate, true)}.${why.length ? ` Why: ${why.slice(0, 3).join('; ')}.` : ''}`
      + (competing.length ? ` ${fmtMoney(competingTotal)} already depends on this epic (${competing.map((c) => `${c.customer} ${VERDICT_LABEL[c.verdict ?? 'ON_PACE']}`).join(', ')}).` : '');

  await insertCheck({
    customerName: customer, epicKey: meta.key, requestedDate: input.date, verdict: r.verdict,
    projectedFinish: r.verdict === 'CANT_ASSESS' ? null : r.projectedFinish, safeDate: r.verdict === 'CANT_ASSESS' ? null : r.safeDate,
    valueUsd: input.value ?? null, source: input.source, actor: input.actor,
  });
  await insertEvent({ kind: 'check', epicKey: meta.key, to: r.verdict, actor: input.actor, message: `${customer}: ${summary}` });

  return {
    summary,
    verdict: r.verdict,
    requestedDate: input.date,
    projectedFinish: r.projectedFinish,
    safeDate: r.safeDate,
    risk: r.risk,
    reasons: why,
    alreadyDelivered: r.alreadyDelivered,
    deliveredOn: delivered,
    epic: { key: meta.key, summary: meta.summary },
    forecast: a.forecast,
    competing,
    competingTotal,
    evidenceAsOf: evidence?.fetchedAt ?? null,
    chips: evidenceChips(a.forecast, facts, evidence, { P: input.date }),
    // Power-up: concrete levers that would make the requested date safe.
    // Verdict the promise would start with if logged for the requested date (when safe) or the safe date: buffer alone doesn't clear open risks.
    startsAs: r.verdict === 'CANT_ASSESS' || r.alreadyDelivered ? null
      : scorePromise(a, facts, evidence, today, r.verdict === 'SAFE' ? input.date : r.safeDate, 'open').verdict,
    fixes: r.verdict === 'NOT_SAFE' || r.verdict === 'TIGHT' ? fixesFor(facts, evidence, settings, today, input.date) : [],
  };
}
