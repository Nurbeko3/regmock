// Ma'lumotlar bazasi: Postgres (Neon). Ilova so'rovlari pooled ulanish (DATABASE_URL) orqali,
// sxema yaratish esa to'g'ridan-to'g'ri ulanish (DATABASE_URL_UNPOOLED) orqali bajariladi.
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Lokal ishga tushirishda .env.local (neon env pull yozadi) yoki .env o'qiladi.
// DATABASE_URL tashqaridan berilgan bo'lsa fayl o'qilmaydi.
for (const f of ['.env.local', '.env']) {
  const p = path.join(ROOT, f);
  if (!process.env.DATABASE_URL && fs.existsSync(p)) process.loadEnvFile(p);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL topilmadi. Neon ulanish satrini .env.local fayliga yozing (neon env pull) yoki muhit o'zgaruvchisi sifatida bering.");
  process.exit(1);
}

// pg kutubxonasi sslmode=require ma'nosi o'zgarishi haqida ogohlantiradi; sertifikatni to'liq tekshirishni aniq ko'rsatamiz
const dbUrl = (u) => u.replace('sslmode=require', 'sslmode=verify-full');

// BIGINT (vaqt belgilari, COUNT) va NUMERIC qiymatlarni son sifatida qaytarish
pg.types.setTypeParser(20, Number);
pg.types.setTypeParser(1700, Number);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS groups (
  id SERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL, teacher_id INTEGER
);
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, pass TEXT NOT NULL,
  full_name TEXT NOT NULL, role TEXT NOT NULL, group_id INTEGER, active INTEGER DEFAULT 1, created_at BIGINT
);
CREATE TABLE IF NOT EXISTS auth (
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS tests (
  id SERIAL PRIMARY KEY, book INTEGER, test_no INTEGER, module TEXT DEFAULT 'academic',
  title TEXT, status TEXT DEFAULT 'draft', created_at BIGINT, updated_at BIGINT
);
CREATE TABLE IF NOT EXISTS sections (
  test_id INTEGER NOT NULL, skill TEXT NOT NULL, content TEXT NOT NULL, PRIMARY KEY (test_id, skill)
);
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY, mime TEXT, size INTEGER, orig_name TEXT, created_by INTEGER, created_at BIGINT, data BYTEA NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id SERIAL PRIMARY KEY, title TEXT, test_id INTEGER NOT NULL, group_id INTEGER NOT NULL,
  mode TEXT DEFAULT 'full', skills TEXT, starts_at BIGINT, ends_at BIGINT, room TEXT, access_code TEXT,
  allow_replay INTEGER DEFAULT 0, published INTEGER DEFAULT 0, created_by INTEGER, created_at BIGINT
);
CREATE TABLE IF NOT EXISTS attempts (
  id SERIAL PRIMARY KEY, session_id INTEGER NOT NULL, user_id INTEGER NOT NULL, skill TEXT NOT NULL,
  status TEXT DEFAULT 'in_progress', mode TEXT DEFAULT 'recorded',
  started_at BIGINT, deadline_at BIGINT, submitted_at BIGINT,
  answers TEXT DEFAULT '{}', extra TEXT DEFAULT '{}', client_ts BIGINT DEFAULT 0,
  raw INTEGER, band DOUBLE PRECISION, detail TEXT,
  UNIQUE (session_id, user_id, skill)
);
CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY, attempt_id INTEGER NOT NULL, type TEXT, at BIGINT, info TEXT
);
CREATE TABLE IF NOT EXISTS recordings (
  id SERIAL PRIMARY KEY, attempt_id INTEGER NOT NULL, part INTEGER, idx INTEGER, media_id TEXT, duration DOUBLE PRECISION, label TEXT,
  UNIQUE (attempt_id, idx)
);
CREATE TABLE IF NOT EXISTS gradings (
  id SERIAL PRIMARY KEY, attempt_id INTEGER NOT NULL, teacher_id INTEGER NOT NULL,
  scores TEXT, band DOUBLE PRECISION, comment TEXT, annotations TEXT, created_at BIGINT,
  UNIQUE (attempt_id, teacher_id)
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE INDEX IF NOT EXISTS ix_attempts_user ON attempts (user_id);
CREATE INDEX IF NOT EXISTS ix_attempts_session ON attempts (session_id);
CREATE INDEX IF NOT EXISTS ix_events_attempt ON events (attempt_id);
CREATE INDEX IF NOT EXISTS ix_users_group ON users (group_id);
`;

{
  const c = new pg.Client({ connectionString: dbUrl(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL) });
  await c.connect();
  await c.query(SCHEMA);
  await c.end();
}

export const pool = new pg.Pool({ connectionString: dbUrl(process.env.DATABASE_URL), max: 10, idleTimeoutMillis: 30e3 });
// Neon bo'sh turgan ulanishni yopishi mumkin — bu xato jarayonni to'xtatmasin
pool.on('error', (e) => console.error('DB ulanish xatosi:', e.message));

const HAS_ID = /^\s*INSERT INTO (groups|users|tests|sessions|attempts|events|recordings|gradings)\b/i;
const cache = new Map();
// "?" -> "$1, $2…"; id ustunli jadvalga INSERT bo'lsa yangi id qaytariladi
function conv(sql) {
  let s = cache.get(sql);
  if (!s) {
    let i = 0;
    s = sql.replace(/\?/g, () => '$' + ++i);
    if (HAS_ID.test(s) && !/\bRETURNING\b/i.test(s)) s += ' RETURNING id';
    cache.set(sql, s);
  }
  return s;
}
const fix = (p) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? +v : v));
const als = new AsyncLocalStorage(); // tx() ichidagi so'rovlar bitta ulanishdan o'tadi
const q = (sql, p) => (als.getStore() || pool).query(conv(sql), fix(p));

export const all = async (sql, ...p) => (await q(sql, p)).rows;
export const get = async (sql, ...p) => (await q(sql, p)).rows[0];
export const run = async (sql, ...p) => {
  const r = await q(sql, p);
  return { changes: r.rowCount, lastInsertRowid: r.rows[0]?.id };
};
export async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await als.run(c, fn);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
export const J = (s, d) => {
  try {
    return s ? JSON.parse(s) : d;
  } catch {
    return d;
  }
};
