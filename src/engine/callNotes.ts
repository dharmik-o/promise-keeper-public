// Call catcher: finds promise-like sentences in call notes or a transcript. Pure and rule-based (the app makes no LLM calls).
// A sentence counts when it names a future date and a feature that matches an open epic (key, initials like SSO, or summary words).
import { acronymMatch } from '../jira/parse';
import { parsePromiseDate } from '../rovo/dates';

export interface EpicRef { key: string; summary: string }
export interface Heard { quote: string; dateText: string; date: string; epic: EpicRef }

// shortcut: only explicit dates (20 Jan, January 20th, 2027-01-20); "end of month" or "the 20th" are missed. Rovo handles vague wording.
const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
const DATE_RE = new RegExp(
  `\\b(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON}(?:,?\\s+\\d{4})?|${MON}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)\\b`, 'gi');
const STOP = new Set(['the', 'and', 'for', 'with', 'all', 'new', 'from', 'into', 'our', 'your']);
const stems = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => w.replace(/s$/, ''));

/** How strongly a sentence names an epic: 0 none, 1 a word from a logged promise's title, 2 initials or summary words, 3 the epic key. */
function mentions(sentence: string, e: EpicRef, titles: string[]): number {
  if (sentence.toUpperCase().includes(e.key.toUpperCase())) return 3;
  const caps = sentence.match(/\b[A-Z][A-Z0-9]{1,5}\b/g) ?? [];
  if (caps.some((t) => acronymMatch(e.summary, t))) return 2;
  const want = [...new Set(stems(e.summary.split('(')[0]))];
  const have = new Set(stems(sentence));
  if (want.length && want.filter((w) => have.has(w)).length >= Math.min(2, want.length)) return 2;
  return caps.some((t) => titles.some((x) => x.toUpperCase().split(/\W+/).includes(t))) ? 1 : 0;
}

/** Every (epic, future date) pair said in the same sentence, first quote wins, at most 10. */
export function findPromises(text: string, today: string, epics: EpicRef[], promiseTitles: { epic_key: string; title: string }[] = []): Heard[] {
  const out = new Map<string, Heard>();
  // Split on line breaks and on sentence ends followed by a capital, so "Jan. 20" stays in one sentence.
  for (const raw of String(text ?? '').split(/\n+|(?<=[.!?])\s+(?=[A-Z"'])/)) {
    const sentence = raw.trim();
    if (!sentence) continue;
    const dates = [...sentence.matchAll(DATE_RE)]
      .map((m) => ({ text: m[0], date: parsePromiseDate(m[0].replace(/\bof\s+/i, '').replace(/\./g, ''), today) }))
      .filter((d): d is { text: string; date: string } => !!d.date && d.date >= today);
    if (!dates.length) continue;
    const scored = epics.map((e) => ({ e, s: mentions(sentence, e, promiseTitles.filter((p) => p.epic_key === e.key).map((p) => p.title)) }));
    const best = Math.max(0, ...scored.map((x) => x.s));
    for (const { e } of scored.filter((x) => best && x.s === best)) { // only the strongest match: a title word never beats the epic's own name
      for (const d of dates) {
        const k = `${e.key}|${d.date}`;
        if (!out.has(k)) out.set(k, { quote: sentence.slice(0, 300), dateText: d.text, date: d.date, epic: e });
      }
    }
  }
  return [...out.values()].slice(0, 10);
}

/** The first known customer named in the text (whole words, any case), or null. */
export function detectCustomer(text: string, names: string[]): string | null {
  const t = ` ${String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  return names.find((n) => { const w = n.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); return w && t.includes(` ${w} `); }) ?? null;
}
