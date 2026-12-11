import { Router } from 'express';
import { all, get, run, J } from '../db.js';
import { need, fail } from '../auth.js';
import { finalize, sectionContent, skillDuration, sessionSkills, sessionOverall, upload, saveMedia, GRACE_SUBMIT } from '../lib.js';
import { stripContent, typeStats, SKILLS } from '../../shared/exam.js';

const r = Router();
const student = need('student');
const ORDER = ['listening', 'reading', 'writing'];

async function mySession(req, sid) {
  const s = await get(
    `SELECT s.*, t.title AS test_title, t.book, t.test_no FROM sessions s JOIN tests t ON t.id = s.test_id WHERE s.id = ?`,
    sid
  );
  if (!s || s.group_id !== req.user.group_id) fail(404, 'Sessiya topilmadi');
  return s;
}
async function myAttempt(req, id) {
  const a = await get('SELECT * FROM attempts WHERE id = ?', id);
  if (!a || a.user_id !== req.user.id) fail(404, 'Urinish topilmadi');
  return a;
}
// Vaqti tugagan bo'lsa yopib, yangilangan holatni qaytaradi
async function fresh(a, s) {
  if (a && a.status === 'in_progress' && s.mode === 'full' && Date.now() > a.deadline_at + GRACE_SUBMIT) {
    await finalize(a, a.deadline_at);
    return await get('SELECT * FROM attempts WHERE id = ?', a.id);
  }
  return a;
}
const windowState = (s, now = Date.now()) => (s.starts_at && now < s.starts_at ? 'early' : s.ends_at && now > s.ends_at ? 'closed' : 'open');

async function attemptsBySkill(s, userId) {
  const m = {};
  for (const a of await all('SELECT * FROM attempts WHERE session_id = ? AND user_id = ?', s.id, userId)) m[a.skill] = await fresh(a, s);
  return m;
}
// O'quvchiga ko'rsatiladigan band: L/R darhol, W/S faqat e'lon qilingandan keyin
const visibleBand = (a, s) => (a?.status !== 'submitted' ? null : a.skill === 'listening' || a.skill === 'reading' || s.published ? a.band : null);

async function summary(s, userId) {
  const by = await attemptsBySkill(s, userId);
  const skills = sessionSkills(s);
  return {
    id: s.id, title: s.title, test_title: s.test_title, mode: s.mode, room: s.room, starts_at: s.starts_at, ends_at: s.ends_at,
    published: !!s.published, window: windowState(s), needCode: !!s.access_code, skills,
    attempts: Object.fromEntries(
      skills.map((k) => [k, by[k] ? { id: by[k].id, status: by[k].status, raw: by[k].raw, band: visibleBand(by[k], s), submitted_at: by[k].submitted_at, graded: by[k].band != null } : null])
    ),
    overall: s.published ? sessionOverall(skills, by) : null,
  };
}

r.get('/my/sessions', student, async (req, res) => {
  if (!req.user.group_id) return res.json([]);
  const rows = await all(
    `SELECT s.*, t.title AS test_title FROM sessions s JOIN tests t ON t.id = s.test_id WHERE s.group_id = ? ORDER BY COALESCE(s.starts_at, s.created_at) DESC`,
    req.user.group_id
  );
  const out = [];
  for (const s of rows) out.push(await summary(s, req.user.id));
  res.json(out);
});

