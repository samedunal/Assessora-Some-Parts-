import React, { useState } from 'react';

// Doğrulanmış kategorik palet (sabit sırayla atanır, döngüye girmez).
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const PRIMARY = SERIES[0];

type Tip = { x: number; y: number; title: string; lines: string[] } | null;

function useTip() {
  const [tip, setTip] = useState<Tip>(null);
  const show = (e: React.MouseEvent | React.FocusEvent, title: string, lines: string[]) => {
    const host = (e.currentTarget as Element).closest('.viz') as HTMLElement | null;
    const box = host?.getBoundingClientRect();
    const target = (e.currentTarget as Element).getBoundingClientRect();
    const x = 'clientX' in e && e.clientX ? e.clientX : target.left + target.width / 2;
    const y = 'clientY' in e && e.clientY ? e.clientY : target.top;
    setTip({ x: x - (box?.left || 0), y: y - (box?.top || 0), title, lines });
  };
  const hide = () => setTip(null);
  const node = tip ? (
    <div className="viz-tip" style={{ left: tip.x, top: tip.y }} role="status">
      <strong>{tip.title}</strong>
      {tip.lines.map(line => <span key={line}>{line}</span>)}
    </div>
  ) : null;
  return { show, hide, node };
}

/** Yatay çubuk listesi: huni aşamaları veya yetkinlik ortalamaları için tek seri. */
export function BarList({ items, max, format, emptyText }: {
  items: { label: string; value: number; detail?: string }[];
  max?: number;
  format?: (v: number) => string;
  emptyText?: string;
}) {
  const { show, hide, node } = useTip();
  if (!items.length) return <p className="viz-empty">{emptyText || 'Gösterilecek veri yok.'}</p>;
  const top = max ?? Math.max(1, ...items.map(i => i.value));
  const fmt = format || ((v: number) => String(v));
  return (
    <div className="viz">
      <ul className="bar-list">
        {items.map(item => (
          <li key={item.label}
            tabIndex={0}
            onMouseMove={e => show(e, item.label, [fmt(item.value), ...(item.detail ? [item.detail] : [])])}
            onMouseLeave={hide} onFocus={e => show(e, item.label, [fmt(item.value), ...(item.detail ? [item.detail] : [])])} onBlur={hide}>
            <div className="bar-list-head">
              <span>{item.label}</span>
              <strong>{fmt(item.value)}</strong>
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${Math.max(item.value > 0 ? 1.5 : 0, (item.value / top) * 100)}%`, background: PRIMARY }} />
            </div>
            {item.detail && <small className="bar-detail">{item.detail}</small>}
          </li>
        ))}
      </ul>
      {node}
    </div>
  );
}

/** Dikey histogram: genel uyum puanı dağılımı (tek seri). */
export function Histogram({ bins, unit }: { bins: { label: string; count: number }[]; unit: string }) {
  const { show, hide, node } = useTip();
  const max = Math.max(1, ...bins.map(b => b.count));
  const W = 320, H = 150, pad = { l: 8, r: 8, t: 18, b: 26 };
  const slot = (W - pad.l - pad.r) / bins.length, bw = slot - 8;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  return (
    <div className="viz">
      <svg viewBox={`0 0 ${W} ${H}`} className="viz-svg" role="img" aria-label="Genel uyum puanı dağılımı">
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="#cbd5e1" strokeWidth={1} />
        {bins.map((b, i) => {
          const x = pad.l + i * slot + 4, top = y(b.count), h = H - pad.b - top;
          return (
            <g key={b.label}>
              <rect x={x} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent"
                tabIndex={0}
                onMouseMove={e => show(e, `Puan aralığı ${b.label}`, [`${b.count} ${unit}`])} onMouseLeave={hide}
                onFocus={e => show(e, `Puan aralığı ${b.label}`, [`${b.count} ${unit}`])} onBlur={hide} />
              {b.count > 0 && <path pointerEvents="none" fill={PRIMARY}
                d={`M${x},${H - pad.b} V${top + 4} Q${x},${top} ${x + 4},${top} H${x + bw - 4} Q${x + bw},${top} ${x + bw},${top + 4} V${H - pad.b} Z`} />}
              {b.count > 0 && <text x={x + bw / 2} y={top - 5} textAnchor="middle" className="viz-value">{b.count}</text>}
              <text x={x + bw / 2} y={H - 8} textAnchor="middle" className="viz-axis">{b.label}</text>
            </g>
          );
        })}
      </svg>
      {node}
    </div>
  );
}

/** Nokta grafiği: her satır bir yetkinlik, her nokta bir aday (sabit kategorik renk). */
export function CompetencyDotPlot({ requirements, candidates }: {
  requirements: { id: string; label: string; weight: number }[];
  candidates: { id: string; name: string; scores: Record<string, number | null> }[];
}) {
  const { show, hide, node } = useTip();
  const [focus, setFocus] = useState<string | null>(null);
  const scored = candidates.filter(c => Object.values(c.scores).some(v => v !== null && v !== undefined));
  const shown = scored.slice(0, SERIES.length);
  const hidden = candidates.length - shown.length;
  const W = 1000, rowH = 52, labelW = 330, padR = 24, top = 26;
  const H = top + requirements.length * rowH + 8;
  const x = (v: number) => labelW + (W - labelW - padR) * (v / 100);
  return (
    <div className="viz">
      <div className="viz-legend" role="list">
        {shown.map((c, i) => (
          <button key={c.id} type="button" role="listitem" className={`viz-legend-item${focus && focus !== c.id ? ' dim' : ''}`}
            onMouseEnter={() => setFocus(c.id)} onMouseLeave={() => setFocus(null)}
            onFocus={() => setFocus(c.id)} onBlur={() => setFocus(null)}>
            <span className="viz-swatch" style={{ background: SERIES[i] }} />{c.name}
          </button>
        ))}
        <span className="viz-legend-item static"><span className="viz-swatch hollow" />Kanıt yetersiz (puanlanmadı)</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="viz-svg" role="img" aria-label="Yetkinlik bazında aday puanları">
        {[0, 25, 50, 75, 100].map(t => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={top - 6} y2={H - 8} stroke="#e2e8f0" strokeWidth={1} />
            <text x={x(t)} y={top - 12} textAnchor="middle" className="viz-axis">{t}</text>
          </g>
        ))}
        {requirements.map((r, ri) => {
          const cy = top + ri * rowH + rowH / 2;
          return (
            <g key={r.id}>
              <text x={0} y={cy - 4} className="viz-label">{r.label.length > 40 ? r.label.slice(0, 39) + '…' : r.label}</text>
              <text x={0} y={cy + 12} className="viz-axis">Ağırlık %{r.weight}</text>
              <line x1={x(0)} x2={x(100)} y1={cy} y2={cy} stroke="#cbd5e1" strokeWidth={2} strokeLinecap="round" />
              {shown.map((c, ci) => {
                const v = c.scores[r.id];
                const dim = focus && focus !== c.id;
                const jitter = (ci - (shown.length - 1) / 2) * 3;
                const tipLines = [v === null || v === undefined ? 'Kanıt yetersiz — puan verilmedi' : `Puan: ${v}`];
                if (v === null || v === undefined) {
                  return <circle key={c.id} cx={x(0) - 14} cy={cy + jitter} r={5} fill="#fff" stroke={SERIES[ci]} strokeWidth={2}
                    opacity={dim ? 0.2 : 1} tabIndex={0}
                    onMouseMove={e => show(e, `${c.name} · ${r.label}`, tipLines)} onMouseLeave={hide}
                    onFocus={e => show(e, `${c.name} · ${r.label}`, tipLines)} onBlur={hide} />;
                }
                return <circle key={c.id} cx={x(v)} cy={cy + jitter} r={7} fill={SERIES[ci]} stroke="#fff" strokeWidth={2}
                  opacity={dim ? 0.2 : 1} tabIndex={0}
                  onMouseMove={e => show(e, `${c.name} · ${r.label}`, tipLines)} onMouseLeave={hide}
                  onFocus={e => show(e, `${c.name} · ${r.label}`, tipLines)} onBlur={hide} />;
              })}
            </g>
          );
        })}
      </svg>
      {hidden > 0 && <p className="card-sub" style={{ margin: '8px 0 0' }}>Henüz puanı olmayan {hidden} aday grafikte gösterilmiyor; durumları aşağıdaki tabloda.</p>}
      {node}
    </div>
  );
}
