import { Router } from 'express';
import { randomInt } from 'node:crypto';
import ExcelJS from 'exceljs';
import { all, get, run, tx } from '../db.js';
import { need, fail, hashPw, STAFF } from '../auth.js';
import { getBands, memUpload } from '../lib.js';

const r = Router();
const ROLES = ['student', 'admin'];

// ---- Guruhlar ----
r.get('/groups', need(...STAFF), async (req, res) => {
  res.json(
    await all(`SELECT g.*, t.full_name AS teacher_name,
         (SELECT COUNT(*) FROM users u WHERE u.group_id = g.id AND u.role = 'student') AS students
         FROM groups g LEFT JOIN users t ON t.id = g.teacher_id ORDER BY g.name`)
  );
});
r.post('/groups', need('admin'), async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) fail(400, 'Guruh nomini kiriting');
  if (await get('SELECT 1 x FROM groups WHERE name = ?', name)) fail(400, 'Bunday guruh mavjud');
  const x = await run('INSERT INTO groups (name, teacher_id) VALUES (?, ?)', name, req.body.teacher_id || null);
  res.json({ id: Number(x.lastInsertRowid) });
});
r.put('/groups/:id', need('admin'), async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) fail(400, 'Guruh nomini kiriting');
  await run('UPDATE groups SET name = ?, teacher_id = ? WHERE id = ?', name, req.body.teacher_id || null, req.params.id);
  res.json({ ok: true });
});
r.delete('/groups/:id', need('admin'), async (req, res) => {
  if (await get('SELECT 1 x FROM users WHERE group_id = ?', req.params.id)) fail(400, "Guruhda o'quvchilar bor. Avval ularni boshqa guruhga o'tkazing");
  await run('DELETE FROM groups WHERE id = ?', req.params.id);
  res.json({ ok: true });
});

// ---- Foydalanuvchilar ----
const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h' };
function slug(name) {
  return String(name)
    .toLowerCase()
    .replace(/[ʻʼ’'`‘]/g, '')
    .split('')
    .map((c) => CYR[c] ?? c)
    .join('')
    .replace(/[^a-z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join('.');
}
async function uniqueUsername(base, taken) {
  base = base || 'user';
  let u = base, i = 1;
  while (taken.has(u) || await get('SELECT 1 x FROM users WHERE username = ?', u)) u = base + ++i;
  taken.add(u);
  return u;
}
function genPw() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 8 }, () => abc[randomInt(abc.length)]).join('');
}

r.get('/users', need(...STAFF), async (req, res) => {
  const { role, group_id } = req.query;
  res.json(
    await all(
      `SELECT u.id, u.username, u.full_name, u.role, u.group_id, u.active, g.name AS group_name
       FROM users u LEFT JOIN groups g ON g.id = u.group_id
       WHERE (?::text IS NULL OR u.role = ?) AND (?::int IS NULL OR u.group_id = ?) ORDER BY u.role, g.name, u.full_name`,
      role || null, role || null, group_id || null, group_id || null
    )
  );
});

r.post('/users', need('admin'), async (req, res) => {
  const b = req.body || {};
  const full_name = String(b.full_name || '').trim();
  if (!full_name) fail(400, 'F.I.Sh. kiriting');
  if (!ROLES.includes(b.role)) fail(400, "Rol noto'g'ri");
  const username = await uniqueUsername(String(b.username || '').trim().toLowerCase() || slug(full_name), new Set());
  const password = String(b.password || '') || genPw();
  const x = await run(
    'INSERT INTO users (username, pass, full_name, role, group_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    username, hashPw(password), full_name, b.role, b.role === 'student' ? b.group_id || null : null, Date.now()
  );
  res.json({ id: Number(x.lastInsertRowid), username, password, full_name });
});

r.put('/users/:id', need('admin'), async (req, res) => {
  const b = req.body || {};
  const u = await get('SELECT * FROM users WHERE id = ?', req.params.id);
  if (!u) fail(404, 'Topilmadi');
  const username = String(b.username ?? u.username).trim().toLowerCase();
  if (username !== u.username && await get('SELECT 1 x FROM users WHERE username = ?', username)) fail(400, 'Bu login band');
  if (u.id === req.user.id && (b.role !== 'admin' || b.active === false)) fail(400, "O'z hisobingizni o'chira yoki rolini o'zgartira olmaysiz");
  await run(
    'UPDATE users SET username = ?, full_name = ?, role = ?, group_id = ?, active = ? WHERE id = ?',
    username, String(b.full_name ?? u.full_name).trim(), ROLES.includes(b.role) ? b.role : u.role,
    b.group_id === undefined ? u.group_id : b.group_id || null, b.active === undefined ? u.active : b.active ? 1 : 0, u.id
  );
  if (b.active === false) await run('DELETE FROM auth WHERE user_id = ?', u.id);
  res.json({ ok: true });
});

r.post('/users/:id/reset', need('admin'), async (req, res) => {
  const u = await get('SELECT id, username, full_name FROM users WHERE id = ?', req.params.id);
  if (!u) fail(404, 'Topilmadi');
  const password = genPw();
  await run('UPDATE users SET pass = ? WHERE id = ?', hashPw(password), u.id);
  await run('DELETE FROM auth WHERE user_id = ?', u.id);
  res.json({ ...u, password });
});

r.delete('/users/:id', need('admin'), async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) fail(400, "O'z hisobingizni o'chira olmaysiz");
  if (await get('SELECT 1 x FROM attempts WHERE user_id = ?', id)) {
    await run('UPDATE users SET active = 0 WHERE id = ?', id); // natijalari bor — faqat bloklanadi
    await run('DELETE FROM auth WHERE user_id = ?', id);
    return res.json({ ok: true, deactivated: true });
  }
  await run('DELETE FROM users WHERE id = ?', id);
  res.json({ ok: true });
});

