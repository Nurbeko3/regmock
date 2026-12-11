import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../ctx.jsx';
import { useExam, goFullscreen } from './useExam.js';
import Listening from './Listening.jsx';
import Reading from './Reading.jsx';
import Writing from './Writing.jsx';
import Speaking from './Speaking.jsx';
import { SKILL_LABEL } from '../shared-link.js';

const COMP = { listening: Listening, reading: Reading, writing: Writing, speaking: Speaking };

export function Center({ children }) {
  return <div className="center-screen"><div className="card narrow">{children}</div></div>;
}

// Boshlashdan oldingi ekran
export function Intro({ title, lines = [], ready = true, resume, onStart, children }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      await onStart();
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };
  return (
    <Center>
      <h2>{title}</h2>
      {lines.length > 0 && <ul className="plain">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
      {children}
      {err && <p className="error">{err}</p>}
      <button className="btn primary big" disabled={!ready || busy} onClick={go}>{resume ? 'Continue the test' : 'Start the test'}</button>
    </Center>
  );
}

export default function Exam({ previewMode }) {
  const { sid, tid, skill } = useParams();
  const nav = useNavigate();
  const { t } = useApp();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [needCode, setNeedCode] = useState(false);
  const [code, setCode] = useState('');

  const load = (c) => {
    setErr(null);
    api(previewMode ? `/tests/${tid}/preview/${skill}` : `/my/exam/${sid}/${skill}` + (c ? `?code=${encodeURIComponent(c)}` : ''))
      .then((d) => (setData(d), setNeedCode(false)))
      .catch((e) => {
        if (e.data?.needCode) (setNeedCode(true), c && setErr(t("Kirish kodi noto'g'ri", 'Wrong access code')));
        else setErr(e.message);
      });
  };
  useEffect(() => {
    setData(null);
    load(code);
  }, [sid, tid, skill]); // eslint-disable-line

  const home = () => (document.fullscreenElement && document.exitFullscreen?.(), nav(previewMode ? `/content/tests/${tid}` : '/'));

  if (needCode)
    return (
      <Center>
        <h2>{t('Kirish kodi', 'Access code')}</h2>
        <p>{t("O'qituvchi bergan kodni kiriting.", 'Enter the code given by your teacher.')}</p>
        <form onSubmit={(e) => (e.preventDefault(), load(code))} className="row">
          <input autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
          <button className="btn primary">{t('Davom etish', 'Continue')}</button>
        </form>
        {err && <p className="error">{err}</p>}
        <button className="btn link" onClick={home}>{t('Orqaga', 'Back')}</button>
      </Center>
    );
  if (err) return <Center><p className="error">{err}</p><button className="btn" onClick={home}>{t('Bosh sahifa', 'Home')}</button></Center>;
  if (!data) return <Center><p>{t('Yuklanmoqda…', 'Loading…')}</p></Center>;
  if (data.attempt?.status === 'submitted') return <Finished data={data} home={home} />;
  return <Runner key={`${sid}-${tid}-${skill}`} data={data} code={code} home={home} />;
}

function Finished({ data, home }) {
  const nav = useNavigate();
  const { t } = useApp();
  return (
    <Center>
      <h2>{SKILL_LABEL[data.skill]} — {t('topshirildi', 'submitted')}</h2>
      {data.next ? (
        <>
          <p>{t(`Keyingi qism: ${SKILL_LABEL[data.next]}. Tanaffus yo'q — tayyor bo'lsangiz davom eting.`, `Next section: ${SKILL_LABEL[data.next]}.`)}</p>
          <button className="btn primary big" onClick={() => (goFullscreen(), nav(`/exam/${data.session.id}/${data.next}`))}>{SKILL_LABEL[data.next]} →</button>
        </>
      ) : (
        <>
          <p>{t('Javoblaringiz qabul qilindi.', 'Your answers have been received.')}</p>
          <div className="row">
            <button className="btn primary" onClick={() => (document.fullscreenElement && document.exitFullscreen?.(), nav(`/results/${data.session.id}`))}>{t("Natijani ko'rish", 'View results')}</button>
            <button className="btn" onClick={home}>{t('Bosh sahifaga qaytish', 'Back to home')}</button>
          </div>
        </>
      )}
    </Center>
  );
}

function Runner({ data, code, home }) {
  const { user } = useApp();
  const nav = useNavigate();
  const [done, setDone] = useState(false);
  const ex = useExam(data, () => setDone(true));
  useEffect(() => {
    if (!done) return;
    if (data.preview) home();
    else if (!data.next) {
      // Oxirgi qism topshirilishi bilan natija sahifasi ochiladi
      if (document.fullscreenElement) document.exitFullscreen?.();
      nav(`/results/${data.session.id}`, { replace: true });
    }
  }, [done]); // eslint-disable-line
  if (done) return data.preview || !data.next ? null : <Finished data={{ ...data, attempt: { status: 'submitted' } }} home={home} />;
  const Comp = COMP[data.skill];
  return <Comp data={data} ex={ex} code={code} candidate={user.full_name} />;
}
