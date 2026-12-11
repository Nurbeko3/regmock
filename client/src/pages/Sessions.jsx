import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../ctx.jsx';
import { api, fmtDate } from '../api.js';
import { useLoad, Modal, Field } from '../ui.jsx';
import { SKILLS, SKILL_LABEL } from '../shared-link.js';

const toInput = (ms) => {
  if (!ms) return '';
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};
const fromInput = (s) => (s ? new Date(s).getTime() : null);

export function SessionForm({ session, onClose, onSaved }) {
  const { t } = useApp();
  const { data: tests } = useLoad('/tests');
  const { data: groups } = useLoad('/groups');
  const [f, setF] = useState(() =>
    session
      ? { ...session, starts: toInput(session.starts_at), ends: toInput(session.ends_at) }
      : { title: '', test_id: '', group_id: '', mode: 'full', skills: [...SKILLS], starts: toInput(Date.now()), ends: toInput(Date.now() + 4 * 3600e3), room: '', access_code: '', allow_replay: 0 }
  );
  const [dup, setDup] = useState([]);
  const [err, setErr] = useState(null);
  const up = (k, v) => setF((x) => ({ ...x, [k]: v }));

  // Bir testni ikki marta ishlamaslik uchun ogohlantirish
  useEffect(() => {
    if (!f.test_id || !f.group_id) return setDup([]);
    api(`/sessions/check?test_id=${f.test_id}&group_id=${f.group_id}${session ? `&except=${session.id}` : ''}`).then(setDup).catch(() => {});
  }, [f.test_id, f.group_id]); // eslint-disable-line

  const save = async (e) => {
    e.preventDefault();
    setErr(null);
    const body = { ...f, test_id: +f.test_id, group_id: +f.group_id, starts_at: fromInput(f.starts), ends_at: fromInput(f.ends), skills: f.mode === 'full' ? SKILLS.filter((k) => f.skills.includes(k)) : f.skills };
    try {
      if (session) await api('/sessions/' + session.id, { method: 'PUT', body });
      else await api('/sessions', { method: 'POST', body });
      onSaved();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <Modal title={session ? t('Sessiyani tahrirlash', 'Edit session') : t('Yangi sessiya', 'New session')} wide onClose={onClose}>
      <form onSubmit={save} className="stack">
        <div className="form">
          <Field label={t('Nomi', 'Title')} wide><input value={f.title} onChange={(e) => up('title', e.target.value)} placeholder={t('Masalan: Dekabr mock — 10-A', 'e.g. December mock')} /></Field>
          <Field label="Test">
            <select required value={f.test_id} onChange={(e) => up('test_id', e.target.value)}>
              <option value="">—</option>
              {(tests || []).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select>
          </Field>
          <Field label={t('Guruh', 'Group')}>
            <select required value={f.group_id} onChange={(e) => up('group_id', e.target.value)}>
              <option value="">—</option>
              {(groups || []).map((x) => <option key={x.id} value={x.id}>{x.name} ({x.students})</option>)}
            </select>
          </Field>
          <Field label={t('Rejim', 'Mode')}>
            <select value={f.mode} onChange={(e) => up('mode', e.target.value)}>
              <option value="full">{t("To'liq mock (qat'iy vaqt)", 'Full mock (strict timing)')}</option>
              <option value="practice">{t('Mashq (yumshoq vaqt)', 'Practice (soft timing)')}</option>
            </select>
          </Field>
          <Field label={t('Xona', 'Room')}><input value={f.room || ''} onChange={(e) => up('room', e.target.value)} /></Field>
          <Field label={t('Boshlanish', 'Opens at')}><input type="datetime-local" value={f.starts} onChange={(e) => up('starts', e.target.value)} /></Field>
          <Field label={t('Tugash', 'Closes at')}><input type="datetime-local" value={f.ends} onChange={(e) => up('ends', e.target.value)} /></Field>
          <Field label={t('Kirish kodi (ixtiyoriy)', 'Access code (optional)')}><input value={f.access_code || ''} onChange={(e) => up('access_code', e.target.value)} /></Field>
        </div>
        <div className="row">
          <span className="muted">{t("Ko'nikmalar:", 'Skills:')}</span>
          {SKILLS.map((k) => (
            <label key={k}><input type="checkbox" checked={f.skills.includes(k)} onChange={(e) => up('skills', e.target.checked ? [...f.skills, k] : f.skills.filter((x) => x !== k))} /> {SKILL_LABEL[k]}</label>
          ))}
        </div>
        {f.mode === 'practice' && (
          <label><input type="checkbox" checked={!!f.allow_replay} onChange={(e) => up('allow_replay', e.target.checked ? 1 : 0)} /> {t('Listening audiosini qayta tinglash va pauzaga ruxsat', 'Allow pausing and replaying the Listening audio')}</label>
        )}
        {dup.length > 0 && <div className="notice">{t('Diqqat: bu testni avval ishlagan o\'quvchilar bor', 'Warning: some students have already taken this test')}: {dup.join(', ')}</div>}
        {err && <p className="error">{err}</p>}
        <div className="row end"><button type="button" className="btn" onClick={onClose}>{t('Bekor qilish', 'Cancel')}</button><button className="btn primary">{t('Saqlash', 'Save')}</button></div>
      </form>
    </Modal>
  );
}

export default function Sessions() {
  const { t } = useApp();
  const { data, error, reload } = useLoad('/sessions');
  const [form, setForm] = useState(null);
  const now = Date.now();
  return (
    <>
      <div className="head">
        <div className="grow"><h1>{t('Imtihon sessiyalari', 'Exam sessions')}</h1><p className="lead">{t("Sessiya — bitta guruh uchun belgilangan vaqtdagi mock. Natijalar va jonli kuzatuv uchun sessiya nomini bosing.", "A session is a mock for one group at a set time. Click a session to monitor it and see results.")}</p></div>
        <button className="btn primary" onClick={() => setForm({})}>+ {t('Yangi sessiya', 'New session')}</button>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="card table-wrap">
        <table className="list">
          <thead><tr><th>{t('Sessiya', 'Session')}</th><th>Test</th><th>{t('Guruh', 'Group')}</th><th>{t('Vaqt', 'Time')}</th><th>{t('Rejim', 'Mode')}</th><th>{t('Boshlaganlar', 'Started')}</th><th>{t('Holat', 'Status')}</th></tr></thead>
          <tbody>
            {(data || []).map((s) => (
              <tr key={s.id}>
                <td><Link to={`/sessions/${s.id}`}><b>{s.title}</b></Link>{s.room ? <div className="muted">{s.room}</div> : null}</td>
                <td>{s.test_title}</td>
                <td>{s.group_name}</td>
                <td>{fmtDate(s.starts_at)}<br /><span className="muted">{fmtDate(s.ends_at)}</span></td>
                <td>{s.mode === 'full' ? t("To'liq", 'Full') : t('Mashq', 'Practice')}<div className="muted">{s.skills.map((k) => SKILL_LABEL[k][0]).join(' ')}</div></td>
                <td>{s.started}</td>
                <td>
                  {s.starts_at && now < s.starts_at ? <span className="tag warn">{t('Kutilmoqda', 'Upcoming')}</span> : s.ends_at && now > s.ends_at ? <span className="tag">{t('Yopilgan', 'Closed')}</span> : <span className="tag ok">{t('Ochiq', 'Open')}</span>}{' '}
                  {s.published ? <span className="tag blue">{t("E'lon qilingan", 'Published')}</span> : null}
                </td>
              </tr>
            ))}
            {data && !data.length && <tr><td colSpan={7} className="muted">{t("Hali sessiya yo'q. Mock o'tkazish uchun yuqoridagi «+ Yangi sessiya» tugmasini bosing.", 'No sessions yet. Press + New session above to run a mock.')}</td></tr>}
          </tbody>
        </table>
      </div>
      {form && <SessionForm onClose={() => setForm(null)} onSaved={() => (setForm(null), reload())} />}
    </>
  );
}
