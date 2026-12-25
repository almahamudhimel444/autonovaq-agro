'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, Loading, useToast } from '@/components/ui';
import { isBdPhone } from '@/lib/validate';
import { auditLine } from '@/lib/audit';

export default function UsersPage() {
  const { t, lang, money, fmt, dateTime } = useT();
  const toast = useToast();
  const [users, setUsers] = useState(null);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [logs, setLogs] = useState(null);
  const [tab, setTab] = useState('users');

  function load() { api('/users').then(setUsers).catch((e) => { toast(e.message, true); setUsers([]); }); }
  useEffect(() => { load(); setMe(getUser()); }, []);
  useEffect(() => { if (tab === 'logs') { setLogs(null); api('/audit-logs').then(setLogs).catch((e) => { toast(e.message, true); setLogs([]); }); } }, [tab]);

  const isOwner = me?.role === 'owner';

  function openNew() { setForm({ name: '', email: '', phone: '', password: '', role: 'worker', can_money: false, can_approve: false }); setModal('new'); }
  function openEdit(u) { setForm({ id: u.id, name: u.name, phone: u.phone || '', role: u.role, farm_ids: u.farm_ids || '', can_money: !!u.can_money, can_approve: !!u.can_approve, active: !!u.active, password: '' }); setModal('edit'); }

  async function save() {
    if (!form.name || !String(form.name).trim()) { toast(t('name') + ' ⚠', true); return; }
    if (!isBdPhone(form.phone)) { toast(t('invalidPhone'), true); return; }
    if (modal === 'new' && !form.email) { toast(t('email') + ' ⚠', true); return; }
    if ((modal === 'new' || form.password) && String(form.password || '').length < 6) { toast(lang === 'bn' ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে' : 'Password must be at least 6 characters', true); return; }
    try {
      if (modal === 'new') await api('/users', { method: 'POST', body: form });
      else await api(`/users/${form.id}`, { method: 'PATCH', body: form });
      toast(t('saved')); setModal(null); load();
    } catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead
        title={t('users')} subtitle={lang === 'bn' ? 'মালিক সব দেখবেন; ম্যানেজার ও হিসাবরক্ষক অনুমতি অনুযায়ী; কর্মী শুধু দৈনিক এন্ট্রি।' : 'Owner sees all; manager and accountant by permission; worker adds daily entries only.'}
        actions={isOwner && <button className="btn primary" onClick={openNew}>＋ {t('addUser')}</button>}
      />
      <div className="pill-tabs">
        {[['users', t('users')], ['logs', t('auditLog')]].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'users' && (
        <div className="card">
          {!users ? <Loading text={t('loading')} /> : !users.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('name')}</th><th>{t('email')}</th><th>{t('role')}</th><th>{t('canMoney')}</th><th>{t('canApprove')}</th><th>{t('status')}</th><th></th></tr></thead>
              <tbody>
                {(users || []).map((u) => (
                  <tr key={u.id}>
                    <td><b>{u.name}</b><div className="muted small">{u.phone || ''}</div></td>
                    <td className="mono small">{u.email}</td>
                    <td><Badge status="planned">{t(u.role) || u.role}</Badge></td>
                    <td>{Number(u.can_money) ? '✅' : '—'}</td>
                    <td>{Number(u.can_approve) ? '✅' : '—'}</td>
                    <td><Badge status={u.active ? 'active' : 'closed'}>{u.active ? t('active') : t('closed')}</Badge></td>
                    <td className="right">{isOwner && u.role !== 'owner' && <button className="btn small" onClick={() => openEdit(u)}>{t('edit')}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}
      {tab === 'logs' && (
        <div className="card">
          {!logs ? <Loading text={t('loading')} /> : !logs.length ? <Empty text={t('noData')} /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('date')}</th><th>{t('name')}</th><th>{t('actions')}</th><th>{t('details')}</th></tr></thead>
                <tbody>
                  {logs.map((l) => {
                    const a = auditLine(l, t, money, fmt);
                    return (
                      <tr key={l.id}>
                        <td className="mono small">{dateTime(l.created_at)}</td>
                        <td>{l.user_name || '—'}</td>
                        <td><b>{a.act}</b> {a.what}</td>
                        <td className="small muted" style={{ maxWidth: 360, overflowWrap: 'anywhere' }}>{a.detail}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {modal && (
        <Modal title={modal === 'new' ? t('addUser') : `${t('edit')} — ${form.name || ''}`} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('name')}><input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
            <Field label={t('phone')} hint="01XXXXXXXXX"><input type="tel" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            {modal === 'new' && <Field label={t('email')}><input type="email" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>}
            <Field label={t('role')}>
              <select value={form.role || 'worker'} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {['manager', 'accountant', 'worker'].map((r) => <option key={r} value={r}>{t(r)}</option>)}
              </select>
            </Field>
            <Field label={modal === 'new' ? t('password') : t('resetPassword')} hint={modal === 'edit' && lang === 'bn' ? 'ফাঁকা রাখলে পাসওয়ার্ড বদলাবে না' : ''}>
              <input type="password" value={form.password || ''} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={lang === 'bn' ? 'কমপক্ষে ৬ অক্ষর' : 'min 6 characters'} autoComplete="new-password" />
            </Field>
            <label className="field check"><input type="checkbox" checked={!!form.can_money} onChange={(e) => setForm({ ...form, can_money: e.target.checked })} /> {t('canMoney')}</label>
            <label className="field check"><input type="checkbox" checked={!!form.can_approve} onChange={(e) => setForm({ ...form, can_approve: e.target.checked })} /> {t('canApprove')}</label>
            {modal === 'edit' && <label className="field check"><input type="checkbox" checked={!!form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> {t('active')}</label>}
          </div>
        </Modal>
      )}
    </>
  );
}
