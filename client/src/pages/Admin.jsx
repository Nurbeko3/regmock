import React, { useEffect, useState } from 'react';
import { useApp } from '../ctx.jsx';
import { api, downloadCsv } from '../api.js';
import { useLoad, Modal, Field } from '../ui.jsx';

const ROLE = { student: "O'quvchi", admin: 'Administrator' };

// Yangi yaratilgan login/parollar — faqat bir marta ko'rsatiladi
function Credentials({ rows, onClose }) {
  const { t } = useApp();
  return (
    <Modal wide title={t('Login va parollar', 'Logins and passwords')} onClose={onClose}>
      <div className="notice">{t("Parollar faqat hozir ko'rinadi (bazada xeshlangan holda saqlanadi). Ro'yxatni yuklab oling yoki chop eting.", 'Passwords are shown only once. Download or print this list.')}</div>
      <div className="row no-print" style={{ marginBottom: 10 }}>
        <button className="btn primary" onClick={() => downloadCsv('loginlar.csv', ['F.I.Sh.', 'Guruh', 'Login', 'Parol'], rows.map((r) => [r.full_name, r.group_name || '', r.username, r.password]))}>{t('Excel (CSV) yuklab olish', 'Download Excel (CSV)')}</button>
        <button className="btn" onClick={() => window.print()}>{t('Chop etish', 'Print')}</button>
      </div>
      <div className="table-wrap">
        <table className="list">
          <thead><tr><th>#</th><th>F.I.Sh.</th><th>{t('Guruh', 'Group')}</th><th>Login</th><th>{t('Parol', 'Password')}</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><td>{i + 1}</td><td>{r.full_name}</td><td>{r.group_name}</td><td><code>{r.username}</code></td><td><code>{r.password}</code></td></tr>)}</tbody>
        </table>
      </div>
    </Modal>
  );
}

