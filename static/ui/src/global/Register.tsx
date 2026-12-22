import React, { useEffect, useMemo, useState } from 'react';
import DynamicTable from '@atlaskit/dynamic-table';
import Button from '@atlaskit/button/new';
import Select from '@atlaskit/select';
import Textfield from '@atlaskit/textfield';
import Avatar from '@atlaskit/avatar';
import EmptyState from '@atlaskit/empty-state';
import { token } from '@atlaskit/tokens';
import { Checkbox } from '@atlaskit/checkbox';
import { useCall } from '../api';
import { CommitmentForm, emptyForm } from '../components/CommitmentForm';
import { PromiseDetail } from '../components/PromiseDetail';
import { EngLozenge, ErrorBox, Loading, openIssue, Tile, VerdictLozenge } from '../components/ui';
import { ago, fmtDate, fmtMoney, plural, VERDICT_LABEL, workdaysBetween, type Verdict } from '../shared';

/** Projected finish, with how late it is against the promise underneath. */
function Finish({ c }: { c: any }) {
  const late = c.status === 'open' && c.verdict !== 'DELIVERED' ? workdaysBetween(c.promised_date, c.projected_finish) : 0;
  return <span style={{ whiteSpace: 'nowrap' }}>{fmtDate(c.projected_finish)}
    {late > 0 && <span style={{ display: 'block', fontSize: 12, color: token('color.text.danger') }}>{plural(late, 'working day')} late</span>}</span>;
}

const RANK: Record<string, number> = { MISSED: 0, WILL_MISS: 1, NO_PLAN: 2, DRIFTING: 3, ON_PACE: 4, DELIVERED: 5 };
type Opt = { label: string; value: string };

