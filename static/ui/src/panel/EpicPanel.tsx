import React, { useEffect, useRef, useState } from 'react';
import Button from '@atlaskit/button/new';
import Avatar from '@atlaskit/avatar';
import Textfield from '@atlaskit/textfield';
import { token } from '@atlaskit/tokens';
import { call, useCall } from '../api';
import { CommitmentForm, emptyForm } from '../components/CommitmentForm';
import { PromiseDetail } from '../components/PromiseDetail';
import { Runway } from '../components/Runway';
import { WhatIf } from '../components/WhatIf';
import { Chips, EngLozenge, ErrorBox, Loading, openRovo, useRovo, VerdictLozenge } from '../components/ui';
import { ago, fmtDate, fmtMoney, plural, workdaysBetween } from '../shared';

/** Engineering sign-off for one open promise: Accept, or Can't commit with a reason (posted to the owner on the epic). */
function SignOff({ p, users, onDone }: { p: any; users: any; onDone: () => void }) {
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sure, setSure] = useState(false);
  const late = p.projected_finish ? workdaysBetween(p.promised_date, p.projected_finish) : 0;
  const send = async (status: 'accepted' | 'declined') => {
    setBusy(true); setErr('');
    try {
      const r: any = await call('signOffCommitment', { id: p.id, status, note: why ?? '' });
      if (status === 'declined' && !r.ownerNotified) setErr('Saved, but the owner was not @mentioned: alert comments are off or the comment failed. Tell them directly.');
      setWhy(null); onDone();
    }
    catch (e: any) { setErr(e?.message ?? String(e)); } finally { setBusy(false); }
  };
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', flexBasis: '100%', paddingLeft: 4 }}>
      <EngLozenge c={p} users={users} />
      {p.eng_status !== 'accepted' && why === null && !sure && <Button spacing="compact" onClick={() => (late > 0 ? setSure(true) : send('accepted'))} isDisabled={busy}>Accept</Button>}
      {sure && <>
        <span role="alert">The forecast is {plural(late, 'working day')} after this date. Accept anyway?</span>
        <Button spacing="compact" onClick={() => { setSure(false); send('accepted'); }} isDisabled={busy}>Accept anyway</Button>
        <Button spacing="compact" appearance="subtle" onClick={() => setSure(false)}>Cancel</Button>
      </>}
      {p.eng_status !== 'declined' && why === null && !sure && <Button spacing="compact" appearance="subtle" onClick={() => setWhy('')}>Can't commit</Button>}
      {why !== null && <>
        <div style={{ flex: 1, minWidth: 180 }}><Textfield isCompact autoFocus aria-label="Why engineering can't commit" placeholder="Why? The account owner sees this" maxLength={300}
          value={why} onChange={(e: any) => setWhy(e.target.value)} /></div>
        <Button spacing="compact" appearance="warning" isDisabled={!why.trim() || busy} onClick={() => send('declined')}>Send</Button>
        <Button spacing="compact" appearance="subtle" onClick={() => setWhy(null)}>Cancel</Button>
      </>}
      {err && <span role="alert" style={{ color: token('color.text.danger'), fontSize: 12 }}>{err}</span>}
    </div>
  );
}

