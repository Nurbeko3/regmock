import React, { useEffect, useRef, useState } from 'react';
import { media } from '../api.js';
import { Shell, QuestionNav } from './Shell.jsx';
import { GroupView } from './Questions.jsx';
import { Intro } from './Exam.jsx';
import { goFullscreen } from './useExam.js';
import { walk } from '../shared-link.js';

export default function Listening({ data, ex, code, candidate }) {
  const content = data.content;
  const parts = content.parts || [];
  const [urls, setUrls] = useState(null);
  const [loaded, setLoaded] = useState(0);
  const [loadErr, setLoadErr] = useState(null);
  const [vol, setVol] = useState(0.8);
  const [unlocked, setUnlocked] = useState(false); // brauzer ovoz chiqarishi uchun foydalanuvchi bosishi shart
  const [part, setPart] = useState(0);
  const [current, setCurrent] = useState(null);
  const [audioDone, setAudioDone] = useState(false);
  const audio = useRef(null);
  const cur = useRef(-1);
  const free = ex.preview || (!ex.full && !!data.session.allow_replay); // mashq: audio boshqaruvi ochiq
  const withAudio = parts.filter((p) => p.audio).length;

  // Audio test boshlanishidan oldin to'liq yuklab olinadi
  useEffect(() => {
    let dead = false;
    const made = [];
    (async () => {
      try {
        // Barcha partlar bir vaqtda yuklanadi (ketma-ket yuklash 4 baravargacha sekinroq edi)
        const u = await Promise.all(
          parts.map(async (p) => {
            if (!p.audio) return null;
            const r = await fetch(media(p.audio), { credentials: 'same-origin' });
            if (!r.ok) throw new Error('Audio could not be loaded');
            const url = URL.createObjectURL(await r.blob());
            made.push(url);
            if (!dead) setLoaded(made.length);
            return url;
          })
        );
        if (!dead) setUrls(u);
      } catch (e) {
        if (!dead) setLoadErr(e.message);
      }
    })();
    return () => {
      dead = true;
      made.forEach((x) => URL.revokeObjectURL(x));
    };
  }, []); // eslint-disable-line

  useEffect(() => {
    if (audio.current) audio.current.volume = vol;
  }, [vol, unlocked, part]);

  const running = ex.att?.status === 'in_progress' && unlocked && !!urls;

  // Audio server vaqtiga bog'langan: sahifa yangilansa ham kerakli joyidan davom etadi, pauza va qaytarish yo'q
  useEffect(() => {
    if (!running || free) return;
    const durs = parts.map((p) => Number(p.audioDuration) || 0);
    const a = audio.current;
    const tick = () => {
      const el = (ex.now() - ex.att.started_at) / 1000;
      let acc = 0, idx = -1, off = 0;
      for (let i = 0; i < durs.length; i++) {
        if (urls[i] && el < acc + durs[i]) {
          idx = i;
          off = el - acc;
          break;
        }
        acc += durs[i];
      }
      if (idx < 0) {
        if (!a.paused) a.pause();
        setAudioDone(true);
        return;
      }
      if (cur.current !== idx) {
        cur.current = idx;
        a.src = urls[idx];
        a.currentTime = Math.max(0, off);
        setPart(idx);
      } else if (a.readyState > 0 && !a.ended && Math.abs(a.currentTime - off) > 2.5) a.currentTime = off;
      if (a.paused && !a.ended) a.play().catch(() => {});
    };
    tick();
    const iv = setInterval(tick, 500);
    return () => {
      clearInterval(iv);
      a.pause();
    };
  }, [running, free]); // eslint-disable-line

  const beep = () => {
    const c = new (window.AudioContext || window.webkitAudioContext)();
    const o = c.createOscillator(), g = c.createGain();
    g.gain.value = vol * 0.3;
    o.connect(g).connect(c.destination);
    o.frequency.value = 440;
    o.start();
    o.stop(c.currentTime + 1.2);
    setTimeout(() => c.close(), 1600);
  };

  if (!running) {
    const resume = ex.att?.status === 'in_progress';
    return (
      <Intro
        title="Listening"
        resume={resume}
        ready={!!urls}
        lines={resume ? ['The recording continues from the current point. It cannot be paused or replayed.'] : [
          'There are 4 parts. You will hear each recording ONCE only.',
          'You can answer and change your answers while you listen.',
          'After the last recording you have 2 minutes to check your answers.',
        ]}
        onStart={async () => {
          if (!ex.preview) goFullscreen();
          if (!resume) await ex.start(code);
          setUnlocked(true);
        }}
      >
        <div className="soundcheck">
          <b>Sound check</b>
          <p>Put on your headphones and click “Play sound”. Adjust the volume until you can hear it clearly.</p>
          <div className="row">
            <button className="btn" onClick={beep}>▶ Play sound</button>
            <input type="range" min="0" max="1" step="0.05" value={vol} onChange={(e) => setVol(+e.target.value)} />
          </div>
          <p className="muted">{loadErr ? <span className="error">{loadErr}</span> : urls ? (withAudio ? 'Audio is ready.' : 'No audio in this test.') : `Loading audio… ${loaded} / ${withAudio}`}</p>
        </div>
      </Intro>
    );
  }

  const entries = walk(content).filter((e) => e.pi === part);
  const status = free ? null : audioDone ? 'Recording finished — check your answers' : `Recording is playing — Part ${cur.current + 1}`;
  return (
    <Shell
      ex={ex}
      title="Listening"
      candidate={candidate}
      canSubmit={free || audioDone || !ex.full}
      tools={
        <>
          {status && <span className="audio-status">{status}</span>}
          <label className="volume" title="Volume">🔊 <input type="range" min="0" max="1" step="0.05" value={vol} onChange={(e) => setVol(+e.target.value)} /></label>
        </>
      }
      footer={
        <QuestionNav content={content} answers={ex.answers} flags={ex.extra.flags} part={part} setPart={setPart} current={current} setCurrent={setCurrent}
          onFlag={(n, v) => ex.setExtra('flags', (f) => ({ ...f, [n]: v }))} />
      }
    >
      <div className="single-pane">
        <div className="part-head">
          <b>{parts[part]?.title || `Part ${part + 1}`}</b>
          {free && urls[part] ? <audio ref={audio} key={part} src={urls[part]} controls /> : null}
        </div>
        {!free && <audio ref={audio} />}
        {entries.map((e) => (
          <GroupView key={e.group.id || e.from} entry={e} answers={ex.answers} setAnswer={ex.setAnswer} current={current} onFocusQ={setCurrent} />
        ))}
      </div>
    </Shell>
  );
}
