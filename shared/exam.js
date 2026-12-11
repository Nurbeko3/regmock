// Server va klient uchun umumiy mantiq: savollarni raqamlash, javoblarni tekshirish, band hisoblash.

export const SKILLS = ['listening', 'reading', 'writing', 'speaking'];
export const SKILL_LABEL = { listening: 'Listening', reading: 'Reading', writing: 'Writing', speaking: 'Speaking' };

export const GROUP_TYPES = {
  mcq: 'Multiple choice (bitta javob)',
  mcq_multi: 'Multiple choice (bir nechta javob)',
  tfng: 'True / False / Not Given',
  ynng: 'Yes / No / Not Given',
  completion: 'Completion (form / note / table / summary / sentence / short answer)',
  matching: 'Matching (features / information / endings / headings)',
  labelling: 'Map / plan / diagram labelling',
};

export const COMPLETION_SUBTYPES = {
  form: 'Form completion',
  note: 'Note completion',
  table: 'Table completion',
  summary: 'Summary completion',
  flowchart: 'Flow-chart completion',
  sentence: 'Sentence completion',
  short: 'Short answer',
};

export const MATCHING_SUBTYPES = {
  features: 'Matching features',
  information: 'Matching information',
  endings: 'Matching sentence endings',
  headings: 'Matching headings',
};

export const TFNG = ['TRUE', 'FALSE', 'NOT GIVEN'];
export const YNNG = ['YES', 'NO', 'NOT GIVEN'];

export const WRITING_CRITERIA = [
  ['ta', 'Task Achievement / Response'],
  ['cc', 'Coherence and Cohesion'],
  ['lr', 'Lexical Resource'],
  ['gra', 'Grammatical Range and Accuracy'],
];
export const SPEAKING_CRITERIA = [
  ['fc', 'Fluency and Coherence'],
  ['lr', 'Lexical Resource'],
  ['gra', 'Grammatical Range and Accuracy'],
  ['pr', 'Pronunciation'],
];

export const DEFAULT_BANDS = {
  // [eng kam to'g'ri javob, band] — yuqoridan pastga
  listening: [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1], [0, 0]],
  reading: [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1], [0, 0]],
};

const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi'];
export const optKey = (i, roman) => (roman ? ROMAN[i] || String(i + 1) : String.fromCharCode(65 + i));
export const usesRoman = (g) => g.type === 'matching' && g.subtype === 'headings';

const BLANK_RE = /\[\[([^\]]*)\]\]/g;
export const blankAnswers = (body) => [...String(body || '').matchAll(BLANK_RE)].map((m) => m[1]);

export function groupCount(g) {
  switch (g?.type) {
    case 'mcq':
    case 'tfng':
    case 'ynng':
    case 'matching':
      return (g.questions || []).length;
    case 'mcq_multi':
      return g.count ?? (g.answers || []).length;
    case 'completion':
      return blankAnswers(g.body).length;
    case 'labelling':
      return (g.items || []).length;
    default:
      return 0;
  }
}

export function typeLabel(g) {
  if (g.type === 'completion') return COMPLETION_SUBTYPES[g.subtype] || 'Completion';
  if (g.type === 'matching') return MATCHING_SUBTYPES[g.subtype] || 'Matching';
  if (g.type === 'mcq') return 'Multiple choice';
  if (g.type === 'mcq_multi') return 'Multiple choice (multiple answers)';
  if (g.type === 'tfng') return 'True / False / Not Given';
  if (g.type === 'ynng') return 'Yes / No / Not Given';
  if (g.type === 'labelling') return 'Map / plan / diagram labelling';
  return g.type;
}

// Barcha guruhlarni tartib bilan aylanib, savol raqamlarini beradi
export function walk(content) {
  let n = 1;
  const out = [];
  (content?.parts || []).forEach((p, pi) =>
    (p.groups || []).forEach((g, gi) => {
      const count = groupCount(g);
      out.push({ pi, gi, group: g, from: n, to: n + count - 1, count });
      n += count;
    })
  );
  return out;
}
export const totalQuestions = (content) => walk(content).reduce((a, e) => a + e.count, 0);

// Javob kalitini o'quvchiga yuborishdan oldin olib tashlash
export function stripGroup(g) {
  const c = { ...g };
  if (['mcq', 'tfng', 'ynng', 'matching'].includes(g.type)) c.questions = (g.questions || []).map(({ answer, ...q }) => q);
  if (g.type === 'mcq_multi') {
    c.count = (g.answers || []).length;
    delete c.answers;
  }
  if (g.type === 'completion') c.body = String(g.body || '').replace(BLANK_RE, '[[]]');
  if (g.type === 'labelling') c.items = (g.items || []).map(({ answer, ...i }) => i);
  return c;
}
export function stripContent(skill, content) {
  if (skill === 'listening' || skill === 'reading') {
    return {
      ...content,
      parts: (content?.parts || []).map(({ transcript, ...p }) => ({ ...p, groups: (p.groups || []).map(stripGroup) })),
    };
  }
  return content || {};
}

