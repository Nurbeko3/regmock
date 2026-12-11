import { Router } from 'express';
import ExcelJS from 'exceljs';
import { all, get, run, tx, J } from '../db.js';
import { need, fail, STAFF } from '../auth.js';
import { sectionContent, sessionSkills, sessionOverall, refreshGradedBand, finalize } from '../lib.js';
import { historyOf } from './student.js';
import { SKILLS, typeStats, writingBand, speakingBand, fmtBand } from '../../shared/exam.js';

const r = Router();
const staff = need(...STAFF);

// ================= Sessiyalar =================
r.get('/sessions', staff, async (req, res) => {
  res.json(
    (await all(
      `SELECT s.*, t.title AS test_title, g.name AS group_name,
        (SELECT COUNT(DISTINCT user_id) FROM attempts a WHERE a.session_id = s.id) AS started
       FROM sessions s JOIN tests t ON t.id = s.test_id JOIN groups g ON g.id = s.group_id
       ORDER BY COALESCE(s.starts_at, s.created_at) DESC`
    )).map((s) => ({ ...s, skills: sessionSkills(s) }))
  );
});

// Guruhda bu testni avval ishlagan o'quvchilar (ogohlantirish uchun)
r.get('/sessions/check', staff, async (req, res) => {
  res.json(
    (await all(
      `SELECT DISTINCT u.full_name FROM attempts a JOIN sessions s ON s.id = a.session_id JOIN users u ON u.id = a.user_id
       WHERE s.test_id = ? AND u.group_id = ? AND (?::int IS NULL OR s.id <> ?) ORDER BY u.full_name`,
      req.query.test_id, req.query.group_id, req.query.except || null, req.query.except || null
    )).map((x) => x.full_name)
  );
});

async function sessionBody(b) {
  const t = await get('SELECT status FROM tests WHERE id = ?', b.test_id);
  if (!t) fail(400, 'Testni tanlang');
  if (t.status === 'draft') fail(400, "Tekshirilmagan (qoralama) testni tayinlab bo'lmaydi");
  if (!await get('SELECT 1 x FROM groups WHERE id = ?', b.group_id)) fail(400, 'Guruhni tanlang');
  const mode = b.mode === 'practice' ? 'practice' : 'full';
  let skills = SKILLS.filter((s) => (b.skills || []).includes(s));
  if (!skills.length) skills = [...SKILLS];
  const starts = Number(b.starts_at) || null, ends = Number(b.ends_at) || null;
  if (starts && ends && ends <= starts) fail(400, "Tugash vaqti boshlanishdan keyin bo'lishi kerak");
  return [String(b.title || '').trim() || 'Mock', b.test_id, b.group_id, mode, JSON.stringify(skills), starts, ends, String(b.room || '').trim(), String(b.access_code || '').trim(), b.allow_replay && mode === 'practice' ? 1 : 0];
}
r.post('/sessions', staff, async (req, res) => {
  const x = await run(
    'INSERT INTO sessions (title, test_id, group_id, mode, skills, starts_at, ends_at, room, access_code, allow_replay, created_by, created_at, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
    ...(await sessionBody(req.body || {})), req.user.id, Date.now()
  );
  res.json({ id: Number(x.lastInsertRowid) });
});
r.put('/sessions/:id', staff, async (req, res) => {
  await run('UPDATE sessions SET title = ?, test_id = ?, group_id = ?, mode = ?, skills = ?, starts_at = ?, ends_at = ?, room = ?, access_code = ?, allow_replay = ? WHERE id = ?', ...(await sessionBody(req.body || {})), req.params.id);
  res.json({ ok: true });
});
r.post('/sessions/:id/publish', staff, async (req, res) => {
  await run('UPDATE sessions SET published = ? WHERE id = ?', req.body?.published ? 1 : 0, req.params.id);
  res.json({ ok: true });
});
r.delete('/sessions/:id', staff, async (req, res) => {
  if (await get('SELECT 1 x FROM attempts WHERE session_id = ?', req.params.id) && !req.query.force) fail(400, 'Sessiyada topshirilgan ishlar bor');
  await tx(async () => {
    for (const a of await all('SELECT id FROM attempts WHERE session_id = ?', req.params.id)) await dropAttempt(a.id);
    await run('DELETE FROM sessions WHERE id = ?', req.params.id);
  });
  res.json({ ok: true });
});
async function dropAttempt(id) {
  await run('DELETE FROM events WHERE attempt_id = ?', id);
  await run('DELETE FROM recordings WHERE attempt_id = ?', id);
  await run('DELETE FROM gradings WHERE attempt_id = ?', id);
  await run('DELETE FROM attempts WHERE id = ?', id);
}