export function Register({ visit, isAdmin, goAdmin }: { visit: number; isAdmin: boolean; goAdmin: () => void }) {
  const { data, error, loading, reload } = useCall<any>('getRegister');
  useEffect(() => { if (visit) reload(true); }, [visit]);
  const [customers, setCustomers] = useState<Opt[]>([]);
  const [verdicts, setVerdicts] = useState<Opt[]>([]);
  const [owner, setOwner] = useState<Opt | null>(null);
  const [due, setDue] = useState<Opt>({ label: 'All dates', value: 'all' });
  const [text, setText] = useState('');
  const [group, setGroup] = useState<'none' | 'customer' | 'epic'>('none');
  const [showClosed, setShowClosed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [more, setMore] = useState(false);
  const hidden = [owner, due.value !== 'all', group !== 'none', showClosed].filter(Boolean).length;
  const clear = () => { setCustomers([]); setVerdicts([]); setText(''); setOwner(null); setDue({ label: 'All dates', value: 'all' }); setGroup('none'); setShowClosed(false); };

  const rows: any[] = data?.rows ?? [];
  const users = data?.users ?? {};
  const filtered = useMemo(() => rows.filter((c) => {
    if (!showClosed && c.status === 'withdrawn') return false;
    if (customers.length && !customers.some((o) => o.value === c.customer_name)) return false;
    if (verdicts.length && !verdicts.some((o) => o.value === c.verdict)) return false;
    if (owner && c.owner_account_id !== owner.value) return false;
    if (due.value !== 'all' && data && c.promised_date > new Date(Date.parse(`${data.today}T00:00:00Z`) + Number(due.value) * 864e5).toISOString().slice(0, 10)) return false;
    const t = text.trim().toLowerCase();
    return !t || [c.customer_name, c.title, c.epic_key].some((s) => s?.toLowerCase().includes(t));
  }), [rows, customers, verdicts, owner, due, text, showClosed, data]);

  if (loading && !data) return <Loading label="Loading the register" />;
  if (error && !data) return <ErrorBox error={error} onRetry={() => reload()} />;
  const t = data.tiles;

  if (!rows.length) return (
    <>
      <EmptyState header="No promises yet" description="Log what sales promised customers, linked to the Jira epic that delivers it."
        primaryAction={<Button appearance="primary" onClick={() => setAdding(true)}>Add your first promise</Button>}
        secondaryAction={isAdmin ? <Button onClick={goAdmin}>Load demo data</Button> : undefined}
        tertiaryAction={isAdmin ? undefined : <p>Ask a Jira admin to load demo data.</p>} />
      {adding && <CommitmentForm initial={emptyForm()} onClose={() => { setAdding(false); reload(); }} onSaved={() => undefined} />}
    </>
  );

  const head = { cells: [
    { key: 'customer', content: 'Customer', isSortable: true }, { key: 'title', content: 'Promise', isSortable: true },
    { key: 'epic', content: 'Epic', isSortable: true }, { key: 'date', content: 'Promised', isSortable: true },
    { key: 'value', content: 'Value', isSortable: true }, { key: 'verdict', content: 'Verdict', isSortable: true },
    { key: 'finish', content: 'Projected finish', isSortable: true }, { key: 'safe', content: 'Safe date', isSortable: true },
    { key: 'eng', content: 'Engineering' }, { key: 'owner', content: 'Owner' },
  ] };
  const nw = (x: React.ReactNode) => <span style={{ whiteSpace: 'nowrap' }}>{x}</span>;
  const row = (c: any) => ({
    key: c.id,
    onClick: () => setOpen(c.id),
    cells: [
      { key: c.customer_name, content: <b>{c.customer_name}</b> },
      { key: c.title, content: <a href="#" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(c.id); }}>{c.title}</a> },
      { key: c.epic_key, content: nw(<a href={`/browse/${c.epic_key}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); openIssue(c.epic_key); }}>{c.epic_key}</a>) },
      { key: c.promised_date, content: nw(fmtDate(c.promised_date, true)) },
      { key: c.value_usd, content: fmtMoney(c.value_usd) },
      { key: RANK[c.verdict] ?? 9, content: <>{c.status === 'withdrawn' ? <i>Withdrawn</i> : <VerdictLozenge v={c.verdict} note={`Scored ${ago(c.last_scored_at)}.`} />}</> },
      { key: c.projected_finish ?? '', content: c.projected_finish && c.verdict !== 'NO_PLAN' ? <Finish c={c} /> : '–' },
      { key: c.safe_date ?? '', content: c.safe_date && c.status === 'open' && c.verdict !== 'NO_PLAN' ? nw(fmtDate(c.safe_date)) : '–' },
      { key: c.eng_status ?? '', content: <EngLozenge c={c} users={users} /> },
      { key: c.owner_account_id ?? '', content: users[c.owner_account_id] ? <span title={users[c.owner_account_id].name}><Avatar size="small" src={users[c.owner_account_id].avatar} name={users[c.owner_account_id].name} /></span> : '–' },
    ],
  });
  const groups: [string, any[]][] = group === 'none' ? [['', filtered]]
    : Object.entries(filtered.reduce((m: Record<string, any[]>, c) => { const k = group === 'customer' ? c.customer_name : c.epic_key; (m[k] ??= []).push(c); return m; }, {}));
  const opts = (xs: string[]) => [...new Set(xs)].sort().map((x) => ({ label: x, value: x }));

  return (
    <div>
      {error && <ErrorBox error={error} onRetry={() => reload()} />}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', margin: '12px 0' }}>
        <Tile label="Open promises" value={t.open} sub={t.delivered ? `plus ${t.delivered} delivered` : undefined} />
        <Tile label="Revenue at risk" help="Total value of open promises that are not on pace: Drifting, Will miss, Missed or No plan." value={<span style={{ color: t.atRisk ? token('color.text.danger') : undefined }}>{fmtMoney(t.atRisk)}</span>} sub="Promises not on pace" />
        <Tile label="On pace" help="Total value of open promises on track for their date." value={fmtMoney(t.onPace)} />
        <Tile label="Next promise due" value={t.next ? fmtDate(t.next.date) : '–'} sub={t.next ? `${t.next.customer} · ${fmtMoney(t.next.valueUsd)}` : undefined} />
      </div>

      {data.fixFirst?.length > 0 && (
        <section aria-label="Fix first" style={{ borderLeft: `3px solid ${token('color.border.warning')}`, background: token('color.background.neutral.subtle'), borderRadius: 4, padding: '8px 14px', marginBottom: 12 }}>
          <h4 style={{ margin: '2px 0 4px' }}>Fix first <span style={{ fontWeight: 400, fontSize: 12, color: token('color.text.subtle') }}>Open blockers, ranked by the promised revenue they hold up</span></h4>
          <ol style={{ margin: 0, paddingLeft: 18 }}>{data.fixFirst.map((b: any) => (
            <li key={b.key} style={{ padding: '1px 0' }}>
              <a href={`/browse/${b.key}`} onClick={(e) => { e.preventDefault(); openIssue(b.key); }}>{b.key}</a> {b.summary ?? ''}
              <span style={{ color: token('color.text.subtle') }}> · <b style={{ color: token('color.text') }}>{fmtMoney(b.atRiskUsd || b.valueUsd)}</b> · {b.customers.join(', ')}</span>
            </li>))}</ol>
        </section>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        <div style={{ minWidth: 180 }}><Select isMulti inputId="f-customer" aria-label="Filter by customer" placeholder="Customer" options={opts(rows.map((r) => r.customer_name))} value={customers} onChange={(v: any) => setCustomers([...(v ?? [])])} /></div>
        <div style={{ minWidth: 180 }}><Select isMulti inputId="f-verdict" aria-label="Filter by verdict" placeholder="Verdict" options={Object.entries(VERDICT_LABEL).map(([value, label]) => ({ value, label }))} value={verdicts} onChange={(v: any) => setVerdicts([...(v ?? [])])} /></div>
        <div style={{ width: 200 }}><Textfield aria-label="Search promises" placeholder="Search" value={text} onChange={(e: any) => setText(e.target.value)} /></div>
        <Button appearance="subtle" onClick={() => setMore((m) => !m)} aria-expanded={more}>{more ? 'Fewer filters' : hidden ? `More filters (${hidden} on)` : 'More filters'}</Button>
        {(hidden > 0 || customers.length > 0 || verdicts.length > 0 || text) && <Button appearance="subtle" onClick={clear}>Clear all</Button>}
        <span style={{ flex: 1 }} />
        <Button onClick={() => reload()}>Refresh</Button>
        <Button appearance="primary" onClick={() => setAdding(true)}>New promise</Button>
      </div>
      {more && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        <div style={{ minWidth: 160 }}><Select isClearable inputId="f-owner" aria-label="Filter by owner" placeholder="Owner" options={Object.entries(users).map(([value, u]: any) => ({ value, label: u.name }))} value={owner} onChange={(v: any) => setOwner(v)} /></div>
        <div style={{ minWidth: 140 }}><Select inputId="f-due" aria-label="Due in" options={[{ label: 'All dates', value: 'all' }, { label: 'Due in 30 days', value: '30' }, { label: 'Due in 60 days', value: '60' }, { label: 'Due in 90 days', value: '90' }]} value={due} onChange={(v: any) => setDue(v)} /></div>
        <div style={{ minWidth: 150 }}><Select inputId="f-group" aria-label="Group by" options={[{ label: 'No grouping', value: 'none' }, { label: 'Group by customer', value: 'customer' }, { label: 'Group by epic', value: 'epic' }]} value={{ none: { label: 'No grouping', value: 'none' }, customer: { label: 'Group by customer', value: 'customer' }, epic: { label: 'Group by epic', value: 'epic' } }[group]} onChange={(v: any) => setGroup(v.value)} /></div>
        <Checkbox label="Show withdrawn" isChecked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />
      </div>}

      {groups.map(([name, list]) => {
        const worst = list.reduce((w: Verdict | null, c) => (w === null || (RANK[c.verdict] ?? 9) < (RANK[w] ?? 9) ? c.verdict : w), null);
        return (
          <section key={name || 'all'}>
            {name && <h4 style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{name} · {fmtMoney(list.reduce((s, c) => s + (c.status === 'open' ? c.value_usd : 0), 0))} open · worst <VerdictLozenge v={worst} /></h4>}
            <DynamicTable head={head} rows={list.map(row)} defaultSortKey={name ? undefined : 'date'} defaultSortOrder="ASC" rowsPerPage={25} isLoading={loading} emptyView={<p>No promises match the filters.</p>} />
          </section>
        );
      })}

      <p style={{ fontSize: 12, color: token('color.text.subtle') }}><b>Projected finish:</b> when the open work should be done, from the epic's open issues, the people on them and any blockers. <b>Safe date:</b> that finish plus a buffer, rounded up to a Friday. <b>Engineering:</b> whether engineering accepted the promise on the epic.</p>

      {open && <PromiseDetail id={open} onClose={() => setOpen(null)} onChanged={() => reload(true)} />}
      {adding && <CommitmentForm initial={emptyForm()} onClose={() => { setAdding(false); reload(true); }} onSaved={() => undefined} />}
    </div>
  );
}
