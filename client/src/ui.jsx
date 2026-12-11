import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from './api.js';
import { fmtBand, SKILLS, SKILL_LABEL } from './shared-link.js';

// Ma'lumot yuklash uchun kichik hook
export function useLoad(path, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const reload = () =>
    path
      ? api(path).then((d) => (setData(d), setError(null)), (e) => setError(e.message))
      : Promise.resolve(setData(null));
  useEffect(() => {
    reload();
  }, deps); // eslint-disable-line
  return { data, error, reload, setData };
}

export function Modal({ title, wide, onClose, children }) {
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'dialog' + (wide ? ' wide' : '')}>
        <div className="head"><h2 style={{ flex: 1, margin: 0 }}>{title}</h2><button className="btn sm" onClick={onClose}>✕</button></div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, wide, children }) {
  return <label className={'field' + (wide ? ' wide' : '')}><span>{label}</span>{children}</label>;
}

export function Bands({ bands, overall, raws = {} }) {
  return (
    <div className="bands">
      {SKILLS.filter((k) => k in bands).map((k) => (
        <div className="band-box" key={k}>
          <span className="muted">{SKILL_LABEL[k]}</span>
          <b>{fmtBand(bands[k])}</b>
          {raws[k] != null && <small className="muted">{raws[k]}</small>}
        </div>
      ))}
      <div className="band-box total"><span>Overall</span><b>{fmtBand(overall)}</b></div>
    </div>
  );
}

// Mocklar dinamikasi grafigi (umumiy band va ko'nikmalar)
const COLORS = { overall: '#1c2430', listening: '#1f5fbf', reading: '#1e8e4e', writing: '#b7791f', speaking: '#8e44ad' };
export function HistoryChart({ history }) {
  const rows = (history || []).filter((h) => h.overall != null || SKILLS.some((k) => h.bands[k] != null));
  if (rows.length < 2) return <p className="muted">Grafik uchun kamida 2 ta mock natijasi kerak.</p>;
  const W = 720, H = 260, L = 36, R = 12, T = 12, B = 44;
  const x = (i) => L + (i * (W - L - R)) / (rows.length - 1);
  const y = (b) => T + ((9 - b) * (H - T - B)) / 9;
  const line = (get) => {
    const pts = rows.map((h, i) => [i, get(h)]).filter(([, v]) => v != null);
    return pts.length > 1 ? pts.map(([i, v], j) => `${j ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ') : null;
  };
  const series = [['overall', (h) => h.overall], ...SKILLS.map((k) => [k, (h) => h.bands[k]])];
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((b) => (
          <g key={b}><line x1={L} x2={W - R} y1={y(b)} y2={y(b)} stroke="#e8ebef" /><text x={L - 8} y={y(b) + 4} fontSize="11" textAnchor="end" fill="#6b7684">{b}</text></g>
        ))}
        {rows.map((h, i) => <text key={i} x={x(i)} y={H - 24} fontSize="11" textAnchor="middle" fill="#6b7684">{(h.title || '').slice(0, 14)}</text>)}
        {series.map(([k, get]) => {
          const d = line(get);
          return (
            <g key={k}>
              {d && <path d={d} fill="none" stroke={COLORS[k]} strokeWidth={k === 'overall' ? 3 : 1.5} />}
              {rows.map((h, i) => get(h) != null && <circle key={i} cx={x(i)} cy={y(get(h))} r={k === 'overall' ? 4 : 2.5} fill={COLORS[k]} />)}
            </g>
          );
        })}
      </svg>
      <div className="row" style={{ fontSize: 13 }}>
        {series.map(([k]) => <span key={k}><span style={{ display: 'inline-block', width: 12, height: 3, background: COLORS[k], verticalAlign: 'middle' }} /> {k === 'overall' ? 'Overall' : SKILL_LABEL[k]}</span>)}
      </div>
    </div>
  );
}

export function TypeStats({ types }) {
  if (!types?.length) return null;
  return (
    <table className="list">
      <thead><tr><th>Savol turi</th><th>To'g'ri</th><th style={{ width: '40%' }}>%</th></tr></thead>
      <tbody>
        {types.map((s) => {
          const pct = Math.round((s.ok / s.total) * 100);
          return (
            <tr key={s.type}>
              <td>{s.type}</td><td>{s.ok} / {s.total}</td>
              <td><div className="row" style={{ flexWrap: 'nowrap' }}><div className="bar grow"><div style={{ width: pct + '%' }} /></div><span style={{ width: 40 }}>{pct}%</span></div></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// Tanlangan ko'nikma manzil satrida saqlanadi (?skill=reading) — sahifa yangilansa ham o'zgarmaydi
export function useSkillParam(allowed = SKILLS) {
  const [sp, setSp] = useSearchParams();
  const v = sp.get('skill');
  const skill = allowed.includes(v) ? v : 'all';
  const setSkill = (k) => {
    const n = new URLSearchParams(sp);
    if (k === 'all') n.delete('skill');
    else n.set('skill', k);
    setSp(n, { replace: true });
  };
  return [skill, setSkill];
}

// Ko'nikmalar bo'yicha yorliqlar: Barchasi | Listening | Reading | Writing | Speaking
export function SkillTabs({ value, onChange, skills = SKILLS, allLabel, info = {} }) {
  return (
    <div className="skill-tabs no-print">
      {allLabel && (
        <button className={'skill-tab all' + (value === 'all' ? ' on' : '')} onClick={() => onChange('all')}>
          <b>{allLabel}</b>
          {info.all != null && <small>{info.all}</small>}
        </button>
      )}
      {skills.map((k) => (
        <button key={k} className={`skill-tab ${k}` + (value === k ? ' on' : '')} onClick={() => onChange(k)}>
          <b><i />{SKILL_LABEL[k]}</b>
          {info[k] != null && <small>{info[k]}</small>}
        </button>
      ))}
    </div>
  );
}
