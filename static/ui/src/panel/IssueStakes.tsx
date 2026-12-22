import React from 'react';
import { token } from '@atlaskit/tokens';
import { useCall } from '../api';
import { ErrorBox, Loading, openIssue, VerdictLozenge } from '../components/ui';
import { fmtDate, fmtMoney, plural } from '../shared';

type P = { id: string; customer: string; title: string; date: string; valueUsd: number; verdict: any };
const total = (ps: P[]) => ps.reduce((s, p) => s + p.valueUsd, 0);
const who = (ps: P[]) => [...new Set(ps.map((p) => p.customer))];
const link = (key: string) => <a href={`/browse/${key}`} onClick={(e) => { e.preventDefault(); openIssue(key); }}>{key}</a>;
const List = ({ ps }: { ps: P[] }) => (
  <ul style={{ listStyle: 'none', padding: 0, margin: '4px 0' }}>{ps.map((p) => (
    <li key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '2px 0' }}>
      <b>{p.customer}</b><span>{fmtDate(p.date)}</span><span>{fmtMoney(p.valueUsd)}</span><VerdictLozenge v={p.verdict} />
    </li>))}</ul>
);

/** Issue context panel on normal tickets: which customer promises ride on this issue, so engineers see the stakes where they work. */
export function IssueStakes({ issueKey }: { issueKey: string }) {
  const { data, error, loading, reload } = useCall<any>('getIssueStakes', { issueKey }, [issueKey]);
  if (loading && !data) return <Loading label="Checking customer stakes" />;
  if (error && !data) return <ErrorBox error={error} onRetry={() => reload()} />;
  const parent: P[] = data.parent?.promises ?? [];
  if (!parent.length && !data.blocks.length) return <p style={{ margin: 4 }}>No customer promises depend on this issue.</p>;
  return (
    <div style={{ padding: '2px' }}>
      {data.blocks.length > 0 && (
        <section aria-label="Promised work this issue blocks" style={{ border: `1px solid ${token('color.border.danger')}`, borderRadius: 6, padding: '6px 10px', marginBottom: 8 }}>
          <b>This issue blocks promised work{data.fixFirstRank ? ` · Fix first #${data.fixFirstRank}` : ''}</b>
          {data.blocks.map((b: { epicKey: string; promises: P[] }) => (
            <div key={b.epicKey}>Blocks {link(b.epicKey)}: <b>{fmtMoney(total(b.promises))}</b> promised to {who(b.promises).join(', ')}<List ps={b.promises} /></div>
          ))}
        </section>
      )}
      {parent.length > 0 && (
        <section aria-label="Promises on the parent epic">
          <b>{plural(who(parent).length, 'customer')} / {fmtMoney(total(parent))}</b> depend on {link(data.parent.epicKey)} by <b>{fmtDate(parent[0].date)}</b>
          <List ps={parent} />
        </section>
      )}
      <p style={{ fontSize: 12, color: token('color.text.subtle'), margin: '4px 0 0' }}>Blockers as of the latest Promise Keeper forecast.</p>
    </div>
  );
}