async function roster(s) {
  const skills = sessionSkills(s);
  const students = await all("SELECT id, full_name, username FROM users WHERE group_id = ? AND role = 'student' AND active = 1 ORDER BY full_name", s.group_id);
  const atts = await all(
    `SELECT a.id, a.user_id, a.skill, a.status, a.mode, a.raw, a.band, a.started_at, a.deadline_at, a.submitted_at,
      (SELECT COUNT(*) FROM events e WHERE e.attempt_id = a.id AND e.type IN ('blur', 'fs_exit')) AS switches,
      (SELECT COUNT(*) FROM gradings g WHERE g.attempt_id = a.id) AS gradings
     FROM attempts a WHERE a.session_id = ?`,
    s.id
  );
  return students.map((u) => {
    const by = {};
    for (const a of atts) if (a.user_id === u.id) by[a.skill] = a;
    return { ...u, attempts: by, overall: sessionOverall(skills, by), switches: Object.values(by).reduce((x, a) => x + a.switches, 0) };
  });
}

r.get('/sessions/:id', staff, async (req, res) => {
  const s = await get(
    'SELECT s.*, t.title AS test_title, g.name AS group_name FROM sessions s JOIN tests t ON t.id = s.test_id JOIN groups g ON g.id = s.group_id WHERE s.id = ?',
    req.params.id
  );
  if (!s) fail(404, 'Sessiya topilmadi');
  res.json({ ...s, skills: sessionSkills(s), roster: await roster(s), now: Date.now() });
});

r.get('/attempts/:id/events', staff, async (req, res) => {
  res.json(await all('SELECT type, at, info FROM events WHERE attempt_id = ? ORDER BY at', req.params.id));
});
// Urinishni bekor qilish (masalan texnik nosozlikdan keyin qayta topshirish uchun)
r.delete('/attempts/:id', staff, async (req, res) => {
  await tx(async () => await dropAttempt(req.params.id));
  res.json({ ok: true });
});
// O'qituvchi urinishni majburan yopishi
r.post('/attempts/:id/close', staff, async (req, res) => {
  const a = await get('SELECT * FROM attempts WHERE id = ?', req.params.id);
  if (a?.status === 'in_progress') await finalize(a);
  res.json({ ok: true });
});

// Jonli Speaking: o'qituvchi yuzma-yuz suhbat o'tkazib, formani to'ldiradi
r.post('/sessions/:id/live-speaking', staff, async (req, res) => {
  const s = await get('SELECT * FROM sessions WHERE id = ?', req.params.id);
  if (!s) fail(404, 'Sessiya topilmadi');
  const now = Date.now();
  await run(
    "INSERT INTO attempts (session_id, user_id, skill, status, mode, started_at, deadline_at, submitted_at) VALUES (?, ?, 'speaking', 'submitted', 'live', ?, ?, ?) ON CONFLICT DO NOTHING",
    s.id, req.body?.user_id, now, now, now
  );
  res.json(await get("SELECT id FROM attempts WHERE session_id = ? AND user_id = ? AND skill = 'speaking'", s.id, req.body?.user_id));
});

