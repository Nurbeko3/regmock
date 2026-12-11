import React, { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../ctx.jsx';
import { media } from '../api.js';
import { useLoad, Bands, TypeStats, HistoryChart } from '../ui.jsx';
import Highlightable from '../Highlightable.jsx';
import { Rich } from '../rich.jsx';
import { SKILL_LABEL, WRITING_CRITERIA, SPEAKING_CRITERIA, fmtBand } from '../shared-link.js';

const escText = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function ScoreTable({ scores, criteria }) {
  return (
    <table className="list" style={{ maxWidth: 420 }}>
      <tbody>{criteria.map(([k, label]) => <tr key={k}><td>{label}</td><td><b>{scores?.[k] ?? '—'}</b></td></tr>)}</tbody>
    </table>
  );
}

export function Essay({ text, marks }) {
  const html = useMemo(() => escText(text), [text]);
  const list = useMemo(() => marks || [], [marks]);
  return (
    <>
      <Highlightable className="essay" html={html} marks={list} readOnly />
      {list.filter((m) => m.note).length > 0 && (
        <ul className="plain" style={{ marginTop: 8 }}>
          {list.filter((m) => m.note).map((m) => <li key={m.id}><mark className="has-note">{String(text).slice(m.start, m.end).slice(0, 60)}</mark> — {m.note}</li>)}
        </ul>
      )}
    </>
  );
}

function AnswerTable({ items }) {
  return (
    <div className="table-wrap">
      <table className="list">
        <thead><tr><th>#</th><th>Sizning javobingiz</th><th>To'g'ri javob</th><th>Savol turi</th></tr></thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.n}>
              <td>{it.n}</td>
              <td className={it.ok ? 'ok' : 'bad'}>{it.ok ? '✓' : '✗'} {Array.isArray(it.user) ? it.user.join(', ') : it.user || '—'}</td>
              <td>{it.correct}</td>
              <td className="muted">{it.type}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Result() {
  const { sid } = useParams();
  const { t } = useApp();
  const { data, error } = useLoad(`/my/results/${sid}`, [sid]);
  const { data: history } = useLoad('/my/history');
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">{t('Yuklanmoqda…', 'Loading…')}</p>;
  const s = data.session;
  const bands = Object.fromEntries(s.skills.map((k) => [k, data.skills[k]?.band ?? null]));
  const raws = Object.fromEntries(s.skills.map((k) => [k, data.skills[k]?.raw != null ? `${data.skills[k].raw} / ${data.skills[k].total}` : null]));

  return (
    <>
      <div className="head">
        <h1>{s.title} — {t('natija', 'results')}</h1>
        <button className="btn no-print" onClick={() => window.print()}>{t('Chop etish / PDF', 'Print / PDF')}</button>
        <Link to="/" className="btn no-print">← {t('Orqaga', 'Back')}</Link>
      </div>
      <div className="card"><Bands bands={bands} overall={s.overall} raws={raws} /></div>
      {!s.published && <div className="notice">{t("To'g'ri javoblar, Writing va Speaking baholari o'qituvchi natijani e'lon qilgandan keyin ko'rinadi.", 'Correct answers and Writing/Speaking scores will appear after your teacher publishes the results.')}</div>}

      {['listening', 'reading'].filter((k) => data.skills[k]).map((k) => {
        const r = data.skills[k];
        return (
          <div className="card" key={k}>
            <h2>{SKILL_LABEL[k]} — {r.raw} / {r.total} · Band {fmtBand(r.band)}</h2>
            <h3>{t("Savol turlari bo'yicha", 'By question type')}</h3>
            <TypeStats types={r.typeStats} />
            {r.items && (<><h3 style={{ marginTop: 16 }}>{t('Javoblar tahlili', 'Answer review')}</h3><AnswerTable items={r.items} /></>)}
            {r.transcripts?.some(Boolean) && (
              <details style={{ marginTop: 12 }}>
                <summary><b>Transcript</b></summary>
                {r.transcripts.map((tr, i) => tr && <div key={i}><h4 style={{ marginTop: 10 }}>Part {i + 1}</h4><Rich text={tr} /></div>)}
              </details>
            )}
          </div>
        );
      })}

      {data.skills.writing?.gradings && (
        <div className="card">
          <h2>Writing — Band {fmtBand(data.skills.writing.band)}</h2>
          {data.skills.writing.tasks.map((task, i) => (
            <div key={i} style={{ marginBottom: 18 }}>
              <h3>{task.title || `Task ${i + 1}`}</h3>
              <details><summary className="muted">{t('Topshiriq matni', 'Task prompt')}</summary><Rich text={task.prompt} />{task.image && <img className="q-image" src={media(task.image)} alt="" />}</details>
              <Essay text={data.skills.writing.answers[i + 1] || ''} marks={data.skills.writing.gradings.flatMap((g) => g.annotations.filter((a) => a.task === i + 1))} />
            </div>
          ))}
          {data.skills.writing.gradings.map((g, i) => (
            <div key={i} className="card">
              <b>{g.teacher}</b> — Band {fmtBand(g.band)}
              <div className="row" style={{ alignItems: 'flex-start', marginTop: 8 }}>
                <div><div className="muted">Task 1</div><ScoreTable scores={g.scores.t1} criteria={WRITING_CRITERIA} /></div>
                <div><div className="muted">Task 2</div><ScoreTable scores={g.scores.t2} criteria={WRITING_CRITERIA} /></div>
              </div>
              {g.comment && <p style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{g.comment}</p>}
            </div>
          ))}
          {!data.skills.writing.gradings.length && <p className="muted">{t('Hali baholanmagan.', 'Not marked yet.')}</p>}
        </div>
      )}

      {data.skills.speaking?.gradings && (
        <div className="card">
          <h2>Speaking — Band {fmtBand(data.skills.speaking.band)}</h2>
          {data.skills.speaking.gradings.map((g, i) => (
            <div key={i} className="card">
              <b>{g.teacher}</b> — Band {fmtBand(g.band)}
              <ScoreTable scores={g.scores} criteria={SPEAKING_CRITERIA} />
              {g.comment && <p style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{g.comment}</p>}
              {g.annotations.map((a, j) => {
                const rec = data.skills.speaking.recordings.find((r) => r.idx === a.idx);
                return <div className="ann" key={j}><span className="tag">{rec ? `Q${a.idx + 1}` : ''} {Math.floor(a.sec / 60)}:{String(Math.floor(a.sec % 60)).padStart(2, '0')}</span> {a.text}</div>;
              })}
            </div>
          ))}
          {!data.skills.speaking.gradings.length && <p className="muted">{t('Hali baholanmagan.', 'Not marked yet.')}</p>}
          {data.skills.speaking.recordings?.length > 0 && (
            <details style={{ marginTop: 10 }}>
              <summary>{t('Mening yozuvlarim', 'My recordings')}</summary>
              {data.skills.speaking.recordings.map((r) => <div className="rec" key={r.idx}>Part {r.part}: {r.label}<audio controls preload="none" src={media(r.media_id)} /></div>)}
            </details>
          )}
        </div>
      )}

      {history && history.length > 1 && <div className="card"><h2>{t('Avvalgi mocklar bilan taqqoslash', 'Comparison with previous mocks')}</h2><HistoryChart history={history} /></div>}
    </>
  );
}
