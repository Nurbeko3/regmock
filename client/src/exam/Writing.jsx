import React, { useLayoutEffect, useRef, useState } from 'react';
import { Shell } from './Shell.jsx';
import { Intro } from './Exam.jsx';
import { goFullscreen } from './useExam.js';
import { Rich } from '../rich.jsx';
import { media } from '../api.js';
import { wordCount } from '../shared-link.js';

export default function Writing({ data, ex, code, candidate }) {
  const tasks = data.content.tasks || [];
  const [tab, setTab] = useState(0);
  const area = useRef(null);
  const clip = useRef(''); // ichki clipboard: faqat o'z matni ichida kesish/nusxalash/qo'yish
  const caret = useRef(null);

  useLayoutEffect(() => {
    if (caret.current != null && area.current) {
      area.current.selectionStart = area.current.selectionEnd = caret.current;
      caret.current = null;
    }
  });

  if (ex.att?.status !== 'in_progress')
    return (
      <Intro
        title="Writing"
        lines={['There are 2 tasks. You have 60 minutes in total.', 'Task 1: write at least 150 words (about 20 minutes).', 'Task 2: write at least 250 words (about 40 minutes). Task 2 contributes twice as much as Task 1.', 'Your writing is saved automatically.']}
        onStart={async () => {
          if (!ex.preview) goFullscreen();
          await ex.start(code);
        }}
      />
    );

  const task = tasks[tab] || {};
  const n = tab + 1;
  const text = ex.answers[n] || '';
  const words = wordCount(text);
  const min = task.minWords || (tab === 0 ? 150 : 250);
  const selected = () => text.slice(area.current.selectionStart, area.current.selectionEnd);
  const onPaste = (e) => {
    e.preventDefault();
    const el = area.current;
    const s = el.selectionStart;
    ex.setAnswer(n, text.slice(0, s) + clip.current + text.slice(el.selectionEnd));
    caret.current = s + clip.current.length;
  };

  return (
    <Shell
      ex={ex}
      title="Writing"
      candidate={candidate}
      footer={
        <footer className="exam-nav">
          {tasks.map((t, i) => (
            <div key={i} className={'nav-part' + (i === tab ? ' on' : '')}>
              <button className="nav-label" onClick={() => setTab(i)}>
                Part {i + 1} <small>{wordCount(ex.answers[i + 1])} words</small>
              </button>
            </div>
          ))}
        </footer>
      }
    >
      <div className="split">
        <div className="pane passage" style={{ width: '50%' }} key={tab}>
          <h3>{task.title || `Writing Task ${n}`}</h3>
          <Rich text={task.prompt} />
          {task.image && <img className="q-image" src={media(task.image)} alt="" draggable={false} />}
        </div>
        <div className="divider" />
        <div className="pane questions write">
          <textarea
            ref={area}
            key={tab}
            data-allow-clip
            value={text}
            onChange={(e) => ex.setAnswer(n, e.target.value)}
            onCopy={() => (clip.current = selected())}
            onCut={() => (clip.current = selected())}
            onPaste={onPaste}
            onDrop={(e) => e.preventDefault()}
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            placeholder="Type your answer here…"
          />
          <div className={'wordcount' + (words >= min ? ' ok' : '')}>Word count: <b>{words}</b> <span className="muted">(minimum {min})</span></div>
        </div>
      </div>
    </Shell>
  );
}
