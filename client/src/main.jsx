import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import './styles.css';
import { AppProvider, useApp } from './ctx.jsx';
import { api } from './api.js';
import { Modal, Field } from './ui.jsx';
import Exam from './exam/Exam.jsx';
import StudentHome from './pages/StudentHome.jsx';
import Result from './pages/Result.jsx';
import Sessions from './pages/Sessions.jsx';
import Dashboard from './pages/Dashboard.jsx';
import SessionDetail from './pages/SessionDetail.jsx';
import { Queue, Grade } from './pages/Grading.jsx';
import Reports from './pages/Reports.jsx';
import { Users, Groups, BandTable } from './pages/Admin.jsx';
import Tests from './pages/Tests.jsx';
import TestEditor from './pages/TestEditor.jsx';

function Login() {
  const { setUser, t, lang, setLang } = useApp();
  const [f, setF] = useState({ username: '', password: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api('/login', { method: 'POST', body: f });
      setUser(await api('/me'));
    } catch (e2) {
      setErr(e2.message);
    }
    setBusy(false);
  };
  return (
    <div className="center-screen">
      <form className="card login" onSubmit={submit}>
        <h1>IELTS Mock</h1>
        <p className="muted">{t('Computer-delivered IELTS mock platformasi', 'Computer-delivered IELTS mock platform')}</p>
        <Field label="Login"><input autoFocus autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field>
        <Field label={t('Parol', 'Password')}><input type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        {err && <p className="error">{err}</p>}
        <div className="row">
          <button className="btn primary" disabled={busy}>{busy ? t('Kirilmoqda…', 'Signing in…') : t('Kirish', 'Sign in')}</button>
          <span className="grow" />
          <button type="button" className="btn link" onClick={() => setLang(lang === 'uz' ? 'en' : 'uz')}>{lang === 'uz' ? 'English' : "O'zbekcha"}</button>
        </div>
        <p className="hint" style={{ margin: '16px 0 0' }}>{t("Login va parolni o'qituvchingiz yoki administrator beradi. Parolni unutgan bo'lsangiz, ularga murojaat qiling.", 'Your teacher or administrator gives you the login and password. Ask them if you forget it.')}</p>
      </form>
    </div>
  );
}

function PasswordDialog({ onClose }) {
  const { t } = useApp();
  const [f, setF] = useState({ old: '', next: '' });
  const [msg, setMsg] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    try {
      await api('/password', { method: 'POST', body: f });
      onClose();
    } catch (e2) {
      setMsg(e2.message);
    }
  };
  return (
    <Modal title={t("Parolni o'zgartirish", 'Change password')} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label={t('Joriy parol', 'Current password')}><input type="password" value={f.old} onChange={(e) => setF({ ...f, old: e.target.value })} /></Field>
        <Field label={t('Yangi parol (kamida 6 belgi)', 'New password (min 6 characters)')}><input type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
        {msg && <p className="error">{msg}</p>}
        <button className="btn primary">{t('Saqlash', 'Save')}</button>
      </form>
    </Modal>
  );
}

const MENU = {
  student: [['/', 'Mocklar', 'Mocks']],
  admin: [['/', 'Bosh sahifa', 'Home'], ['/content', 'Testlar', 'Tests'], ['/groups', 'Guruhlar', 'Groups'], ['/users', 'Foydalanuvchilar', 'Users'], ['/sessions', 'Sessiyalar', 'Sessions'], ['/grading', 'Baholash', 'Marking'], ['/reports', 'Hisobotlar', 'Reports'], ['/bands', 'Band jadvali', 'Band table']],
};

function Layout() {
  const { user, t, lang, setLang, logout } = useApp();
  const [pw, setPw] = useState(false);
  return (
    <>
      <nav className="topbar no-print">
        <span className="logo">IELTS Mock</span>
        {MENU[user.role].map(([to, uz, en]) => <NavLink key={to} to={to} end={to === '/'} className="nav">{t(uz, en)}</NavLink>)}
        <span className="grow" />
        <span style={{ color: '#c9d1dc', fontSize: 14, whiteSpace: 'nowrap' }}>{user.full_name}{user.group_name ? ` · ${user.group_name}` : ''}</span>
        <button className="btn sm" onClick={() => setLang(lang === 'uz' ? 'en' : 'uz')}>{lang === 'uz' ? 'EN' : 'UZ'}</button>
        <button className="btn sm" onClick={() => setPw(true)}>{t('Parol', 'Password')}</button>
        <button className="btn sm" onClick={logout}>{t('Chiqish', 'Sign out')}</button>
      </nav>
      <div className="page"><Outlet /></div>
      {pw && <PasswordDialog onClose={() => setPw(false)} />}
    </>
  );
}

function App() {
  const { user } = useApp();
  if (user === undefined) return <div className="center-screen muted">Yuklanmoqda…</div>;
  if (!user) return <Login />;
  const role = user.role;
  const staff = role === 'admin';
  return (
    <Routes>
      {role === 'student' && <Route path="/exam/:sid/:skill" element={<Exam />} />}
      {role !== 'student' && <Route path="/preview/:tid/:skill" element={<Exam previewMode />} />}
      <Route element={<Layout />}>
        {role === 'student' && (
          <>
            <Route path="/" element={<StudentHome />} />
            <Route path="/results/:sid" element={<Result />} />
          </>
        )}
        {staff && (
          <>
            <Route path="/" element={<Dashboard />} />
            <Route path="/sessions" element={<Sessions />} />
            <Route path="/sessions/:id" element={<SessionDetail />} />
            <Route path="/grading" element={<Queue />} />
            <Route path="/grading/:id" element={<Grade />} />
            <Route path="/reports" element={<Reports />} />
          </>
        )}
        {role === 'admin' && (
          <>
            <Route path="/users" element={<Users />} />
            <Route path="/groups" element={<Groups />} />
            <Route path="/bands" element={<BandTable />} />
          </>
        )}
        {role !== 'student' && (
          <>
            <Route path="/content" element={<Tests />} />
            <Route path="/content/tests/:id" element={<TestEditor />} />
          </>
        )}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AppProvider>
      <App />
    </AppProvider>
  </BrowserRouter>
);
