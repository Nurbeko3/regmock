import React, { useState } from 'react';
import { Rich } from '../rich.jsx';
import { media } from '../api.js';
import { optKey, usesRoman, TFNG, YNNG } from '../shared-link.js';

// Savol guruhlari komponentlari. Bir xil komponentlar imtihonda ham, kontent oldindan ko'rishda ham ishlatiladi.

function Chip({ k, text, used, picked, onPick, showKey }) {
  return (
    <span
      className={'chip' + (used ? ' used' : '') + (picked ? ' picked' : '')}
      draggable
      onDragStart={(e) => e.dataTransfer.setData('text/plain', 'opt:' + k)}
      onClick={() => onPick(picked ? null : k)}
    >
      {showKey && <b>{k}</b>} {text}
    </span>
  );
}

function Slot({ n, id, value, text, valid, onSet, picked, setPicked, onFocusQ }) {
  return (
    <span
      id={id}
      tabIndex={0}
      className={'slot' + (value ? ' filled' : '')}
      onFocus={() => onFocusQ(n)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const k = e.dataTransfer.getData('text/plain').replace(/^opt:/, '');
        if (valid.includes(k)) onSet(k);
      }}
      onClick={() => {
        if (picked) (onSet(picked), setPicked(null));
        else if (value) onSet('');
      }}
      title={value ? 'Click to remove' : 'Drag an option here (or click an option, then click here)'}
    >
      {value ? text : n}
    </span>
  );
}

