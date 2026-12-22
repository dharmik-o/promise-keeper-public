// Read-only explanations for the drawer, the panel and Rovo: verdict, reasons, chips, talk track, fixes. No writes.
import { route } from '@forge/api';
import type { Commitment } from '../db/commitments';
import { todayIso } from '../db/db';
import { getEvidence } from '../db/history';
import { assessEpic, checkDate, scorePromise } from '../engine/check';
import { evidenceChips } from '../engine/chips';
import { customerReasons, reasons, talkTrack } from '../engine/talkTrack';
import type { EpicFacts, FullEvidence } from '../engine/types';
import { epicDelivered } from '../engine/verdict';
import { fixesFor } from '../engine/whatIf';
import { jira, type Mode } from '../jira/client';
import { loadEpicFacts } from '../jira/epics';
import { getSettings } from '../settings';

export async function explainPromise(c: Commitment, mode: Mode, preloaded?: { facts: EpicFacts; evidence: FullEvidence | null }) {
  const [settings, loaded, evidence] = await Promise.all([
    getSettings(), preloaded ? Promise.resolve({ facts: preloaded.facts }) : loadEpicFacts(c.epic_key, mode),
    preloaded ? Promise.resolve(preloaded.evidence) : getEvidence(c.epic_key),
  ]);
  const facts = loaded.facts;
  const today = todayIso();
  const a = assessEpic(facts, evidence, settings, today);
  const s = scorePromise(a, facts, evidence, today, c.promised_date, c.status);
  const why = reasons(s.signals, a.forecast, facts, evidence, c.promised_date);
  const verdict = s.verdict;
  const open = c.status === 'open' && verdict !== 'DELIVERED';
  return {
    verdict, deliveredLate: verdict === 'MISSED' && epicDelivered(facts), risk: s.risk, reasons: why,
    projectedFinish: a.forecast.projectedFinish, safeDate: a.safeDate,
    chips: evidenceChips(a.forecast, facts, evidence, { P: c.promised_date }),
    talkTrack: verdict ? talkTrack({
      deliveredLate: epicDelivered(facts), today, customer: c.customer_name, title: c.title, verdict, promised: c.promised_date, projectedFinish: a.forecast.projectedFinish,
      safe: a.safeDate, reasons: customerReasons(s.signals), dealType: c.deal_type, dealDate: c.deal_date,
    }) : null,
    fixes: open && checkDate(a, facts, evidence, today, c.promised_date).verdict !== 'SAFE'
      ? fixesFor(facts, evidence, settings, today, c.promised_date) : [],
  };
}

/** accountId → {name, avatar} for display (one bulk call, as the user). */
export async function userNames(ids: (string | null | undefined)[]) {
  const uniq = [...new Set(ids.filter(Boolean))] as string[];
  const out: Record<string, { name: string; avatar: string | null }> = {};
  for (let i = 0; i < uniq.length; i += 100) {
    const params = new URLSearchParams(uniq.slice(i, i + 100).map((id) => ['accountId', id]));
    try {
      const r: any = await jira('asUser', route`/rest/api/3/user/bulk?${params}`);
      for (const u of r.values ?? []) out[u.accountId] = { name: u.displayName, avatar: u.avatarUrls?.['24x24'] ?? null };
    } catch (e) { console.warn('user bulk failed', String(e)); }
  }
  return out;
}

