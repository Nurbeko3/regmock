import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../ctx.jsx';
import { fmtDate } from '../api.js';
import { useLoad, HistoryChart } from '../ui.jsx';
import { SKILL_LABEL, fmtBand } from '../shared-link.js';

const ORDER = ['listening', 'reading', 'writing'];

export default function StudentHome() {
  const { t, user } = useApp();
  const nav = useNavigate();
  const { data: sessions, error } = useLoad('/my/sessions');
  const { data: history } = useLoad('/my/history');

  if (error) return <p className="error">{error}</p>;
  if (!sessions) return <p className="muted">{t('Yuklanmoqda…', 'Loading…')}</p>;

  return (
    <>
      <div className="head"><h1>{t('Mening mocklarim', 'My mock tests')}</h1></div>
      {!user.group_id && <div className="notice">{t("Siz hali guruhga biriktirilmagansiz. Administratorga murojaat qiling.", 'You are not assigned to a group yet.')}</div>}
      {sessions.length === 0 && <div className="card muted">{t("Hozircha tayinlangan mock yo'q.", 'No mock tests assigned yet.')}</div>}
      {sessions.map((s) => {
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
                    const a = s.attempts[k];
                    // To'liq mockda ketma-ketlik: Listening -> Reading -> Writing
                    const blockedBy = s.mode === 'full' && ORDER.includes(k) ? ORDER.slice(0, ORDER.indexOf(k)).find((p) => s.skills.includes(p) && s.attempts[p]?.status !== 'submitted') : null;
                    return (
                      <tr key={k}>
                        <td style={{ width: 130 }}><b>{SKILL_LABEL[k]}</b></td>
                        <td>
                          {!a && <span className="muted">{t('Boshlanmagan', 'Not started')}</span>}
                          {a?.status === 'in_progress' && <span className="tag warn">{t('Jarayonda', 'In progress')}</span>}
                          {a?.status === 'submitted' && (
                            <>
                              <span className="tag ok">{t('Topshirildi', 'Submitted')}</span>{' '}
                              {a.band != null ? <b>Band {fmtBand(a.band)}{a.raw != null ? ` (${a.raw})` : ''}</b> : <span className="muted">{a.graded ? t("Natija e'lon qilinishi kutilmoqda", 'Waiting for results to be published') : t('Baholanmoqda', 'Being marked')}</span>}
                            </>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {a?.status === 'submitted' ? null : a?.status === 'in_progress' ? (
                            <button className="btn primary sm" onClick={() => nav(`/exam/${s.id}/${k}`)}>{t('Davom etish', 'Continue')}</button>
                          ) : s.window !== 'open' ? null : blockedBy ? (
                            <span className="muted">{t(`Avval ${SKILL_LABEL[blockedBy]}`, `${SKILL_LABEL[blockedBy]} first`)}</span>
                          ) : (
                            <button className="btn primary sm" onClick={() => nav(`/exam/${s.id}/${k}`)}>{t('Boshlash', 'Start')}</button>
                          )}
                        </td>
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
