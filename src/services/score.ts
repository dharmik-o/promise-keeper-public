import { Queue } from '@forge/events';
import { assessEpic, scorePromise } from '../engine/check';
import { customerReasons, reasons, talkTrack } from '../engine/talkTrack';
import { epicDelivered, isWorse, statusFor } from '../engine/verdict';
import type { PromiseVerdict } from '../engine/types';
import { setAlerted, listOpenByEpic, updateScore } from '../db/commitments';
import { todayIso } from '../db/db';
import { getEvidence, insertEvent, insertSnapshot } from '../db/history';
import { ensureSchema } from '../db/migrations';
import type { Mode } from '../jira/client';
import { alertDoc, keptDoc, postComment, type AlertItem } from '../jira/comments';
import { loadEpicFacts } from '../jira/epics';
import { getSettings } from '../settings';

export const workQueue = new Queue({ key: 'pk-work' });

export interface ScoredPromise {
  id: string;
  customer: string;
  from: PromiseVerdict | null;
  to: PromiseVerdict | null;
  risk: number;
  talkTrack: string | null;
}

/**
 * SPEC 6.7: load the epic → engine → snapshot → update each open promise → one alert comment
 * for promises that got worse, one "kept" comment for newly delivered ones → events → graph-sync jobs.
 */
export async function scoreEpic(epicKey: string, mode: Mode, actor: string | null = null) {
  await ensureSchema();
  const [settings, { facts, meta }, evidence, rows] = await Promise.all([
    getSettings(), loadEpicFacts(epicKey, mode), getEvidence(epicKey), listOpenByEpic(epicKey),
  ]);
  const today = todayIso();
  const a = assessEpic(facts, evidence, settings, today);

  const scored: ScoredPromise[] = [];
  const worse: (AlertItem & { id: string })[] = [];
  const kept: { id: string; ownerAccountId: string | null; customer: string; title: string; promised: string }[] = [];
  const changed: string[] = [];

  for (const c of rows) {
    const s = scorePromise(a, facts, evidence, today, c.promised_date, c.status);
    const why = reasons(s.signals, a.forecast, facts, evidence, c.promised_date);
    await updateScore(c.id, {
      verdict: s.verdict, risk: s.risk, projectedFinish: a.forecast.projectedFinish, safeDate: a.safeDate,
      status: statusFor(s.verdict, c.status),
    });
    if (s.verdict !== c.verdict) {
      changed.push(c.id);
      await insertEvent({
        kind: s.verdict === 'DELIVERED' ? 'delivered' : s.verdict === 'MISSED' ? 'missed' : 'verdict_changed',
        commitmentId: c.id, epicKey, from: c.verdict, to: s.verdict, actor,
        message: `${c.customer_name}: ${why.slice(0, 2).join('; ') || 'rescored'}`,
      });
    }
    // Compare with the last verdict we alerted on, else the previous verdict; a brand-new promise never alerts.
    if (s.verdict && isWorse(c.last_alerted_verdict ?? c.verdict, s.verdict)) {
      worse.push({
        id: c.id, ownerAccountId: c.owner_account_id, customer: c.customer_name, title: c.title, promised: c.promised_date,
        valueUsd: c.value_usd, dealType: c.deal_type, from: c.verdict, to: s.verdict, why, safe: a.safeDate,
      });
    }
    if (s.verdict === 'DELIVERED' && c.verdict && c.verdict !== 'DELIVERED') { // a transition, not a promise logged as already delivered
      kept.push({ id: c.id, ownerAccountId: c.owner_account_id, customer: c.customer_name, title: c.title, promised: c.promised_date });
    }
    scored.push({
      id: c.id, customer: c.customer_name, from: c.verdict, to: s.verdict, risk: s.risk,
      talkTrack: s.verdict ? talkTrack({
        deliveredLate: epicDelivered(facts), today, customer: c.customer_name, title: c.title, verdict: s.verdict, promised: c.promised_date,
        projectedFinish: a.forecast.projectedFinish, safe: a.safeDate, reasons: customerReasons(s.signals), dealType: c.deal_type, dealDate: c.deal_date,
      }) : null,
    });
  }

  await insertSnapshot(epicKey, a, facts.due, { buffer: a.buffer, safeDate: a.safeDate, isEpic: meta.isEpic });

  let alertCommentId: string | null = null;
  if (settings.alertsEnabled && worse.length) {
    try {
      alertCommentId = await postComment(epicKey, alertDoc(worse));
      for (const w of worse) {
        await setAlerted(w.id, w.to);
        await insertEvent({
          kind: 'alert_sent', commitmentId: w.id, epicKey, from: w.from, to: w.to, jiraCommentId: alertCommentId, actor,
          message: `Alert posted on ${epicKey} for ${w.customer}`,
        });
      }
    } catch (e) {
      console.error('alert comment failed', epicKey, String(e)); // never block scoring on a comment failure
    }
  }
  if (settings.alertsEnabled && kept.length) {
    try { await postComment(epicKey, keptDoc(kept)); } catch (e) { console.error('kept comment failed', epicKey, String(e)); }
  }

  if (changed.length) {
    try { await workQueue.push(changed.map((id) => ({ body: { type: 'graph-sync', commitmentId: id } }))); }
    catch (e) { console.error('graph-sync queue push failed', String(e)); }
  }

  return { epic: meta, assessment: a, facts, evidence, scored, alertCommentId, alerted: worse.length };
}
