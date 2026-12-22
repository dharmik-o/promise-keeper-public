import { findOrCreateCustomer } from '../db/customers';
import { getCommitment, insertCommitment, setEngineering, setStatus, updateCommitment } from '../db/commitments';
import { todayIso } from '../db/db';
import { fmtDate, fmtMoney } from '../format';
import { insertEvent } from '../db/history';
import { ensureSchema } from '../db/migrations';
import type { Mode } from '../jira/client';
import { declinedDoc, postComment } from '../jira/comments';
import { loadEpicFacts } from '../jira/epics';
import { getSettings } from '../settings';
import { InputError } from './checkService';
import { scoreEpic, workQueue } from './score';

export interface CommitmentInput {
  customer: string;
  title: string;
  epicKey: string;
  promisedDate: string;
  valueUsd: number;
  dealType?: 'new' | 'renewal' | 'expansion' | null;
  dealDate?: string | null;
  ownerAccountId?: string | null;
  notes?: string | null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Validate (trust boundary: UI and Rovo input), insert, score immediately. SPEC 4.4 / 6.9 log_commitment. */
function validate(input: CommitmentInput) {
  const customer = input.customer?.trim();
  const title = input.title?.trim();
  if (!customer) throw new InputError('Customer is required.');
  if (!title) throw new InputError('Title is required.');
  if (title.length > 300 || customer.length > 200) throw new InputError('Title or customer name is too long.');
  if (!DATE.test(input.promisedDate ?? '') || Number.isNaN(Date.parse(input.promisedDate))) throw new InputError('Promised date must be YYYY-MM-DD.');
  if (input.promisedDate < todayIso()) throw new InputError('The promised date is in the past.');
  if (input.dealDate && !DATE.test(input.dealDate)) throw new InputError('Deal date must be YYYY-MM-DD.');
  const value = Number(input.valueUsd);
  if (!Number.isFinite(value) || value < 0) throw new InputError('Value must be a number of 0 or more.');
  if (input.dealType && !['new', 'renewal', 'expansion'].includes(input.dealType)) throw new InputError('Deal type must be new, renewal or expansion.');
  return { customer, title, value };
}

export async function createCommitment(input: CommitmentInput, ctx: { actor: string | null; source: 'ui' | 'rovo'; mode: Mode }) {
  const { customer, title, value } = validate(input);
  await ensureSchema();
  const { meta } = await loadEpicFacts(input.epicKey, ctx.mode); // also proves the epic exists and the user can see it
  if (!meta.isEpic) throw new InputError(`${meta.key} is not an epic.`);
  const cust = await findOrCreateCustomer(customer);
  const id = await insertCommitment({
    customerId: cust.id, title, epicKey: meta.key, epicId: meta.id, promisedDate: input.promisedDate, valueUsd: value,
    dealType: input.dealType ?? null, dealDate: input.dealDate ?? null, ownerAccountId: input.ownerAccountId ?? ctx.actor,
    source: ctx.source, notes: input.notes ?? null, createdBy: ctx.actor,
  });
  await insertEvent({ kind: 'created', commitmentId: id, epicKey: meta.key, actor: ctx.actor, message: `${cust.name}: ${title}` });
  await scoreEpic(meta.key, ctx.mode, ctx.actor);
  return getCommitment(id);
}

const queueSync = async (id: string) => {
  try { await workQueue.push([{ body: { type: 'graph-sync', commitmentId: id } }]); } catch (e) { console.error('graph-sync push failed', String(e)); }
};

/** SPEC 4.4 edit: same validation, then rescore the epic(s). The edited row starts a new alert baseline. */
export async function editCommitment(id: string, input: CommitmentInput, ctx: { actor: string | null; mode: Mode }) {
  const { customer, title, value } = validate(input);
  await ensureSchema();
  const before = await getCommitment(id);
  if (!before) throw new InputError('That promise no longer exists.');
  if (before.status === 'withdrawn' || before.status === 'delivered') throw new InputError(`This promise was ${before.status}. Log a new one instead.`);
  const { meta } = await loadEpicFacts(input.epicKey, ctx.mode);
  if (!meta.isEpic) throw new InputError(`${meta.key} is not an epic.`);
  const cust = await findOrCreateCustomer(customer);
  await updateCommitment(id, {
    customerId: cust.id, title, epicKey: meta.key, epicId: meta.id, promisedDate: input.promisedDate, valueUsd: value,
    dealType: input.dealType ?? null, dealDate: input.dealDate ?? null, ownerAccountId: input.ownerAccountId ?? before.owner_account_id,
    notes: input.notes ?? null,
  });
  const resetEng = before.promised_date !== input.promisedDate || before.epic_key !== meta.key; // new terms need a new sign-off
  if (resetEng) await setEngineering(id, null, null, null);
  const changes = [
    before.promised_date !== input.promisedDate && `date ${fmtDate(before.promised_date)} → ${fmtDate(input.promisedDate)}`,
    before.value_usd !== value && `value ${fmtMoney(before.value_usd)} → ${fmtMoney(value)}`,
    before.epic_key !== meta.key && `epic ${before.epic_key} → ${meta.key}`,
    before.title !== title && 'title',
    resetEng && before.eng_status && 'engineering sign-off reset',
  ].filter(Boolean).join(', ');
  await insertEvent({ kind: 'edited', commitmentId: id, epicKey: meta.key, actor: ctx.actor, message: `${cust.name}: ${changes || 'details'}` });
  await scoreEpic(meta.key, ctx.mode, ctx.actor);
  if (before.epic_key !== meta.key) await scoreEpic(before.epic_key, ctx.mode, ctx.actor);
  await queueSync(id);
  return getCommitment(id);
}

// shortcut: anyone who can open the epic panel can sign off; restrict to the epic's project admins if teams ask for it.
/** Engineering sign-off from the epic panel. "Can't commit" needs a reason and @mentions the owner on the epic. */
export async function signOff(id: string, status: string, note: unknown, ctx: { actor: string | null }) {
  if (status !== 'accepted' && status !== 'declined') throw new InputError("Choose Accept or Can't commit.");
  const why = String(note ?? '').trim();
  if (status === 'declined' && !why) throw new InputError("Say why engineering can't commit: the account owner sees it.");
  if (why.length > 300) throw new InputError('Keep the reason under 300 characters.');
  await ensureSchema();
  const c = await getCommitment(id);
  if (!c) throw new InputError('That promise no longer exists.');
  if (c.status !== 'open') throw new InputError('Only open promises can be signed off.');
  await setEngineering(id, status, ctx.actor, why || null);
  let commentId: string | null = null;
  if (status === 'declined' && (await getSettings()).alertsEnabled) {
    try { commentId = await postComment(c.epic_key, declinedDoc({ ownerAccountId: c.owner_account_id, customer: c.customer_name, title: c.title, promised: c.promised_date, note: why })); }
    catch (e) { console.warn('declined comment failed', String(e)); }
  }
  await insertEvent({ kind: status, commitmentId: id, epicKey: c.epic_key, actor: ctx.actor, jiraCommentId: commentId, message: `${c.customer_name}: ${c.title}${why ? ` (${why})` : ''}` });
  return { ...(await getCommitment(id)), ownerNotified: !!commentId };
}

export async function withdrawCommitment(id: string, ctx: { actor: string | null }) {
  const c = await getCommitment(id);
  if (!c) throw new InputError('That promise no longer exists.');
  await setStatus(id, 'withdrawn');
  await insertEvent({ kind: 'withdrawn', commitmentId: id, epicKey: c.epic_key, from: c.verdict, actor: ctx.actor, message: `${c.customer_name}: ${c.title}` });
  await queueSync(id);
  return { id, status: 'withdrawn' };
}
