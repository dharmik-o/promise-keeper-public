import { route } from '@forge/api';
import { fmtDate, fmtMoney, VERDICT_LABEL } from '../format';
import type { PromiseVerdict } from '../engine/types';
import { jira } from './client';

export interface AlertItem {
  ownerAccountId: string | null;
  customer: string;
  title: string;
  promised: string;
  valueUsd: number;
  dealType: string | null;
  from: PromiseVerdict | null;
  to: PromiseVerdict;
  why: string[];
  safe: string;
}

const text = (t: string, bold = false, italic = false) => ({
  type: 'text', text: t, ...(bold || italic ? { marks: [...(bold ? [{ type: 'strong' }] : []), ...(italic ? [{ type: 'em' }] : [])] } : {}),
});
const mention = (id: string) => ({ type: 'mention', attrs: { id } });
const para = (...content: unknown[]) => ({ type: 'paragraph', content });

/** SPEC 4.5: one ADF comment per epic per run, listing every promise that got worse and @mentioning each owner. */
export function alertDoc(items: AlertItem[]) {
  const blocks: unknown[] = [para(text('⚠ Promise Keeper: promise at risk', true))];
  for (const i of items) {
    blocks.push(
      para(
        ...(i.ownerAccountId ? [mention(i.ownerAccountId), text(': ')] : []),
        text(i.customer, true), text(' was promised '), text(i.title, false, true), text(' by '), text(fmtDate(i.promised), true),
        text(` (${fmtMoney(i.valueUsd)}${i.dealType ? ` ${i.dealType}` : ''}). Verdict changed `),
        text(`${i.from ? VERDICT_LABEL[i.from] : 'new'} → ${VERDICT_LABEL[i.to]}`, true), text('.'),
      ),
      para(text(`Why: ${i.why.slice(0, 3).join(' · ') || 'see the epic forecast'}.`)),
      para(text('Suggested safe date: '), text(fmtDate(i.safe), true), text('. Talk track and history: Promise Keeper → Register.')),
    );
  }
  return { type: 'doc', version: 1, content: blocks };
}

/** "Promise kept" (DELIVERED) comment. */
export function keptDoc(items: { ownerAccountId: string | null; customer: string; title: string; promised: string }[]) {
  return {
    type: 'doc', version: 1,
    content: [para(text('✅ Promise Keeper: promise kept', true)), ...items.map((i) => para(
      ...(i.ownerAccountId ? [mention(i.ownerAccountId), text(': ')] : []),
      text(i.customer, true), text(' was promised '), text(i.title, false, true), text(' by '), text(fmtDate(i.promised), true),
      text('. Delivered on time.'),
    ))],
  };
}

/** Engineering can't commit: tells the promise owner on the epic, with the reason. */
export function declinedDoc(i: { ownerAccountId: string | null; customer: string; title: string; promised: string; note: string }) {
  return {
    type: 'doc', version: 1,
    content: [
      para(text("⛔ Promise Keeper: engineering can't commit", true)),
      para(...(i.ownerAccountId ? [mention(i.ownerAccountId), text(': ')] : []), text(i.customer, true), text(' was promised '),
        text(i.title, false, true), text(' by '), text(fmtDate(i.promised), true), text('. Engineering says: '), text(i.note, false, true)),
      para(text('Check a new date in Promise Keeper → Check a promise before you talk to the customer.')),
    ],
  };
}

/** Posts as the app (SPEC 6.7). Returns the Jira comment id. */
export async function postComment(epicKey: string, body: unknown): Promise<string> {
  const r = await jira('asApp', route`/rest/api/3/issue/${epicKey}/comment`, { method: 'POST', body: { body } });
  return String(r.id);
}