export function GroupView({ entry, answers, setAnswer, current, onFocusQ, readOnly }) {
  const g = entry.group;
  const { from, to, count } = entry;
  const [picked, setPicked] = useState(null);
  const roman = usesRoman(g);
  const keys = (list) => (list || []).map((_, i) => optKey(i, roman));
  const set = readOnly ? () => {} : setAnswer;
  const numbers = Array.from({ length: count }, (_, i) => from + i);

  // Takrorlanmaydigan variantlar: bir joyga qo'yilsa, avvalgi joyidan olinadi
  const place = (n, k) => {
    if (k && !g.reuse) numbers.forEach((m) => m !== n && answers[m] === k && set(m, ''));
    set(n, k);
  };
  const qProps = (n) => ({ id: 'q-' + n, className: 'q' + (current === n ? ' cur' : ''), onFocusCapture: () => onFocusQ(n), onMouseDown: () => onFocusQ(n) });

  const bankView = (list, title, showKey = true) => {
    const ks = keys(list);
    const used = new Set(numbers.map((n) => answers[n]).filter(Boolean));
    return (
      <div className="bank">
        {title && <div className="bank-title">{title}</div>}
        {list.map((o, i) => (!g.reuse && used.has(ks[i]) ? null : <Chip key={i} k={ks[i]} text={o} showKey={showKey} picked={picked === ks[i]} onPick={setPicked} />))}
      </div>
    );
  };
  const slot = (n, list, id) => {
    const ks = keys(list);
    const v = answers[n] || '';
    const i = ks.indexOf(v);
    return <Slot key={n} n={n} id={id} value={v} text={i >= 0 ? list[i] : v} valid={ks} onSet={(k) => place(n, k)} picked={picked} setPicked={setPicked} onFocusQ={onFocusQ} />;
  };
  const textInput = (n, wide) => (
    <input
      key={n}
      id={'q-' + n}
      className={'blank' + (wide ? ' wide' : '') + (current === n ? ' cur' : '')}
      type="text"
      placeholder={String(n)}
      value={answers[n] || ''}
      readOnly={readOnly}
      onFocus={() => onFocusQ(n)}
      onChange={(e) => set(n, e.target.value)}
      spellCheck={false}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
    />
  );

  let body = null;
  if (g.type === 'mcq' || g.type === 'tfng' || g.type === 'ynng') {
    body = (g.questions || []).map((q, i) => {
      const n = from + i;
      const opts = g.type === 'mcq' ? (q.options || []).map((o, j) => [optKey(j), o]) : (g.type === 'tfng' ? TFNG : YNNG).map((o) => [o, null]);
      return (
        <div key={n} {...qProps(n)}>
          <div className="q-text"><b className="qn">{n}</b> {q.text}</div>
          {opts.map(([k, o]) => (
            <label key={k} className={'opt' + (answers[n] === k ? ' sel' : '')}>
              <input type="radio" name={'q' + n} checked={answers[n] === k} onChange={() => set(n, k)} /> {o == null ? k : <><b>{k}</b> {o}</>}
            </label>
          ))}
        </div>
      );
    });
  } else if (g.type === 'mcq_multi') {
    const sel = Array.isArray(answers[from]) ? answers[from] : [];
    const toggle = (k) => set(from, sel.includes(k) ? sel.filter((x) => x !== k) : sel.length < count ? [...sel, k].sort() : sel);
    body = (
      <div {...qProps(from)}>
        <div className="q-text"><b className="qn">{from}{count > 1 ? `–${to}` : ''}</b> {g.text}</div>
        {(g.options || []).map((o, j) => {
          const k = optKey(j);
          return (
            <label key={k} className={'opt' + (sel.includes(k) ? ' sel' : '')}>
              <input type="checkbox" checked={sel.includes(k)} disabled={!sel.includes(k) && sel.length >= count} onChange={() => toggle(k)} /> <b>{k}</b> {o}
            </label>
          );
        })}
      </div>
    );
  } else if (g.type === 'matching') {
    const ks = keys(g.options);
    const drag = g.ui === 'drag';
    body = (
      <>
        {g.image && <img className="q-image" src={media(g.image)} alt="" draggable={false} />}
        <div className={drag ? 'match drag' : 'match'}>
          <div className="match-qs">
            {(g.questions || []).map((q, i) => {
              const n = from + i;
              return (
                <div key={n} {...qProps(n)}>
                  <b className="qn">{n}</b> <span className="q-inline">{q.text}</span>{' '}
                  {drag ? slot(n, g.options) : (
                    <select value={answers[n] || ''} onChange={(e) => set(n, e.target.value)} disabled={readOnly}>
                      <option value="">—</option>
                      {ks.map((k) => <option key={k} value={k}>{k}</option>)}
                    </select>
                  )}
                </div>
              );
            })}
          </div>
          {drag ? bankView(g.options || [], g.optionsTitle, false) : (
            <div className="bank static">
              {g.optionsTitle && <div className="bank-title">{g.optionsTitle}</div>}
              {(g.options || []).map((o, i) => <div key={i}><b>{ks[i]}</b>&nbsp; {o}</div>)}
            </div>
          )}
        </div>
      </>
    );
  } else if (g.type === 'completion') {
    const hasBank = (g.bank || []).length > 0;
    body = (
      <div className="completion">
        {g.title && <div className="comp-title">{g.title}</div>}
        <Rich text={g.body} blank={(i) => (hasBank ? slot(from + i, g.bank, 'q-' + (from + i)) : textInput(from + i))} />
        {hasBank && bankView(g.bank, null, false)}
      </div>
    );
  } else if (g.type === 'labelling') {
    const bank = g.mode === 'bank';
    body = (
      <>
        <div className="label-img">
          {g.image ? <img src={media(g.image)} alt="" draggable={false} /> : <div className="empty">(image)</div>}
          {(g.items || []).map((it, i) => (
            <span key={i} className="label-pin" style={{ left: it.x + '%', top: it.y + '%' }}>
              {bank ? slot(from + i, g.bank || [], 'q-' + (from + i)) : textInput(from + i)}
            </span>
          ))}
        </div>
        {bank && bankView(g.bank || [], null, false)}
      </>
    );
  }

  return (
    <section className="group">
      <h4>{count > 1 ? `Questions ${from}–${to}` : `Question ${from}`}</h4>
      {g.instructions && <Rich className="instr" text={g.instructions} />}
      {body}
    </section>
  );
}
