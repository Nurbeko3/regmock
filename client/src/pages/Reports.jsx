import React, { useState } from 'react';
import { useApp } from '../ctx.jsx';
import { useLoad, Modal, HistoryChart, TypeStats } from '../ui.jsx';
import { SKILLS, SKILL_LABEL, fmtBand } from '../shared-link.js';

function StudentReport({ id, onClose }) {
  const { data } = useLoad(`/reports/student/${id}`, [id]);
  return (
    <Modal wide title={data ? `${data.full_name} — ${data.group_name || ''}` : '…'} onClose={onClose}>
      {data && (
        <div className="stack">
          <HistoryChart history={data.history} />
          <div className="table-wrap">
            <table className="list">
              <thead><tr><th>Mock</th>{SKILLS.map((k) => <th key={k}>{SKILL_LABEL[k]}</th>)}<th>Overall</th></tr></thead>
              <tbody>
                {data.history.map((h) => <tr key={h.id}><td>{h.title}<div className="muted">{h.test_title}</div></td>{SKILLS.map((k) => <td key={k}>{fmtBand(h.bands[k])}</td>)}<td><b>{fmtBand(h.overall)}</b></td></tr>)}
              </tbody>
            </table>
          </div>
          <TypeStats types={data.types} />
        </div>
      )}
    </Modal>
  );
}

export default function Reports() {
  const { t } = useApp();
  const { data: groups } = useLoad('/groups');
  const [gid, setGid] = useState('');
  const { data: rep, error } = useLoad(gid ? `/reports/group/${gid}` : null, [gid]);
  const [student, setStudent] = useState(null);

  return (
    <>
      <div className="head">
        <div className="grow"><h1>{t('Hisobotlar', 'Reports')}</h1><p className="lead">{t("Guruhni tanlang — o'quvchilarning barcha mocklar bo'yicha o'rtacha bandlari va o'sishi ko'rinadi.", "Pick a group to see average bands and progress across all mocks.")}</p></div>
        <select value={gid} onChange={(e) => setGid(e.target.value)}>
          <option value="">{t('Guruhni tanlang', 'Choose a group')}</option>
          {(groups || []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        {gid && <a className="btn no-print" href={`/api/reports/group/${gid}/xlsx`}>Excel</a>}
        {gid && <button className="btn no-print" onClick={() => window.print()}>PDF</button>}
      </div>
      {error && <p className="error">{error}</p>}
      {!gid && <div className="card muted">{t("Hisobotni ko'rish uchun guruhni tanlang.", 'Choose a group to see its report.')}</div>}
      {rep && gid && (
        <>
          <div className="card">
            <h2>{rep.group.name} — {t("o'rtacha band", 'average band')}</h2>
            <div className="bands">
              {SKILLS.map((k) => <div className="band-box" key={k}><span className="muted">{SKILL_LABEL[k]}</span><b>{rep.avg[k] == null ? '—' : rep.avg[k].toFixed(2)}</b></div>)}
            </div>
          </div>
          <div className="card">
            <h2>{t("Eng ko'p xato qilingan savol turlari", 'Question types with most mistakes')}</h2>
            {rep.types.length ? <TypeStats types={rep.types} /> : <p className="muted">{t("Ma'lumot yo'q", 'No data')}</p>}
          </div>
          <div className="card table-wrap">
            <h2>{t("O'quvchilar", 'Students')}</h2>
            <table className="list">
              <thead><tr><th>{t("O'quvchi", 'Student')}</th><th>Mock</th>{SKILLS.map((k) => <th key={k}>{SKILL_LABEL[k]}</th>)}<th>{t('Oxirgi overall', 'Last overall')}</th></tr></thead>
              <tbody>
                {rep.students.map((s) => (
                  <tr key={s.id}>
                    <td><button className="btn link" onClick={() => setStudent(s.id)}>{s.full_name}</button></td>
                    <td>{s.mocks}</td>
                    {SKILLS.map((k) => <td key={k}>{s.avg[k] == null ? '—' : s.avg[k].toFixed(2)}</td>)}
                    <td><b>{fmtBand(s.last_overall)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {student && <StudentReport id={student} onClose={() => setStudent(null)} />}
    </>
  );
}
