// Boshlang'ich ma'lumotlar: xodim hisoblari, namuna guruh, namuna test va ochiq sessiya.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { get, run, pool } from './db.js';
import { saveMedia } from './lib.js';
import { hashPw } from './auth.js';
import { MAP_SVG, CHART_SVG, LISTENING_SCRIPTS, demoSections } from './demo.js';
import { DEFAULT_BANDS } from '../shared/exam.js';

if (await get('SELECT 1 AS x FROM users LIMIT 1')) {
  console.log("Bazada foydalanuvchilar bor — seed o'tkazib yuborildi. ");
  await pool.end();
  process.exit(0);
}

const now = Date.now();
const addUser = async (username, password, full_name, role, group_id = null) =>
  (await run('INSERT INTO users (username, pass, full_name, role, group_id, created_at) VALUES (?, ?, ?, ?, ?, ?)', username, hashPw(password), full_name, role, group_id, now)).lastInsertRowid;

const addMedia = (buf, mime, name) => saveMedia({ buffer: buf, mimetype: mime, originalname: name }, null);

// Namuna Listening audiosi: Windows nutq sintezatori orqali (faqat Windows; bo'lmasa audiosiz)
async function demoAudio() {
  if (process.platform !== 'win32') return [];
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'regmock-tts-'));
    const out = [];
    for (const [i, text] of LISTENING_SCRIPTS.entries()) {
      const txt = path.join(dir, `p${i}.txt`), wav = path.join(dir, `p${i}.wav`);
      fs.writeFileSync(txt, text, 'utf8');
      const ps = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = -1; $f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono); $s.SetOutputToWaveFile('${wav}', $f); $s.Speak([IO.File]::ReadAllText('${txt}')); $s.Dispose()`;
      execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore', timeout: 120000 });
      const buf = fs.readFileSync(wav);
      const duration = Math.round(((buf.length - 44) / buf.readUInt32LE(28)) * 10) / 10;
      out.push({ id: await addMedia(buf, 'audio/wav', `demo-part${i + 1}.wav`), duration });
    }
    fs.rmSync(dir, { recursive: true, force: true });
    return out;
  } catch (e) {
    console.log("Namuna audio yaratilmadi (audiosiz davom etiladi):", e.message.split('\n')[0]);
    return [];
  }
}

await run("INSERT INTO settings (key, value) VALUES ('bands', ?) ON CONFLICT DO NOTHING", JSON.stringify(DEFAULT_BANDS));

const teacher = await addUser('admin', 'admin123', 'Administrator', 'admin');
const gid = (await run('INSERT INTO groups (name, teacher_id) VALUES (?, ?)', 'Namuna guruh', null)).lastInsertRowid;
await addUser('student1', 'student123', 'Aliyev Vali', 'student', gid);
await addUser('student2', 'student123', 'Karimova Nodira', 'student', gid);
await addUser('student3', 'student123', 'Toshmatov Jasur', 'student', gid);

console.log('Namuna audio yaratilmoqda...');
const media = {
  audio: await demoAudio(),
  map: await addMedia(Buffer.from(MAP_SVG), 'image/svg+xml', 'water-cycle.svg'),
  chart: await addMedia(Buffer.from(CHART_SVG), 'image/svg+xml', 'chart.svg'),
};
const tid = (await run('INSERT INTO tests (book, test_no, module, title, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', 0, 1, 'academic', 'Namuna test (demo)', 'published', now, now)).lastInsertRowid;
for (const [skill, content] of Object.entries(demoSections(media))) await run('INSERT INTO sections (test_id, skill, content) VALUES (?, ?, ?)', tid, skill, JSON.stringify(content));

await run(
  'INSERT INTO sessions (title, test_id, group_id, mode, skills, starts_at, ends_at, room, access_code, allow_replay, created_by, created_at, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
  'Namuna mock', tid, gid, 'full', JSON.stringify(['listening', 'reading', 'writing', 'speaking']), now, now + 30 * 86400e3, '1-xona', '', 0, teacher, now
);

console.log(`
Tayyor. Boshlang'ich hisoblar (birinchi kirishdan keyin parollarni almashtiring):
  admin    / admin123     — administrator
  student1 / student123   — o'quvchi (student2, student3 ham bor)
`);
await pool.end();
