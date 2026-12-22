import React, { useEffect, useRef, useState } from 'react';
import { token } from '@atlaskit/tokens';
import { fmtDate, fmtMoney, runwayEnd, runwayScale, short, VERDICT_LABEL, type Verdict } from '../shared';
import { VERDICT_COLOR } from './ui';

export interface Pin { customer: string; date: string; valueUsd: number; verdict: Verdict | null }

/** SPEC 4.2 runway: today line, projected finish diamond, dashed safe line, hatched band, one pin per promise. */
export function Runway({ today, finish, safe, pins, requested }: { today: string; finish: string; safe: string; pins: Pin[]; requested?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(280, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const end = runwayEnd(safe, [...pins.map((p) => p.date), ...(requested ? [requested] : []), finish]);
  const x = runwayScale(today, end, w);
  const H = 92, axis = 58;
  // Finish and safe labels share a line: when they are close, one goes left of its mark and the other right.
  const fx = x(finish), sx = x(safe), close = sx - fx < 105, left = close && fx >= 95;
  const label = `Runway: projected finish ${fmtDate(finish)}, safe date ${fmtDate(safe)}, ${pins.length} promises${requested ? `, requested ${fmtDate(requested)}` : ''}.`;
  // Stagger labels of pins that sit close together.
  const sorted = [...pins].sort((a, b) => a.date.localeCompare(b.date));
  let lastX = -999, row = 0;
  const rx = requested ? x(requested) : -999;
  // The "asked" label sits on the top row, so a pin near it drops to the second row.
  const placed = sorted.map((p) => { const px = x(p.date); row = px - lastX < 70 ? (row + 1) % 2 : 0; if (row === 0 && Math.abs(px - rx) < 70) row = 1; lastX = px; return { p, px, row }; });
  return (
    <div ref={ref} style={{ width: '100%' }}>
      <svg width={w} height={H} role="img" aria-label={label}>
        <defs>
          <pattern id="hatch" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="6" stroke={token('color.border.warning')} strokeWidth="2" opacity="0.5" />
          </pattern>
        </defs>
        <rect x={x(finish)} y={axis - 14} width={Math.max(0, x(safe) - x(finish))} height={28} fill="url(#hatch)" />
        <line x1={x(today)} x2={x(end)} y1={axis} y2={axis} stroke={token('color.border')} strokeWidth={2} />
        <line x1={x(today)} x2={x(today)} y1={axis - 18} y2={axis + 18} stroke={token('color.text.subtle')} strokeWidth={1} />
        {fx >= 130 && <text x={x(today)} y={H - 4} fontSize={12} textAnchor="start" fill={token('color.text.subtle')}>Today</text>}
        <line x1={x(safe)} x2={x(safe)} y1={axis - 22} y2={axis + 18} stroke={token('color.text.success')} strokeDasharray="4 3" strokeWidth={2} />
        <text x={close && !left ? Math.max(sx, fx + 105) : sx} y={H - 4} fontSize={12} textAnchor={close ? 'start' : 'middle'} fill={token('color.text.success')}>safe {fmtDate(safe)}</text>
        <g transform={`translate(${x(finish)},${axis}) rotate(45)`}><rect x={-6} y={-6} width={12} height={12} fill={token('color.text')} /></g>
        <text x={fx} y={axis + 30} fontSize={12} textAnchor={left ? 'end' : close || fx < 50 ? 'start' : 'middle'} fill={token('color.text')}>finish {fmtDate(finish)}</text>
        {requested && <g>
          <line x1={x(requested)} x2={x(requested)} y1={16} y2={axis} stroke={token('color.border.brand')} strokeDasharray="3 3" strokeWidth={2} />
          <circle cx={x(requested)} cy={axis} r={6} fill="none" stroke={token('color.border.brand')} strokeWidth={2} />
          <text x={x(requested)} y={10} fontSize={12} textAnchor="middle" fill={token('color.text.brand')}>asked {fmtDate(requested)}</text>
        </g>}
        {placed.map(({ p, px, row: r }, i) => {
          const c = p.verdict ? VERDICT_COLOR[p.verdict] : token('color.icon.subtle');
          const y = 14 + r * 13;
          return (
            <g key={i}>
              <title>{`${p.customer}: ${fmtDate(p.date, true)}, ${fmtMoney(p.valueUsd)}${p.verdict ? `, ${VERDICT_LABEL[p.verdict]}` : ''}`}</title>
              <line x1={px} x2={px} y1={y + 4} y2={axis} stroke={c} strokeWidth={2} />
              <circle cx={px} cy={axis} r={6} fill={c} stroke={token('elevation.surface')} strokeWidth={2} />
              <text x={px} y={y} fontSize={12} textAnchor="middle" fill={c} fontWeight={600}>{short(p.customer)}</text>
            </g>
          );
        })}
      </svg>
      <p aria-hidden style={{ margin: '0 0 4px', fontSize: 12, color: token('color.text.subtle') }}>Striped: safety buffer.{pins.length > 0 && ' Dots: promises to customers, coloured by verdict.'}</p>
    </div>
  );
}
