import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

// Imtihon holati: javoblar, avtosaqlash (har o'zgarishda + har 15 soniyada), oflayn navbat, server vaqtiga bog'langan taymer.
export function useExam(data, onDone) {
  const preview = !!data.preview;
  const full = data.session.mode === 'full' && !preview;
  const offset = useRef(data.now - Date.now()); // server soati bilan farq
  const now = useCallback(() => Date.now() + offset.current, []);

  const [att, setAtt] = useState(data.attempt);
  const [answers, setAnswers] = useState({});
  const [extra, setExtraState] = useState({});
  const [online, setOnline] = useState(true);
  const [remaining, setRemaining] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const state = useRef({ answers: {}, extra: {}, ts: 0, dirty: false, saving: false, closed: false });
  const key = att && att.id ? 'att:' + att.id : null;

  // Boshlash yoki davom ettirish: serverdagi va brauzerdagi nusxadan yangisini olamiz
  const adopt = useCallback((a) => {
    let ans = a.answers || {}, ex = a.extra || {}, ts = a.client_ts || 0, dirty = false;
    try {
      const local = JSON.parse(localStorage.getItem('att:' + a.id) || 'null');
      if (local && local.ts > ts) ({ answers: ans, extra: ex, ts } = local), (dirty = true);
    } catch {}
    state.current = { answers: ans, extra: ex, ts, dirty, saving: false, closed: false };
    setAnswers(ans);
    setExtraState(ex);
    setAtt(a);
  }, []);

  useEffect(() => {
    if (data.attempt?.status === 'in_progress') adopt(data.attempt);
  }, []); // eslint-disable-line

  const start = useCallback(
    async (code) => {
      if (preview) {
        const t = Date.now() + offset.current;
        adopt({ id: 0, status: 'in_progress', started_at: t, deadline_at: t + data.durationMs, answers: {}, extra: {}, client_ts: 0, recorded: [] });
        return;
      }
      const a = await api(`/my/exam/${data.session.id}/${data.skill}/start`, { method: 'POST', body: { code } });
      offset.current = a.now - Date.now();
      adopt(a);
    },
    [adopt, data, preview]
  );

  const save = useCallback(async () => {
    const s = state.current;
    if (preview || !key || !s.dirty || s.saving || s.closed) return;
    s.saving = true;
    const ts = s.ts;
    try {
      await api('/my/attempts/' + att.id, { method: 'PUT', body: { answers: s.answers, extra: s.extra, client_ts: ts } });
      if (s.ts === ts) s.dirty = false;
      setOnline(true);
    } catch (e) {
      if (e.status === 409) s.closed = true;
      else if (!e.status || e.status >= 500) setOnline(false);
    } finally {
      s.saving = false;
    }
  }, [att, key, preview]);

  const timer = useRef(null);
  const touch = useCallback(() => {
    const s = state.current;
    s.ts = Date.now();
    s.dirty = true;
    if (key) {
      try {
        localStorage.setItem(key, JSON.stringify({ answers: s.answers, extra: s.extra, ts: s.ts }));
      } catch {}
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(save, 1000);
  }, [key, save]);

  const setAnswer = useCallback(
    (n, v) => {
      const s = state.current;
      const next = { ...s.answers };
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) delete next[n];
      else next[n] = v;
      s.answers = next;
      setAnswers(next);
      touch();
    },
    [touch]
  );
  const setExtra = useCallback(
    (k, v) => {
      const s = state.current;
      s.extra = { ...s.extra, [k]: typeof v === 'function' ? v(s.extra[k]) : v };
      setExtraState(s.extra);
      touch();
    },
    [touch]
  );

  useEffect(() => {
    if (!key) return;
    const iv = setInterval(save, 15000);
    const on = () => save();
    window.addEventListener('online', on);
    return () => {
      clearInterval(iv);
      window.removeEventListener('online', on);
    };
  }, [key, save]);

  // Topshirish: internet bo'lmasa, ulanmaguncha qayta urinadi (javoblar brauzerda saqlanib turadi)
  const submit = useCallback(async () => {
    if (state.current.submitting) return;
    state.current.submitting = true;
    setSubmitting(true);
    if (preview) return onDone();
    const s = state.current;
    for (;;) {
      try {
        await api(`/my/attempts/${att.id}/submit`, { method: 'POST', body: { answers: s.answers, extra: s.extra, client_ts: s.ts || Date.now() } });
        break;
      } catch (e) {
        if (e.status && e.status < 500) break;
        setOnline(false);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
    try {
      localStorage.removeItem(key);
    } catch {}
    onDone();
  }, [att, key, onDone, preview]);

  // Taymer
  const running = att?.status === 'in_progress';
  useEffect(() => {
    if (!running) return;
    const tick = () => setRemaining(att.deadline_at - now());
    tick();
    const iv = setInterval(tick, 500);
    return () => clearInterval(iv);
  }, [running, att, now]);
  useEffect(() => {
    if (running && full && remaining != null && remaining <= 0) submit();
  }, [running, full, remaining, submit]);

  // Nazorat: boshqa tabga o'tish va to'liq ekrandan chiqish log qilinadi; nusxalash va chop etish cheklangan
  useEffect(() => {
    if (!running) return;
    const log = (type) => !preview && api(`/my/attempts/${att.id}/event`, { method: 'POST', body: { type } }).catch(() => {});
    const vis = () => document.hidden && log('blur');
    const fs = () => !document.fullscreenElement && log('fs_exit');
    const clip = (e) => !e.target.closest?.('[data-allow-clip]') && e.preventDefault();
    const ctx = (e) => e.preventDefault();
    const keys = (e) => (e.ctrlKey || e.metaKey) && ['p', 's', 'u'].includes(e.key.toLowerCase()) && e.preventDefault();
    document.addEventListener('visibilitychange', vis);
    document.addEventListener('fullscreenchange', fs);
    document.addEventListener('copy', clip);
    document.addEventListener('cut', clip);
    document.addEventListener('paste', clip);
    document.addEventListener('contextmenu', ctx);
    document.addEventListener('keydown', keys);
    document.body.classList.add('in-exam');
    return () => {
      document.removeEventListener('visibilitychange', vis);
      document.removeEventListener('fullscreenchange', fs);
      document.removeEventListener('copy', clip);
      document.removeEventListener('cut', clip);
      document.removeEventListener('paste', clip);
      document.removeEventListener('contextmenu', ctx);
      document.removeEventListener('keydown', keys);
      document.body.classList.remove('in-exam');
    };
  }, [running, att, preview]);

  return { att, answers, extra, setAnswer, setExtra, start, submit, submitting, online, remaining, now, preview, full, flush: save };
}

export const goFullscreen = () => document.documentElement.requestFullscreen?.().catch(() => {});
export const fmtTime = (ms) => {
  const neg = ms < 0;
  const s = Math.floor(Math.abs(ms) / 1000);
  return (neg ? '+' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
