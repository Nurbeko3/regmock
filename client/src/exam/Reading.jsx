import React, { useMemo, useRef, useState } from 'react';
import { Shell, QuestionNav } from './Shell.jsx';
import { GroupView } from './Questions.jsx';
import { Intro } from './Exam.jsx';
import { goFullscreen } from './useExam.js';
import Highlightable, { NO_MARKS } from '../Highlightable.jsx';
import { safeHtml } from '../rich.jsx';
import { walk } from '../shared-link.js';

export default function Reading({ data, ex, code, candidate }) {
  const content = data.content;
  const parts = content.parts || [];
  const [part, setPart] = useState(0);
  const [current, setCurrent] = useState(null);
  const [split, setSplit] = useState(50);
  const wrap = useRef(null);
  const html = useMemo(() => parts.map((p) => safeHtml(p.passage)), [content]); // eslint-disable-line

  if (ex.att?.status !== 'in_progress')
    return (
      <Intro
        title="Reading"
        lines={['There are 3 passages and 40 questions. You have 60 minutes.', 'You can move freely between the passages.', 'Select text and right-click to highlight it or to add a note.', 'When the time is over, your answers are submitted automatically.']}
        onStart={async () => {
          if (!ex.preview) goFullscreen();
          await ex.start(code);
        }}
      />
    );

  // Chegarani sudrab kenglikni o'zgartirish
  const drag = (e) => {
    e.preventDefault();
    const box = wrap.current.getBoundingClientRect();
    const move = (ev) => setSplit(Math.min(75, Math.max(25, ((ev.clientX - box.left) / box.width) * 100)));
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.style.userSelect = '';
    };
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const entries = walk(content).filter((e) => e.pi === part);
  const marks = ex.extra.hl?.[part] || NO_MARKS;
  return (
    <Shell
      ex={ex}
      title="Reading"
      candidate={candidate}
      footer={
        <QuestionNav content={content} answers={ex.answers} flags={ex.extra.flags} part={part} setPart={setPart} current={current} setCurrent={setCurrent}
          onFlag={(n, v) => ex.setExtra('flags', (f) => ({ ...f, [n]: v }))} />
      }
    >
      <div className="split" ref={wrap}>
        <div className="pane passage" style={{ width: split + '%' }} key={'p' + part}>
          <Highlightable html={html[part]} marks={marks} onChange={(m) => ex.setExtra('hl', (h) => ({ ...h, [part]: m }))} />
        </div>
        <div className="divider" onMouseDown={drag} title="Drag to resize"><span>⋮</span></div>
        <div className="pane questions" key={'q' + part}>
          {entries.map((e) => (
            <GroupView key={e.group.id || e.from} entry={e} answers={ex.answers} setAnswer={ex.setAnswer} current={current} onFocusQ={setCurrent} />
          ))}
        </div>
      </div>
    </Shell>
  );
}
