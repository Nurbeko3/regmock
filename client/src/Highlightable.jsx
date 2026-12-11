import React, { useEffect, useRef, useState } from 'react';

// Matnni belgilash (highlight) va eslatma (note) qo'shish — sichqonchaning o'ng tugmasi orqali.
// marks: [{ id, start, end, note }] — matn boshidan belgi (character) ofsetlari.

function applyMarks(root, marks) {
  for (const m of marks) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const targets = [];
    let pos = 0;
    while (walker.nextNode()) {
      const n = walker.currentNode;
      const len = n.nodeValue.length;
      const s = Math.max(m.start, pos), e = Math.min(m.end, pos + len);
      if (s < e) targets.push([n, s - pos, e - pos]);
      pos += len;
      if (pos >= m.end) break;
    }
    for (const [n, s, e] of targets) {
      const r = document.createRange();
      r.setStart(n, s);
      r.setEnd(n, e);
      const el = document.createElement('mark');
      el.dataset.id = m.id;
      if (m.note) {
        el.className = 'has-note';
        el.title = m.note;
      }
      r.surroundContents(el);
    }
  }
}

function selectionIn(root) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const pre = document.createRange();
  pre.selectNodeContents(root);
  pre.setEnd(range.startContainer, range.startOffset);
  const start = pre.toString().length;
  const len = range.toString().length;
  return len ? { start, end: start + len } : null;
}

const EN = { highlight: 'Highlight', note: 'Notes', clear: 'Clear', edit: 'Edit note', save: 'Save', cancel: 'Cancel', placeholder: 'Type your note…' };

export const NO_MARKS = [];

export default function Highlightable({ html, marks = NO_MARKS, onChange, readOnly, className = '', labels = EN, noteOnly }) {
  const ref = useRef(null);
  const [menu, setMenu] = useState(null); // { x, y, range? , id? }
  const [note, setNote] = useState(null); // { x, y, range?, id?, text }

  useEffect(() => {
    const root = ref.current;
    root.innerHTML = html || '';
    try {
      applyMarks(root, marks);
    } catch {
      /* eskirgan ofsetlar e'tiborga olinmaydi */
    }
  }, [html, marks]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [menu]);

  const onContext = (e) => {
    e.preventDefault();
    if (readOnly) return;
    const mark = e.target.closest('mark');
    const range = selectionIn(ref.current);
    const pos = { x: Math.min(e.clientX, window.innerWidth - 180), y: Math.min(e.clientY, window.innerHeight - 120) };
    if (range) setMenu({ ...pos, range });
    else if (mark) setMenu({ ...pos, id: mark.dataset.id });
  };
  const add = (range, text) => {
    onChange([...marks, { id: Math.random().toString(36).slice(2, 9), ...range, note: text || '' }]);
    window.getSelection()?.removeAllRanges();
  };
  const act = (fn) => (e) => {
    e.stopPropagation();
    fn();
    setMenu(null);
  };
  const saveNote = () => {
    if (note.id) onChange(marks.map((m) => (m.id === note.id ? { ...m, note: note.text } : m)));
    else if (note.text.trim() || !noteOnly) add(note.range, note.text);
    setNote(null);
  };

  return (
    <>
      <div ref={ref} className={'rich hl ' + className} onContextMenu={onContext} />
      {menu && (
        <div className="ctx-menu" style={{ left: menu.x, top: menu.y }} onMouseDown={(e) => e.stopPropagation()}>
          {menu.range && !noteOnly && <button onClick={act(() => add(menu.range))}>{labels.highlight}</button>}
          {menu.range && <button onClick={act(() => setNote({ x: menu.x, y: menu.y, range: menu.range, text: '' }))}>{labels.note}</button>}
          {menu.id && <button onClick={act(() => setNote({ x: menu.x, y: menu.y, id: menu.id, text: marks.find((m) => m.id === menu.id)?.note || '' }))}>{labels.edit}</button>}
          {menu.id && <button onClick={act(() => onChange(marks.filter((m) => m.id !== menu.id)))}>{labels.clear}</button>}
        </div>
      )}
      {note && (
        <div className="ctx-menu note-box" style={{ left: Math.min(note.x, window.innerWidth - 280), top: Math.min(note.y, window.innerHeight - 190) }}>
          <textarea autoFocus rows={4} placeholder={labels.placeholder} value={note.text} onChange={(e) => setNote({ ...note, text: e.target.value })} data-allow-clip />
          <div className="row">
            <button className="btn sm primary" onClick={saveNote}>{labels.save}</button>
            <button className="btn sm" onClick={() => setNote(null)}>{labels.cancel}</button>
          </div>
        </div>
      )}
    </>
  );
}
