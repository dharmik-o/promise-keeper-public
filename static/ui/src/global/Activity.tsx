import React, { useEffect, useState } from 'react';
import Select from '@atlaskit/select';
import Button from '@atlaskit/button/new';
import { token } from '@atlaskit/tokens';
import { useCall } from '../api';
import Lozenge from '@atlaskit/lozenge';
import { CheckLozenge, ErrorBox, Loading, openIssue, VerdictLozenge } from '../components/ui';
import { ago, CHECK_LABEL, isoToText, VERDICT_LABEL, type CheckVerdict, type Verdict } from '../shared';

const KINDS: Record<string, string> = {
  created: 'Promise logged', edited: 'Edited', verdict_changed: 'Verdict changed', alert_sent: 'Alert posted', delivered: 'Delivered',
  missed: 'Missed', withdrawn: 'Withdrawn', check: 'Check run', accepted: 'Engineering accepted', declined: "Engineering can't commit",
};
const badge = (v: string | null) => !v ? null
  : v in VERDICT_LABEL ? <VerdictLozenge v={v as Verdict} /> : v in CHECK_LABEL ? <CheckLozenge v={v as CheckVerdict} /> : <Lozenge>{v}</Lozenge>;
const label = (v: string | null) => (v ? (VERDICT_LABEL as any)[v] ?? (CHECK_LABEL as any)[v] ?? v : '');

/** SPEC 4.1 Activity: newest first, filter by customer and type. */
export function Activity({ visit }: { visit: number }) {
  const { data, error, loading, reload } = useCall<any>('getActivity');
  useEffect(() => { if (visit) reload(true); }, [visit]);
  const [cust, setCust] = useState<any>(null);
  const [kind, setKind] = useState<any>(null);
  const [open, setOpen] = useState<string | null>(null);
  if (loading && !data) return <Loading label="Loading activity" />;
  if (error && !data) return <ErrorBox error={error} onRetry={() => reload()} />;
  const rows = (data.rows as any[]).filter((r) => (!cust || r.customer === cust.value || (r.kind === 'check' && r.message?.startsWith(`${cust.value}:`))) && (!kind || r.kind === kind.value));
  // Identical checks (same epic, same result) fold into their newest row with a count, so alerts and verdict changes stand out.
  const groups: { r: any; n: number }[] = [];
  const seen = new Map<string, { r: any; n: number }>();
  for (const r of rows) {
    const key = r.kind === 'check' ? `${r.epic_key}|${r.message}` : '';
    const g = key && seen.get(key);
    if (g) g.n++;
    else { const ng = { r, n: 1 }; groups.push(ng); if (key) seen.set(key, ng); }
  }
  const customers = [...new Set((data.rows as any[]).map((r) => r.customer).filter(Boolean))].sort();
  return (
    <div style={{ maxWidth: 1200 }}>
      {error && <ErrorBox error={error} onRetry={() => reload()} />}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '12px 0' }}>
        <div style={{ minWidth: 200 }}><Select isClearable inputId="a-cust" aria-label="Filter by customer" placeholder="Customer" options={customers.map((c) => ({ label: c, value: c }))} value={cust} onChange={setCust} /></div>
        <div style={{ minWidth: 200 }}><Select isClearable inputId="a-kind" aria-label="Filter by event type" placeholder="Event type" options={Object.entries(KINDS).map(([value, l]) => ({ value, label: l }))} value={kind} onChange={setKind} /></div>
        <Button onClick={() => reload()}>Refresh</Button>
      </div>
      {!rows.length ? <p>{data.rows.length ? 'No activity matches the filters.' : 'No activity yet.'}</p> : (
        <ol style={{ listStyle: 'none', padding: 0 }}>{groups.map(({ r, n }) => (
          <li key={r.id} style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: 12, padding: '8px 0', borderBottom: `1px solid ${token('color.border')}` }}>
            <div>{badge(r.to_verdict)}</div>
            <div style={{ minWidth: 0 }}>
              <div><b>{r.kind === 'verdict_changed' && !r.from_verdict ? 'Scored' : KINDS[r.kind] ?? r.kind}{n > 1 ? ` ×${n}` : ''}</b>{r.from_verdict && r.to_verdict ? <span style={{ color: token('color.text.subtle') }}> from {label(r.from_verdict)}</span> : ''}
                {r.epic_key && <> · <a href={`/browse/${r.epic_key}`} onClick={(e) => { e.preventDefault(); openIssue(r.epic_key); }}>{r.epic_key}</a></>}
                {r.jira_comment_id && <> · <a href="#" onClick={(e) => { e.preventDefault(); openIssue(`${r.epic_key}?focusedCommentId=${r.jira_comment_id}`); }}>view comment</a></>}
                <span style={{ fontSize: 12, color: token('color.text.subtlest') }}> · {n > 1 ? "latest " : ""}{ago(r.at)} · {data.users[r.actor]?.name ?? (r.actor ? 'someone' : 'Promise Keeper')}</span></div>
              {r.message && <button type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)} title={open === r.id ? 'Show less' : 'Show the full message'}
                style={{ background: 'none', border: 0, padding: 0, font: 'inherit', textAlign: 'left', cursor: 'pointer', display: 'block', width: '100%', fontSize: 13, color: token('color.text.subtle'), ...(open === r.id ? { whiteSpace: 'pre-wrap' } : { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }) }}>{isoToText(r.kind === 'check' ? r.message.slice(r.message.indexOf(': ') + 2) : r.message)}</button>}
            </div>
          </li>))}</ol>
      )}
    </div>
  );
}
