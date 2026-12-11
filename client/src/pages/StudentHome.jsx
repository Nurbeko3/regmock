import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../ctx.jsx';
import { fmtDate } from '../api.js';
import { useLoad, HistoryChart, SkillTabs, useSkillParam } from '../ui.jsx';
import { SKILLS, SKILL_LABEL, fmtBand } from '../shared-link.js';

const ORDER = ['listening', 'reading', 'writing'];

export default function StudentHome() {
  const { t, user } = useApp();
  const nav = useNavigate();
  const { data: sessions, error } = useLoad('/my/sessions');
  const { data: history } = useLoad('/my/history');
  const [skill, setSkill] = useSkillParam();

  if (error) return <p className="error">{error}</p>;
  if (!sessions) return <p className="muted">{t('Yuklanmoqda…', 'Loading…')}</p>;

  // Bitta ko'nikmaning holati va tugmasi (umumiy ro'yxatda ham, ko'nikma yorlig'ida ham ishlatiladi)
  const status = (s, k) => {
    const a = s.attempts[k];
    if (!a) return s.window === 'early' ? <span className="tag warn">{t('Hali boshlanmagan', 'Not started yet')}</span> : s.window === 'closed' ? <span className="tag">{t('Yopilgan', 'Closed')}</span> : <span className="muted">{t('Boshlanmagan', 'Not started')}</span>;
    if (a.status === 'in_progress') return <span className="tag warn">{t('Jarayonda', 'In progress')}</span>;
    return (
      <>
        <span className="tag ok">{t('Topshirildi', 'Submitted')}</span>{' '}
        {a.band != null ? <b>Band {fmtBand(a.band)}{a.raw != null ? ` (${a.raw})` : ''}</b> : <span className="muted">{a.graded ? t("Natija e'lon qilinishi kutilmoqda", 'Waiting for results to be published') : t('Baholanmoqda', 'Being marked')}</span>}
      </>
    );
  };
  // To'liq mockda ketma-ketlik: Listening -> Reading -> Writing
  const blocked = (s, k) => (s.mode === 'full' && ORDER.includes(k) ? ORDER.slice(0, ORDER.indexOf(k)).find((p) => s.skills.includes(p) && s.attempts[p]?.status !== 'submitted') : null);
  const action = (s, k) => {
    const a = s.attempts[k];
    const blockedBy = blocked(s, k);
    if (a?.status === 'submitted') return null;
    if (a?.status === 'in_progress') return <button className="btn primary sm" onClick={() => nav(`/exam/${s.id}/${k}`)}>{t('Davom etish', 'Continue')}</button>;
    if (s.window !== 'open') return null;
    if (blockedBy) return <span className="muted">{t(`Avval ${SKILL_LABEL[blockedBy]}`, `${SKILL_LABEL[blockedBy]} first`)}</span>;
    return <button className="btn primary sm" onClick={() => nav(`/exam/${s.id}/${k}`)}>{t('Boshlash', 'Start')}</button>;
  };
  const ofSkill = sessions.filter((s) => s.skills.includes(skill));
  // Yorliq ostidagi qisqa ma'lumot: oxirgi band yoki topshirilmagan mocklar soni
  const tabInfo = { all: `${sessions.length} ${t('ta mock', 'mocks')}` };
  for (const k of SKILLS) {
    const mine = sessions.filter((s) => s.skills.includes(k));
    const last = mine.map((s) => s.attempts[k]).find((a) => a?.status === 'submitted' && a.band != null);
    const todo = mine.filter((s) => s.window === 'open' && s.attempts[k]?.status !== 'submitted').length;
    tabInfo[k] = todo ? `${todo} ${t('ta topshirilmagan', 'to do')}` : last ? `Band ${fmtBand(last.band)}` : mine.length ? t('Topshirilgan', 'Done') : '—';
  }

  // Keyingi qadam: avval boshlab qo'yilgan bo'lim, bo'lmasa navbatdagi ochiq bo'lim
  const open = sessions.filter((s) => s.window === 'open').flatMap((s) => s.skills.map((k) => ({ s, k, a: s.attempts[k] })));
  const next = open.find((x) => x.a?.status === 'in_progress') || open.find((x) => !x.a && !blocked(x.s, x.k));
  const upcoming = sessions.find((s) => s.window === 'early');
  const marking = sessions.some((s) => Object.values(s.attempts).some((a) => a?.status === 'submitted' && a.band == null));
  const started = sessions.some((s) => Object.values(s.attempts).some(Boolean));
  const TIP = {
    listening: t("Naushnikni taqing va ovozni tekshirib oling.", 'Put on your headphones and check the volume.'),
    reading: t("Matn chapda, savollar o'ngda turadi.", 'The passage is on the left, questions on the right.'),
    writing: t("Ikkala taskni ham yozing. So'zlar soni pastda ko'rinib turadi.", 'Write both tasks. The word count is shown below.'),
    speaking: t("Mikrofon kerak bo'ladi — brauzer so'raganda ruxsat bering. Jim xonada o'tiring.", 'You need a microphone: allow it when the browser asks. Sit in a quiet room.'),
  };

  return (
    <>
      <div className="head"><div className="grow"><h1>{t(`Salom, ${user.full_name}!`, `Hello, ${user.full_name}!`)}</h1><p className="lead">{t("Bu yerda sizga tayinlangan mock imtihonlar va natijalaringiz turadi.", 'Your assigned mock exams and results are here.')}</p></div></div>
      {sessions.length > 0 && (
        <div className={'card hero' + (next ? ' now' : '')}>
          {next ? (
            <>
              <div className="grow">
                <div className="eyebrow">{next.a ? t("Tugallanmagan bo'lim", 'Unfinished section') : t('Keyingi qadam', 'Next step')}</div>
                <h2>{SKILL_LABEL[next.k]} <span className="muted" style={{ fontWeight: 400 }}>· {next.s.title}</span></h2>
                <p className="muted" style={{ margin: 0 }}>{TIP[next.k]}{next.s.mode === 'full' && !next.a ? ' ' + t("Boshlangach vaqt to'xtamaydi.", 'The timer does not stop once you start.') : ''}</p>
              </div>
              <button className="btn primary big" onClick={() => nav(`/exam/${next.s.id}/${next.k}`)}>{next.a ? t('Davom etish', 'Continue') : t(`${SKILL_LABEL[next.k]}ni boshlash`, `Start ${SKILL_LABEL[next.k]}`)} →</button>
            </>
          ) : (
            <div className="grow">
              <div className="eyebrow">{t('Holat', 'Status')}</div>
              <h2>{upcoming ? t(`Keyingi mock: ${upcoming.title}`, `Next mock: ${upcoming.title}`) : t("Hozir topshiradigan bo'lim yo'q", 'Nothing to take right now')}</h2>
              <p className="muted" style={{ margin: 0 }}>
                {upcoming ? t(`${fmtDate(upcoming.starts_at)} da ochiladi. Shu vaqtda bu yerda «Boshlash» tugmasi paydo bo'ladi.`, `Opens at ${fmtDate(upcoming.starts_at)}. A Start button will appear here then.`)
                  : marking ? t("Writing va Speaking ishlaringiz o'qituvchi tomonidan baholanmoqda. Natija chiqqach shu sahifada ko'rinadi.", 'Your Writing and Speaking are being marked. Results will appear on this page.')
                  : t("Natijalaringizni pastdagi «Natija va tahlil» tugmasi orqali ko'ring.", 'See your results with the Results and analysis button below.')}
              </p>
            </div>
          )}
        </div>
      )}
      {sessions.length > 0 && !started && (
        <div className="howto">
          <div><b>1</b>{t("«Boshlash»ni bosing. Avval Listening, keyin Reading va Writing.", 'Press Start. Listening first, then Reading and Writing.')}</div>
          <div><b>2</b>{t("Javoblar o'zi saqlanadi. Tugatgach «Topshirish»ni bosing.", 'Answers save automatically. Press Submit when done.')}</div>
          <div><b>3</b>{t("Listening va Reading natijasi darhol chiqadi, Writing va Speakingni o'qituvchi baholaydi.", 'Listening and Reading results are instant; your teacher marks Writing and Speaking.')}</div>
        </div>
      )}
      {!user.group_id && <div className="notice">{t("Siz hali guruhga biriktirilmagansiz. Administratorga murojaat qiling.", 'You are not assigned to a group yet.')}</div>}
      {sessions.length === 0 && <div className="card muted">{t("Hozircha tayinlangan mock yo'q.", 'No mock tests assigned yet.')}</div>}
      {sessions.length > 0 && <SkillTabs value={skill} onChange={setSkill} allLabel={t('Barcha mocklar', 'All mocks')} info={tabInfo} />}
      {sessions.length > 0 && skill === 'all' && <h2 style={{ margin: '4px 0 10px' }}>{t('Mening mocklarim', 'My mock tests')}</h2>}
      {skill !== 'all' && (
        <div className="card">
          <h2>{SKILL_LABEL[skill]}</h2>
          {!ofSkill.length && <p className="muted">{t("Bu ko'nikma bo'yicha tayinlangan mock yo'q.", 'No mocks assigned for this skill.')}</p>}
          {ofSkill.length > 0 && (
            <div className="table-wrap">
              <table className="list">
                <thead><tr><th>Mock</th><th>{t('Vaqt', 'Time')}</th><th>{t('Holat', 'Status')}</th><th /></tr></thead>
                <tbody>
                  {ofSkill.map((s) => (
                    <tr key={s.id}>
                      <td><b>{s.title}</b><div className="muted" style={{ fontSize: 13 }}>{s.test_title}</div></td>
                      <td className="muted">{fmtDate(s.starts_at)} — {fmtDate(s.ends_at)}</td>
                      <td>{status(s, skill)}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {action(s, skill)}
                        {s.attempts[skill]?.status === 'submitted' && <Link to={`/results/${s.id}`} className="btn sm">{t('Natija va tahlil', 'Results and analysis')}</Link>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {skill === 'all' && sessions.map((s) => {
        const any = Object.values(s.attempts).some(Boolean);
        return (
          <div className="card" key={s.id}>
            <div className="head">
              <h2 style={{ margin: 0, flex: 1 }}>{s.title} <span className="muted" style={{ fontWeight: 400, fontSize: 14 }}>· {s.test_title}</span></h2>
              <span className={'tag ' + (s.mode === 'full' ? 'blue' : '')}>{s.mode === 'full' ? t("To'liq mock", 'Full mock') : t('Mashq', 'Practice')}</span>
              {s.window === 'early' && <span className="tag warn">{t('Hali boshlanmagan', 'Not started yet')}</span>}
              {s.window === 'closed' && <span className="tag">{t('Yopilgan', 'Closed')}</span>}
              {s.window === 'open' && <span className="tag ok">{t('Ochiq', 'Open')}</span>}
            </div>
            <p className="muted">
              {fmtDate(s.starts_at)} — {fmtDate(s.ends_at)}{s.room ? ` · ${s.room}` : ''}
            </p>
            <div className="table-wrap">
              <table className="list">
                <tbody>
                  {s.skills.map((k) => {
                    return (
                      <tr key={k}>
                        <td style={{ width: 130 }}><b>{SKILL_LABEL[k]}</b></td>
                        <td>{status(s, k)}</td>
                        <td style={{ textAlign: 'right' }}>{action(s, k)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {any && (
              <div className="row" style={{ marginTop: 10 }}>
                <Link to={`/results/${s.id}`} className="btn sm">{t('Natija va tahlil', 'Results and analysis')}</Link>
                {s.overall != null && <b>Overall: {fmtBand(s.overall)}</b>}
              </div>
            )}
          </div>
        );
      })}
      {history && history.length > 1 && (
        <div className="card">
          <h2>{t('Natijalar dinamikasi', 'Progress')}</h2>
          <HistoryChart history={history} />
        </div>
      )}
    </>
  );
}
