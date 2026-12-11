import React, { useEffect, useState } from 'react';
import { fmtTime, goFullscreen } from './useExam.js';
import { walk } from '../shared-link.js';

// Haqiqiy IELTS on computer ko'rinishiga yaqin qobiq: yuqorida vaqt, pastda savollar navigatsiyasi.
export function Shell({ ex, title, candidate, tools, canSubmit = true, footer, children }) {
  const [isFs, setIsFs] = useState(!!document.fullscreenElement);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    const f = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const low = ex.remaining != null && ex.remaining < 5 * 60e3;
  return (
    <div className="exam">
      <header className="exam-top">
        <b className="brand">IELTS</b>
        <span className="cand">{candidate}</span>
        <span className="sep" />
        <span>{title}</span>
        <span className="grow" />
        {ex.remaining != null && <span className={'timer' + (low ? ' low' : '')}>{fmtTime(ex.remaining)} <small>left</small></span>}
        <span className="grow" />
        {tools}
        {!ex.online && <span className="offline">Offline — answers are saved on this computer</span>}
        {!ex.preview && !isFs && <button className="btn sm" onClick={goFullscreen}>Full screen</button>}
        {ex.preview && <span className="tag">Preview</span>}
        <button className="btn sm primary" disabled={!canSubmit || ex.submitting} onClick={() => setConfirm(true)}>
          {ex.preview ? 'Close' : 'Submit'}
        </button>
      </header>
      <main className="exam-body">{children}</main>
      {footer}
      {confirm && (
        <div className="overlay">
          <div className="dialog">
            <h3>{ex.preview ? 'Close preview?' : 'Submit your answers?'}</h3>
            {!ex.preview && <p>You will not be able to change your answers after submitting.</p>}
            <div className="row end">
              <button className="btn" onClick={() => setConfirm(false)}>Cancel</button>
              <button className="btn primary" onClick={() => (setConfirm(false), ex.submit())}>{ex.preview ? 'Close' : 'Submit'}</button>
            </div>
          </div>
        </div>
      )}
      {ex.submitting && !ex.preview && (
        <div className="overlay">
          <div className="dialog"><h3>Submitting…</h3>{!ex.online && <p>No connection. Your answers are safe — retrying automatically.</p>}</div>
        </div>
      )}
    </div>
  );
}

// Javob berilgan savol raqamlari
export function answeredSet(content, answers) {
  const set = new Set();
  for (const e of walk(content)) {
    if (e.group.type === 'mcq_multi') {
      const k = Array.isArray(answers[e.from]) ? answers[e.from].length : 0;
      for (let i = 0; i < Math.min(k, e.count); i++) set.add(e.from + i);
    } else for (let n = e.from; n <= e.to; n++) if (answers[n]) set.add(n);
  }
  return set;
}

export function goToQuestion(n) {
  requestAnimationFrame(() => {
    const el = document.getElementById('q-' + n);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    (el.matches('input,select,[tabindex]') ? el : el.querySelector('input,select,[tabindex]'))?.focus({ preventScroll: true });
  });
}

// Pastki panel: part va savol raqamlari, javob berilgan / bayroqcha qo'yilgan holatlari
export function QuestionNav({ content, answers, flags = {}, part, setPart, current, setCurrent, onFlag, partLabel = 'Part' }) {
  const entries = walk(content);
  const answered = answeredSet(content, answers);
  const ranges = (content.parts || []).map((p, pi) => {
    const es = entries.filter((e) => e.pi === pi && e.count > 0);
    return es.length ? { from: es[0].from, to: es[es.length - 1].to } : null;
  });
  // mcq_multi guruhida raqam bosilganda guruh boshiga o'tadi
  const anchor = (n) => {
    const e = entries.find((x) => n >= x.from && n <= x.to);
    return e?.group.type === 'mcq_multi' ? e.from : n;
  };
  const go = (pi, n) => {
    setPart(pi);
    setCurrent(n);
    goToQuestion(anchor(n));
  };
  return (
    <footer className="exam-nav">
      <label className="review" title="Mark the current question for review">
        <input type="checkbox" checked={!!flags[current]} disabled={!current} onChange={(e) => onFlag(current, e.target.checked)} /> Review
      </label>
      {ranges.map((r, pi) => {
        const nums = r ? Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i) : [];
        const done = nums.filter((n) => answered.has(n)).length;
        return (
          <div key={pi} className={'nav-part' + (pi === part ? ' on' : '')}>
            <button className="nav-label" onClick={() => (r ? go(pi, r.from) : setPart(pi))}>
              {partLabel} {pi + 1}
              {pi !== part && <small> {done} of {nums.length}</small>}
            </button>
            {pi === part &&
              nums.map((n) => (
                <button key={n} className={'nav-q' + (answered.has(n) ? ' done' : '') + (flags[n] ? ' flag' : '') + (n === current ? ' cur' : '')} onClick={() => go(pi, n)}>
                  {n}
                </button>
              ))}
          </div>
        );
      })}
    </footer>
  );
}