/** SPEC 4.2 epic panel. Refetches on focus; after Refresh it polls every 15 s for 2 minutes to catch event-driven rescoring. */
export function EpicPanel({ epicKey }: { epicKey: string }) {
  const [force, setForce] = useState(false);
  const { data, error, loading, reload } = useCall<any>('getEpicPanel', { epicKey, forceEvidence: force }, [epicKey, force]);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [whatIf, setWhatIf] = useState(false);
  const [scoredAt, setScoredAt] = useState('');
  useEffect(() => { if (data) setScoredAt(new Date().toISOString()); }, [data]); // the panel re-scores on every load
  const hasRovo = useRovo();
  const poll = useRef<number | null>(null);
  useEffect(() => {
    const onFocus = () => reload(true);
    window.addEventListener('focus', onFocus);
    return () => { window.removeEventListener('focus', onFocus); if (poll.current) clearInterval(poll.current); };
  }, [reload]);
  const refresh = () => {
    setForce(true); reload(true);
    if (poll.current) clearInterval(poll.current);
    let n = 0;
    poll.current = window.setInterval(() => { reload(true); if (++n >= 8 && poll.current) clearInterval(poll.current); }, 15000);
  };

  if (loading && !data) return <Loading label="Scoring this epic" />;
  if (error && !data) return <ErrorBox error={error} onRetry={() => reload()} />;
  const d = data;
  const open_ = d.promises.filter((p: any) => p.status === 'open');
  const trend = d.trend as { day: string; finish: string }[];
  const awaiting = open_.filter((p: any) => !p.eng_status).length;
  const drift = trend.length > 1 ? workdaysBetween(trend[0].finish, trend[trend.length - 1].finish) : 0;

  return (
    <div style={{ padding: '4px 2px' }}>
      {error && <ErrorBox error={error} onRetry={() => reload(true)} />}
      {d.header.customers ? (
        <p style={{ fontSize: 15, margin: '4px 0 8px' }}><b>{plural(d.header.customers, 'customer')} / {fmtMoney(d.header.valueUsd)}</b> depend on this by <b>{fmtDate(d.header.earliest)}</b></p>
      ) : (
        <p style={{ margin: '4px 0 8px' }}>No customer promises on this epic yet. <Button spacing="compact" onClick={() => setAdding(true)}>Add promise</Button></p>
      )}
      {!d.facts.done && d.facts.children > 0 && <Runway today={d.today} finish={d.forecast.projectedFinish} safe={d.safeDate}
        pins={open_.map((p: any) => ({ customer: p.customer_name, date: p.promised_date, valueUsd: p.value_usd, verdict: p.verdict }))} />}
      {trend.length > 1 && drift !== 0 && (
        <p style={{ fontSize: 12, color: drift > 0 ? token('color.text.danger') : token('color.text.success'), margin: '2px 0' }}>
          Forecast {drift > 0 ? 'slipped' : 'improved'} {plural(Math.abs(drift), 'working day')} since {fmtDate(trend[0].day)} ({fmtDate(trend[0].finish)} → {fmtDate(trend[trend.length - 1].finish)})
        </p>
      )}
      {awaiting > 0 && <p style={{ fontSize: 13, margin: '6px 0 0' }}><b>{plural(awaiting, 'promise')} awaiting engineering sign-off.</b> Accept each one, or say why you can't commit.</p>}

      {d.promises.length > 0 && (
        <ul aria-label="Promises" style={{ listStyle: 'none', padding: 0, margin: '8px 0' }}>{d.promises.map((p: any) => (
          <li key={p.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '6px 0', borderTop: `1px solid ${token('color.border')}`, opacity: p.status === 'open' ? 1 : 0.7 }}>
            <a href="#" onClick={(e) => { e.preventDefault(); setOpen(p.id); }} style={{ fontWeight: 600, minWidth: 110 }}>{p.customer_name}</a>
            <span style={{ minWidth: 90 }}>{fmtDate(p.promised_date)}</span>
            <span style={{ minWidth: 50 }}>{fmtMoney(p.value_usd)}</span>
            <VerdictLozenge v={p.verdict} />
            <span style={{ flex: 1 }} />
            {d.users[p.owner_account_id] && <span title={d.users[p.owner_account_id].name}><Avatar size="small" src={d.users[p.owner_account_id].avatar} name={d.users[p.owner_account_id].name} /></span>}
            {p.status === 'open' && <SignOff p={p} users={d.users} onDone={() => reload(true)} />}
          </li>))}</ul>
      )}

      {/* The runway above already shows the projected finish. */}
      <Chips chips={d.chips.filter((ch: any) => !ch.label.startsWith('Projected finish'))} />
      <p style={{ fontSize: 13 }}><b>Who to ask:</b> {d.whoToAsk.team ? `${d.whoToAsk.team}: ${d.whoToAsk.people.join(', ') || 'no members listed'}`
        : d.whoToAsk.people.length ? `${d.whoToAsk.people[0]} (epic assignee)` : 'The epic has no assignee yet.'}</p>

      {whatIf ? <div style={{ marginTop: 12 }}><Button spacing="compact" appearance="subtle" onClick={() => setWhatIf(false)}>Hide what if</Button><WhatIf epicKey={epicKey} date={d.header.earliest ?? undefined} /></div> : !d.facts.done && d.facts.children > 0 && <Button spacing="compact" onClick={() => setWhatIf(true)}>What if…</Button>}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: token('color.text.subtle'), marginTop: 10 }}>
        <span>Forecast scored {ago(scoredAt)}{d.evidenceAsOf ? ` · goal and team data ${ago(d.evidenceAsOf)}` : ''}</span>
        <Button spacing="compact" appearance="subtle" onClick={refresh} isLoading={loading}>Refresh</Button>
        <Button spacing="compact" appearance="subtle" onClick={() => setAdding(true)}>Add promise</Button>
        {hasRovo && <Button spacing="compact" appearance="subtle" onClick={() => openRovo(`Using Promise Keeper, which customers depend on ${epicKey} "${d.epic.summary}" and is it on track?`)}>Ask Rovo</Button>}
      </div>

      {open && <PromiseDetail id={open} onClose={() => setOpen(null)} onChanged={() => reload(true)} />}
      {adding && <CommitmentForm initial={emptyForm({ epicKey, epicLabel: `${epicKey} ${d.epic.summary}`, title: d.epic.summary })} onClose={() => { setAdding(false); reload(true); }} onSaved={() => undefined} />}
    </div>
  );
}
