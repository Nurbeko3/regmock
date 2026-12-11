import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../ctx.jsx';
import { api, media, uploadFile } from '../api.js';
import { Field } from '../ui.jsx';
import { STATUS } from './Tests.jsx';
import { SKILLS, SKILL_LABEL, GROUP_TYPES, COMPLETION_SUBTYPES, MATCHING_SUBTYPES, TFNG, YNNG, optKey, walk, groupCount, totalQuestions } from '../shared-link.js';

const uid = () => Math.random().toString(36).slice(2, 9);
const lines = (a) => (a || []).join('\n');
const set = (arr, i, v) => arr.map((x, j) => (j === i ? (typeof v === 'function' ? v(x) : v) : x));
const move = (arr, i, d) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const c = [...arr];
  [c[i], c[j]] = [c[j], c[i]];
  return c;
};

function normalize(s) {
  const sp = s.speaking?.parts || [];
  return {
    listening: s.listening?.parts?.length ? s.listening : { parts: [1, 2, 3, 4].map((n) => ({ title: `Part ${n}`, audio: '', audioDuration: 0, transcript: '', groups: [] })) },
    reading: s.reading?.parts?.length ? s.reading : { parts: [1, 2, 3].map((n) => ({ title: `Passage ${n}`, passage: '', groups: [] })) },
    writing: s.writing?.tasks?.length ? s.writing : { tasks: [{ title: 'Task 1', prompt: '', image: '', minWords: 150 }, { title: 'Task 2', prompt: '', image: '', minWords: 250 }] },
    speaking: {
      parts: [
        sp.find((p) => p.type === 1) || { type: 1, questions: [{ text: '' }] },
        sp.find((p) => p.type === 2) || { type: 2, cue: '', prepSec: 60, speakSec: 120 },
        sp.find((p) => p.type === 3) || { type: 3, questions: [{ text: '' }] },
      ],
    },
  };
}

const NEW_GROUP = {
  mcq: () => ({ instructions: 'Choose the correct letter, **A**, **B** or **C**.', questions: [{ text: '', options: ['', '', ''], answer: '' }] }),
  mcq_multi: () => ({ instructions: 'Choose **TWO** letters, **A–E**.', text: '', options: ['', '', '', '', ''], answers: [] }),
  tfng: () => ({ instructions: 'Do the following statements agree with the information given in the Reading Passage?\nChoose **TRUE**, **FALSE** or **NOT GIVEN**.', questions: [{ text: '', answer: '' }] }),
  ynng: () => ({ instructions: 'Do the following statements agree with the claims of the writer?\nChoose **YES**, **NO** or **NOT GIVEN**.', questions: [{ text: '', answer: '' }] }),
  completion: () => ({ subtype: 'note', instructions: 'Complete the notes below.\nWrite **ONE WORD ONLY** for each answer.', title: '', body: '', maxWords: 1, bank: [] }),
  matching: () => ({ subtype: 'features', ui: 'select', reuse: true, instructions: '', optionsTitle: '', options: ['', ''], questions: [{ text: '', answer: '' }] }),
  labelling: () => ({ instructions: 'Label the diagram below.\nWrite **NO MORE THAN TWO WORDS** for each answer.', mode: 'text', image: '', maxWords: 2, bank: [], items: [] }),
};

export const audioDuration = (file) =>
  new Promise((res) => {
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => res(Number.isFinite(a.duration) ? Math.round(a.duration * 10) / 10 : 0);
    a.onerror = () => res(0);
    a.src = URL.createObjectURL(file);
  });

function Upload({ value, accept, label, onChange }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await uploadFile(file);
      onChange(r.id, file);
    } catch (e) {
      window.alert(e.message);
    }
    setBusy(false);
    ref.current.value = '';
  };
  return (
    <span className="row" style={{ display: 'inline-flex' }}>
      <input ref={ref} type="file" hidden accept={accept} onChange={(e) => pick(e.target.files[0])} />
      <button type="button" className="btn sm" disabled={busy} onClick={() => ref.current.click()}>{busy ? '…' : value ? `↻ ${label}` : `⇪ ${label}`}</button>
      {value && <button type="button" className="btn sm link" title="Olib tashlash" onClick={() => onChange('', null)}>✕</button>}
    </span>
  );
}

function Text({ value, onChange, rows = 3, placeholder }) {
  return <textarea rows={rows} value={value || ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} spellCheck={false} />;
}

