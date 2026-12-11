import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../ctx.jsx';
import { api, fmtDate, uploadFile } from '../api.js';
import { audioDuration } from './TestEditor.jsx';
import { useLoad, Modal, Field } from '../ui.jsx';
import { SKILLS, SKILL_LABEL } from '../shared-link.js';

export const STATUS = { draft: ['Qoralama', 'Draft', 'warn'], reviewed: ['Tekshirilgan', 'Reviewed', 'blue'], published: ["E'lon qilingan", 'Published', 'ok'] };

export default function Tests() {
  const { t, user } = useApp();
  const nav = useNavigate();
  const canEdit = true;
  const { data, error, reload } = useLoad('/tests');
  const [form, setForm] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(null);
  const fileRef = useRef(null);

  const create = async (e) => {
    e.preventDefault();
    try {
      const { files = [], ...body } = form;
      const r = await api('/tests', { method: 'POST', body });
      // Tanlangan audiolar nomi bo'yicha tartiblanib, Part 1, 2, 3, 4 ga biriktiriladi
      const list = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      if (list.length) {
        const parts = [];
        for (let i = 0; i < list.length; i++) {
          setBusy(`${i + 1} / ${list.length}`);
          const m = await uploadFile(list[i]);
          parts.push({ title: `Part ${i + 1}`, audio: m.id, audioDuration: await audioDuration(list[i]), audioName: list[i].name, transcript: '', groups: [] });
        }
        await api(`/tests/${r.id}/sections/listening`, { method: 'PUT', body: { parts } });
      }
      nav(`/content/tests/${r.id}`);
    } catch (e2) {
      setErr(e2.message);
      setBusy(null);
    }
  };
  const importJson = async (file) => {
    if (!file) return;
    try {
      const r = await api('/tests/import', { method: 'POST', body: JSON.parse(await file.text()) });
      nav(`/content/tests/${r.id}`);
    } catch (e2) {
      window.alert(t("Import qilib bo'lmadi: ", 'Import failed: ') + e2.message);
    }
    fileRef.current.value = '';
  };
  const del = async (x) => {
    if (!window.confirm(t(`"${x.title}" testi o'chirilsinmi?`, `Delete test "${x.title}"?`))) return;
    try {
      await api(`/tests/${x.id}`, { method: 'DELETE' });
      reload();
    } catch (e2) {
      window.alert(e2.message);
    }
  };

  return (
    <>
      <div className="head">
        <div className="grow"><h1>{t('Testlar', 'Tests')}</h1><p className="lead">{t("Har test 4 bo'limdan iborat. Yashil — bo'lim to'liq, sariq — chala. «Qoralama» holatidagi testni sessiyaga tanlab bo'lmaydi.", "Each test has 4 sections. Green means complete, yellow incomplete. A draft test cannot be used in a session.")}</p></div>
        {canEdit && (
          <>
            <input ref={fileRef} type="file" accept=".json" hidden onChange={(e) => importJson(e.target.files[0])} />
            <button className="btn" onClick={() => fileRef.current.click()}>⇪ JSON import</button>
            <button className="btn primary" onClick={() => (setErr(null), setForm({ book: 21, test_no: 1, module: 'academic', title: '' }))}>+ {t('Yangi test', 'New test')}</button>
          </>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      <div className="card table-wrap">
        <table className="list">
          <thead><tr><th>Test</th><th>{t('Modul', 'Module')}</th>{SKILLS.map((k) => <th key={k}>{SKILL_LABEL[k]}</th>)}<th>{t('Holat', 'Status')}</th><th>{t('Yangilangan', 'Updated')}</th><th>{t("Oldindan ko'rish", 'Preview')}</th><th /></tr></thead>
          <tbody>
            {(data || []).map((x) => (
              <tr key={x.id}>
                <td>{canEdit ? <Link to={`/content/tests/${x.id}`}><b>{x.title}</b></Link> : <b>{x.title}</b>}</td>
                <td>{x.module === 'general' ? 'General Training' : 'Academic'}</td>
                {SKILLS.map((k) => {
                  const n = x.counts[k] || 0;
                  const full = k === 'listening' || k === 'reading' ? n === 40 : k === 'writing' ? n >= 2 : n >= 3;
                  const unit = k === 'writing' ? t('task', 'tasks') : k === 'speaking' ? t('qism', 'parts') : t('savol', 'questions');
                  return <td key={k}><Link to={`/content/tests/${x.id}?skill=${k}`} className={'tag ' + (full ? 'ok' : n ? 'warn' : '')} title={t('Tahrirlash', 'Edit')}>{n} {unit}</Link></td>;
                })}
                <td><span className={'tag ' + STATUS[x.status][2]}>{t(STATUS[x.status][0], STATUS[x.status][1])}</span></td>
                <td className="muted">{fmtDate(x.updated_at)}</td>
                <td>{SKILLS.map((k) => <a key={k} className="btn sm link" href={`/preview/${x.id}/${k}`} target="_blank" rel="noreferrer">{SKILL_LABEL[k][0]}</a>)}</td>
                <td style={{ textAlign: 'right' }}>{canEdit && <button className="btn sm danger" onClick={() => del(x)}>✕</button>}</td>
              </tr>
            ))}
            {data && !data.length && <tr><td colSpan={10} className="muted">{t("Testlar yo'q", 'No tests')}</td></tr>}
          </tbody>
        </table>
      </div>
      {form && (
        <Modal title={t('Yangi test', 'New test')} onClose={() => setForm(null)}>
          <form onSubmit={create} className="stack">
            <div className="form">
              <Field label={t('Kitob (Cambridge IELTS)', 'Book (Cambridge IELTS)')}><input type="number" min="1" max="99" required value={form.book} onChange={(e) => setForm({ ...form, book: +e.target.value })} /></Field>
              <Field label="Test"><select value={form.test_no} onChange={(e) => setForm({ ...form, test_no: +e.target.value })}>{[1, 2, 3, 4].map((b) => <option key={b} value={b}>{b}</option>)}</select></Field>
              <Field label={t('Modul', 'Module')}><select value={form.module} onChange={(e) => setForm({ ...form, module: e.target.value })}><option value="academic">Academic</option><option value="general">General Training</option></select></Field>
              <Field label={t("Nomi (bo'sh qolsa avtomatik)", 'Title (auto if empty)')} wide><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={`Cambridge IELTS ${form.book} — Test ${form.test_no}`} /></Field>
            </div>
            <Field label={t('Listening audiolari (ixtiyoriy) — 4 ta MP3 faylni birga tanlang', 'Listening audio (optional) — select the 4 MP3 files together')}>
              <input type="file" multiple accept="audio/*" onChange={(e) => setForm({ ...form, files: [...e.target.files] })} />
            </Field>
            <div className="hint">{t("Fayllar nomi bo'yicha tartiblanib Part 1–4 ga biriktiriladi. Keyin muharrirda ham qo'shish yoki almashtirish mumkin.",'Files are sorted by name and attached to Parts 1–4. You can add or replace them later in the editor.')}</div>
            {err && <p className="error">{err}</p>}
            <button className="btn primary" disabled={!!busy}>{busy ? t(`Audio yuklanmoqda… ${busy}`, `Uploading audio… ${busy}`) : t('Yaratish', 'Create')}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
