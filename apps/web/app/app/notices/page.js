'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT, dhakaToday } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, Loading, useToast } from '@/components/ui';

const AUDIENCES = ['all', 'role:worker', 'role:manager', 'role:accountant', 'role:owner'];

export default function NoticesPage() {
  const { t, lang, date } = useT();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ title: '', body: '', audience: 'all', date: dhakaToday() });

  function load() { api('/notices').then(setRows).catch((e) => { toast(e.message, true); setRows([]); }); }
  useEffect(() => { load(); setMe(getUser()); }, []);
  const canPost = me && ['owner', 'manager'].includes(me.role);

  function openNew() { setForm({ title: '', body: '', audience: 'all', date: dhakaToday() }); setModal(true); }
  function openEdit(n) { setForm({ id: n.id, title: n.title, body: n.body || '', audience: n.audience || 'all', date: n.date || dhakaToday() }); setModal(true); }

  async function save() {
    if (!form.title || !String(form.title).trim()) { toast(t('title') + ' ⚠', true); return; }
    try {
      if (form.id) await api(`/notices/${form.id}`, { method: 'PATCH', body: form });
      else await api('/notices', { method: 'POST', body: form });
      toast(t('saved')); setModal(false); setForm({ title: '', body: '', audience: 'all', date: dhakaToday() }); load();
    } catch (e) { toast(e.message, true); }
  }
  async function markRead(id) { try { await api(`/notices/${id}/read`, { method: 'POST' }); load(); } catch (e) { toast(e.message, true); } }
  async function remove(n) {
    if (!confirm(`${t('delete')} — ${n.title}?`)) return;
    try { await api(`/notices/${n.id}`, { method: 'DELETE' }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }
  const audLabel = (a) => {
    if (!a || a === 'all') return t('all');
    const role = a.replace(/^role:/, '');
    return `${t('role')}: ${t(role) || role}`;
  };

  return (
    <>
      <PageHead title={t('notices')} actions={canPost && <button className="btn primary" onClick={openNew}>＋ {t('newNotice')}</button>} />
      {!rows ? <div className="card"><Loading text={t('loading')} /></div> : !rows.length ? <div className="card"><Empty text={t('noData')} /></div> : rows.map((n) => (
        <div className="card" key={n.id}>
          <div className="row between">
            <div>
              <h3>📢 {n.title} {Number(n.is_read) ? <Badge status="done">{t('read')}</Badge> : <Badge status="pending">{t('unread')}</Badge>}</h3>
              <div className="muted small">{n.author || '—'} · {date(n.date || (n.created_at || '').slice(0, 10))} · {audLabel(n.audience)}</div>
            </div>
            <div className="row">
              {!Number(n.is_read) && <button className="btn small" onClick={() => markRead(n.id)}>{t('markRead')}</button>}
              {canPost && <button className="btn small" onClick={() => openEdit(n)}>{t('edit')}</button>}
              {canPost && <button className="btn small ghost" onClick={() => remove(n)} aria-label={t('delete')}>🗑</button>}
            </div>
          </div>
          {n.body && <p style={{ margin: '10px 0 0', whiteSpace: 'pre-wrap' }}>{n.body}</p>}
        </div>
      ))}
      {modal && (
        <Modal title={form.id ? t('edit') : t('newNotice')} onClose={() => setModal(false)}
          footer={<><button className="btn" onClick={() => setModal(false)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('title')}><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
            <Field label={t('date')}><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label={t('audience')}>
              <select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
                {AUDIENCES.map((a) => <option key={a} value={a}>{audLabel(a)}</option>)}
              </select>
            </Field>
            <div className="full"><Field label={t('body')}><textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field></div>
          </div>
        </Modal>
      )}
    </>
  );
}
