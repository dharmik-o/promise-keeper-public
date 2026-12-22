// Call catcher with I/O: find promises in pasted call notes, then run the same checkPromise() the form and Rovo use on each.
import { listAll } from '../db/commitments';
import { listCustomers } from '../db/customers';
import { todayIso } from '../db/db';
import { ensureSchema } from '../db/migrations';
import { detectCustomer, findPromises } from '../engine/callNotes';
import type { Mode } from '../jira/client';
import { searchEpics } from '../jira/epics';
import { checkPromise, InputError } from './checkService';

export async function scanCallNotes(input: { customer?: string; text: string; actor: string | null; mode: Mode }) {
  const text = String(input.text ?? '');
  if (!text.trim()) throw new InputError('Paste the call notes or transcript first.');
  if (text.length > 30_000) throw new InputError('That is too long: paste up to 30,000 characters (about 45 minutes of transcript).');
  await ensureSchema();
  const [epics, rows, customers] = await Promise.all([searchEpics('', input.mode, 50), listAll(), listCustomers()]);
  const customer = input.customer?.trim() || detectCustomer(text, customers.map((c) => c.name));
  if (!customer) throw new InputError('Which customer was the call with? Pick one: the notes name no known customer.');
  const heard = findPromises(text, todayIso(), epics, rows.filter((r) => r.status !== 'withdrawn').map((r) => ({ epic_key: r.epic_key, title: r.title })));
  const checks = await Promise.all(heard.map((h) => checkPromise({ customer, epicKey: h.epic.key, date: h.date, source: 'ui', actor: input.actor, mode: input.mode })));
  return { customer, found: heard.map((h, i) => ({ ...h, check: checks[i] })) };
}