// ---- Excel / CSV dan ommaviy yaratish ----
function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const d = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === d) (row.push(cur), (cur = ''));
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else cur += c;
  }
  if (cur || row.length) (row.push(cur), rows.push(row));
  return rows;
}
async function parseSheet(file) {
  if (/\.(csv|txt)$/i.test(file.originalname)) return parseCsv(file.buffer.toString('utf8'));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(file.buffer);
  const rows = [];
  wb.worksheets[0]?.eachRow((row) => {
    const a = [];
    row.eachCell({ includeEmpty: true }, (cell, col) => (a[col - 1] = String(cell.text ?? '').trim()));
    rows.push(a.map((x) => x ?? ''));
  });
  return rows;
}

r.post('/users/import', need('admin'), memUpload.single('file'), async (req, res) => {
  if (!req.file) fail(400, 'Fayl tanlanmagan');
  const role = ROLES.includes(req.body.role) ? req.body.role : 'student';
  let rows;
  try {
    rows = (await parseSheet(req.file)).map((x) => x.map((c) => String(c || '').trim())).filter((x) => x.some(Boolean));
  } catch {
    fail(400, "Faylni o'qib bo'lmadi. .xlsx yoki .csv fayl yuklang");
  }
  if (!rows.length) fail(400, "Fayl bo'sh");
  // Sarlavha qatorini aniqlash
  const find = (re) => rows[0].findIndex((c) => re.test(c.toLowerCase()));
  let col = { name: find(/f\.?i\.?(sh|o)|ism|name|o['ʻ’]?quvchi|фио|имя/), group: find(/guruh|group|sinf|класс|групп/), login: find(/login|логин/), pass: find(/parol|password|пароль/) };
  if (col.name >= 0) rows.shift();
  else col = { name: 0, group: rows[0].length > 1 ? 1 : -1, login: -1, pass: -1 };

  const defGroup = req.body.group_id ? Number(req.body.group_id) : null;
  const created = [];
  const taken = new Set();
  await tx(async () => {
    for (const row of rows) {
      const full_name = row[col.name];
      if (!full_name) continue;
      let group_id = null, group_name = '';
      if (role === 'student') {
        group_name = (col.group >= 0 && row[col.group]) || '';
        if (group_name) {
          group_id = (await get('SELECT id FROM groups WHERE name = ?', group_name))?.id;
          if (!group_id) group_id = Number((await run('INSERT INTO groups (name) VALUES (?)', group_name)).lastInsertRowid);
        } else if (defGroup) {
          group_id = defGroup;
          group_name = (await get('SELECT name FROM groups WHERE id = ?', defGroup))?.name || '';
        }
      }
      const username = await uniqueUsername((col.login >= 0 && row[col.login].toLowerCase()) || slug(full_name), taken);
      const password = (col.pass >= 0 && row[col.pass]) || genPw();
      await run('INSERT INTO users (username, pass, full_name, role, group_id, created_at) VALUES (?, ?, ?, ?, ?, ?)', username, hashPw(password), full_name, role, group_id, Date.now());
      created.push({ full_name, group_name, username, password });
    }
  });
  res.json({ created });
});

// ---- Band jadvali ----
r.get('/settings/bands', need(...STAFF), async (req, res) => res.json(await getBands()));
r.put('/settings/bands', need('admin'), async (req, res) => {
  const b = req.body || {};
  const clean = (t) =>
    (Array.isArray(t) ? t : [])
      .map(([m, v]) => [Number(m), Number(v)])
      .filter(([m, v]) => Number.isFinite(m) && Number.isFinite(v) && m >= 0 && m <= 40 && v >= 0 && v <= 9)
      .sort((a, c) => c[0] - a[0]);
  const value = { listening: clean(b.listening), reading: clean(b.reading) };
  if (!value.listening.length || !value.reading.length) fail(400, "Jadval bo'sh bo'lishi mumkin emas");
  await run("INSERT INTO settings (key, value) VALUES ('bands', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", JSON.stringify(value));
  res.json(value);
});

export default r;
