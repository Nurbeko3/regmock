import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, media } from '../api.js';
import { Shell } from './Shell.jsx';
import { Intro } from './Exam.jsx';
import { goFullscreen } from './useExam.js';
import { Rich } from '../rich.jsx';

const CUE_INTRO = 'Now I am going to give you a topic. You have one minute to prepare. Then please talk about it for one to two minutes.';

export function speakingSteps(content) {
  const out = [];
  for (const p of content?.parts || []) {
    if (p.type === 2) out.push({ part: 2, cue: p.cue || '', audio: p.audio, prep: Number(p.prepSec) || 60, max: Number(p.speakSec) || 120 });
    else for (const q of p.questions || []) if (q.text) out.push({ part: p.type, text: q.text, audio: q.audio, max: p.type === 1 ? 45 : 75 });
  }
  return out;
}

// Imtihonchi savoli: yuklangan audio bo'lsa o'sha, bo'lmasa brauzer nutq sintezatori
function speak(audioId, text, done) {
  let finished = false;
  const fin = () => {
    if (!finished) (finished = true), done();
  };
  if (audioId) {
    const a = new Audio(media(audioId));
    a.onended = fin;
    a.onerror = fin;
    a.play().catch(fin);
    return () => ((finished = true), a.pause());
  }
  if ('speechSynthesis' in window && text) {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-GB';
    u.rate = 0.95;
    u.onend = fin;
    u.onerror = fin;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    const guard = setTimeout(fin, 4000 + text.length * 90);
    return () => ((finished = true), clearTimeout(guard), speechSynthesis.cancel());
  }
  const t = setTimeout(fin, 2500);
  return () => ((finished = true), clearTimeout(t));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default function Speaking({ data, ex, code, candidate }) {
  const steps = useMemo(() => speakingSteps(data.content), [data.content]);
  const [stream, setStream] = useState(null);
  const [micErr, setMicErr] = useState(null);
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const [i, setI] = useState(0);
  const [stage, setStage] = useState('ask'); // ask | prep | answer | finish
  const [left, setLeft] = useState(0);
  const [pending, setPending] = useState(0);
  const skip = useRef(null);

  const askMic = async () => {
    setMicErr(null);
    try {
      setStream(await navigator.mediaDevices.getUserMedia({ audio: true }));
    } catch {
      setMicErr('Microphone access was denied. Allow the microphone in your browser and try again.');
    }
  };
  // Mikrofon darajasini ko'rsatish
  useEffect(() => {
    if (!stream) return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const iv = setInterval(() => {
      an.getByteTimeDomainData(buf);
      let peak = 0;
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      const l = Math.min(1, peak / 60);
      setLevel(l);
      if (l > 0.25) setHeard(true);
    }, 100);
    return () => {
      clearInterval(iv);
      ctx.close();
    };
  }, [stream]);
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);

  const running = ex.att?.status === 'in_progress' && !!stream;

  // Sahifa yangilansa, yozib olinmagan birinchi savoldan davom etadi
  useEffect(() => {
    if (!ex.att?.id && !ex.preview) return;
    const rec = new Set(ex.att?.recorded || []);
    let k = 0;
    while (k < steps.length && rec.has(k)) k++;
    setI(k);
    setStage(k >= steps.length ? 'finish' : 'ask');
  }, [ex.att?.id]); // eslint-disable-line

  const uploadRec = async (idx, st, blob, dur) => {
    if (ex.preview || !blob.size) return;
    setPending((p) => p + 1);
    for (;;) {
      try {
        const form = new FormData();
        form.append('part', st.part);
        form.append('idx', idx);
        form.append('duration', dur.toFixed(1));
        form.append('label', st.text || 'Part 2 — long turn');
        form.append('file', blob, `rec-${idx}.webm`);
        await api(`/my/attempts/${ex.att.id}/recording`, { method: 'POST', form });
        break;
      } catch (e) {
        if (e.status && e.status < 500) break;
        await sleep(3000);
      }
    }
    setPending((p) => p - 1);
  };

  useEffect(() => {
    if (!running || stage === 'finish' || i >= steps.length) return;
    const st = steps[i];
    if (stage === 'ask') return speak(st.audio, st.cue ? CUE_INTRO : st.text, () => setStage(st.cue ? 'prep' : 'answer'));

    const total = stage === 'prep' ? st.prep : st.max;
    const t0 = Date.now();
    setLeft(total);
    let rec = null;
    if (stage === 'answer') {
      const chunks = [];
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => uploadRec(i, st, new Blob(chunks, { type: rec.mimeType || 'audio/webm' }), (Date.now() - t0) / 1000);
      rec.start();
    }
    const advance = () => {
      if (stage === 'prep') setStage('answer');
      else if (i + 1 < steps.length) (setI(i + 1), setStage('ask'));
      else setStage('finish');
    };
    skip.current = advance;
    const iv = setInterval(() => {
      const l = total - (Date.now() - t0) / 1000;
      setLeft(Math.max(0, l));
      if (l <= 0) advance();
    }, 250);
    return () => {
      clearInterval(iv);
      skip.current = null;
      if (rec && rec.state !== 'inactive') rec.stop();
    };
  }, [running, i, stage]); // eslint-disable-line

  // Hamma yozuvlar yuklangach topshiriladi
  useEffect(() => {
    if (running && stage === 'finish' && pending === 0 && !ex.preview) {
      const t = setTimeout(() => ex.submit(), 600);
      return () => clearTimeout(t);
    }
  }, [running, stage, pending]); // eslint-disable-line

  if (!running) {
    const resume = ex.att?.status === 'in_progress';
    return (
      <Intro
        title="Speaking"
        resume={resume}
        ready={!!stream}
        lines={['Part 1: short questions about familiar topics.', 'Part 2: you get a topic card, 1 minute to prepare and up to 2 minutes to speak.', 'Part 3: discussion questions.', 'Your answers are recorded for your teacher. Each question is asked once.']}
        onStart={async () => {
          if (!ex.preview) goFullscreen();
          if (!resume) await ex.start(code);
        }}
      >
        <div className="soundcheck">
          <b>Microphone check</b>
          {!stream ? (
            <p><button className="btn" onClick={askMic}>🎤 Allow microphone</button></p>
          ) : (
            <>
              <p>Say a few words. The bar should move when you speak.</p>
              <div className="meter"><div style={{ width: level * 100 + '%' }} /></div>
              <p className="muted">{heard ? '✓ We can hear you.' : 'Waiting for your voice…'}</p>
            </>
          )}
          {micErr && <p className="error">{micErr}</p>}
        </div>
      </Intro>
    );
  }

  const st = steps[Math.min(i, steps.length - 1)] || {};
  const secs = Math.ceil(left);
  return (
    <Shell ex={{ ...ex, remaining: null }} title="Speaking" candidate={candidate} canSubmit={ex.preview}>
      <div className="single-pane speaking">
        {stage === 'finish' ? (
          <div className="speak-card">
            <h3>End of the speaking test</h3>
            <p>{ex.preview ? 'Preview finished.' : pending > 0 ? 'Uploading your recordings… please wait.' : 'Submitting…'}</p>
          </div>
        ) : (
          <div className="speak-card">
            <div className="muted">Part {st.part} · Question {i + 1} of {steps.length}</div>
            {st.cue ? <Rich className="cue" text={st.cue} /> : <h3>{st.text}</h3>}
            {stage === 'ask' && <p className="speak-state">🔈 The examiner is speaking…</p>}
            {stage === 'prep' && (
              <>
                <p className="speak-state">Preparation time: <b>{secs}s</b></p>
                <textarea className="notes" rows={5} placeholder="You can make notes here…" value={ex.extra.notes || ''} onChange={(e) => ex.setExtra('notes', e.target.value)} spellCheck={false} data-allow-clip />
                <p><button className="btn" onClick={() => skip.current?.()}>Start speaking now</button></p>
              </>
            )}
            {stage === 'answer' && (
              <>
                <p className="speak-state rec">● Recording — speak now. Time left: <b>{secs}s</b></p>
                <div className="meter"><div style={{ width: level * 100 + '%' }} /></div>
                {st.cue && ex.extra.notes && <pre className="notes-view">{ex.extra.notes}</pre>}
                <p><button className="btn primary" onClick={() => skip.current?.()}>{i + 1 < steps.length ? 'Next question →' : 'Finish'}</button></p>
              </>
            )}
          </div>
        )}
      </div>
    </Shell>
  );
}