// ================= Baholash navbati =================
r.get('/grading/queue', staff, async (req, res) => {
  res.json(
    await all(
      `SELECT a.id, a.skill, a.mode, a.submitted_at, a.band, u.full_name, g.name AS group_name, s.title AS session_title, t.title AS test_title,
        (SELECT COUNT(*) FROM gradings x WHERE x.attempt_id = a.id) AS gradings,
        (SELECT COUNT(*) FROM gradings x WHERE x.attempt_id = a.id AND x.teacher_id = ?) AS mine
       FROM attempts a JOIN users u ON u.id = a.user_id JOIN sessions s ON s.id = a.session_id JOIN tests t ON t.id = s.test_id
       LEFT JOIN groups g ON g.id = u.group_id
       WHERE a.skill IN ('writing', 'speaking') AND a.status = 'submitted' ORDER BY a.submitted_at DESC LIMIT 1000`,
      req.user.id
    )
  );
});

r.get('/grading/:id', staff, async (req, res) => {
  const a = await get(
    `SELECT a.*, u.full_name, g.name AS group_name, s.title AS session_title, s.test_id, t.title AS test_title
     FROM attempts a JOIN users u ON u.id = a.user_id JOIN sessions s ON s.id = a.session_id JOIN tests t ON t.id = s.test_id LEFT JOIN groups g ON g.id = u.group_id
     WHERE a.id = ?`,
    req.params.id
  );
  if (!a || !['writing', 'speaking'].includes(a.skill)) fail(404, 'Topilmadi');
  res.json({
    id: a.id, skill: a.skill, mode: a.mode, status: a.status, submitted_at: a.submitted_at, band: a.band,
    student: a.full_name, group_name: a.group_name, session_title: a.session_title, test_title: a.test_title,
    content: await sectionContent(a.test_id, a.skill),
    answers: J(a.answers, {}),
    notes: J(a.extra, {}).notes || '',
    recordings: await all('SELECT idx, part, media_id, label, duration FROM recordings WHERE attempt_id = ? ORDER BY idx', a.id),
    gradings: (await all('SELECT g.*, u.full_name AS teacher FROM gradings g JOIN users u ON u.id = g.teacher_id WHERE g.attempt_id = ?', a.id)).map((g) => ({
      ...g, scores: J(g.scores, {}), annotations: J(g.annotations, []), mine: g.teacher_id === req.user.id,
    })),
  });
});

r.post('/grading/:id', staff, async (req, res) => {
  const a = await get('SELECT id, skill, status FROM attempts WHERE id = ?', req.params.id);
  if (!a || !['writing', 'speaking'].includes(a.skill)) fail(404, 'Topilmadi');
  if (a.status !== 'submitted') fail(409, 'Ish hali topshirilmagan');
  const b = req.body || {};
  const band = a.skill === 'writing' ? writingBand(b.scores) : speakingBand(b.scores);
  await run(
    `INSERT INTO gradings (attempt_id, teacher_id, scores, band, comment, annotations, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(attempt_id, teacher_id) DO UPDATE SET scores = excluded.scores, band = excluded.band, comment = excluded.comment, annotations = excluded.annotations, created_at = excluded.created_at`,
    a.id, req.user.id, JSON.stringify(b.scores || {}), band, String(b.comment || ''), JSON.stringify(b.annotations || []), Date.now()
  );
  const final = await refreshGradedBand(a.id);
  const others = await all('SELECT band FROM gradings WHERE attempt_id = ? AND teacher_id <> ? AND band IS NOT NULL', a.id, req.user.id);
  res.json({ band, final, warn: band != null && others.some((o) => Math.abs(o.band - band) > 1) });
});

// ================= Hisobotlar =================
async function groupReport(groupId) {
  const group = await get('SELECT * FROM groups WHERE id = ?', groupId);
  if (!group) fail(404, 'Guruh topilmadi');
  const students = await all("SELECT id, full_name FROM users WHERE group_id = ? AND role = 'student' ORDER BY full_name", groupId);
  const sums = Object.fromEntries(SKILLS.map((k) => [k, { sum: 0, n: 0 }]));
  const items = [];
  const rows = [];
  for (const u of students) {
    const hist = await historyOf(u.id);
    const mine = Object.fromEntries(SKILLS.map((k) => [k, { sum: 0, n: 0 }]));
    for (const h of hist)
      for (const k of SKILLS)
        if (h.bands[k] != null) {
          mine[k].sum += h.bands[k]; mine[k].n++;
          sums[k].sum += h.bands[k]; sums[k].n++;
        }
    for (const a of await all("SELECT detail FROM attempts WHERE user_id = ? AND detail IS NOT NULL AND status = 'submitted'", u.id)) items.push(...(J(a.detail, {}).items || []));
    const ov = hist.map((h) => h.overall).filter((x) => x != null);
    rows.push({
      id: u.id, full_name: u.full_name, mocks: hist.length,
      avg: Object.fromEntries(SKILLS.map((k) => [k, mine[k].n ? mine[k].sum / mine[k].n : null])),
      last_overall: ov.length ? ov[ov.length - 1] : null,
    });
  }
  return {
    group,
    avg: Object.fromEntries(SKILLS.map((k) => [k, sums[k].n ? sums[k].sum / sums[k].n : null])),
    types: typeStats(items).sort((a, b) => a.ok / a.total - b.ok / b.total),
    students: rows,
  };
}

