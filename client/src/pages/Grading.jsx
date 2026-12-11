import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../ctx.jsx';
import { api, fmtDate, media } from '../api.js';
import { useLoad, SkillTabs, useSkillParam } from '../ui.jsx';
import Highlightable from '../Highlightable.jsx';
import { Rich } from '../rich.jsx';
import { ScoreTable } from './Result.jsx';
import { speakingSteps } from '../exam/Speaking.jsx';
import { SKILL_LABEL, WRITING_CRITERIA, SPEAKING_CRITERIA, criteriaBand, writingBand, speakingBand, wordCount, fmtBand } from '../shared-link.js';

export function Queue() {
  const { t } = useApp();
  const { data, error } = useLoad('/grading/queue');
  const [filter, setFilter] = useState('todo');
  const [skill, setSkill] = useSkillParam(['writing', 'speaking']);
  const byFilter = (data || []).filter((a) => (filter === 'todo' ? !a.gradings : filter === 'mine' ? a.mine : true));
  const rows = byFilter.filter((a) => skill === 'all' || a.skill === skill);
  const n = (k) => `${byFilter.filter((a) => k === 'all' || a.skill === k).length} ${t('ta ish', 'items')}`;
  return (
    <>
      <div className="head">
        <div className="grow"><h1>{t('Baholash navbati', 'Marking queue')}</h1><p className="lead">{t("O'quvchilar topshirgan Writing va Speaking ishlari. «Baholash»ni bosib mezonlar bo'yicha band qo'ying. Listening va Reading avtomatik tekshiriladi.", "Submitted Writing and Speaking work. Press Mark to score by criteria. Listening and Reading are marked automatically.")}</p></div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="todo">{t('Baholanmaganlar', 'Not marked')}</option>
          <option value="mine">{t('Men baholaganlar', 'Marked by me')}</option>
          <option value="all">{t('Hammasi', 'All')}</option>
        </select>
      </div>
      {error && <p className="error">{error}</p>}
      <SkillTabs value={skill} onChange={setSkill} skills={['writing', 'speaking']} allLabel={t('Hammasi', 'All')} info={{ all: n('all'), writing: n('writing'), speaking: n('speaking') }} />
      <div className="card table-wrap">
        <table className="list">
          <thead><tr><th>{t("O'quvchi", 'Student')}</th><th>{t('Guruh', 'Group')}</th><th>{t('Sessiya / test', 'Session / test')}</th><th>{t("Ko'nikma", 'Skill')}</th><th>{t('Topshirilgan', 'Submitted')}</th><th>{t('Holat', 'Status')}</th><th /></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td>{a.full_name}</td><td>{a.group_name}</td><td>{a.session_title}<div className="muted">{a.test_title}</div></td>
                <td>{SKILL_LABEL[a.skill]}{a.mode === 'live' ? ` (${t('jonli', 'live')})` : ''}</td><td>{fmtDate(a.submitted_at)}</td>
                <td>{a.gradings ? <span className="tag ok">Band {fmtBand(a.band)}{a.gradings > 1 ? ` · ${a.gradings} ${t('baholovchi', 'markers')}` : ''}</span> : <span className="tag warn">{t('Kutilmoqda', 'Waiting')}</span>}</td>
                <td><Link className="btn sm primary" to={`/grading/${a.id}`}>{a.mine ? t("Ko'rish", 'Open') : a.gradings ? t('Qayta baholash', 'Second marking') : t('Baholash', 'Mark')}</Link></td>
              </tr>
            ))}
            {data && !rows.length && <tr><td colSpan={7} className="muted">{t("Ro'yxat bo'sh", 'Nothing here')}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Criteria({ criteria, value = {}, onChange }) {
  return criteria.map(([k, label]) => (
    <div className="crit" key={k}>
      <span>{label}</span>
      <select value={value[k] ?? ''} onChange={(e) => onChange({ ...value, [k]: e.target.value === '' ? null : +e.target.value })}>
        <option value="">—</option>
        {[9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </div>
  ));
}

const escText = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function EssayMarker({ task, text, annotations, setAnnotations, labels }) {
  const html = useMemo(() => escText(text), [text]);
  const marks = useMemo(() => annotations.filter((a) => a.task === task), [annotations, task]);
  return <Highlightable className="essay" html={html} marks={marks} labels={labels} onChange={(m) => setAnnotations([...annotations.filter((a) => a.task !== task), ...m.map((x) => ({ ...x, task }))])} />;
}

export function Grade() {
  const { id } = useParams();
  const { t } = useApp();
  const nav = useNavigate();
  const { data, error, reload } = useLoad(`/grading/${id}`, [id]);
  const [scores, setScores] = useState({});
  const [comment, setComment] = useState('');
  const [annotations, setAnnotations] = useState([]);
  const [msg, setMsg] = useState(null);
  const players = useRef({});
  const [draft, setDraft] = useState(null); // speaking izohi: { idx, sec, text }

  useEffect(() => {
    const mine = data?.gradings.find((g) => g.mine);
    setScores(mine?.scores || {});
    setComment(mine?.comment || '');
    setAnnotations(mine?.annotations || []);
  }, [data]);
  useEffect(() => setMsg(null), [id]);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">{t('Yuklanmoqda…', 'Loading…')}</p>;
  const writing = data.skill === 'writing';
  const band = writing ? writingBand(scores) : speakingBand(scores);
  const others = data.gradings.filter((g) => !g.mine);
  const labels = { highlight: t('Belgilash', 'Highlight'), note: t("Izoh qo'shish", 'Add comment'), clear: t("O'chirish", 'Remove'), edit: t('Izohni tahrirlash', 'Edit comment'), save: t('Saqlash', 'Save'), cancel: t('Bekor', 'Cancel'), placeholder: t('Izoh…', 'Comment…') };

  const save = async () => {
    try {
      const r = await api(`/grading/${id}`, { method: 'POST', body: { scores, comment, annotations } });
      setMsg({ ok: true, text: t(`Saqlandi. Sizning bahoyingiz: ${fmtBand(r.band)}, yakuniy band: ${fmtBand(r.final)}`, `Saved. Your band: ${fmtBand(r.band)}, final band: ${fmtBand(r.final)}`), warn: r.warn });
      reload();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    }
  };
  const fmtSec = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  return (
    <>
      <div className="head">
        <h1>{SKILL_LABEL[data.skill]} — {data.student}</h1>
        <button className="btn" onClick={() => nav(-1)}>← {t('Orqaga', 'Back')}</button>
      </div>
      <p className="muted">{data.group_name} · {data.session_title} · {data.test_title} · {fmtDate(data.submitted_at)}{data.mode === 'live' ? ` · ${t('jonli rejim', 'live mode')}` : ''}</p>
      <div className="grade-grid">
        <div>
          {writing &&
            (data.content.tasks || []).map((task, i) => (
              <div className="card" key={i}>
                <h2>{task.title || `Task ${i + 1}`} <span className="muted" style={{ fontWeight: 400, fontSize: 14 }}>· {wordCount(data.answers[i + 1])} {t("so'z", 'words')}</span></h2>
                <details><summary className="muted">{t('Topshiriq matni', 'Task prompt')}</summary><Rich text={task.prompt} />{task.image && <img className="q-image" src={media(task.image)} alt="" />}</details>
                <p className="hint">{t("Matnni belgilab, sichqonchaning o'ng tugmasi bilan izoh qoldiring.", 'Select text and right-click to add a comment.')}</p>
                <EssayMarker task={i + 1} text={data.answers[i + 1] || ''} annotations={annotations} setAnnotations={setAnnotations} labels={labels} />
                {annotations.filter((a) => a.task === i + 1 && a.note).map((a) => <div className="ann" key={a.id}><mark className="has-note">{String(data.answers[i + 1] || '').slice(a.start, a.end).slice(0, 50)}</mark> — {a.note}</div>)}
              </div>
            ))}
          {!writing && (
            <>
              {data.mode === 'live' && (
                <div className="card">
                  <h2>{t('Savol kartalari', 'Question cards')}</h2>
                  {speakingSteps(data.content).map((s, i) => (
                    <div key={i} style={{ marginBottom: 8 }}><span className="tag">Part {s.part}</span> {s.cue ? <Rich className="cue" text={s.cue} /> : s.text}</div>
                  ))}
                </div>
              )}
              {data.recordings.length > 0 && (
                <div className="card">
                  <h2>{t('Yozuvlar', 'Recordings')}</h2>
                  {data.recordings.map((r) => (
                    <div className="rec" key={r.idx}>
                      <span className="tag">Part {r.part}</span> {r.label}
                      <audio controls preload="metadata" src={media(r.media_id)} ref={(el) => (players.current[r.idx] = el)} />
                      <button className="btn sm" onClick={() => setDraft({ idx: r.idx, sec: Math.floor(players.current[r.idx]?.currentTime || 0), text: '' })}>+ {t('Shu soniyaga izoh', 'Comment at this second')}</button>
                      {draft?.idx === r.idx && (
                        <div className="row" style={{ marginTop: 6 }}>
                          <span className="tag">{fmtSec(draft.sec)}</span>
                          <input className="grow" autoFocus value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && draft.text.trim() && (setAnnotations([...annotations, draft]), setDraft(null))} />
                          <button className="btn sm primary" disabled={!draft.text.trim()} onClick={() => (setAnnotations([...annotations, draft]), setDraft(null))}>OK</button>
                        </div>
                      )}
                      {annotations.map((a, j) => a.idx === r.idx && (
                        <div className="ann" key={j}>
                          <button className="btn sm" onClick={() => { const p = players.current[r.idx]; if (p) (p.currentTime = a.sec), p.play(); }}>▶ {fmtSec(a.sec)}</button>
                          {a.text} <button className="btn sm link" onClick={() => setAnnotations(annotations.filter((_, k) => k !== j))}>✕</button>
                        </div>
                      ))}
                    </div>
                  ))}
                  {data.notes && <details><summary className="muted">{t("O'quvchining Part 2 qoralamasi", "Student's Part 2 notes")}</summary><pre className="notes-view">{data.notes}</pre></details>}
                </div>
              )}
              {data.mode !== 'live' && !data.recordings.length && <div className="card muted">{t("Yozuvlar yo'q.", 'No recordings.')}</div>}
            </>
          )}
        </div>

        <div>
          <div className="card">
            <h2>{t('Baholash formasi', 'Marking form')}</h2>
            {writing ? (
              <>
                <h4>Task 1 {criteriaBand(scores.t1, WRITING_CRITERIA) != null && <span className="tag">{fmtBand(criteriaBand(scores.t1, WRITING_CRITERIA))}</span>}</h4>
                <Criteria criteria={WRITING_CRITERIA} value={scores.t1} onChange={(v) => setScores({ ...scores, t1: v })} />
                <h4 style={{ marginTop: 12 }}>Task 2 <small className="muted">(×2)</small> {criteriaBand(scores.t2, WRITING_CRITERIA) != null && <span className="tag">{fmtBand(criteriaBand(scores.t2, WRITING_CRITERIA))}</span>}</h4>
                <Criteria criteria={WRITING_CRITERIA} value={scores.t2} onChange={(v) => setScores({ ...scores, t2: v })} />
              </>
            ) : (
              <Criteria criteria={SPEAKING_CRITERIA} value={scores} onChange={setScores} />
            )}
            <div className="band-box total" style={{ margin: '12px 0' }}><span>Band</span><b>{fmtBand(band)}</b></div>
            <textarea rows={5} placeholder={t('Umumiy izoh…', 'Overall comment…')} value={comment} onChange={(e) => setComment(e.target.value)} />
            {msg && <div className={'notice ' + (msg.ok ? 'ok' : 'bad')} style={{ marginTop: 10 }}>{msg.text}</div>}
            {msg?.warn && <div className="notice bad">{t("Diqqat: boshqa baholovchi bilan farq 1 banddan ortiq. Ishni birgalikda ko'rib chiqing.", 'Warning: the difference with another marker is more than 1 band.')}</div>}
            <button className="btn primary" style={{ marginTop: 10 }} onClick={save}>{t('Bahoni saqlash', 'Save marks')}</button>
          </div>
          {others.map((g) => (
            <div className="card" key={g.id}>
              <b>{g.teacher}</b> — Band {fmtBand(g.band)}
              {band != null && g.band != null && Math.abs(g.band - band) > 1 && <div className="notice bad" style={{ marginTop: 6 }}>{t('Farq 1 banddan ortiq', 'Difference is more than 1 band')}</div>}
              {writing ? (<><div className="muted">Task 1</div><ScoreTable scores={g.scores.t1} criteria={WRITING_CRITERIA} /><div className="muted">Task 2</div><ScoreTable scores={g.scores.t2} criteria={WRITING_CRITERIA} /></>) : <ScoreTable scores={g.scores} criteria={SPEAKING_CRITERIA} />}
              {g.comment && <p style={{ whiteSpace: 'pre-wrap' }}>{g.comment}</p>}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
