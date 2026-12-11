import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../ctx.jsx';
import { api, fmtDate } from '../api.js';
import { useLoad, Modal, SkillTabs, useSkillParam } from '../ui.jsx';
import { SessionForm } from './Sessions.jsx';
import { SKILL_LABEL, fmtBand } from '../shared-link.js';
import { fmtTime } from '../exam/useExam.js';

export default function SessionDetail() {
  const { id } = useParams();
  const { t } = useApp();
  const nav = useNavigate();
  const { data: s, error, reload } = useLoad(`/sessions/${id}`, [id]);
  const [edit, setEdit] = useState(false);
  const [events, setEvents] = useState(null);
  const [skill, setSkill] = useSkillParam();

  // Jonli kuzatuv: har 10 soniyada yangilanadi
  useEffect(() => {
    const iv = setInterval(reload, 10000);
    return () => clearInterval(iv);
  }, [id]); // eslint-disable-line

  if (error) return <p className="error">{error}</p>;
  if (!s) return <p className="muted">{t('Yuklanmoqda…', 'Loading…')}</p>;

  const act = async (fn, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      await fn();
      reload();
    } catch (e) {
      window.alert(e.message);
    }
  };
  const live = async (userId) => {
    const a = await api(`/sessions/${id}/live-speaking`, { method: 'POST', body: { user_id: userId } });
    nav(`/grading/${a.id}`);
  };
  const cell = (u, k) => {
    const a = u.attempts[k];
    if (!a) return k === 'speaking' ? <button className="btn sm" onClick={() => live(u.id)} title={t("Yuzma-yuz suhbat o'tkazib baholash", 'Mark a face-to-face interview')}>{t('Jonli', 'Live')}</button> : <span className="muted">—</span>;
    if (a.status === 'in_progress')
      return (
        <span>
          <span className="tag warn">{t('Jarayonda', 'In progress')}</span>{' '}
          {s.mode === 'full' && <small className="muted">{fmtTime(Math.max(0, a.deadline_at - s.now))}</small>}{' '}
          <button className="btn sm" onClick={() => act(() => api(`/attempts/${a.id}/close`, { method: 'POST' }), t('Bu urinish hozir yopilsinmi?', 'Close this attempt now?'))}>■</button>
        </span>
      );
    const graded = k === 'listening' || k === 'reading';
    return (
      <span>
        {graded ? <b>{fmtBand(a.band)} <small className="muted">({a.raw})</small></b> : a.band != null ? <Link to={`/grading/${a.id}`}><b>{fmtBand(a.band)}</b></Link> : <Link to={`/grading/${a.id}`} className="tag blue">{t('Baholash', 'Mark')}</Link>}{' '}
        <button className="btn sm link" title={t("Urinishni o'chirish (qayta topshirish uchun)", 'Delete attempt (allow retake)')} onClick={() => act(() => api(`/attempts/${a.id}`, { method: 'DELETE' }), t(`${u.full_name}: ${SKILL_LABEL[k]} urinishi o'chirilsinmi? Javoblar tiklanmaydi.`, 'Delete this attempt? This cannot be undone.'))}>✕</button>
      </span>
    );
  };
  const showEvents = async (u) => {
    const all = [];
    for (const a of Object.values(u.attempts)) for (const e of await api(`/attempts/${a.id}/events`)) all.push({ ...e, skill: a.skill });
    setEvents({ name: u.full_name, list: all.sort((x, y) => x.at - y.at) });
  };

  const tab = s.skills.includes(skill) ? skill : 'all';
  const auto = tab === 'listening' || tab === 'reading';
  const tabInfo = { all: `${s.roster.length} ${t("o'quvchi", 'students')}` };
  for (const k of s.skills) tabInfo[k] = `${s.roster.filter((u) => u.attempts[k]?.status === 'submitted').length} / ${s.roster.length} ${t('topshirdi', 'submitted')}`;

  return (
    <>
      <div className="head">
        <div className="grow"><h1>{s.title}</h1><p className="lead">{t("Jadval har 10 soniyada yangilanadi. Ko'nikma yorlig'ini bossangiz, faqat o'sha bo'lim ko'rinadi.", 'The table refreshes every 10 seconds. Click a skill tab to see only that section.')}</p></div>
        <Link to="/sessions" className="btn">← {t('Sessiyalar', 'Sessions')}</Link>
        <button className="btn" onClick={() => setEdit(true)}>{t('Tahrirlash', 'Edit')}</button>
        <a className="btn" href={`/api/sessions/${id}/xlsx`}>Excel</a>
        <button className="btn" onClick={() => window.print()}>PDF</button>
        <button className={'btn ' + (s.published ? '' : 'primary')} onClick={() => act(() => api(`/sessions/${id}/publish`, { method: 'POST', body: { published: !s.published } }))}>
          {s.published ? t('Natijalarni yashirish', 'Hide results') : t("Natijalarni ko'rsatish", 'Show results')}
        </button>
      </div>
      <div className="card">
        <div className="row">
          <span><span className="muted">Test:</span> {s.test_title}</span>
          <span><span className="muted">{t('Guruh', 'Group')}:</span> {s.group_name}</span>
          <span><span className="muted">{t('Vaqt', 'Time')}:</span> {fmtDate(s.starts_at)} — {fmtDate(s.ends_at)}</span>
          {s.room && <span><span className="muted">{t('Xona', 'Room')}:</span> {s.room}</span>}
          {s.access_code && <span><span className="muted">{t('Kod', 'Code')}:</span> <b>{s.access_code}</b></span>}
          <span className="tag">{s.mode === 'full' ? t("To'liq mock", 'Full mock') : t('Mashq', 'Practice')}</span>
          {s.published ? <span className="tag blue">{t("Natijalar e'lon qilingan", 'Results published')}</span> : <span className="tag warn">{t("Natijalar e'lon qilinmagan", 'Results not published')}</span>}
        </div>
      </div>
      <SkillTabs value={tab} onChange={setSkill} skills={s.skills} allLabel={t('Umumiy jadval', 'Overview')} info={tabInfo} />
      {tab !== 'all' && (
        <div className="card table-wrap">
          <table className="list">
            <thead>
              <tr><th>{t("O'quvchi", 'Student')}</th><th>{t('Holat', 'Status')}</th><th>{t('Boshlagan', 'Started')}</th><th>{t('Topshirgan', 'Submitted')}</th>{auto && <th>{t("To'g'ri javoblar", 'Correct')}</th>}<th>Band</th><th>{t('Amallar', 'Actions')}</th></tr>
            </thead>
            <tbody>
              {s.roster.map((u) => {
                const a = u.attempts[tab];
                return (
                  <tr key={u.id}>
                    <td>{u.full_name}<div className="muted" style={{ fontSize: 12 }}>{u.username}</div></td>
                    <td>{!a ? <span className="muted">{t('Boshlamagan', 'Not started')}</span> : a.status === 'in_progress' ? <span className="tag warn">{t('Jarayonda', 'In progress')}</span> : <span className="tag ok">{t('Topshirdi', 'Submitted')}</span>}</td>
                    <td className="muted">{a ? fmtDate(a.started_at) : '—'}</td>
                    <td className="muted">{a?.submitted_at ? fmtDate(a.submitted_at) : '—'}</td>
                    {auto && <td>{a?.status === 'submitted' ? a.raw : '—'}</td>}
                    <td>{a?.status === 'submitted' && a.band != null ? <b>{fmtBand(a.band)}</b> : a?.status === 'submitted' ? <span className="tag warn">{t('Baholanmagan', 'Not marked')}</span> : '—'}</td>
                    <td>{cell(u, tab)}</td>
                  </tr>
                );
              })}
              {!s.roster.length && <tr><td colSpan={7} className="muted">{t("Guruhda o'quvchilar yo'q", 'No students in this group')}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {tab === 'all' && <div className="card table-wrap">
        <table className="list">
          <thead>
            <tr><th>{t("O'quvchi", 'Student')}</th>{s.skills.map((k) => <th key={k}>{SKILL_LABEL[k]}</th>)}<th>Overall</th><th title={t("Boshqa tabga o'tish / to'liq ekrandan chiqish", 'Tab switches / fullscreen exits')}>{t('Tabdan chiqish', 'Tab switches')}</th></tr>
          </thead>
          <tbody>
            {s.roster.map((u) => (
              <tr key={u.id}>
                <td>{u.full_name}<div className="muted" style={{ fontSize: 12 }}>{u.username}</div></td>
                {s.skills.map((k) => <td key={k}>{cell(u, k)}</td>)}
                <td><b>{fmtBand(u.overall)}</b></td>
                <td>{u.switches > 0 ? <button className="tag bad" style={{ border: 0, cursor: 'pointer' }} onClick={() => showEvents(u)}>{u.switches}</button> : <span className="muted">0</span>}</td>
              </tr>
            ))}
            {!s.roster.length && <tr><td colSpan={7} className="muted">{t("Guruhda o'quvchilar yo'q", 'No students in this group')}</td></tr>}
          </tbody>
        </table>
      </div>}
      <button className="btn danger no-print" style={{ marginTop: 16 }} onClick={() => act(async () => (await api(`/sessions/${id}?force=1`, { method: 'DELETE' }), nav('/sessions')), t("Sessiya va undagi BARCHA natijalar o'chirilsinmi? Bu amalni qaytarib bo'lmaydi.", 'Delete this session and ALL its results? This cannot be undone.'))}>
        {t("Sessiyani o'chirish", 'Delete session')}
      </button>
      {edit && <SessionForm session={s} onClose={() => setEdit(false)} onSaved={() => (setEdit(false), reload())} />}
      {events && (
        <Modal title={`${events.name} — ${t('nazorat jurnali', 'proctoring log')}`} onClose={() => setEvents(null)}>
          <table className="list">
            <tbody>
              {events.list.map((e, i) => <tr key={i}><td>{fmtDate(e.at)}:{String(new Date(e.at).getSeconds()).padStart(2, '0')}</td><td>{SKILL_LABEL[e.skill]}</td><td>{e.type === 'blur' ? t("Boshqa tab/oynaga o'tdi", 'Left the tab/window') : e.type === 'fs_exit' ? t("To'liq ekrandan chiqdi", 'Exited full screen') : e.type}</td></tr>)}
            </tbody>
          </table>
        </Modal>
      )}
    </>
  );
}
