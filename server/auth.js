import { Router } from 'express';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { get, run } from './db.js';

export function hashPw(pw) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(String(pw), salt, 32).toString('hex');
}
export function checkPw(pw, stored) {
  const [salt, h] = String(stored).split(':');
  if (!salt || !h) return false;
  return timingSafeEqual(scryptSync(String(pw), salt, 32), Buffer.from(h, 'hex'));
}
export function fail(status, msg) {
  const e = new Error(msg);
  e.status = status;
  throw e;
}

const cookieOf = (req) =>
  (req.headers.cookie || '')
    .split(';')
    .map((s) => s.trim().split('='))
    .find(([k]) => k === 'sid')?.[1];

export async function authMw(req, res, next) {
  const tok = cookieOf(req);
  if (tok) {
    const u = await get(
      `SELECT u.id, u.username, u.full_name, u.role, u.group_id, g.name AS group_name
       FROM auth a JOIN users u ON u.id = a.user_id LEFT JOIN groups g ON g.id = u.group_id
       WHERE a.token = ? AND a.expires > ? AND u.active = 1`,
      tok,
      Date.now()
    );
    if (u) {
      req.user = { ...u };
      req.token = tok;
    }
  }
  next();
}

export const need = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Tizimga kirish talab qilinadi' });
  if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: "Bu amalga ruxsat yo'q" });
  next();
};
// Faqat ikki rol bor: admin (hamma boshqaruv) va student
export const STAFF = ['admin'];
export const CONTENT = ['admin'];

// Parol tanlashga qarshi oddiy cheklov: 5 daqiqada 10 ta xato
const fails = new Map();
function limited(key) {
  const now = Date.now();
  const f = (fails.get(key) || []).filter((t) => now - t < 5 * 60e3);
  fails.set(key, f);
  return f.length >= 10;
}

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const key = username + '|' + req.ip;
  if (limited(key)) fail(429, "Juda ko'p urinish. 5 daqiqadan keyin qayta urinib ko'ring");
  const u = await get('SELECT * FROM users WHERE username = ? AND active = 1', username);
  if (!u || !checkPw(password, u.pass)) {
    fails.get(key).push(Date.now());
    fail(401, "Login yoki parol noto'g'ri");
  }
  const token = randomBytes(32).toString('hex');
  const ttl = 12 * 3600;
  await run('DELETE FROM auth WHERE expires < ?', Date.now());
  await run('INSERT INTO auth (token, user_id, expires) VALUES (?, ?, ?)', token, u.id, Date.now() + ttl * 1000);
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${ttl}${secure}`);
  res.json({ id: u.id, username: u.username, full_name: u.full_name, role: u.role, group_id: u.group_id });
});

authRouter.post('/logout', async (req, res) => {
  if (req.token) await run('DELETE FROM auth WHERE token = ?', req.token);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});

authRouter.get('/me', need(), async (req, res) => res.json(req.user));

authRouter.post('/password', need(), async (req, res) => {
  const { old = '', next = '' } = req.body || {};
  const u = await get('SELECT pass FROM users WHERE id = ?', req.user.id);
  if (!checkPw(old, u.pass)) fail(400, "Joriy parol noto'g'ri");
  if (String(next).length < 6) fail(400, "Yangi parol kamida 6 belgidan iborat bo'lsin");
  await run('UPDATE users SET pass = ? WHERE id = ?', hashPw(next), req.user.id);
  await run('DELETE FROM auth WHERE user_id = ? AND token <> ?', req.user.id, req.token);
  res.json({ ok: true });
});
