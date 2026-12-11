import { Router } from 'express';
import { all, get, run, tx, J } from '../db.js';
import { need, fail, CONTENT, STAFF } from '../auth.js';
import { upload, saveMedia, mediaFile, sectionContent, allSections, skillDuration } from '../lib.js';
import { SKILLS, totalQuestions, missingAnswers, stripContent } from '../../shared/exam.js';

const r = Router();
const VIEW = ['admin'];

async function issuesOf(testId) {
  const issues = [];
  for (const skill of ['listening', 'reading']) {
    const c = await sectionContent(testId, skill);
    const n = totalQuestions(c);
    if (n !== 40) issues.push({ level: 'warn', text: `${skill}: ${n} ta savol (40 ta bo'lishi kerak)` });
    const miss = missingAnswers(c);
    if (miss.length) issues.push({ level: 'error', text: `${skill}: javob kaliti yo'q savollar — ${miss.join(', ')}` });
    if (skill === 'listening' && (c.parts || []).some((p) => !p.audio)) issues.push({ level: 'warn', text: 'listening: ba\'zi partlarda audio yuklanmagan' });
  }
  const w = await sectionContent(testId, 'writing');
  if ((w.tasks || []).filter((t) => (t.prompt || '').trim()).length < 2) issues.push({ level: 'warn', text: 'writing: Task 1 va Task 2 matni kiritilmagan' });
  const s = await sectionContent(testId, 'speaking');
  if (!(s.parts || []).length) issues.push({ level: 'warn', text: 'speaking: savollar kiritilmagan' });
  return issues;
}

r.get('/tests', need(...VIEW), async (req, res) => {
  const tests = await all('SELECT * FROM tests ORDER BY book DESC NULLS LAST, test_no');
  const counts = {};
  for (const s of await all('SELECT test_id, skill, content FROM sections')) {
    const c = J(s.content, {});
    // L/R: savollar soni; Writing: matni bor tasklar; Speaking: savoli bor qismlar
    const n = s.skill === 'writing' ? (c.tasks || []).filter((x) => (x.prompt || '').trim()).length : s.skill === 'speaking' ? (c.parts || []).length : totalQuestions({ parts: c.parts || [] });
    (counts[s.test_id] ||= {})[s.skill] = n;
  }
  res.json(tests.map((t) => ({ ...t, counts: Object.fromEntries(SKILLS.map((k) => [k, counts[t.id]?.[k] || 0])) })));
});

r.post('/tests', need(...CONTENT), async (req, res) => {
  const b = req.body || {};
  const now = Date.now();
  const x = await run(
    'INSERT INTO tests (book, test_no, module, title, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    Number(b.book) || null, Number(b.test_no) || null, b.module === 'general' ? 'general' : 'academic',
    String(b.title || '').trim() || `Cambridge IELTS ${b.book || ''} — Test ${b.test_no || ''}`, 'draft', now, now
  );
  res.json({ id: Number(x.lastInsertRowid) });
});

r.get('/tests/:id', need(...VIEW), async (req, res) => {
  const t = await get('SELECT * FROM tests WHERE id = ?', req.params.id);
  if (!t) fail(404, 'Test topilmadi');
  res.json({ ...t, sections: await allSections(t.id), issues: await issuesOf(t.id) });
});

r.put('/tests/:id', need(...CONTENT), async (req, res) => {
  const t = await get('SELECT * FROM tests WHERE id = ?', req.params.id);
  if (!t) fail(404, 'Test topilmadi');
  const b = req.body || {};
  const status = ['draft', 'reviewed', 'published'].includes(b.status) ? b.status : t.status;
  if (status !== 'draft' && status !== t.status) {
    const err = (await issuesOf(t.id)).filter((i) => i.level === 'error');
    if (err.length) fail(400, 'Holatni o\'zgartirib bo\'lmaydi: ' + err.map((e) => e.text).join('; '));
  }
  await run(
    'UPDATE tests SET book = ?, test_no = ?, module = ?, title = ?, status = ?, updated_at = ? WHERE id = ?',
    b.book === undefined ? t.book : Number(b.book) || null, b.test_no === undefined ? t.test_no : Number(b.test_no) || null,
    b.module === undefined ? t.module : b.module === 'general' ? 'general' : 'academic',
    b.title === undefined ? t.title : String(b.title).trim(), status, Date.now(), t.id
  );
  res.json({ ok: true });
});

