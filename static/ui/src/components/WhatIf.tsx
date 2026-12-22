import React, { useEffect, useState } from 'react';
import { token } from '@atlaskit/tokens';
import Button from '@atlaskit/button/new';
import Range from '@atlaskit/range';
import { Checkbox } from '@atlaskit/checkbox';
import { Label } from '@atlaskit/form';
import { call } from '../api';
import { CHECK_LABEL, fmtDate, type CheckVerdict } from '../shared';

interface Side { projectedFinish: string; safeDate: string; verdict: CheckVerdict | null; people: number }

/** Power-up: move the levers and watch the projected finish and safe date move (no writes). */
export function WhatIf({ epicKey, date }: { epicKey: string; date?: string }) {
  const [addPeople, setPeople] = useState(0);
  const [dropTodo, setDrop] = useState(0);
  const [resolved, setResolved] = useState<string[]>([]);
  const [r, setR] = useState<{ base: Side; sim: Side; blockers: string[]; todo: number } | null>(null);
  const [err, setErr] = useState('');
  const [again, setAgain] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      call('whatIf', { epicKey, date, addPeople, dropTodo, resolveBlockers: resolved }).then((x) => { setR(x); setErr(''); }, (e) => setErr(e.message));
    }, 300);
    return () => clearTimeout(t);
  }, [epicKey, date, addPeople, dropTodo, resolved.join(','), again]);
  const moved = (a: string, b: string) => a === b ? fmtDate(b) : <><s>{fmtDate(a)}</s> → <b>{fmtDate(b)}</b></>;
  return (
    <section aria-label="What if" style={{ background: token('color.background.neutral.subtle'), border: `1px solid ${token('color.border')}`, borderRadius: 8, padding: '12px 16px' }}>
      <h4 style={{ margin: '0 0 2px' }}>What if…</h4>
      <p style={{ margin: '0 0 8px', fontSize: 12, color: token('color.text.subtle') }}>Try changes to see how the dates move. Nothing is saved.</p>
      {err && <p role="alert">{err} <Button spacing="compact" onClick={() => setAgain(again + 1)}>Try again</Button></p>}
      {!r ? !err && <p>Loading the levers…</p> : <>
        <Label htmlFor="wi-people">Add people: {addPeople}</Label>
        <Range id="wi-people" min={0} max={5} step={1} value={addPeople} onChange={setPeople} aria-label="People to add" />
        <Label htmlFor="wi-todo">Move not-started issues to a later phase: {dropTodo} of {r.todo}</Label>
        <Range id="wi-todo" min={0} max={Math.max(1, r.todo)} step={1} value={dropTodo} isDisabled={r.todo === 0} onChange={setDrop} aria-label="Not-started issues to defer" />
        {r.blockers.length > 0 && <fieldset style={{ border: 0, padding: 0, margin: '4px 0 0' }}><legend style={{ fontSize: 12, fontWeight: 600, color: token('color.text.subtle') }}>Resolve blockers</legend>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>{r.blockers.map((b) => <Checkbox key={b} label={b} isChecked={resolved.includes(b)}
            onChange={(e) => setResolved(e.target.checked ? [...resolved, b] : resolved.filter((x) => x !== b))} />)}</div>
        </fieldset>}
        <p aria-live="polite" style={{ margin: '10px 0 0' }}>
          Projected finish {moved(r.base.projectedFinish, r.sim.projectedFinish)}<br />Safe date {moved(r.base.safeDate, r.sim.safeDate)}
          {date && r.sim.verdict && <><br />{fmtDate(date)} would be <b>{CHECK_LABEL[r.sim.verdict]}</b>{r.base.verdict !== r.sim.verdict && r.base.verdict ? ` (now ${CHECK_LABEL[r.base.verdict]})` : ''}</>}
        </p>
      </>}
    </section>
  );
}
