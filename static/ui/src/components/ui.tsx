import React, { useEffect, useState } from 'react';
import Lozenge from '@atlaskit/lozenge';
import SectionMessage, { SectionMessageAction } from '@atlaskit/section-message';
import Spinner from '@atlaskit/spinner';
import Button from '@atlaskit/button/new';
import Tooltip from '@atlaskit/tooltip';
import { router, rovo } from '@forge/bridge';
import { token } from '@atlaskit/tokens';
import type { ApiError } from '../api';
import { ago, CHECK_LABEL, ts, VERDICT_LABEL, type Chip, type CheckVerdict, type Verdict } from '../shared';

const V_APPEARANCE: Record<Verdict, any> = {
  ON_PACE: 'success', DRIFTING: 'moved', WILL_MISS: 'removed', NO_PLAN: 'default', DELIVERED: 'success', MISSED: 'removed',
};
/** One-line meaning of each label, shown on hover so first-time users never need the docs. */
export const VERDICT_HELP: Record<Verdict, string> = {
  ON_PACE: 'On track to finish by the promised date.',
  DRIFTING: 'At risk: the forecast is close to the promised date or just past it, or risks are adding up. Watch it.',
  WILL_MISS: 'Very likely to miss the promised date: the forecast is late or the risks are too high. Tell the customer now (see the talk track).',
  NO_PLAN: 'The epic has no child issues, so there is nothing to forecast yet.',
  DELIVERED: 'All the work was done by the promised date.',
  MISSED: 'The promised date passed before the work was done.',
};
export const CHECK_HELP: Record<CheckVerdict, string> = {
  SAFE: 'The date is on or after the safe date, so it has a buffer.',
  TIGHT: 'The date is after the projected finish but before the safe date: no buffer.',
  NOT_SAFE: 'The date is before the projected finish.',
  CANT_ASSESS: 'The epic has no child issues to forecast from.',
};

export const VerdictLozenge = ({ v, note }: { v: Verdict | null; note?: string }) => v
  ? <Tooltip tag="span" content={note ? `${VERDICT_HELP[v]} ${note}` : VERDICT_HELP[v]}><span tabIndex={0} aria-label={`Verdict: ${VERDICT_LABEL[v]}. ${VERDICT_HELP[v]}`}><Lozenge appearance={V_APPEARANCE[v]} isBold={v === 'MISSED' || v === 'WILL_MISS'}>{VERDICT_LABEL[v]}</Lozenge></span></Tooltip>
  : <Lozenge>Not scored</Lozenge>;

/** Engineering sign-off of an open promise. Plain text while waiting, so colour stays for delivery risk; amber text after 5 days. */
export function EngLozenge({ c, users }: { c: any; users: Record<string, { name: string }> }) {
  if (c.status !== 'open') return null;
  const who = users[c.eng_by]?.name ?? 'someone';
  if (c.eng_status === 'accepted') return <Tooltip tag="span" content={`Engineering accepted this promise (${who}, ${ago(c.eng_at)}).`}><span tabIndex={0}><Lozenge appearance="success">Eng accepted</Lozenge></span></Tooltip>;
  if (c.eng_status === 'declined') return <Tooltip tag="span" content={`Engineering can't commit (${who}): ${c.eng_note ?? ''}`}><span tabIndex={0}><Lozenge appearance="removed">Eng can't commit</Lozenge></span></Tooltip>;
  const days = Math.floor((Date.now() - ts(c.eng_at ?? c.created_at)) / 864e5);
  const tip = `Waiting for engineering to accept this promise on the epic${days >= 1 ? ` (${days} ${days === 1 ? 'day' : 'days'} so far)` : ''}.`;
  const text = days >= 2 ? `Awaiting sign-off · ${days}d` : 'Awaiting sign-off';
  return <Tooltip tag="span" content={tip}><span tabIndex={0} aria-label={tip} style={{ whiteSpace: 'nowrap' }}>
    <span style={{ fontSize: 13, color: days >= 5 ? token('color.text.warning') : token('color.text.subtle') }}>{text}</span>
  </span></Tooltip>;
}

const C_APPEARANCE: Record<CheckVerdict, any> = { SAFE: 'success', TIGHT: 'moved', NOT_SAFE: 'removed', CANT_ASSESS: 'default' };
export const CheckLozenge = ({ v }: { v: CheckVerdict }) =>
  <Tooltip tag="span" content={CHECK_HELP[v]}><span tabIndex={0} aria-label={`Check result: ${CHECK_LABEL[v]}. ${CHECK_HELP[v]}`}><Lozenge appearance={C_APPEARANCE[v]} isBold>{CHECK_LABEL[v]}</Lozenge></span></Tooltip>;