r.put('/tests/:id/sections/:skill', need(...CONTENT), async (req, res) => {
  if (!SKILLS.includes(req.params.skill)) fail(400, "Ko'nikma noto'g'ri");
  if (!await get('SELECT 1 x FROM tests WHERE id = ?', req.params.id)) fail(404, 'Test topilmadi');
  await run(
    'INSERT INTO sections (test_id, skill, content) VALUES (?, ?, ?) ON CONFLICT(test_id, skill) DO UPDATE SET content = excluded.content',
    req.params.id, req.params.skill, JSON.stringify(req.body || {})
  );
  await run('UPDATE tests SET updated_at = ? WHERE id = ?', Date.now(), req.params.id);
  res.json({ ok: true, issues: await issuesOf(req.params.id) });
});

r.delete('/tests/:id', need(...CONTENT), async (req, res) => {
  if (await get('SELECT 1 x FROM sessions WHERE test_id = ?', req.params.id)) fail(400, "Bu test sessiyalarda ishlatilgan, o'chirib bo'lmaydi");
  await tx(async () => {
    await run('DELETE FROM sections WHERE test_id = ?', req.params.id);
    await run('DELETE FROM tests WHERE id = ?', req.params.id);
  });
  res.json({ ok: true });
});

// JSON eksport / import (testlarni ommaviy kiritish uchun)
r.get('/tests/:id/export', need(...CONTENT), async (req, res) => {
  const t = await get('SELECT book, test_no, module, title FROM tests WHERE id = ?', req.params.id);
  if (!t) fail(404, 'Test topilmadi');
  res.setHeader('Content-Disposition', `attachment; filename="test-${req.params.id}.json"`);
  res.json({ ...t, sections: await allSections(req.params.id) });
});
r.post('/tests/import', need(...CONTENT), async (req, res) => {
  const b = req.body || {};
  if (!b.sections || typeof b.sections !== 'object') fail(400, "JSON formati noto'g'ri (sections yo'q)");
  const now = Date.now();
  const id = await tx(async () => {
    const x = await run(
      'INSERT INTO tests (book, test_no, module, title, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      Number(b.book) || null, Number(b.test_no) || null, b.module === 'general' ? 'general' : 'academic', String(b.title || 'Import qilingan test'), 'draft', now, now
    );
    const tid = Number(x.lastInsertRowid);
    for (const s of SKILLS) if (b.sections[s]) await run('INSERT INTO sections (test_id, skill, content) VALUES (?, ?, ?)', tid, s, JSON.stringify(b.sections[s]));
    return tid;
  });
  res.json({ id });
});

// Oldindan ko'rish: o'quvchi ko'radigan ko'rinish (kalitsiz)
r.get('/tests/:id/preview/:skill', need(...VIEW), async (req, res) => {
  const t = await get('SELECT * FROM tests WHERE id = ?', req.params.id);
  if (!t || !SKILLS.includes(req.params.skill)) fail(404, 'Topilmadi');
  const content = await sectionContent(t.id, req.params.skill);
  res.json({
    preview: true,
    session: { id: 0, title: "Oldindan ko'rish", mode: 'practice', allow_replay: 1 },
    test: { id: t.id, title: t.title },
    skill: req.params.skill,
    content: stripContent(req.params.skill, content),
    attempt: null,
    now: Date.now(),
    durationMs: skillDuration(req.params.skill, content),
  });
});

// ---- Media ----
r.post('/media', need(...CONTENT), upload.single('file'), async (req, res) => {
  res.json({ id: await saveMedia(req.file, req.user.id), name: req.file.originalname });
});

r.get('/media/:id', need(), async (req, res) => {
  const m = await get('SELECT id, mime FROM media WHERE id = ?', req.params.id);
  if (!m) fail(404, 'Topilmadi');
  // O'quvchi yozuvlari faqat egasi va xodimlarga
  if (req.user.role === 'student') {
    const rec = await get('SELECT a.user_id FROM recordings r JOIN attempts a ON a.id = r.attempt_id WHERE r.media_id = ?', m.id);
    if (rec && rec.user_id !== req.user.id) fail(403, "Ruxsat yo'q");
  }
  const file = await mediaFile(m.id);
  if (!file) fail(404, 'Topilmadi');
  res.setHeader('Content-Type', m.mime || 'application/octet-stream');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'");
  res.sendFile(file, { headers: { 'Content-Disposition': 'inline' } });
});

export default r;