// Imtihon sahifasi uchun ma'lumot (kontent kalitsiz)
r.get('/my/exam/:sid/:skill', student, async (req, res) => {
  const s = await mySession(req, req.params.sid);
  const skill = req.params.skill;
  const skills = sessionSkills(s);
  if (!skills.includes(skill)) fail(404, "Bu ko'nikma sessiyada yo'q");
  let a = await fresh(await get('SELECT * FROM attempts WHERE session_id = ? AND user_id = ? AND skill = ?', s.id, req.user.id, skill), s);
  if (!a) {
    const w = windowState(s);
    if (w === 'early') fail(403, 'Sessiya hali boshlanmagan');
    if (w === 'closed') fail(403, 'Sessiya vaqti tugagan');
    if (s.access_code && String(req.query.code || '').trim() !== s.access_code) return res.status(403).json({ error: 'Kirish kodi kerak', needCode: true });
    if (s.mode === 'full' && ORDER.includes(skill)) {
      // To'liq mock: Listening -> Reading -> Writing ketma-ket
      for (const prev of ORDER.slice(0, ORDER.indexOf(skill)).filter((k) => skills.includes(k))) {
        const p = await get('SELECT status FROM attempts WHERE session_id = ? AND user_id = ? AND skill = ?', s.id, req.user.id, prev);
        if (p?.status !== 'submitted') fail(409, `Avval ${prev} qismini topshiring`);
      }
    }
  }
  const content = await sectionContent(s.test_id, skill);
  const next = s.mode === 'full' && ORDER.includes(skill) ? ORDER.slice(ORDER.indexOf(skill) + 1).find((k) => skills.includes(k)) || null : null;
  res.json({
    session: { id: s.id, title: s.title, mode: s.mode, allow_replay: s.allow_replay },
    test: { id: s.test_id, title: s.test_title },
    skill,
    content: a?.status === 'submitted' ? null : stripContent(skill, content),
    attempt: a && {
      id: a.id, status: a.status, started_at: a.started_at, deadline_at: a.deadline_at,
      answers: J(a.answers, {}), extra: J(a.extra, {}), client_ts: a.client_ts,
      recorded: skill === 'speaking' ? (await all('SELECT idx FROM recordings WHERE attempt_id = ?', a.id)).map((x) => x.idx) : undefined,
    },
    next,
    now: Date.now(),
    durationMs: skillDuration(skill, content),
  });
});

r.post('/my/exam/:sid/:skill/start', student, async (req, res) => {
  const s = await mySession(req, req.params.sid);
  const skill = req.params.skill;
  if (!sessionSkills(s).includes(skill)) fail(404, "Bu ko'nikma sessiyada yo'q");
  let a = await get('SELECT * FROM attempts WHERE session_id = ? AND user_id = ? AND skill = ?', s.id, req.user.id, skill);
  if (!a) {
    if (windowState(s) !== 'open') fail(403, 'Sessiya hozir ochiq emas');
    if (s.access_code && String(req.body?.code || '').trim() !== s.access_code) fail(403, "Kirish kodi noto'g'ri");
    const now = Date.now();
    await run(
      'INSERT INTO attempts (session_id, user_id, skill, status, started_at, deadline_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
      s.id, req.user.id, skill, 'in_progress', now, now + skillDuration(skill, await sectionContent(s.test_id, skill))
    );
    a = await get('SELECT * FROM attempts WHERE session_id = ? AND user_id = ? AND skill = ?', s.id, req.user.id, skill);
  }
  res.json({ id: a.id, status: a.status, started_at: a.started_at, deadline_at: a.deadline_at, answers: J(a.answers, {}), extra: J(a.extra, {}), client_ts: a.client_ts, recorded: [], now: Date.now() });
});

async function canWrite(a, grace) {
  const s = await get('SELECT mode FROM sessions WHERE id = ?', a.session_id);
  return s.mode !== 'full' || Date.now() <= a.deadline_at + grace;
}
async function storeAnswers(a, b) {
  if (!b || typeof b.answers !== 'object') return a;
  const ts = Math.round(Number(b.client_ts)) || Date.now();
  if (ts < a.client_ts) return a; // eskirgan so'rov
  await run('UPDATE attempts SET answers = ?, extra = ?, client_ts = ? WHERE id = ? AND status = ?', JSON.stringify(b.answers), JSON.stringify(b.extra || {}), ts, a.id, 'in_progress');
  return { ...a, answers: JSON.stringify(b.answers) };
}

r.put('/my/attempts/:id', student, async (req, res) => {
  const a = await myAttempt(req, req.params.id);
  if (a.status !== 'in_progress') return res.status(409).json({ error: 'Topshirilgan', submitted: true });
  if (!await canWrite(a, 30e3)) return res.status(409).json({ error: 'Vaqt tugagan', expired: true });
  await storeAnswers(a, req.body);
  res.json({ ok: true, now: Date.now() });
});

r.post('/my/attempts/:id/submit', student, async (req, res) => {
  let a = await myAttempt(req, req.params.id);
  if (a.status === 'in_progress') {
    if (await canWrite(a, GRACE_SUBMIT)) a = await storeAnswers(a, req.body);
    await finalize(a, Math.min(Date.now(), Math.max(a.deadline_at, a.started_at)) || Date.now());
  }
  res.json({ ok: true });
});