function UserForm({ user, groups, onClose, onSaved }) {
  const { t } = useApp();
  const [f, setF] = useState(user || { full_name: '', username: '', password: '', role: 'student', group_id: '' });
  const [err, setErr] = useState(null);
  const up = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const save = async (e) => {
    e.preventDefault();
    try {
      if (user) onSaved(await api('/users/' + user.id, { method: 'PUT', body: { ...f, group_id: f.group_id || null, active: !!f.active } }), null);
      else onSaved(null, await api('/users', { method: 'POST', body: { ...f, group_id: f.group_id || null } }));
    } catch (e2) {
      setErr(e2.message);
    }
  };
  return (
    <Modal title={user ? t('Foydalanuvchini tahrirlash', 'Edit user') : t('Yangi foydalanuvchi', 'New user')} onClose={onClose}>
      <form onSubmit={save} className="stack">
        <div className="form">
          <Field label="F.I.Sh." wide><input required autoFocus value={f.full_name} onChange={(e) => up('full_name', e.target.value)} /></Field>
          <Field label={t('Rol', 'Role')}><select value={f.role} onChange={(e) => up('role', e.target.value)}>{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          {f.role === 'student' && (
            <Field label={t('Guruh', 'Group')}><select value={f.group_id || ''} onChange={(e) => up('group_id', e.target.value)}><option value="">—</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
          )}
          <Field label={user ? 'Login' : t("Login (bo'sh qolsa avtomatik)", 'Login (auto if empty)')}><input value={f.username} onChange={(e) => up('username', e.target.value)} /></Field>
          {!user && <Field label={t("Parol (bo'sh qolsa avtomatik)", 'Password (auto if empty)')}><input value={f.password} onChange={(e) => up('password', e.target.value)} /></Field>}
        </div>
        {user && <label><input type="checkbox" checked={!!f.active} onChange={(e) => up('active', e.target.checked ? 1 : 0)} /> {t('Faol (tizimga kira oladi)', 'Active (can sign in)')}</label>}
        {err && <p className="error">{err}</p>}
        <div className="row end"><button type="button" className="btn" onClick={onClose}>{t('Bekor qilish', 'Cancel')}</button><button className="btn primary">{t('Saqlash', 'Save')}</button></div>
      </form>
    </Modal>
  );
}

function ImportForm({ groups, onClose, onDone }) {
  const { t } = useApp();
  const [file, setFile] = useState(null);
  const [role, setRole] = useState('student');
  const [gid, setGid] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const form = new FormData();
    form.append('file', file);
    form.append('role', role);
    if (gid) form.append('group_id', gid);
    try {
      onDone((await api('/users/import', { method: 'POST', form })).created);
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };
  return (
    <Modal title={t('Excel / CSV dan ommaviy yaratish', 'Bulk create from Excel / CSV')} onClose={onClose}>
      <form onSubmit={go} className="stack">
        <div className="hint">
          {t("Fayl ustunlari: ", 'File columns: ')}<b>F.I.Sh.</b>, <b>Guruh</b> {t("(ixtiyoriy), ", '(optional), ')}<b>Login</b> {t('(ixtiyoriy), ', '(optional), ')}<b>Parol</b> {t("(ixtiyoriy). Birinchi qator — sarlavha. Login va parol berilmasa, avtomatik yaratiladi. Faylda ko'rsatilgan guruh mavjud bo'lmasa, yangi guruh ochiladi.", '(optional). First row is the header. Missing logins and passwords are generated. Unknown groups are created.')}
          {' '}<button type="button" className="btn link" onClick={() => downloadCsv('namuna.csv', ['F.I.Sh.', 'Guruh'], [['Aliyev Vali', '10-A'], ['Karimova Nodira', '10-A']])}>{t('Namuna fayl', 'Sample file')}</button>
        </div>
        <input type="file" required accept=".xlsx,.csv,.txt" onChange={(e) => setFile(e.target.files[0])} />
        <div className="form">
          <Field label={t('Rol', 'Role')}><select value={role} onChange={(e) => setRole(e.target.value)}><option value="student">{ROLE.student}</option><option value="admin">{ROLE.admin}</option></select></Field>
          {role === 'student' && (
            <Field label={t("Guruh (faylda ko'rsatilmaganlar uchun)", 'Group (when not in the file)')}><select value={gid} onChange={(e) => setGid(e.target.value)}><option value="">—</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
          )}
        </div>
        {err && <p className="error">{err}</p>}
        <div className="row end"><button type="button" className="btn" onClick={onClose}>{t('Bekor qilish', 'Cancel')}</button><button className="btn primary" disabled={!file || busy}>{t('Yaratish', 'Create')}</button></div>
      </form>
    </Modal>
  );
}

export function Users() {
  const { t, user: me } = useApp();
  const [role, setRole] = useState('student');
  const [gid, setGid] = useState('');
  const { data: groups, reload: reloadGroups } = useLoad('/groups');
  const { data, error, reload } = useLoad(`/users?role=${role}${gid && role === 'student' ? `&group_id=${gid}` : ''}`, [role, gid]);
  const [form, setForm] = useState(null);
  const [imp, setImp] = useState(false);
  const [creds, setCreds] = useState(null);
  const [q, setQ] = useState('');

  const reset = async (u) => {
    if (!window.confirm(t(`${u.full_name} uchun yangi parol yaratilsinmi? Eski parol ishlamay qoladi.`, `Generate a new password for ${u.full_name}?`))) return;
    const r = await api(`/users/${u.id}/reset`, { method: 'POST' });
    setCreds([{ ...r, group_name: u.group_name }]);
  };
  const resetAll = async () => {
    const list = rows.filter((u) => u.active);
    if (!list.length || !window.confirm(t(`Ro'yxatdagi ${list.length} ta foydalanuvchining paroli yangilansinmi? Eski parollar ishlamay qoladi.`, `Reset passwords for ${list.length} users in the list?`))) return;
    const out = [];
    for (const u of list) out.push({ ...(await api(`/users/${u.id}/reset`, { method: 'POST' })), group_name: u.group_name });
    setCreds(out);
  };
  const del = async (u) => {
    if (!window.confirm(t(`${u.full_name} o'chirilsinmi? (Natijalari bo'lsa, hisob faqat bloklanadi.)`, `Delete ${u.full_name}? (Accounts with results are only deactivated.)`))) return;
    try {
      await api(`/users/${u.id}`, { method: 'DELETE' });
      reload();
    } catch (e) {
      window.alert(e.message);
    }
  };
  const rows = (data || []).filter((u) => !q || (u.full_name + ' ' + u.username).toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <div className="head">
        <div className="grow"><h1>{t('Foydalanuvchilar', 'Users')}</h1><p className="lead">{t("O'quvchilar va administratorlar hisoblari. O'quvchi mockni ko'rishi uchun guruhga biriktirilgan bo'lishi kerak.", "Student and administrator accounts. A student must be in a group to see mocks.")}</p></div>
        <button className="btn" onClick={() => setImp(true)}>⇪ {t('Excel / CSV dan yuklash', 'Import from Excel / CSV')}</button>
        <button className="btn primary" onClick={() => setForm({})}>+ {t("Qo'shish", 'Add')}</button>
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <select value={role} onChange={(e) => setRole(e.target.value)}>{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        {role === 'student' && <select value={gid} onChange={(e) => setGid(e.target.value)}><option value="">{t('Barcha guruhlar', 'All groups')}</option>{(groups || []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>}
        <input placeholder={t('Qidirish…', 'Search…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="muted">{rows.length} {t('ta', 'users')}</span>
        <span className="grow" />
        {role === 'student' && gid && <button className="btn sm" onClick={resetAll}>{t("Guruh parollarini yangilab, ro'yxat olish", 'Reset group passwords and get the list')}</button>}
      </div>
      {error && <p className="error">{error}</p>}
      <div className="card table-wrap">
        <table className="list">
          <thead><tr><th>F.I.Sh.</th><th>Login</th>{role === 'student' && <th>{t('Guruh', 'Group')}</th>}<th>{t('Holat', 'Status')}</th><th /></tr></thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td>{u.full_name}</td><td><code>{u.username}</code></td>{role === 'student' && <td>{u.group_name || <span className="muted">—</span>}</td>}
                <td>{u.active ? <span className="tag ok">{t('Faol', 'Active')}</span> : <span className="tag bad">{t('Bloklangan', 'Blocked')}</span>}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button className="btn sm" onClick={() => setForm(u)}>{t('Tahrirlash', 'Edit')}</button>{' '}
                  <button className="btn sm" onClick={() => reset(u)}>{t('Yangi parol', 'New password')}</button>{' '}
                  {u.id !== me.id && <button className="btn sm danger" onClick={() => del(u)}>✕</button>}
                </td>
              </tr>
            ))}
            {data && !rows.length && <tr><td colSpan={5} className="muted">{t("Ro'yxat bo'sh", 'Nothing here')}</td></tr>}
          </tbody>
        </table>
      </div>
      {form && <UserForm user={form.id ? form : null} groups={groups || []} onClose={() => setForm(null)} onSaved={(_, created) => (setForm(null), reload(), created && setCreds([created]))} />}
      {imp && <ImportForm groups={groups || []} onClose={() => setImp(false)} onDone={(created) => (setImp(false), setCreds(created), reload(), reloadGroups())} />}
      {creds && <Credentials rows={creds} onClose={() => setCreds(null)} />}
    </>
  );
}

export function Groups() {
  const { t } = useApp();
  const { data, error, reload } = useLoad('/groups');
  const [form, setForm] = useState(null);
  const [err, setErr] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    try {
      await api(form.id ? `/groups/${form.id}` : '/groups', { method: form.id ? 'PUT' : 'POST', body: { name: form.name, teacher_id: form.teacher_id || null } });
      setForm(null);
      reload();
    } catch (e2) {
      setErr(e2.message);
    }
  };
  const del = async (g) => {
    if (!window.confirm(t(`"${g.name}" guruhi o'chirilsinmi?`, `Delete group "${g.name}"?`))) return;
    try {
      await api(`/groups/${g.id}`, { method: 'DELETE' });
      reload();
    } catch (e) {
      window.alert(e.message);
    }
  };
  return (
    <>
      <div className="head"><div className="grow"><h1>{t('Guruhlar', 'Groups')}</h1><p className="lead">{t("Sinf yoki o'quv guruhlari. Mock sessiyasi butun guruhga tayinlanadi.", "Classes or study groups. A mock session is assigned to a whole group.")}</p></div><button className="btn primary" onClick={() => (setErr(null), setForm({ name: '', teacher_id: '' }))}>+ {t("Qo'shish", 'Add')}</button></div>
      {error && <p className="error">{error}</p>}
      <div className="card table-wrap">
        <table className="list">
          <thead><tr><th>{t('Guruh', 'Group')}</th><th>{t("O'quvchilar", 'Students')}</th><th /></tr></thead>
          <tbody>
            {(data || []).map((g) => (
              <tr key={g.id}>
                <td><b>{g.name}</b></td><td>{g.students}</td>
                <td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => (setErr(null), setForm(g))}>{t('Tahrirlash', 'Edit')}</button> <button className="btn sm danger" onClick={() => del(g)}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {form && (
        <Modal title={form.id ? t('Guruhni tahrirlash', 'Edit group') : t('Yangi guruh', 'New group')} onClose={() => setForm(null)}>
          <form onSubmit={save} className="stack">
            <Field label={t('Nomi', 'Name')}><input required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            {err && <p className="error">{err}</p>}
            <button className="btn primary">{t('Saqlash', 'Save')}</button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function BandTable() {
  const { t } = useApp();
  const { data } = useLoad('/settings/bands');
  const [rows, setRows] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    if (!data) return;
    // band bo'yicha birlashtirilgan jadval
    const bands = [...new Set([...data.listening, ...data.reading].map((x) => x[1]))].sort((a, b) => b - a);
    const find = (tbl, b) => tbl.find((x) => x[1] === b)?.[0] ?? '';
    setRows(bands.map((b) => ({ band: b, l: find(data.listening, b), r: find(data.reading, b) })));
  }, [data]);
  if (!rows) return <p className="muted">…</p>;
  const up = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async () => {
    const tbl = (k) => rows.filter((r) => r[k] !== '' && r.band !== '').map((r) => [+r[k], +r.band]);
    try {
      await api('/settings/bands', { method: 'PUT', body: { listening: tbl('l'), reading: tbl('r') } });
      setMsg({ ok: true, text: t('Saqlandi', 'Saved') });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    }
  };
  return (
    <>
      <div className="head"><h1>{t('Band jadvali (Listening / Reading)', 'Band table (Listening / Reading)')}</h1></div>
      <div className="card" style={{ maxWidth: 560 }}>
        <p className="hint">{t("Har bir band uchun eng kam to'g'ri javoblar soni (40 tadan). Yangi qiymatlar keyingi topshirilgan ishlarga qo'llanadi.", 'Minimum number of correct answers (out of 40) for each band. New values apply to future submissions.')}</p>
        <table className="list">
          <thead><tr><th>Band</th><th>Listening ≥</th><th>Academic Reading ≥</th><th /></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td><input type="number" step="0.5" min="0" max="9" style={{ width: 80 }} value={r.band} onChange={(e) => up(i, 'band', e.target.value)} /></td>
                <td><input type="number" min="0" max="40" style={{ width: 80 }} value={r.l} onChange={(e) => up(i, 'l', e.target.value)} /></td>
                <td><input type="number" min="0" max="40" style={{ width: 80 }} value={r.r} onChange={(e) => up(i, 'r', e.target.value)} /></td>
                <td><button className="btn sm link" onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn" onClick={() => setRows([...rows, { band: '', l: '', r: '' }])}>+ {t('Qator', 'Row')}</button>
          <button className="btn primary" onClick={save}>{t('Saqlash', 'Save')}</button>
          {msg && <span className={msg.ok ? 'okc' : 'error'}>{msg.text}</span>}
        </div>
      </div>
    </>
  );
}