// Kitobdan nusxalangan savollar blokini guruh tuzilmasiga ajratish (javoblar keyin kalit orqali qo'yiladi)
export function parseQuestions(g, text) {
  const rows = String(text).replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const NUM = /^(\d{1,2})\s*[.)]?\s+(.+)$/;
  const OPT = /^([A-J])\s*[.)]?\s+(.+)$/;
  if (g.type === 'completion') {
    // "1 ........", "(2) ______", "3 …………" -> [[ ]]
    const body = String(text).replace(/\r/g, '').replace(/\(?\b\d{1,2}\)?\s*[.…_]{3,}/g, '[[]]').replace(/[.…_]{4,}/g, '[[]]');
    return { ...g, body };
  }
  if (g.type === 'mcq') {
    const qs = [];
    for (const l of rows) {
      const o = l.match(OPT), q = l.match(NUM);
      if (q) qs.push({ text: q[2], options: [], answer: '' });
      else if (o && qs.length) qs[qs.length - 1].options.push(o[2]);
      else if (qs.length) { const last = qs[qs.length - 1]; if (last.options.length) last.options[last.options.length - 1] += ' ' + l; else last.text += ' ' + l; }
    }
    return qs.length ? { ...g, questions: qs } : g;
  }
  if (g.type === 'mcq_multi') {
    const opts = [], head = [];
    for (const l of rows) { const o = l.match(OPT); if (o) opts.push(o[2]); else if (opts.length) opts[opts.length - 1] += ' ' + l; else head.push(l.replace(NUM, '$2')); }
    return { ...g, text: head.join(' '), options: opts.length ? opts : g.options };
  }
  if (['tfng', 'ynng', 'matching'].includes(g.type)) {
    const qs = [];
    for (const l of rows) { const q = l.match(NUM); if (q) qs.push({ text: q[2], answer: '' }); else if (qs.length) qs[qs.length - 1].text += ' ' + l; }
    return qs.length ? { ...g, questions: qs } : g;
  }
  return g;
}

function PasteBox({ g, onChange }) {
  const [text, setText] = useState('');
  if (g.type === 'labelling') return null;
  return (
    <details style={{ marginTop: 8 }}>
      <summary className="muted">Savollarni matndan qo'shish (nusxalab qo'ying)</summary>
      <div className="hint">Raqamlangan savollar (va A, B, C variantlar) avtomatik ajratiladi; completion turida <code>1 ........</code> ko'rinishidagi joylar bo'sh katakka aylanadi. Mavjud savollar almashtiriladi.</div>
      <Text rows={6} value={text} onChange={setText} />
      <button className="btn sm" style={{ marginTop: 6 }} disabled={!text.trim()} onClick={() => (onChange(parseQuestions(g, text)), setText(''))}>Ajratib joylash</button>
    </details>
  );
}

