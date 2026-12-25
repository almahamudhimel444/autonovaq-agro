'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, useToast } from '@/components/ui';

export default function NoticesPage() {
  const { t, lang, date } = useT();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ title: '', body: '', audience: 'all' });

  function load() { api('/notices').then(setRows).catch((e) => toast(e.message, true)); }
  useEffect(() => { load(); setMe(getUser()); }, []);
  const canPost = me && ['owner', 'manager'].includes(me.role);

  async function save() {
    if (!form.title) { toast(t('title') + ' ⚠', true); return; }
    try { await api('/notices', { method: 'POST', body: form }); toast(t('save')); setModal(false); setForm({ title: '', body: '', audience: 'all' }); load(); } catch (e) { toast(e.message, true); }
  }
  async function markRead(id) { try { await api(`/notices/${id}/read`, { method: 'POST' }); load(); } catch (e) { toast(e.message, true); } }
  async function remove(id) { if (!confirm(t('delete') + '?')) return; try { await api(`/notices/${id}`, { method: 'DELETE' }); load(); } catch (e) { toast(e.message, true); } }

  return (
    <>
      <PageHead title={t('notices')} actions={canPost && <button className="btn primary" onClick={() => setModal(true)}>＋ {t('newNotice')}</button>} />
      {!rows.length ? <div className="card"><Empty text={t('noData')} /></div> : rows.map((n) => (
        <div className="card" key={n.id}>
          <div className="row between">
            <div>
              <h3>📢 {n.title} {Number(n.is_read) ? <Badge status="done">{t('read')}</Badge> : <Badge status="pending">{t('unread')}</Badge>}</h3>
              <div className="muted small">{n.author || '—'} · {date((n.created_at || '').slice(0, 10))} · {n.audience === 'all' ? t('all') : n.audience}</div>
            </div>
            <div className="row">
              {!Number(n.is_read) && <button className="btn small" onClick={() => markRead(n.id)}>{t('markRead')}</button>}
              {canPost && <button className="btn small ghost" onClick={() => remove(n.id)}>🗑</button>}
            </div>
          </div>
          {n.body && <p style={{ margin: '10px 0 0', whiteSpace: 'pre-wrap' }}>{n.body}</p>}
        </div>
      ))}
      {modal && (
        <Modal title={t('newNotice')} onClose={() => setModal(false)}
          footer={<><button className="btn" onClick={() => setModal(false)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('title')}><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
            <Field label={t('audience')}>
              <select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
                <option value="all">{t('all')}</option>
                <option value="role:worker">worker</option>
                <option value="role:manager">manager</option>
                <option value="role:accountant">accountant</option>
              </select>
            </Field>
            <div className="full"><Field label={t('body')}><textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field></div>
          </div>
        </Modal>
      )}
    </>
  );
}
