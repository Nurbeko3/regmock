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
  const action = (s, k) => {
    const a = s.attempts[k];
    // To'liq mockda ketma-ketlik: Listening -> Reading -> Writing
    const blockedBy = s.mode === 'full' && ORDER.includes(k) ? ORDER.slice(0, ORDER.indexOf(k)).find((p) => s.skills.includes(p) && s.attempts[p]?.status !== 'submitted') : null;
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

  return (
    <>
      <div className="head"><h1>{t('Mening mocklarim', 'My mock tests')}</h1></div>
      {!user.group_id && <div className="notice">{t("Siz hali guruhga biriktirilmagansiz. Administratorga murojaat qiling.", 'You are not assigned to a group yet.')}</div>}
      {sessions.length === 0 && <div className="card muted">{t("Hozircha tayinlangan mock yo'q.", 'No mock tests assigned yet.')}</div>}
      {sessions.length > 0 && <SkillTabs value={skill} onChange={setSkill} allLabel={t('Barcha mocklar', 'All mocks')} info={tabInfo} />}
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
