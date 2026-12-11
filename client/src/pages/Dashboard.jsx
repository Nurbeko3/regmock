import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../ctx.jsx';
import { fmtDate } from '../api.js';
import { useLoad } from '../ui.jsx';

// Admin bosh sahifasi: mock o'tkazish tartibi va hozir e'tibor talab qiladigan ishlar
export default function Dashboard() {
  const { t, user } = useApp();
  const g = useLoad('/groups'), u = useLoad('/users?role=student'), te = useLoad('/tests'), se = useLoad('/sessions'), q = useLoad('/grading/queue');
  const err = [g, u, te, se, q].map((x) => x.error).find(Boolean);
  if (err) return <p className="error">{err}</p>;
  if (![g, u, te, se, q].every((x) => x.data)) return <p className="muted">{t('Yuklanmoqda…', 'Loading…')}</p>;

  const now = Date.now();
  const groups = g.data, students = u.data, tests = te.data, sessions = se.data;
  const published = tests.filter((x) => x.status !== 'draft').length;
  const todo = q.data.filter((a) => !a.gradings).length;
  const live = sessions.filter((s) => (!s.starts_at || now >= s.starts_at) && (!s.ends_at || now <= s.ends_at));
  const hidden = sessions.filter((s) => !s.published && s.started > 0);

  const steps = [
    { title: t('Guruh yarating', 'Create a group'), text: t("Masalan: 10-A. O'quvchilar guruhlarga bo'linadi.", 'e.g. 10-A. Students belong to groups.'), info: `${groups.length} ${t('ta guruh', 'groups')}`, done: groups.length > 0, to: '/groups', btn: t('Guruhlar', 'Groups') },
    { title: t("O'quvchilarni qo'shing", 'Add students'), text: t("Bittalab yoki Excel ro'yxatidan. Har biriga login va parol beriladi.", 'One by one or from an Excel list. Each gets a login and password.'), info: `${students.length} ${t("ta o'quvchi", 'students')}`, done: students.length > 0, to: '/users', btn: t('Foydalanuvchilar', 'Users') },
    { title: t('Test tayyorlang', 'Prepare a test'), text: t("Listening, Reading, Writing va Speaking bo'limlarini to'ldiring, so'ng holatini «Qoralama»dan o'zgartiring — qoralama testni sessiyaga tanlab bo'lmaydi.", 'Fill in Listening, Reading, Writing and Speaking, then publish.'), info: `${published} ${t('ta tayyor', 'ready')}, ${tests.length - published} ${t('ta qoralama', 'drafts')}`, done: published > 0, to: '/content', btn: t('Testlar', 'Tests') },
    { title: t('Mock sessiyasini oching', 'Open a mock session'), text: t("Test, guruh va vaqtni tanlaysiz. O'quvchilar shu vaqtda o'z sahifasida «Boshlash» tugmasini ko'radi.", 'Pick a test, a group and a time. Students see a Start button during that time.'), info: `${sessions.length} ${t('ta sessiya', 'sessions')}, ${live.length} ${t('tasi hozir ochiq', 'open now')}`, done: sessions.length > 0, to: '/sessions', btn: t('Sessiyalar', 'Sessions') },
    { title: t('Writing va Speakingni baholang', 'Mark Writing and Speaking'), text: t("Listening va Reading avtomatik tekshiriladi. Writing va Speakingga siz band qo'yasiz.", 'Listening and Reading are marked automatically. You mark Writing and Speaking.'), info: todo ? `${todo} ${t('ta ish kutmoqda', 'waiting')}` : t("Kutayotgan ish yo'q", 'Nothing waiting'), done: q.data.length > 0 && !todo, to: '/grading', btn: t('Baholash', 'Marking') },
    { title: t("Natijalarni ko'ring", 'Review the results'), text: t("Har o'quvchining bandlari sessiya sahifasida, guruh tahlili «Hisobotlar»da. Natijalar o'quvchilarga o'zi ko'rinadi; yashirish uchun sessiyada «Natijalarni yashirish»ni bosing.", 'Bands per student are on the session page, group analysis in Reports. Students see results automatically; use Hide results on the session to hide them.'), info: hidden.length ? `${hidden.length} ${t("ta sessiya e'lon qilinmagan", 'sessions not published')}` : '', done: sessions.some((s) => s.started > 0) && !hidden.length, to: hidden.length ? `/sessions/${hidden[0].id}` : '/reports', btn: hidden.length ? t('Sessiyani ochish', 'Open session') : t('Hisobotlar', 'Reports') },
  ];
  let cur = steps.findIndex((s, i) => i < 4 && !s.done);
  if (cur < 0) cur = todo ? 4 : hidden.length ? 5 : -1;

  return (
    <>
      <div className="head"><div className="grow"><h1>{t('Bosh sahifa', 'Home')}</h1><p className="lead">{t(`Xush kelibsiz, ${user.full_name}. Quyida mock o'tkazish tartibi va hozirgi holat.`, `Welcome, ${user.full_name}. Here is how to run a mock and where things stand.`)}</p></div></div>

      <div className="card">
        <h2>{t("Hozir e'tibor talab qiladi", 'Needs attention now')}</h2>
        <div className="todo">
          {todo > 0 && <Link to="/grading" className="todo-item warn"><b>{todo}</b><span>{t('ta Writing / Speaking ishi baholanishini kutmoqda', 'Writing / Speaking items waiting to be marked')}</span><em>{t('Baholash', 'Mark')} →</em></Link>}
          {live.map((s) => <Link key={s.id} to={`/sessions/${s.id}`} className="todo-item ok"><b>●</b><span>{t('Hozir ochiq', 'Open now')}: {s.title} · {s.group_name} · {s.started} {t('ta boshlagan', 'started')} · {fmtDate(s.ends_at)} {t('gacha', 'until')}</span><em>{t('Kuzatish', 'Monitor')} →</em></Link>)}
          {hidden.map((s) => <Link key={s.id} to={`/sessions/${s.id}`} className="todo-item"><b>!</b><span>{t("Natijalari o'quvchilarga hali ko'rsatilmagan", 'Results not yet shown to students')}: {s.title}</span><em>{t('Ochish', 'Open')} →</em></Link>)}
          {!todo && !live.length && !hidden.length && <p className="muted" style={{ margin: 0 }}>{t("Hozircha shoshilinch ish yo'q.", 'Nothing urgent right now.')}</p>}
        </div>
      </div>

      <div className="card">
        <h2>{t("Mock o'tkazish tartibi", 'How to run a mock')}</h2>
        <div className="steps">
          {steps.map((s, i) => (
            <div key={i} className={'step' + (s.done ? ' done' : '') + (i === cur ? ' now' : '')}>
              <span className="num">{s.done ? '✓' : i + 1}</span>
              <div className="grow">
                <b>{s.title}</b>{i === cur && <span className="tag blue" style={{ marginLeft: 8 }}>{t('Keyingi qadam', 'Next step')}</span>}
                <div className="muted">{s.text}</div>
                {s.info && <div className="info">{s.info}</div>}
              </div>
              <Link to={s.to} className={'btn' + (i === cur ? ' primary' : '')}>{s.btn} →</Link>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