// ---- Javobni tekshirish ----
export function norm(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[‘’ʻʼ`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.,;:!?]+|[.,;:!?]+$/g, '')
    .trim();
}
// "(the) library|bookshop" -> ["the library","library","bookshop"]
export function variants(ans) {
  const out = new Set();
  const expand = (s) => {
    const m = s.match(/\(([^)]*)\)/);
    if (!m) return [s];
    return [...expand(s.replace(m[0], m[1])), ...expand(s.replace(m[0], ''))];
  };
  for (const alt of String(ans ?? '').split('|')) {
    if (!alt.trim()) continue;
    expand(alt).forEach((v) => out.add(norm(v)));
  }
  return [...out];
}
export const wordCount = (s) => (String(s ?? '').trim().match(/\S+/g) || []).length;
export const showAnswer = (ans) => String(ans ?? '').split('|').map((s) => s.trim()).join(' / ');

function textOk(user, answer, maxWords) {
  const u = norm(user);
  if (!u) return false;
  if (maxWords && wordCount(u) > maxWords) return false;
  return variants(answer).includes(u);
}

export function grade(content, answers = {}) {
  const items = [];
  for (const e of walk(content)) {
    const g = e.group;
    const label = typeLabel(g);
    const push = (n, user, correct, ok) => items.push({ n, part: e.pi + 1, type: label, user: user ?? '', correct, ok: !!ok });
    if (['mcq', 'tfng', 'ynng', 'matching'].includes(g.type)) {
      (g.questions || []).forEach((q, i) => {
        const u = answers[e.from + i];
        push(e.from + i, u, q.answer, u && String(u).toUpperCase() === String(q.answer).toUpperCase());
      });
    } else if (g.type === 'mcq_multi') {
      const key = (g.answers || []).map(String);
      const sel = [...new Set(Array.isArray(answers[e.from]) ? answers[e.from] : [])].slice(0, key.length);
      for (let i = 0; i < key.length; i++) push(e.from + i, sel[i], key.join(', '), sel[i] && key.includes(sel[i]));
    } else if (g.type === 'completion') {
      const bank = (g.bank || []).length > 0;
      blankAnswers(g.body).forEach((a, i) => {
        const u = answers[e.from + i];
        push(e.from + i, u, showAnswer(a), bank ? u && variants(a).includes(norm(u)) : textOk(u, a, g.maxWords));
      });
    } else if (g.type === 'labelling') {
      const bank = g.mode === 'bank';
      (g.items || []).forEach((it, i) => {
        const u = answers[e.from + i];
        push(e.from + i, u, showAnswer(it.answer), bank ? u && variants(it.answer).includes(norm(u)) : textOk(u, it.answer, g.maxWords));
      });
    }
  }
  return { raw: items.filter((i) => i.ok).length, total: items.length, items };
}

export function typeStats(items) {
  const m = {};
  for (const it of items || []) {
    const s = (m[it.type] ||= { type: it.type, ok: 0, total: 0 });
    s.total++;
    if (it.ok) s.ok++;
  }
  return Object.values(m);
}

// Kalitda bo'sh javob qolgan savollar (test tekshiruvi uchun)
export function missingAnswers(content) {
  const miss = [];
  for (const e of walk(content)) {
    const g = e.group;
    if (['mcq', 'tfng', 'ynng', 'matching'].includes(g.type)) (g.questions || []).forEach((q, i) => !q.answer && miss.push(e.from + i));
    else if (g.type === 'completion') blankAnswers(g.body).forEach((a, i) => !a.trim() && miss.push(e.from + i));
    else if (g.type === 'labelling') (g.items || []).forEach((it, i) => !String(it.answer || '').trim() && miss.push(e.from + i));
    else if (g.type === 'mcq_multi' && !(g.answers || []).length) miss.push(e.from);
  }
  return miss;
}

// ---- Band ----
export function rawToBand(table, raw, total = 40) {
  if (raw == null) return null;
  const r = total && total !== 40 ? Math.round((raw / total) * 40) : raw;
  for (const [min, band] of [...table].sort((a, b) => b[0] - a[0])) if (r >= min) return band;
  return 0;
}
// IELTS umumiy ball: .25 -> .5, .75 -> keyingi butun
export const roundOverall = (x) => Math.floor(x * 2 + 0.5 + 1e-9) / 2;
// Writing/Speaking mezonlari o'rtachasi pastga qarab 0.5 ga yaxlitlanadi
export const roundDown = (x) => Math.floor(x * 2 + 1e-9) / 2;
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;

export function criteriaBand(scores, criteria) {
  const v = criteria.map(([k]) => scores?.[k]);
  if (v.some((x) => x == null || x === '')) return null;
  return roundDown(avg(v.map(Number)));
}
export function writingBand(scores) {
  const t1 = criteriaBand(scores?.t1, WRITING_CRITERIA);
  const t2 = criteriaBand(scores?.t2, WRITING_CRITERIA);
  if (t1 == null || t2 == null) return null;
  return roundOverall((t1 + 2 * t2) / 3); // Task 2 ikki baravar og'ir
}
export const speakingBand = (scores) => criteriaBand(scores, SPEAKING_CRITERIA);

export function overallBand(bands) {
  const v = bands.filter((b) => b != null);
  if (!v.length || v.length !== bands.length) return null;
  return roundOverall(avg(v));
}

export const fmtBand = (b) => (b == null ? '—' : Number(b).toFixed(1));