r.post('/my/attempts/:id/event', student, async (req, res) => {
  const a = await myAttempt(req, req.params.id);
  await run('INSERT INTO events (attempt_id, type, at, info) VALUES (?, ?, ?, ?)', a.id, String(req.body?.type || '').slice(0, 30), Date.now(), String(req.body?.info || '').slice(0, 200));
  res.json({ ok: true });
});

r.post('/my/attempts/:id/recording', student, upload.single('file'), async (req, res) => {
  const a = await myAttempt(req, req.params.id);
  if (a.skill !== 'speaking' || a.status !== 'in_progress') fail(409, 'Yozuv qabul qilinmaydi');
  const media = await saveMedia(req.file, req.user.id);
  await run(
    `INSERT INTO recordings (attempt_id, part, idx, media_id, duration, label) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(attempt_id, idx) DO UPDATE SET media_id = excluded.media_id, duration = excluded.duration, label = excluded.label, part = excluded.part`,
    a.id, Number(req.body.part) || 1, Number(req.body.idx) || 0, media, Number(req.body.duration) || 0, String(req.body.label || '').slice(0, 500)
  );
  res.json({ ok: true });
});

// ---- Natijalar ----
r.get('/my/results/:sid', student, async (req, res) => {
  const s = await mySession(req, req.params.sid);
  const by = await attemptsBySkill(s, req.user.id);
  const skills = sessionSkills(s);
  const out = { session: await summary(s, req.user.id), skills: {} };
  for (const k of skills) {
    const a = by[k];
    if (!a || a.status !== 'submitted') continue;
    const o = (out.skills[k] = { raw: a.raw, band: visibleBand(a, s), submitted_at: a.submitted_at });
    const detail = J(a.detail, null);
    if (detail) {
      o.total = detail.total;
      o.typeStats = typeStats(detail.items);
      // To'g'ri javoblar faqat natija e'lon qilingandan keyin
      if (s.published) {
        o.items = detail.items;
        if (k === 'listening') o.transcripts = ((await sectionContent(s.test_id, k)).parts || []).map((p) => p.transcript || '');
      }
    }
    if ((k === 'writing' || k === 'speaking') && s.published) {
      if (k === 'writing') {
        o.answers = J(a.answers, {});
        o.tasks = ((await sectionContent(s.test_id, k)).tasks || []).map((t) => ({ title: t.title, prompt: t.prompt, image: t.image }));
      }
      if (k === 'speaking') o.recordings = await all('SELECT idx, part, media_id, label, duration FROM recordings WHERE attempt_id = ? ORDER BY idx', a.id);
      o.gradings = (await all('SELECT g.scores, g.band, g.comment, g.annotations, u.full_name AS teacher FROM gradings g JOIN users u ON u.id = g.teacher_id WHERE g.attempt_id = ?', a.id)).map((g) => ({
        ...g, scores: J(g.scores, {}), annotations: J(g.annotations, []),
      }));
    }
  }
  res.json(out);
});

// Dinamika grafigi uchun
r.get('/my/history', student, async (req, res) => res.json(await historyOf(req.user.id, true)));

export async function historyOf(userId, studentView = false) {
  const rows = await all(
    `SELECT s.*, t.title AS test_title FROM sessions s JOIN tests t ON t.id = s.test_id
     WHERE EXISTS (SELECT 1 FROM attempts a WHERE a.session_id = s.id AND a.user_id = ?) ORDER BY COALESCE(s.starts_at, s.created_at)`,
    userId
  );
  return Promise.all(rows.map(async (s) => {
    const by = {};
    for (const a of await all("SELECT * FROM attempts WHERE session_id = ? AND user_id = ? AND status = 'submitted'", s.id, userId)) by[a.skill] = a;
    const skills = sessionSkills(s);
    const show = (a) => (studentView ? visibleBand(a, s) : a?.band ?? null);
    return {
      id: s.id, title: s.title, test_title: s.test_title, date: s.starts_at || s.created_at, mode: s.mode,
      bands: Object.fromEntries(SKILLS.map((k) => [k, show(by[k])])),
      overall: !studentView || s.published ? sessionOverall(skills, by) : null,
    };
  }));
}

export default r;
