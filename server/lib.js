import multer from 'multer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { all, get, run, J } from './db.js';
import { fail } from './auth.js';
import { SKILLS, DEFAULT_BANDS, grade, rawToBand, overallBand, roundOverall } from '../shared/exam.js';

export async function getBands() {
  return J((await get("SELECT value FROM settings WHERE key = 'bands'"))?.value, null) || DEFAULT_BANDS;
}

const emptySection = (skill) => (skill === 'writing' ? { tasks: [] } : { parts: [] });
export async function sectionContent(testId, skill) {
  return J((await get('SELECT content FROM sections WHERE test_id = ? AND skill = ?', testId, skill))?.content, emptySection(skill));
}
export async function allSections(testId) {
  const m = Object.fromEntries(SKILLS.map((s) => [s, emptySection(s)]));
  for (const r of await all('SELECT skill, content FROM sections WHERE test_id = ?', testId)) if (r.skill in m) m[r.skill] = J(r.content, m[r.skill]);
  return m;
}

export const DURATION = { reading: 60 * 60e3, writing: 60 * 60e3, speaking: 30 * 60e3 };
export function skillDuration(skill, content) {
  if (skill !== 'listening') return DURATION[skill];
  const audio = (content.parts || []).reduce((a, p) => a + (Number(p.audioDuration) || 0), 0);
  return (audio > 0 ? Math.ceil(audio) * 1000 : 30 * 60e3) + 120e3; // audio + 2 daqiqa tekshirish
}

// Urinishni yakunlash: Listening/Reading avtomatik baholanadi
export async function finalize(att, when = Date.now()) {
  let raw = null, band = null, detail = null;
  if (att.skill === 'listening' || att.skill === 'reading') {
    const s = await get('SELECT test_id FROM sessions WHERE id = ?', att.session_id);
    const g = grade(await sectionContent(s.test_id, att.skill), J(att.answers, {}));
    raw = g.raw;
    band = rawToBand((await getBands())[att.skill], g.raw, g.total);
    detail = JSON.stringify(g);
  }
  await run(
    "UPDATE attempts SET status = 'submitted', submitted_at = ?, raw = ?, band = ?, detail = ? WHERE id = ? AND status = 'in_progress'",
    Math.round(when), raw, band, detail, att.id
  );
}

// Vaqti o'tgan urinishlarni yopish (to'liq mock rejimida). 5 daqiqa — internet uzilgan o'quvchi qayta ulanishi uchun.
export const GRACE_SUBMIT = 5 * 60e3;
export async function sweep() {
  const rows = await all(
    `SELECT a.* FROM attempts a JOIN sessions s ON s.id = a.session_id
     WHERE a.status = 'in_progress' AND s.mode = 'full' AND a.deadline_at < ?`,
    Date.now() - GRACE_SUBMIT
  );
  for (const a of rows) await finalize(a, a.deadline_at);
}

// Writing/Speaking: barcha baholovchilar o'rtachasi
export async function refreshGradedBand(attemptId) {
  const g = await all('SELECT band FROM gradings WHERE attempt_id = ? AND band IS NOT NULL', attemptId);
  const band = g.length ? roundOverall(g.reduce((a, x) => a + x.band, 0) / g.length) : null;
  await run('UPDATE attempts SET band = ? WHERE id = ?', band, attemptId);
  return band;
}

export function sessionOverall(skills, bySkill) {
  return overallBand(skills.map((s) => (bySkill[s]?.status === 'submitted' ? bySkill[s].band : null)));
}

export const sessionSkills = (s) => J(s.skills, ['listening', 'reading', 'writing', 'speaking']);

// ---- Fayllar: bazada (media.data) saqlanadi, server diskida vaqtinchalik kesh ----
const OK_MIME = /^(audio\/|image\/(png|jpeg|gif|webp|svg\+xml)|video\/(webm|mp4))/;
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 60 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, OK_MIME.test(file.mimetype)),
});
export const memUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const CACHE_DIR = path.join(os.tmpdir(), 'regmock-media');
fs.mkdirSync(CACHE_DIR, { recursive: true });
function cachePut(id, buf) {
  const file = path.join(CACHE_DIR, id);
  const tmp = file + '.' + randomBytes(4).toString('hex');
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, file);
  return file;
}

export async function saveMedia(file, userId, id = randomBytes(12).toString('hex')) {
  if (!file) fail(400, "Fayl turi qo'llab-quvvatlanmaydi (audio yoki rasm yuklang)");
  await run(
    'INSERT INTO media (id, mime, size, orig_name, created_by, created_at, data) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, file.mimetype, file.buffer.length, file.originalname, userId, Date.now(), file.buffer
  );
  cachePut(id, file.buffer);
  return id;
}

// Faylning diskdagi yo'li; keshda bo'lmasa bazadan bir marta o'qib olinadi
const loading = new Map();
export async function mediaFile(id) {
  if (!/^[a-f0-9]{8,64}$/.test(id)) return null;
  const file = path.join(CACHE_DIR, id);
  if (fs.existsSync(file)) return file;
  if (!loading.has(id)) {
    loading.set(
      id,
      get('SELECT data FROM media WHERE id = ?', id)
        .then((m) => (m ? cachePut(id, Buffer.from(m.data)) : null))
        .finally(() => loading.delete(id))
    );
  }
  return loading.get(id);
}
