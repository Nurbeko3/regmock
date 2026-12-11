# IELTS Mock — computer-delivered mock platformasi (litsey)

Listening, Reading, Writing va Speaking bo'yicha IELTS on computer ko'rinishidagi mock test platformasi.

- **Backend:** Node.js + Express — Render'da ishlaydi
- **Interfeys:** React (SPA), Vite — Vercel'da turadi, `/api` so'rovlarini Render'ga uzatadi (`vercel.json`)
- **Baza:** Postgres — Neon. Yuklangan fayllar (audio, rasm, o'quvchi yozuvlari) ham bazada saqlanadi

## 1. O'rnatish

Talab: **Node.js 20.12 yoki undan yangi** (22 tavsiya etiladi) va Neon bazasining ulanish satri.

```bash
npm install        # bog'liqliklar
neon env pull      # DATABASE_URL va DATABASE_URL_UNPOOLED ni .env.local ga yozadi (yoki qo'lda yozing)
npm run build      # interfeysni yig'ish (dist/)
npm run seed       # boshlang'ich hisoblar + namuna test (faqat bo'sh bazada ishlaydi)
npm start          # http://localhost:3000
```

Sozlamalar (muhit o'zgaruvchilari): `DATABASE_URL` (Neon pooled satri, majburiy), `DATABASE_URL_UNPOOLED` (to'g'ridan-to'g'ri satr, jadvallarni yaratish uchun), `PORT` (standart 3000). Jadvallar server ishga tushganda o'zi yaratiladi.

Ishlab chiqish rejimi: `npm run dev` (server 3000-portda, interfeys http://localhost:5173 da, o'zgarishlar darhol ko'rinadi).

### Boshlang'ich hisoblar

| Login | Parol | Rol |
|---|---|---|
| `admin` | `admin123` | Administrator |
| `student1`, `student2`, `student3` | `student123` | O'quvchi (Namuna guruh) |

**Birinchi kirishdan keyin parollarni almashtiring** (yuqori o'ng burchakdagi «Parol» tugmasi). Namuna o'quvchilarni haqiqiy ishga tushirishdan oldin o'chirib tashlang.

### Internetga joylash (Render + Vercel + Neon)

1. **Neon:** ulanish satrlari `.env.local` da turadi. Bu fayl git'ga kirmaydi.
2. **Render (backend):** repozitoriyni ulang — `render.yaml` sozlamalarni o'zi beradi (hudud: Ohio, Neon bilan bir joyda). `DATABASE_URL` va `DATABASE_URL_UNPOOLED` qiymatlarini Render panelida kiriting.
3. **Vercel (interfeys):** `vercel.json` dagi `RENDER-XIZMAT-NOMI.onrender.com` o'rniga Render bergan manzilni yozing, keyin loyihani joylang. Brauzer faqat Vercel manzili bilan ishlaydi, shuning uchun cookie va mikrofon (HTTPS) muammosiz ishlaydi.
4. **Joylashdan oldin** `admin` parolini almashtiring va namuna o'quvchilarni (`student1`–`student3`) o'chiring — standart parollar ochiq internetda xavfli.
5. Render'ning bepul tarifi 15 daqiqa so'rov bo'lmasa serverni uxlatadi; keyingi birinchi so'rov taxminan bir daqiqa kutadi. Imtihon kuni uchun pullik tarif yoki imtihondan oldin saytni ochib qo'yish tavsiya etiladi.
6. Zaxira: Neon bazani o'zi saqlaydi (point-in-time restore). Fayllar ham bazada bo'lgani uchun alohida zaxira kerak emas. Neon bepul tarifida hajm 0.5 GB — bitta testning audiosi taxminan 30 MB.

## 2. Rollar

| Rol | Imkoniyatlar |
|---|---|
| O'quvchi | Tayinlangan mockni topshirish, natija va tahlilni ko'rish, dinamika grafigi |
| Administrator | Sessiyalar, jonli kuzatuv, Writing/Speaking baholash, hisobotlar, foydalanuvchilar, guruhlar, band jadvali, testlarni kiritish |

## 3. Admin uchun qisqa qo'llanma

### O'quvchi hisoblarini yaratish
**Foydalanuvchilar → Excel / CSV dan yuklash.** Fayl ustunlari: `F.I.Sh.`, `Guruh` (ixtiyoriy), `Login` (ixtiyoriy), `Parol` (ixtiyoriy). Login va parol berilmasa avtomatik yaratiladi (`familiya.ism`), mavjud bo'lmagan guruh avtomatik ochiladi. Yaratilgandan keyin login/parollar ro'yxati chiqadi — uni **darhol yuklab oling yoki chop eting**, parollar bazada xeshlangan holda saqlanadi va qayta ko'rsatilmaydi. Unutilgan parol uchun «Yangi parol»; butun guruh uchun — guruhni tanlab «Guruh parollarini yangilab, ro'yxat olish».

### Test kiritish (kontent menejeri)
**Testlar → Yangi test.** Tuzilma: Kitob → Test → Ko'nikma → Part/Passage → Savol guruhi → Savol.

- **Listening:** har bir part uchun audio (MP3) yuklang — davomiyligi avtomatik aniqlanadi va imtihon vaqti shundan hisoblanadi (audio + 2 daqiqa).
- **Reading:** matnni joylang; paragraflar orasida bo'sh qator, sarlavha `# Title`, qalin `**A**`.
- **Savol guruhlari:** turini tanlab «Savol guruhi qo'shish». Completion turida bo'sh joy `[[javob]]` ko'rinishida yoziladi; muqobil javoblar `[[14|fourteen]]`, ixtiyoriy so'z `[[(the) library]]`.
- **Map/diagram:** rasm yuklab, kerakli joyiga bosib katak qo'ying.
- **Oldindan ko'rish** — test o'quvchi ko'radigan ko'rinishda ochiladi.
- **Holatlar:** Qoralama → Tekshirilgan → E'lon qilingan. Qoralama testni tayinlab bo'lmaydi; javob kaliti to'liq bo'lmasa «Tekshirilgan» holatiga o'tmaydi.
- **JSON import/eksport** — testlarni ommaviy ko'chirish uchun.

Javobni tekshirish qoidalari: katta-kichik harf farqlanmaydi, ortiqcha bo'shliqlar olib tashlanadi, so'z limitidan oshgan javob noto'g'ri.

### Sessiya o'tkazish (o'qituvchi)
1. **Sessiyalar → Yangi sessiya:** test, guruh, vaqt oralig'i, xona, ixtiyoriy kirish kodi. Rejim: «To'liq mock» (Listening → Reading → Writing ketma-ket, qat'iy vaqt) yoki «Mashq».
2. Sessiya sahifasida jonli kuzatuv: kim qaysi bosqichda, qolgan vaqt, boshqa tabga o'tishlar soni. «✕» — urinishni bekor qilish (texnik nosozlikda qayta topshirish uchun).
3. **Baholash** navbatida Writing (matn ichida izoh — matnni belgilab o'ng tugma) va Speaking (yozuvning soniyasiga izoh) baholanadi. Ikkinchi o'qituvchi ham baholasa, yakuniy band o'rtacha olinadi; farq 1 banddan oshsa ogohlantiriladi.
4. Speaking jonli rejimi: sessiya jadvalida «Jonli» — savol kartalari va baholash formasi ochiladi.
5. **Natijalarni e'lon qilish** — shundan keyingina o'quvchiga to'g'ri javoblar, transkript, Writing/Speaking baholari va umumiy band ko'rinadi.

### Baholash
- Listening/Reading: to'g'ri javoblar soni band jadvali orqali (Admin → Band jadvali, tahrirlanadi).
- Writing: har task 4 mezon; task bandi mezonlar o'rtachasi (pastga 0.5 gacha), yakuniy = (Task 1 + 2 × Task 2) / 3.
- Speaking: 4 mezon o'rtachasi (pastga 0.5 gacha).
- Umumiy band: 4 ko'nikma o'rtachasi, .25 → .5, .75 → keyingi butun.

## 4. Ishonchlilik va xavfsizlik

- Taymer server tomonda: sahifa yangilansa yoki internet uzilsa vaqt to'xtamaydi; Listening audiosi kerakli joyidan davom etadi.
- Javoblar har o'zgarishda va har 15 soniyada serverga, shuningdek brauzer xotirasiga saqlanadi; internet uzilsa qayta ulanganda yuboriladi. Vaqt tugaganda avtomatik topshiriladi.
- Parollar scrypt bilan xeshlangan; sessiya cookie'si `HttpOnly`; rollar bo'yicha ruxsat serverda tekshiriladi.
- Javob kalitlari va transkript o'quvchiga hech qachon imtihon vaqtida yuborilmaydi; audio va rasmlar faqat avtorizatsiyadan keyin.
- Imtihon vaqtida nusxalash, o'ng tugma menyusi (highlight dan tashqari) va chop etish cheklangan; to'liq ekrandan chiqish va boshqa tabga o'tish log qilinadi.

## 5. API (qisqacha)

Barcha manzillar `/api` bilan boshlanadi, JSON, cookie orqali avtorizatsiya.

| Manzil | Kim | Vazifa |
|---|---|---|
| `POST /login`, `POST /logout`, `GET /me`, `POST /password` | hamma | Kirish/chiqish, parol |
| `GET/POST/PUT/DELETE /groups`, `/users`; `POST /users/import`; `POST /users/:id/reset` | admin | Guruh va foydalanuvchilar |
| `GET/PUT /settings/bands` | admin | Band jadvali |
| `GET/POST /tests`; `GET/PUT/DELETE /tests/:id`; `PUT /tests/:id/sections/:skill`; `GET /tests/:id/export`; `POST /tests/import`; `GET /tests/:id/preview/:skill` | kontent | Testlar |
| `POST /media`, `GET /media/:id` | kontent / hamma | Fayllar |
| `GET/POST /sessions`; `GET/PUT/DELETE /sessions/:id`; `POST /sessions/:id/publish`; `GET /sessions/check`; `GET /sessions/:id/xlsx`; `POST /sessions/:id/live-speaking` | o'qituvchi | Sessiyalar |
| `GET /grading/queue`; `GET/POST /grading/:attemptId` | o'qituvchi | Baholash |
| `GET /reports/group/:id` (`/xlsx`), `GET /reports/student/:id` | o'qituvchi | Hisobotlar |
| `GET /my/sessions`; `GET /my/exam/:sid/:skill`; `POST /my/exam/:sid/:skill/start`; `PUT /my/attempts/:id`; `POST /my/attempts/:id/submit`, `/event`, `/recording`; `GET /my/results/:sid`; `GET /my/history` | o'quvchi | Imtihon va natijalar |

## 6. Loyiha tuzilmasi

```
server/      index.js, db.js (Postgres sxemasi), auth.js, lib.js, routes/ (admin, content, staff, student), seed.js, demo.js
shared/      exam.js — raqamlash, javob tekshirish, band hisoblash (server va klient uchun umumiy)
client/src/  exam/ (imtihon ekranlari), pages/ (panellar), rich.jsx, Highlightable.jsx
render.yaml  Render (backend) sozlamasi
vercel.json  Vercel (interfeys) sozlamasi
neon.ts      Neon loyiha sozlamasi
```