// ---------- Savol guruhi muharriri ----------
function GroupEditor({ g, from, onChange, onDelete, onMove }) {
  const up = (k, v) => onChange({ ...g, [k]: v });
  const n = groupCount(g);
  const roman = g.type === 'matching' && g.subtype === 'headings';
  const keys = (list) => (list || []).map((_, i) => optKey(i, roman));
  const qRow = (q, i, extra) => (
    <div className="ed-row" key={i}>
      <b style={{ minWidth: 28, paddingTop: 6 }}>{from + i}</b>
      <div className="grow">{extra}</div>
      <button className="btn sm link" onClick={() => up('questions', g.questions.filter((_, j) => j !== i))}>✕</button>
    </div>
  );
  const setQ = (i, k, v) => up('questions', set(g.questions, i, (q) => ({ ...q, [k]: v })));
  const addQ = (q) => <button className="btn sm" onClick={() => up('questions', [...(g.questions || []), q])}>+ Savol</button>;

  let body = null;
  if (g.type === 'mcq') {
    body = (
      <>
        {(g.questions || []).map((q, i) =>
          qRow(q, i, (
            <>
              <input className="grow" style={{ width: '100%' }} placeholder="Savol matni" value={q.text} onChange={(e) => setQ(i, 'text', e.target.value)} />
              <div className="ed-row" style={{ marginTop: 4 }}>
                <textarea className="grow" rows={Math.max(3, (q.options || []).length)} placeholder={'Variantlar — har biri alohida qatorda (A, B, C …)'} value={lines(q.options)} onChange={(e) => setQ(i, 'options', e.target.value.split('\n'))} />
                <select value={q.answer || ''} onChange={(e) => setQ(i, 'answer', e.target.value)} title="To'g'ri javob">
                  <option value="">Javob</option>
                  {keys(q.options).map((k) => <option key={k}>{k}</option>)}
                </select>
              </div>
            </>
          ))
        )}
        {addQ({ text: '', options: ['', '', ''], answer: '' })}
      </>
    );
  } else if (g.type === 'mcq_multi') {
    body = (
      <>
        <input style={{ width: '100%' }} placeholder="Savol matni" value={g.text || ''} onChange={(e) => up('text', e.target.value)} />
        <div className="ed-row" style={{ marginTop: 6 }}>
          <textarea className="grow" rows={Math.max(5, (g.options || []).length)} placeholder="Variantlar — har biri alohida qatorda" value={lines(g.options)} onChange={(e) => up('options', e.target.value.split('\n'))} />
          <div>
            <div className="hint">To'g'ri javoblar:</div>
            {keys(g.options).map((k) => (
              <label key={k} style={{ display: 'block' }}>
                <input type="checkbox" checked={(g.answers || []).includes(k)} onChange={(e) => up('answers', e.target.checked ? [...(g.answers || []), k].sort() : g.answers.filter((x) => x !== k))} /> {k}
              </label>
            ))}
          </div>
        </div>
        <div className="hint">Belgilangan to'g'ri javoblar soni = savollar soni ({n}).</div>
      </>
    );
  } else if (g.type === 'tfng' || g.type === 'ynng') {
    const opts = g.type === 'tfng' ? TFNG : YNNG;
    body = (
      <>
        {(g.questions || []).map((q, i) =>
          qRow(q, i, (
            <div className="ed-row" style={{ margin: 0 }}>
              <input className="grow" placeholder="Tasdiq matni" value={q.text} onChange={(e) => setQ(i, 'text', e.target.value)} />
              <select value={q.answer || ''} onChange={(e) => setQ(i, 'answer', e.target.value)}><option value="">Javob</option>{opts.map((k) => <option key={k}>{k}</option>)}</select>
            </div>
          ))
        )}
        {addQ({ text: '', answer: '' })}
      </>
    );
  } else if (g.type === 'completion') {
    body = (
      <>
        <div className="form" style={{ marginBottom: 8 }}>
          <Field label="Turi"><select value={g.subtype} onChange={(e) => up('subtype', e.target.value)}>{Object.entries(COMPLETION_SUBTYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="So'z limiti (0 = cheklanmagan)"><input type="number" min="0" max="5" value={g.maxWords ?? ''} onChange={(e) => up('maxWords', +e.target.value || 0)} /></Field>
          <Field label="Sarlavha (ixtiyoriy)"><input value={g.title || ''} onChange={(e) => up('title', e.target.value)} /></Field>
        </div>
        <Text rows={7} value={g.body} onChange={(v) => up('body', v)} placeholder={'Matn. Bo\'sh joy: [[javob]]  Masalan: The meeting is on [[Friday]] at [[14|fourteen]] Mill Lane.'} />
        <div className="hint">
          Bo'sh joy: <code>[[javob]]</code> · muqobil javoblar: <code>[[14|fourteen]]</code> · ixtiyoriy so'z: <code>[[(the) library]]</code> · jadval uchun HTML: <code>&lt;table&gt;&lt;tr&gt;&lt;td&gt;…&lt;/td&gt;&lt;/tr&gt;&lt;/table&gt;</code> · <b>**qalin**</b>.
          {' '}<button className="btn sm link" onClick={() => up('body', (g.body || '') + '\n<table>\n<tr><th>Sarlavha 1</th><th>Sarlavha 2</th></tr>\n<tr><td>[[javob]]</td><td>matn</td></tr>\n</table>')}>+ Jadval namunasi</button>
        </div>
        <Text rows={3} value={lines(g.bank)} onChange={(v) => up('bank', v ? v.split('\n') : [])} placeholder="Variantlar ro'yxati (ixtiyoriy, summary uchun) — har biri alohida qatorda. To'ldirilsa, bo'sh joylarga variant sudrab qo'yiladi va [[...]] ichiga harf yoziladi: [[B]]" />
      </>
    );
  } else if (g.type === 'matching') {
    const ks = keys(g.options);
    body = (
      <>
        <div className="form" style={{ marginBottom: 8 }}>
          <Field label="Turi"><select value={g.subtype} onChange={(e) => up('subtype', e.target.value)}>{Object.entries(MATCHING_SUBTYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Ko'rinish"><select value={g.ui || 'select'} onChange={(e) => up('ui', e.target.value)}><option value="select">Ochiluvchi ro'yxat</option><option value="drag">Drag-and-drop</option></select></Field>
          <Field label="Variantlar sarlavhasi"><input value={g.optionsTitle || ''} onChange={(e) => up('optionsTitle', e.target.value)} placeholder="List of Headings" /></Field>
        </div>
        <label><input type="checkbox" checked={!!g.reuse} onChange={(e) => up('reuse', e.target.checked)} /> Bitta variant bir necha marta ishlatilishi mumkin</label>
        <div className="row" style={{ margin: '6px 0' }}>
          <Upload value={g.image} accept="image/*" label="Rasm (xarita/plan, ixtiyoriy)" onChange={(id) => up('image', id)} />
          {g.image && <img src={media(g.image)} alt="" style={{ height: 60 }} />}
        </div>
        <Text rows={Math.max(4, (g.options || []).length)} value={lines(g.options)} onChange={(v) => up('options', v.split('\n'))} placeholder={`Variantlar — har biri alohida qatorda (${roman ? 'i, ii, iii …' : 'A, B, C …'})`} />
        <div style={{ marginTop: 8 }}>
          {(g.questions || []).map((q, i) =>
            qRow(q, i, (
              <div className="ed-row" style={{ margin: 0 }}>
                <input className="grow" placeholder={roman ? 'Paragraph A' : 'Savol / element'} value={q.text} onChange={(e) => setQ(i, 'text', e.target.value)} />
                <select value={q.answer || ''} onChange={(e) => setQ(i, 'answer', e.target.value)}><option value="">Javob</option>{ks.map((k) => <option key={k}>{k}</option>)}</select>
              </div>
            ))
          )}
          {addQ({ text: '', answer: '' })}
        </div>
      </>
    );
  } else if (g.type === 'labelling') {
    const bank = g.mode === 'bank';
    const ks = keys(g.bank);
    const addPin = (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      up('items', [...(g.items || []), { x: Math.round(((e.clientX - r.left) / r.width) * 1000) / 10, y: Math.round(((e.clientY - r.top) / r.height) * 1000) / 10, answer: '' }]);
    };
    const setItem = (i, v) => up('items', set(g.items, i, (it) => ({ ...it, answer: v })));
    body = (
      <>
        <div className="form" style={{ marginBottom: 8 }}>
          <Field label="Javob usuli"><select value={g.mode} onChange={(e) => up('mode', e.target.value)}><option value="text">Matn yozish</option><option value="bank">Variantni sudrab qo'yish</option></select></Field>
          {!bank && <Field label="So'z limiti"><input type="number" min="0" max="5" value={g.maxWords ?? ''} onChange={(e) => up('maxWords', +e.target.value || 0)} /></Field>}
          <Field label="Rasm"><Upload value={g.image} accept="image/*" label="Rasm yuklash" onChange={(id) => up('image', id)} /></Field>
        </div>
        {bank && <Text rows={4} value={lines(g.bank)} onChange={(v) => up('bank', v ? v.split('\n') : [])} placeholder="Variantlar — har biri alohida qatorda" />}
        {g.image ? (
          <>
            <div className="hint">Katak qo'shish uchun rasmning kerakli joyiga bosing.</div>
            <div className="pin-edit" onClick={addPin}>
              <img src={media(g.image)} alt="" draggable={false} />
              {(g.items || []).map((it, i) => <span key={i} className="pin-dot" style={{ left: it.x + '%', top: it.y + '%' }}>{from + i}</span>)}
            </div>
          </>
        ) : <div className="hint">Avval rasm yuklang.</div>}
        {(g.items || []).map((it, i) => (
          <div className="ed-row" key={i}>
            <b style={{ minWidth: 28, paddingTop: 6 }}>{from + i}</b>
            {bank ? (
              <select value={it.answer || ''} onChange={(e) => setItem(i, e.target.value)}><option value="">Javob</option>{ks.map((k, j) => <option key={k} value={k}>{k} — {g.bank[j]}</option>)}</select>
            ) : (
              <input className="grow" placeholder="To'g'ri javob (muqobillar: a|b)" value={it.answer || ''} onChange={(e) => setItem(i, e.target.value)} />
            )}
            <button className="btn sm link" onClick={() => up('items', g.items.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
      </>
    );
  }

  return (
    <div className="ed-group">
      <header>
        <b>{n > 1 ? `${from}–${from + n - 1}` : n === 1 ? from : '—'}</b>
        <span className="tag blue">{GROUP_TYPES[g.type]}</span>
        <span className="grow" />
        <button className="btn sm" onClick={() => onMove(-1)}>↑</button>
        <button className="btn sm" onClick={() => onMove(1)}>↓</button>
        <button className="btn sm danger" onClick={() => window.confirm("Savol guruhi o'chirilsinmi?") && onDelete()}>✕</button>
      </header>
      <Text rows={2} value={g.instructions} onChange={(v) => up('instructions', v)} placeholder='Ko‘rsatma. Masalan: Write **NO MORE THAN TWO WORDS** for each answer.' />
      <div style={{ marginTop: 8 }}>{body}</div>
      <PasteBox g={g} onChange={onChange} />
    </div>
  );
}

// Javob kalitini bir yo'la kiritish: har qatorda "raqam javob" (masalan "1 hospital", "21&22 B, D")
export function applyKey(content, text) {
  const key = {};
  for (const line of String(text).split('\n')) {
    const m = line.match(/^\s*(\d+)\s*(?:[-–&]\s*(\d+))?[\s.):]+(.+?)\s*$/);
    if (!m) continue;
    for (let n = +m[1]; n <= (m[2] ? +m[2] : +m[1]); n++) key[n] = m[3];
  }
  const alt = (v) => v.split(/\s*\/\s*/).join('|'); // kitobdagi "a / b" muqobillari
  let n = 1, used = 0;
  const take = (k) => (key[k] != null ? (used++, key[k]) : null);
  const parts = content.parts.map((p) => ({
    ...p,
    groups: (p.groups || []).map((g) => {
      const from = n;
      if (['mcq', 'tfng', 'ynng', 'matching'].includes(g.type)) {
        n += g.questions.length;
        const roman = g.type === 'matching' && g.subtype === 'headings';
        return { ...g, questions: g.questions.map((q, i) => { const v = take(from + i); return v == null ? q : { ...q, answer: roman ? v.toLowerCase() : v.toUpperCase() }; }) };
      }
      if (g.type === 'mcq_multi') {
        const count = (g.answers || []).length || 2;
        n += count;
        const letters = new Set();
        for (let i = 0; i < count; i++) (take(from + i) || '').toUpperCase().split(/[^A-Z]+/).forEach((x) => x.length === 1 && letters.add(x));
        return letters.size ? { ...g, answers: [...letters].sort().slice(0, count) } : g;
      }
      if (g.type === 'completion') {
        let i = 0;
        const bank = (g.bank || []).length > 0;
        const body = String(g.body || '').replace(/\[\[([^\]]*)\]\]/g, (all) => { const v = take(from + i++); return v == null ? all : `[[${bank ? v.toUpperCase() : alt(v)}]]`; });
        n += i;
        return { ...g, body };
      }
      if (g.type === 'labelling') {
        n += (g.items || []).length;
        return { ...g, items: (g.items || []).map((it, i) => { const v = take(from + i); return v == null ? it : { ...it, answer: g.mode === 'bank' ? v.toUpperCase() : alt(v) }; }) };
      }
      return g;
    }),
  }));
  return { content: { ...content, parts }, used, total: Object.keys(key).length };
}

function BulkTools({ skill, content, onChange }) {
  const [text, setText] = useState('');
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const apply = () => {
    const r = applyKey(content, text);
    onChange(r.content);
    setInfo(`${r.used} ta javob joylandi (${r.total} ta qatordan). Saqlashdan oldin guruhlarni ko'zdan kechiring.`);
  };
  // Bir nechta audio: nomi bo'yicha tartiblanib, partlarga ketma-ket biriktiriladi
  const audios = async (files) => {
    const list = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!list.length) return;
    setBusy(true);
    try {
      let parts = content.parts;
      for (let i = 0; i < list.length; i++) {
        const [r, d] = [await uploadFile(list[i]), await audioDuration(list[i])];
        const part = { ...(parts[i] || { title: `Part ${i + 1}`, transcript: '', groups: [] }), audio: r.id, audioDuration: d, audioName: list[i].name };
        parts = i < parts.length ? set(parts, i, part) : [...parts, part];
      }
      onChange({ ...content, parts });
      setInfo(`${list.length} ta audio yuklandi va partlarga tartib bilan biriktirildi.`);
    } catch (e) {
      window.alert(e.message);
    }
    setBusy(false);
    fileRef.current.value = '';
  };
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="row">
        <b>Tezkor kiritish</b>
        {skill === 'listening' && (
          <>
            <input ref={fileRef} type="file" hidden multiple accept="audio/*" onChange={(e) => audios(e.target.files)} />
            <button className="btn sm" disabled={busy} onClick={() => fileRef.current.click()}>{busy ? 'Yuklanmoqda…' : '⇪ Barcha audiolarni birdan yuklash'}</button>
          </>
        )}
        {info && <span className="okc">{info}</span>}
      </div>
      <details style={{ marginTop: 8 }}>
        <summary>Javob kalitini bir yo'la kiritish</summary>
        <div className="hint">Avval savol guruhlarini yarating, keyin kalitni qo'ying — har qatorda raqam va javob: <code>1 hospital</code>, <code>14 TRUE</code>, <code>21&22 B, D</code>, muqobillar <code>5 14 / fourteen</code>.</div>
        <Text rows={8} value={text} onChange={setText} placeholder={'1 ...\n2 ...\n3 ...'} />
        <button className="btn sm primary" style={{ marginTop: 6 }} disabled={!text.trim()} onClick={apply}>Kalitni joylash</button>
      </details>
    </div>
  );
}

// ---------- Listening / Reading ----------
function PartsEditor({ skill, content, onChange }) {
  const [add, setAdd] = useState('mcq');
  const entries = walk(content);
  const setPart = (pi, fn) => onChange({ ...content, parts: set(content.parts, pi, fn) });
  return (
    <>
      <BulkTools skill={skill} content={content} onChange={onChange} />
      {content.parts.map((p, pi) => (
        <div className="ed-part" key={pi}>
          <header>
            <input value={p.title || ''} onChange={(e) => setPart(pi, (x) => ({ ...x, title: e.target.value }))} style={{ width: 160, fontWeight: 600 }} />
            {skill === 'listening' && (
              <>
                <Upload value={p.audio} accept="audio/*" label="Audio (MP3)" onChange={async (id, file) => { const d = file ? await audioDuration(file) : 0; setPart(pi, (x) => ({ ...x, audio: id, audioDuration: d, audioName: file?.name || '' })); }} />
                {p.audio ? <span className="tag ok">{p.audioName || 'audio'} · {Math.floor((p.audioDuration || 0) / 60)}:{String(Math.round((p.audioDuration || 0) % 60)).padStart(2, '0')}</span> : <span className="tag warn">audio yo'q</span>}
              </>
            )}
            <span className="grow" />
            <button className="btn sm danger" onClick={() => window.confirm("Bu qism butunlay o'chirilsinmi?") && onChange({ ...content, parts: content.parts.filter((_, j) => j !== pi) })}>✕</button>
          </header>
          <div className="body">
            {skill === 'reading' && (
              <>
                <Text rows={10} value={p.passage} onChange={(v) => setPart(pi, (x) => ({ ...x, passage: v }))} placeholder={'Matn (passage). Bo\'sh qator = yangi paragraf.  "# Sarlavha" = sarlavha.  **A** = qalin harf.'} />
                <div className="hint">Paragraflar orasida bo'sh qator qoldiring. Sarlavha: <code># Title</code>. Paragraf harfi: <code>**A** matn…</code></div>
              </>
            )}
            {skill === 'listening' && (
              <details>
                <summary className="muted">Transkript (natija e'lon qilingandan keyin o'quvchiga ko'rinadi)</summary>
                <Text rows={6} value={p.transcript} onChange={(v) => setPart(pi, (x) => ({ ...x, transcript: v }))} />
              </details>
            )}
            {(p.groups || []).map((g, gi) => (
              <GroupEditor
                key={g.id || gi}
                g={g}
                from={entries.find((e) => e.pi === pi && e.gi === gi)?.from || 1}
                onChange={(ng) => setPart(pi, (x) => ({ ...x, groups: set(x.groups, gi, ng) }))}
                onDelete={() => setPart(pi, (x) => ({ ...x, groups: x.groups.filter((_, j) => j !== gi) }))}
                onMove={(d) => setPart(pi, (x) => ({ ...x, groups: move(x.groups, gi, d) }))}
              />
            ))}
            <div className="row">
              <select value={add} onChange={(e) => setAdd(e.target.value)}>{Object.entries(GROUP_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <button className="btn" onClick={() => setPart(pi, (x) => ({ ...x, groups: [...(x.groups || []), { id: uid(), type: add, ...NEW_GROUP[add]() }] }))}>+ Savol guruhi qo'shish</button>
            </div>
          </div>
        </div>
      ))}
      <button className="btn" onClick={() => onChange({ ...content, parts: [...content.parts, skill === 'listening' ? { title: `Part ${content.parts.length + 1}`, audio: '', audioDuration: 0, transcript: '', groups: [] } : { title: `Passage ${content.parts.length + 1}`, passage: '', groups: [] }] })}>
        + {skill === 'listening' ? 'Part' : 'Passage'}
      </button>
      <span className="muted" style={{ marginLeft: 12 }}>Jami savollar: <b>{totalQuestions(content)}</b> / 40</span>
    </>
  );
}

function WritingEditor({ content, onChange }) {
  const setTask = (i, k, v) => onChange({ ...content, tasks: set(content.tasks, i, (t) => ({ ...t, [k]: v })) });
  return content.tasks.map((task, i) => (
    <div className="ed-part" key={i}>
      <header><b>Task {i + 1}</b></header>
      <div className="body stack">
        <Text rows={8} value={task.prompt} onChange={(v) => setTask(i, 'prompt', v)} placeholder="Topshiriq matni. **qalin** uchun yulduzchalar." />
        <div className="row">
          <Upload value={task.image} accept="image/*" label="Grafik / rasm" onChange={(id) => setTask(i, 'image', id)} />
          <label>Minimal so'zlar: <input type="number" style={{ width: 80 }} value={task.minWords || ''} onChange={(e) => setTask(i, 'minWords', +e.target.value || 0)} /></label>
        </div>
        {task.image && <img src={media(task.image)} alt="" style={{ maxWidth: 420, border: '1px solid #ddd' }} />}
      </div>
    </div>
  ));
}

function SpeakingEditor({ content, onChange }) {
  const setPart = (i, fn) => onChange({ ...content, parts: set(content.parts, i, fn) });
  return content.parts.map((p, pi) => (
    <div className="ed-part" key={pi}>
      <header><b>Part {p.type}</b></header>
      <div className="body">
        {p.type === 2 ? (
          <div className="stack">
            <Text rows={7} value={p.cue} onChange={(v) => setPart(pi, (x) => ({ ...x, cue: v }))} placeholder={'Topic card. Masalan:\n**Describe a book that you enjoyed reading.**\n\nYou should say:\n- what the book was\n- …'} />
            <div className="row">
              <label>Tayyorlanish (soniya): <input type="number" style={{ width: 80 }} value={p.prepSec || 60} onChange={(e) => setPart(pi, (x) => ({ ...x, prepSec: +e.target.value || 60 }))} /></label>
              <label>Gapirish (soniya): <input type="number" style={{ width: 80 }} value={p.speakSec || 120} onChange={(e) => setPart(pi, (x) => ({ ...x, speakSec: +e.target.value || 120 }))} /></label>
              <Upload value={p.audio} accept="audio/*,video/webm" label="Imtihonchi ovozi (ixtiyoriy)" onChange={(id) => setPart(pi, (x) => ({ ...x, audio: id }))} />
              {p.audio && <span className="tag ok">audio ✓</span>}
            </div>
          </div>
        ) : (
          <>
            {(p.questions || []).map((q, qi) => (
              <div className="ed-row" key={qi}>
                <b style={{ minWidth: 22, paddingTop: 6 }}>{qi + 1}</b>
                <input className="grow" placeholder="Savol matni" value={q.text || ''} onChange={(e) => setPart(pi, (x) => ({ ...x, questions: set(x.questions, qi, (y) => ({ ...y, text: e.target.value })) }))} />
                <Upload value={q.audio} accept="audio/*" label="Ovoz" onChange={(id) => setPart(pi, (x) => ({ ...x, questions: set(x.questions, qi, (y) => ({ ...y, audio: id })) }))} />
                {q.audio && <span className="tag ok">✓</span>}
                <button className="btn sm link" onClick={() => setPart(pi, (x) => ({ ...x, questions: x.questions.filter((_, j) => j !== qi) }))}>✕</button>
              </div>
            ))}
            <button className="btn sm" onClick={() => setPart(pi, (x) => ({ ...x, questions: [...(x.questions || []), { text: '' }] }))}>+ Savol</button>
            <div className="hint">Ovoz yuklanmasa, savolni brauzerning ingliz tilidagi nutq sintezatori o'qiydi.</div>
          </>
        )}
      </div>
    </div>
  ));
}

// Saqlashdan oldin bo'sh variantlarni tozalash
function clean(skill, c) {
  if (skill !== 'listening' && skill !== 'reading') return c;
  const trim = (a) => {
    const x = [...(a || [])];
    while (x.length && !String(x[x.length - 1]).trim()) x.pop();
    return x;
  };
  return {
    ...c,
    parts: c.parts.map((p) => ({
      ...p,
      groups: (p.groups || []).map((g) => ({
        ...g,
        ...(g.options ? { options: trim(g.options) } : {}),
        ...(g.bank ? { bank: trim(g.bank) } : {}),
        ...(g.type === 'mcq' ? { questions: g.questions.map((q) => ({ ...q, options: trim(q.options) })) } : {}),
      })),
    })),
  };
}

export default function TestEditor() {
  const { id } = useParams();
  const { t, user } = useApp();
  const [test, setTest] = useState(null);
  const [sections, setSections] = useState(null);
  const [skill, setSkill] = useState(() => { const k = new URLSearchParams(window.location.search).get('skill'); return SKILLS.includes(k) ? k : 'listening'; });
  const [dirty, setDirty] = useState({});
  const [issues, setIssues] = useState([]);
  const [msg, setMsg] = useState(null);
  const readOnly = false;

  useEffect(() => {
    api(`/tests/${id}`).then((d) => {
      setTest({ id: d.id, book: d.book, test_no: d.test_no, module: d.module, title: d.title, status: d.status });
      setSections(normalize(d.sections));
      setIssues(d.issues);
    }).catch((e) => setMsg({ ok: false, text: e.message }));
  }, [id]);

  const anyDirty = Object.values(dirty).some(Boolean);
  useEffect(() => {
    const f = (e) => anyDirty && (e.preventDefault(), (e.returnValue = ''));
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [anyDirty]);

  if (!test || !sections) return msg ? <p className="error">{msg.text}</p> : <p className="muted">{t('Yuklanmoqda…', 'Loading…')}</p>;

  const change = (c) => (setSections({ ...sections, [skill]: c }), setDirty({ ...dirty, [skill]: true }), setMsg(null));
  const save = async (status) => {
    try {
      let last = null;
      for (const k of SKILLS) if (dirty[k]) last = await api(`/tests/${id}/sections/${k}`, { method: 'PUT', body: clean(k, sections[k]) });
      if (last) setIssues(last.issues);
      const meta = { ...test, ...(status ? { status } : {}) };
      await api(`/tests/${id}`, { method: 'PUT', body: meta });
      setTest(meta);
      setDirty({});
      setMsg({ ok: true, text: t('Saqlandi', 'Saved') });
      return true;
    } catch (e) {
      setDirty((d) => d);
      setMsg({ ok: false, text: e.message });
      return false;
    }
  };
  const preview = async () => {
    if (anyDirty && !(await save())) return;
    window.open(`/preview/${id}/${skill}`, '_blank');
  };

  return (
    <>
      <div className="head">
        <h1>{test.title}</h1>
        <Link to="/content" className="btn">← {t('Testlar', 'Tests')}</Link>
        <a className="btn" href={`/api/tests/${id}/export`}>JSON</a>
        <button className="btn" onClick={preview}>👁 {t("Oldindan ko'rish", 'Preview')}</button>
        {!readOnly && <button className="btn primary" onClick={() => save()}>{t('Saqlash', 'Save')}{anyDirty ? ' •' : ''}</button>}
      </div>
      {msg && <div className={'notice ' + (msg.ok ? 'ok' : 'bad')}>{msg.text}</div>}
      <div className="card">
        <div className="form">
          <Field label={t('Nomi', 'Title')} wide><input value={test.title || ''} onChange={(e) => (setTest({ ...test, title: e.target.value }), setDirty({ ...dirty, meta: true }))} /></Field>
          <Field label={t('Kitob', 'Book')}><input type="number" value={test.book ?? ''} onChange={(e) => (setTest({ ...test, book: e.target.value }), setDirty({ ...dirty, meta: true }))} /></Field>
          <Field label="Test №"><input type="number" value={test.test_no ?? ''} onChange={(e) => (setTest({ ...test, test_no: e.target.value }), setDirty({ ...dirty, meta: true }))} /></Field>
          <Field label={t('Modul', 'Module')}><select value={test.module} onChange={(e) => (setTest({ ...test, module: e.target.value }), setDirty({ ...dirty, meta: true }))}><option value="academic">Academic</option><option value="general">General Training</option></select></Field>
          <Field label={t('Holat', 'Status')}>
            <div className="row">
              <span className={'tag ' + STATUS[test.status][2]}>{t(STATUS[test.status][0], STATUS[test.status][1])}</span>
              {!readOnly && test.status === 'draft' && <button className="btn sm" onClick={() => save('reviewed')}>→ {t('Tekshirildi', 'Mark reviewed')}</button>}
              {!readOnly && test.status === 'reviewed' && <button className="btn sm" onClick={() => save('published')}>→ {t("E'lon qilish", 'Publish')}</button>}
              {!readOnly && test.status !== 'draft' && <button className="btn sm link" onClick={() => save('draft')}>{t('Qoralamaga qaytarish', 'Back to draft')}</button>}
            </div>
          </Field>
        </div>
        {issues.length > 0 && (
          <ul className="plain" style={{ marginTop: 10, marginBottom: 0 }}>
            {issues.map((x, i) => <li key={i} className={x.level === 'error' ? 'error' : 'muted'}>{x.level === 'error' ? '⛔' : '⚠'} {x.text}</li>)}
          </ul>
        )}
      </div>
      <div className="tabs" style={{ marginTop: 16 }}>
        {SKILLS.map((k) => <button key={k} className={k === skill ? 'on' : ''} onClick={() => setSkill(k)}>{SKILL_LABEL[k]}{dirty[k] ? ' •' : ''}</button>)}
      </div>
      {(skill === 'listening' || skill === 'reading') && <PartsEditor key={skill} skill={skill} content={sections[skill]} onChange={change} />}
      {skill === 'writing' && <WritingEditor content={sections.writing} onChange={change} />}
      {skill === 'speaking' && <SpeakingEditor content={sections.speaking} onChange={change} />}
      {!readOnly && <div style={{ marginTop: 16 }}><button className="btn primary" onClick={() => save()}>{t('Saqlash', 'Save')}{anyDirty ? ' •' : ''}</button></div>}
    </>
  );
}
