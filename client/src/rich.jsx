import React, { useMemo } from 'react';

// Kontent matni: oddiy matn (bo'sh qator = yangi paragraf, "# " = sarlavha, **qalin**) yoki cheklangan HTML.
const ALLOWED = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'SPAN', 'DIV', 'SUB', 'SUP', 'HR', 'BLOCKQUOTE']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'SVG', 'MATH', 'FORM']);
const VOID = new Set(['br', 'hr']);
const BLOCK = /^\s*<(table|h\d|ul|ol|div|p|hr|blockquote)\b/i;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function toHtml(text) {
  if (!text) return '';
  text = String(text).replace(/\r/g, '');
  const html = /<\/?(p|br|table|tr|td|th|h\d|ul|ol|li|div|b|i|u|strong|em|span|sub|sup)\b[^>]*>/i.test(text);
  const inline = (s) => (html ? s : esc(s)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  return text
    .split(/\n\s*\n/)
    .map((chunk) => {
      if (html && BLOCK.test(chunk)) return inline(chunk);
      const lines = chunk.split('\n');
      if (lines[0].startsWith('# ')) {
        const rest = lines.slice(1).join('\n');
        return `<h3>${inline(lines[0].slice(2))}</h3>` + (rest.trim() ? `<p>${inline(rest).replace(/\n/g, '<br>')}</p>` : '');
      }
      if (lines.every((l) => /^\s*[-•]\s+/.test(l))) return '<ul>' + lines.map((l) => `<li>${inline(l.replace(/^\s*[-•]\s+/, ''))}</li>`).join('') + '</ul>';
      return `<p>${inline(chunk).replace(/\n/g, '<br>')}</p>`;
    })
    .join('');
}

const parse = (html) => new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body;

export function sanitizeHtml(html) {
  const out = document.createElement('div');
  const copy = (src, dst) => {
    src.childNodes.forEach((n) => {
      if (n.nodeType === 3) dst.appendChild(document.createTextNode(n.nodeValue));
      else if (n.nodeType === 1 && !DROP.has(n.tagName.toUpperCase())) {
        if (ALLOWED.has(n.tagName)) {
          const el = document.createElement(n.tagName);
          for (const a of ['colspan', 'rowspan']) if (n.hasAttribute(a)) el.setAttribute(a, n.getAttribute(a));
          dst.appendChild(el);
          copy(n, el);
        } else copy(n, dst);
      }
    });
  };
  copy(parse(html), out);
  return out.innerHTML;
}
export const safeHtml = (text) => sanitizeHtml(toHtml(text));

// Matnni React elementlariga aylantiradi; [[...]] o'rniga blank(i) chaqiriladi
export function Rich({ text, blank, className = '', as: Tag = 'div' }) {
  const body = useMemo(() => {
    let i = 0;
    return parse(toHtml(String(text || '').replace(/\[\[[^\]]*\]\]/g, () => `${i++}`)));
  }, [text]);
  let key = 0;
  const conv = (node) =>
    [...node.childNodes].map((n) => {
      if (n.nodeType === 3) {
        const parts = n.nodeValue.split(/(\d+)/);
        if (parts.length === 1) return n.nodeValue;
        return parts.map((p, j) => (j % 2 ? <React.Fragment key={'b' + p}>{blank ? blank(+p) : ' ________ '}</React.Fragment> : p));
      }
      if (n.nodeType !== 1 || DROP.has(n.tagName.toUpperCase())) return null;
      const kids = conv(n);
      if (!ALLOWED.has(n.tagName)) return <React.Fragment key={key++}>{kids}</React.Fragment>;
      const tag = n.tagName.toLowerCase();
      const props = { key: key++ };
      if (n.hasAttribute('colspan')) props.colSpan = +n.getAttribute('colspan') || 1;
      if (n.hasAttribute('rowspan')) props.rowSpan = +n.getAttribute('rowspan') || 1;
      return VOID.has(tag) ? React.createElement(tag, props) : React.createElement(tag, props, ...kids);
    });
  return <Tag className={'rich ' + className}>{conv(body)}</Tag>;
}