export const VERDICT_COLOR: Record<Verdict, string> = {
  ON_PACE: token('color.icon.success'), DRIFTING: token('color.icon.warning'), WILL_MISS: token('color.icon.danger'),
  NO_PLAN: token('color.icon.subtle'), DELIVERED: token('color.icon.success'), MISSED: token('color.text.danger.bolder', '#5D1F1A'),
};

const TONE: Record<Chip['tone'], [string, string]> = {
  good: [token('color.background.success'), token('color.text.success')],
  warn: [token('color.background.warning'), token('color.text.warning')],
  bad: [token('color.background.danger'), token('color.text.danger')],
  neutral: [token('color.background.neutral'), token('color.text.subtle')],
};
export function Chips({ chips }: { chips: Chip[] }) {
  return (
    <ul aria-label="Evidence" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, listStyle: 'none', padding: 0, margin: '8px 0' }}>
      {chips.map((c, i) => {
        const quiet = c.tone === 'neutral' && c.label.startsWith('No '); // "none" states the spec keeps, shown as plain text
        const [bg, fg] = quiet ? ['transparent', token('color.text.subtlest')] : TONE[c.tone];
        const body = <span aria-label={`${c.label} (source: ${c.source})`}>{c.label}</span>;
        return (
          <li key={i} style={{ margin: 0 }}><Tooltip tag="span" content={`Source: ${c.source}`}>
            <span tabIndex={0} style={{ display: 'inline-block', background: bg, color: fg, borderRadius: 4, padding: quiet ? '2px 0' : '2px 8px', fontSize: 13, lineHeight: '20px' }}>
              {c.link ? <a href={c.link} onClick={(e) => { e.preventDefault(); router.open(c.link!); }} style={{ color: fg }}>{body}</a> : body}
            </span>
          </Tooltip></li>
        );
      })}
    </ul>
  );
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return <div role="status" aria-label={label} style={{ padding: 24, display: 'flex', gap: 8, alignItems: 'center' }}><Spinner size="medium" /> {label}…</div>;
}

export function ErrorBox({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  return (
    <SectionMessage appearance={error.code === 'SQL_NOT_READY' ? 'information' : 'error'} title={error.message}
      actions={onRetry ? [<SectionMessageAction key="r" onClick={onRetry}>Try again</SectionMessageAction>] : undefined}>
      {error.hint && <p>{error.hint}</p>}
    </SectionMessage>
  );
}

export const openRovo = (prompt: string) =>
  rovo.open({ type: 'forge', agentKey: 'promise-keeper', agentName: 'Promise Keeper', prompt }).catch(() =>
    rovo.open({ type: 'default', prompt: `Using Promise Keeper: ${prompt}` }).catch(() => undefined));

// Asked once per page; if the check itself fails, keep showing Rovo buttons (rovo.open has its own fallback).
let rovoOn: Promise<boolean> | null = null;
/** False on sites without Rovo, so we hide "Ask Rovo" buttons that would do nothing. */
export function useRovo() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    (rovoOn ??= rovo.isEnabled().catch(() => true)).then(setOn);
  }, []);
  return on;
}

export const openIssue =(key: string) => router.open(`/browse/${key}`);

export function CopyText({ text, label = 'Copy', primary }: { text: string; label?: string; primary?: boolean }) {
  const [done, setDone] = useState<'' | 'ok' | 'manual'>('');
  return (
    <div>
      <blockquote style={{ margin: '8px 0', padding: '8px 12px', borderLeft: `3px solid ${token('color.border.brand')}`, background: token('color.background.neutral.subtle') }}>{text}</blockquote>
      <Button appearance={primary ? 'primary' : 'default'} onClick={async () => {
        try { await navigator.clipboard.writeText(text); setDone('ok'); } catch { setDone('manual'); }
      }}>{done === 'ok' ? 'Copied' : label}</Button>
      {done === 'manual' && <textarea aria-label="Talk track text" readOnly value={text} rows={4} style={{ width: '100%', marginTop: 6 }} ref={(el) => el?.select()} />}
    </div>
  );
}

export const Tile = ({ label, value, sub, help }: { label: string; value: React.ReactNode; sub?: string; help?: string }) => (
  <div style={{ flex: '1 1 180px', border: `1px solid ${token('color.border')}`, borderRadius: 6, padding: '10px 14px' }}>
    <div style={{ fontSize: 12, color: token('color.text.subtle') }}>{help ? <Tooltip tag="span" content={help}><span tabIndex={0} style={{ borderBottom: `1px dotted ${token('color.border.bold')}` }}>{label}</span></Tooltip> : label}</div>
    <div style={{ fontSize: 22, fontWeight: 600 }}>{value}</div>
    {sub && <div style={{ fontSize: 12, color: token('color.text.subtle') }}>{sub}</div>}
  </div>
);
