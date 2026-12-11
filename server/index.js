import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { ROOT, get } from './db.js';
import { authMw, authRouter } from './auth.js';
import { sweep } from './lib.js';
import admin from './routes/admin.js';
import content from './routes/content.js';
import student from './routes/student.js';
import staff from './routes/staff.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true); // Render va Vercel proksi ortida ishlaydi
app.use(express.json({ limit: '8mb' }));
app.use((req, res, next) => {
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// Render health check (bazaga ham so'rov yuboradi)
app.get('/api/health', async (req, res) => {
  await get('SELECT 1 AS ok');
  res.json({ ok: true });
});

let lastActivity = 0;
app.use('/api', (req, res, next) => {
  lastActivity = Date.now();
  res.setHeader('Cache-Control', 'no-store');
  next();
}, authMw);
app.use('/api', authRouter, admin, content, student, staff);
app.use('/api', (req, res) => res.status(404).json({ error: 'Topilmadi' }));

// Interfeys odatda Vercel'da turadi; dist/ mavjud bo'lsa (lokal ishga tushirish) shu serverning o'zi ham beradi
const dist = path.join(ROOT, 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.use((req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  // Postgres: noto'g'ri formatdagi qiymat / takroriy yozuv — mijoz xatosi
  const pgStatus = { '22P02': 400, '22003': 400, 23505: 400 }[err.code];
  const status = err.status || pgStatus || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  if (status >= 500) console.error(err);
  const msg = status >= 500 ? 'Serverda xatolik yuz berdi' : pgStatus ? (err.code === '23505' ? 'Bunday yozuv allaqachon mavjud' : "So'rov noto'g'ri") : err.code === 'LIMIT_FILE_SIZE' ? 'Fayl juda katta (60 MB gacha)' : err.message;
  if (res.headersSent) return res.end();
  res.status(status).json({ error: msg });
});

// Vaqti o'tgan urinishlarni yopish. Faqat so'nggi 10 daqiqada so'rov bo'lgan bo'lsa ishlaydi —
// aks holda Neon bazasi bo'sh turganda "uxlay" olmaydi va bepul limit tez tugaydi.
setInterval(() => {
  if (Date.now() - lastActivity < 10 * 60e3) sweep().catch((e) => console.error('Sweep xatosi:', e.message));
}, 30e3).unref();

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, async () => {
  console.log(`RegMock ishga tushdi: http://localhost:${PORT}`);
  if (!(await get('SELECT 1 AS x FROM users LIMIT 1'))) console.log("Baza bo'sh. Boshlang'ich ma'lumotlar uchun: npm run seed");
});
