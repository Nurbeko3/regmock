export async function api(path, { method = 'GET', body, form } = {}) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: form || (body ? JSON.stringify(body) : undefined),
  });
  const data = (res.headers.get('content-type') || '').includes('json') ? await res.json() : null;
  if (res.status === 401 && path !== '/login' && path !== '/me') window.dispatchEvent(new Event('unauth'));
  if (!res.ok) throw Object.assign(new Error(data?.error || `Xatolik (${res.status})`), { status: res.status, data });
  return data;
}

export const media = (id) => (id ? '/api/media/' + id : '');

export async function uploadFile(file) {
  const form = new FormData();
  form.append('file', file);
  return api('/media', { method: 'POST', form });
}

export const fmtDate = (ms) =>
  ms ? new Date(ms).toLocaleString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export function downloadCsv(name, header, rows) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const text = '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