r.get('/reports/group/:id', staff, async (req, res) => res.json(await groupReport(req.params.id)));
r.get('/reports/student/:id', staff, async (req, res) => {
  const u = await get('SELECT u.id, u.full_name, g.name AS group_name FROM users u LEFT JOIN groups g ON g.id = u.group_id WHERE u.id = ?', req.params.id);
  if (!u) fail(404, 'Topilmadi');
  const items = [];
  for (const a of await all("SELECT detail FROM attempts WHERE user_id = ? AND detail IS NOT NULL AND status = 'submitted'", u.id)) items.push(...(J(a.detail, {}).items || []));
  res.json({ ...u, history: await historyOf(u.id), types: typeStats(items) });
});

async function sendXlsx(res, name, build) {
  const wb = new ExcelJS.Workbook();
  build(wb);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}
const num = (x) => (x == null ? '' : Math.round(x * 100) / 100);
function sheet(wb, name, header, rows) {
  const ws = wb.addWorksheet(name);
  ws.addRow(header).font = { bold: true };
  rows.forEach((x) => ws.addRow(x));
  ws.columns.forEach((c, i) => (c.width = i === 0 ? 32 : 16));
}

r.get('/reports/group/:id/xlsx', staff, async (req, res) => {
  const rep = await groupReport(req.params.id);
  await sendXlsx(res, `guruh-${rep.group.id}-hisobot`, (wb) => {
    sheet(wb, "O'quvchilar", ["O'quvchi", 'Mocklar', 'Listening', 'Reading', 'Writing', 'Speaking', 'Oxirgi umumiy band'],
      [...rep.students.map((s) => [s.full_name, s.mocks, ...SKILLS.map((k) => num(s.avg[k])), num(s.last_overall)]), [], ["Guruh o'rtachasi", '', ...SKILLS.map((k) => num(rep.avg[k]))]]);
    sheet(wb, 'Savol turlari', ['Savol turi', "To'g'ri", 'Jami', '%'], rep.types.map((t) => [t.type, t.ok, t.total, Math.round((t.ok / t.total) * 100)]));
  });
});

r.get('/sessions/:id/xlsx', staff, async (req, res) => {
  const s = await get('SELECT s.*, g.name AS group_name FROM sessions s JOIN groups g ON g.id = s.group_id WHERE s.id = ?', req.params.id);
  if (!s) fail(404, 'Sessiya topilmadi');
  const skills = sessionSkills(s);
  const rows = (await roster(s)).map((u) => [
    u.full_name, u.username,
    ...skills.flatMap((k) => {
      const a = u.attempts[k];
      const done = a?.status === 'submitted';
      return k === 'listening' || k === 'reading' ? [done ? a.raw : '', done ? num(a.band) : ''] : [done ? num(a.band) : ''];
    }),
    num(u.overall), u.switches,
  ]);
  await sendXlsx(res, `sessiya-${s.id}-natijalar`, (wb) =>
    sheet(wb, 'Natijalar', ["O'quvchi", 'Login', ...skills.flatMap((k) => (k === 'listening' || k === 'reading' ? [`${k} (to'g'ri)`, `${k} (band)`] : [`${k} (band)`])), 'Umumiy band', "Tabdan chiqishlar"], rows)
  );
});

export default r;
