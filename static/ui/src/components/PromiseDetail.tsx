import React, { useState } from 'react';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition } from '@atlaskit/modal-dialog';
import Button from '@atlaskit/button/new';
import Lozenge from '@atlaskit/lozenge';
import Tooltip from '@atlaskit/tooltip';
import { token } from '@atlaskit/tokens';
import { call, useCall } from '../api';
import { ago, fmtDate, fmtMoney, isoToText, VERDICT_LABEL, type Fix } from '../shared';
import { CommitmentForm, emptyForm } from './CommitmentForm';
import { Chips, CopyText, EngLozenge, ErrorBox, Loading, openIssue, openRovo, useRovo, VerdictLozenge } from './ui';

const KIND: Record<string, string> = {
  created: 'Logged', edited: 'Edited', verdict_changed: 'Verdict changed', alert_sent: 'Alert posted', delivered: 'Delivered',
  missed: 'Missed', withdrawn: 'Withdrawn', check: 'Checked', accepted: 'Engineering accepted', declined: "Engineering can't commit",
};

/** SPEC 4.1 row drawer: details, verdict, evidence, history, talk track, actions (a large modal: Atlaskit drawers open from the left). */
export function PromiseDetail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { data, error, loading, reload } = useCall<any>('getCommitment', { id }, [id]);
  const [editing, setEditing] = useState<string | null>(null); // the promised date the edit form starts with
  const [busy, setBusy] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [actionErr, setActionErr] = useState('');
  const [allHistory, setAllHistory] = useState(false);
  const hasRovo = useRovo();
  const c = data?.commitment;
  const ex = data?.explain;
  const forCustomer = !!ex && !['ON_PACE', 'NO_PLAN'].includes(ex.verdict); // those two texts are notes to our own team
  const noPlan = ex?.verdict === 'NO_PLAN'; // nothing to forecast from, so no dates
  const newDate = forCustomer && !ex.deliveredLate && ex.verdict !== 'DELIVERED' && ex.safeDate > c.promised_date ? ex.safeDate : null;
  const history: any[] = data?.history ?? [];
  return (
    <ModalTransition>
      <Modal onClose={onClose} width="large" label="Promise details">
        <ModalHeader hasCloseButton><ModalTitle>{c ? `${c.customer_name}: ${c.title}` : 'Promise'}</ModalTitle></ModalHeader>
        <ModalBody>
          {loading && !data ? <Loading label="Reading the epic" /> : error ? <ErrorBox error={error} onRetry={reload} /> : c && <>
            <p style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <VerdictLozenge v={c.verdict} />
              {c.status !== 'open' && <Lozenge>{c.status}</Lozenge>}
              <EngLozenge c={c} users={data.users} />
              <span>Promised <b>{fmtDate(c.promised_date, true)}</b> · {fmtMoney(c.value_usd)} {c.deal_type ?? ''}{c.deal_date ? ` (deal ${fmtDate(c.deal_date)})` : ''}</span>
            </p>
            {ex && <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '4px 16px', margin: '8px 0', padding: 0 }}>
              {([['Epic', <a href={`/browse/${c.epic_key}`} onClick={(e) => { e.preventDefault(); openIssue(c.epic_key); }}>{c.epic_key}</a>],
                ['Projected finish', noPlan ? '–' : fmtDate(ex.projectedFinish, true)], ['Safe date', noPlan ? '–' : fmtDate(ex.safeDate, true)],
                ['Owner', data.users[c.owner_account_id]?.name ?? 'Unknown'],
                ['Last scored', <Tooltip content="Re-scored every hour and whenever the epic's issues change."><span tabIndex={0}>{ago(c.last_scored_at)}</span></Tooltip>]] as [string, React.ReactNode][]).map(([k, v]) => (
                <div key={k}><dt style={{ fontSize: 12, color: token('color.text.subtle') }}>{k}</dt><dd style={{ margin: 0, fontWeight: 600 }}>{v}</dd></div>))}
            </dl>}
            {ex?.talkTrack && (forCustomer
              ? <><h4>Talk track for {c.customer_name}</h4><CopyText text={ex.talkTrack} label="Copy talk track" primary />
                {newDate && <p>Before you send it, check {fmtDate(newDate)} with engineering: they haven't signed off that date. Once the customer agrees, <Button spacing="compact" onClick={() => setEditing(newDate)}>Move promise to {fmtDate(newDate)}</Button></p>}</>
              : <><h4>Next step</h4><p>{ex.talkTrack.replace(/^Internal note: t/, 'T')}</p></>)}
            {ex?.reasons?.length > 0 && <><h4>{ex.verdict === 'ON_PACE' ? 'What to watch' : 'Why'}</h4><ul>{ex.reasons.map((r: string, i: number) => <li key={i}>{r[0].toUpperCase() + r.slice(1)}</li>)}</ul></>}
            {ex?.fixes?.length > 0 && <><h4>Ways to make {fmtDate(c.promised_date)} safe</h4>
              <ul>{ex.fixes.map((f: Fix, i: number) => <li key={i}>{f.label}</li>)}</ul></>}
            {/* The red and yellow chips repeat the Why list, so only the context chips stay here. */}
            {ex && <><h4>Other evidence</h4><Chips chips={ex.chips.filter((ch: any) => !ch.label.startsWith('Projected finish') && !(ex.reasons?.length && (ch.tone === 'bad' || ch.tone === 'warn')))} /></>}
            {c.status === 'open' && c.eng_status && <p>Engineering: {c.eng_status === 'accepted' ? 'accepted' : "can't commit"} by {data.users[c.eng_by]?.name ?? 'someone'}, {ago(c.eng_at)}{c.eng_note ? `: “${c.eng_note}”` : ''}</p>}
            {c.notes && <><h4>Notes</h4><p style={{ whiteSpace: 'pre-wrap' }}>{c.notes}</p></>}
            <h4>History</h4>
            <ol style={{ paddingLeft: 18 }}>{(allHistory ? history : history.slice(0, 3)).map((h) => (
              <li key={h.id} style={{ marginBottom: 4 }}>
                <span style={{ color: token('color.text.subtle') }}>{ago(h.at)}</span> · <b>{h.to_verdict && !h.from_verdict ? `Scored: ${VERDICT_LABEL[h.to_verdict as keyof typeof VERDICT_LABEL] ?? h.to_verdict}` : KIND[h.kind] ?? h.kind}</b>
                {h.from_verdict && h.to_verdict && ` ${VERDICT_LABEL[h.from_verdict as keyof typeof VERDICT_LABEL] ?? h.from_verdict} → ${VERDICT_LABEL[h.to_verdict as keyof typeof VERDICT_LABEL] ?? h.to_verdict}`}
                {h.message && ` · ${isoToText(h.message).replace(`${c.customer_name}: `, '')}`}
                {h.jira_comment_id && <> · <a href="#" onClick={(e) => { e.preventDefault(); openIssue(`${c.epic_key}?focusedCommentId=${h.jira_comment_id}`); }}>comment</a></>}
              </li>))}</ol>
            {history.length > 3 && !allHistory && <Button spacing="compact" appearance="subtle" onClick={() => setAllHistory(true)}>Show all {String(history.length)}</Button>}
          </>}
        </ModalBody>
        <ModalFooter>
          {c && confirmWithdraw && <>
            <span role="alert" style={{ marginRight: 'auto' }}>Withdraw {c.customer_name}'s promise? It leaves the Register and can't be reopened.</span>
            <Button onClick={() => setConfirmWithdraw(false)}>Keep it</Button>
            <Button appearance="danger" isDisabled={busy} onClick={async () => {
              setBusy(true);
              setActionErr('');
              try { await call('withdrawCommitment', { id: c.id }); onChanged(); onClose(); }
              catch (e: any) { setActionErr(`Not withdrawn: ${e.message}`); setConfirmWithdraw(false); } finally { setBusy(false); }
            }}>Withdraw</Button>
          </>}
          {actionErr && <span role="alert" style={{ color: token('color.text.danger'), marginRight: 'auto' }}>{actionErr}</span>}
          {c && !confirmWithdraw && <>
            {c.status === 'open' && !actionErr && <span style={{ marginRight: 'auto' }}><Button appearance="subtle" onClick={() => setConfirmWithdraw(true)}>Withdraw</Button></span>}
            {hasRovo && forCustomer && <Button onClick={() => openRovo(`Using Promise Keeper, rewrite this talk track for ${c.customer_name} in a warm, direct tone: ${ex?.talkTrack ?? c.title}`)}>Rewrite with Rovo</Button>}
            <Button onClick={() => openIssue(c.epic_key)}>Open epic</Button>
            {c.status !== 'withdrawn' && c.status !== 'delivered' && <Button onClick={() => setEditing(c.promised_date)}>Edit</Button>}
          </>}
        </ModalFooter>
        {editing && c && <CommitmentForm initial={emptyForm({
          id: c.id, customer: c.customer_name, title: c.title, epicKey: c.epic_key, promisedDate: editing, valueUsd: String(c.value_usd),
          dealType: c.deal_type ?? null, dealDate: c.deal_date ?? '', ownerAccountId: c.owner_account_id,
          ownerName: data.users[c.owner_account_id]?.name, notes: c.notes ?? '',
        })} onClose={() => { setEditing(null); reload(); }} onSaved={() => onChanged()} />}
      </Modal>
    </ModalTransition>
  );
}
