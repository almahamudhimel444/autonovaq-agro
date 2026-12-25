'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, getToken, getUser, clearSession } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, Stat, Badge, Empty, Field, Loading, useToast } from '@/components/ui';
import { auditLine } from '@/lib/audit';

export default function SuperadminPage() {
  const { t, money, fmt, date, dateTime } = useT();
  const router = useRouter();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [pwdFor, setPwdFor] = useState(null);
  const [pwd, setPwd] = useState('');

  function load() {
    api('/platform/overview').then(setData).catch((e) => {
      if (e.status === 401 || e.status === 403) { clearSession(); router.replace('/login'); } else toast(e.message, true);
    });
  }
  useEffect(() => {
    const u = getUser();
    if (!getToken() || u?.role !== 'superadmin') { router.replace('/login'); return; }
    load();
  }, [router]);

  async function decide(id, decision) {
    try { await api(`/platform/payments/${id}/decide`, { method: 'POST', body: { decision } }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }
  async function setStatus(id, status) {
    try { await api(`/platform/tenants/${id}/status`, { method: 'POST', body: { status } }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }
  async function changePlan(id, plan) {
    try { await api(`/platform/tenants/${id}/plan`, { method: 'POST', body: { plan, months: 1 } }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }
  async function resetPwd() {
    if (String(pwd).length < 6) { toast(t('passwordReset') + ' ⚠ (min 6)', true); return; }
    try { await api(`/platform/tenants/${pwdFor.id}/owner-password`, { method: 'POST', body: { password: pwd } }); toast(t('saved')); setPwdFor(null); setPwd(''); } catch (e) { toast(e.message, true); }
  }
  function logout() { clearSession(); router.replace('/login'); }
  const planNames = { trial: t('planTrial'), basic: t('planBasic'), standard: t('planStandard'), pro: t('planPro') };
  const lbl = (x) => { if (!x) return '—'; const v = t(x); return v === x ? String(x).replace(/_/g, ' ') : v; };

  if (!data) return <div style={{ maxWidth: 1240, margin: '0 auto', padding: 20 }}><Loading text={t('loading')} /></div>;
  const s = data.stats;
  return (
    <div style={{ maxWidth: 1240, margin: '0 auto', padding: 20 }}>
      <PageHead
        title={t('superadmin')}
        subtitle={t('superStats')}
        actions={<button className="btn small" onClick={logout}>{t('logout')}</button>}
      />
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Stat label={t('tenants')} value={fmt(s.tenants)} sub={`${fmt(s.active)} ${t('active')}`} />
        <Stat label={t('users')} value={fmt(s.users)} />
        <Stat label={t('batches')} value={fmt(s.batches)} sub={`${fmt(s.farms)} ${t('farms')}`} />
        <Stat label={t('pendingPayments')} value={fmt(s.pendingPayments)} sub={`${t('revenue')}: ${money(s.revenue)}`} tone={s.pendingPayments ? 'warn' : ''} />
      </div>

      <div className="card">
        <h3>{t('tenants')}</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t('name')}</th><th>{t('plan')}</th><th>{t('status')}</th><th>{t('trialEnds')}</th><th className="num">{t('users')}</th><th className="num">{t('farms')}</th><th>{t('actions')}</th></tr></thead>
            <tbody>
              {data.tenants.map((tn) => (
                <tr key={tn.id}>
                  <td><b>{tn.name}</b><div className="muted small">{tn.email} · {tn.phone || '—'}</div></td>
                  <td><Badge status={tn.plan}>{planNames[tn.plan] || lbl(tn.plan)}</Badge></td>
                  <td><Badge status={tn.status}>{t(tn.status) || tn.status}</Badge></td>
                  <td className="mono">{date(tn.trial_ends_at)}</td>
                  <td className="num">{fmt(tn.users)}</td>
                  <td className="num">{fmt(tn.farms)}</td>
                  <td>
                    <div className="row">
                      {tn.status === 'active'
                        ? <button className="btn small danger" onClick={() => setStatus(tn.id, 'suspended')}>{t('suspend')}</button>
                        : <button className="btn small approve" onClick={() => setStatus(tn.id, 'active')}>{t('activate')}</button>}
                      <select style={{ width: 'auto', minHeight: 34, padding: '5px 8px' }} value={tn.plan} onChange={(e) => changePlan(tn.id, e.target.value)}>
                        {Object.keys(data.plans).map((p) => <option key={p} value={p}>{planNames[p] || lbl(p)}</option>)}
                      </select>
                      <button className="btn small" onClick={() => { setPwdFor(tn); setPwd(''); }}>{t('resetPassword')}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3>{t('pendingPayments')}</h3>
        {!data.payments.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('date')}</th><th>{t('tenants')}</th><th>{t('plan')}</th><th className="num">{t('amount')}</th><th>{t('method')}</th><th>{t('trxId')}</th><th>{t('status')}</th><th>{t('actions')}</th></tr></thead>
              <tbody>
                {data.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="mono">{date(p.created_at?.slice(0, 10))}</td>
                    <td>{p.tenant_name}</td>
                    <td>{planNames[p.plan] || lbl(p.plan)} ({fmt(p.months)} {t('months')})</td>
                    <td className="num">{money(p.amount)}</td>
                    <td>{lbl(p.method)}</td>
                    <td className="mono">{p.trx_id}</td>
                    <td><Badge status={p.status}>{lbl(p.status)}</Badge></td>
                    <td>
                      {p.status === 'pending' && (
                        <div className="row">
                          <button className="btn small approve" onClick={() => decide(p.id, 'verified')}>{t('verify')}</button>
                          <button className="btn small reject" onClick={() => decide(p.id, 'rejected')}>{t('rejection') || t('reject')}</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h3>{t('auditLog')}</h3>
        {!data.activity.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('date')}</th><th>{t('tenants')}</th><th>{t('name')}</th><th>{t('actions')}</th><th>{t('details')}</th></tr></thead>
              <tbody>
                {data.activity.map((a) => {
                  const line = auditLine(a, t, money, fmt);
                  return (
                    <tr key={a.id}>
                      <td className="mono small">{dateTime(a.created_at)}</td>
                      <td>{a.tenant_name || '—'}</td>
                      <td>{a.user_name || '—'}</td>
                      <td><b>{line.act}</b> {line.what}</td>
                      <td className="small muted" style={{ maxWidth: 340, overflowWrap: 'anywhere' }}>{line.detail}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pwdFor && (
        <Modal
          title={`${t('resetPassword')} — ${pwdFor.name}`}
          onClose={() => setPwdFor(null)}
          footer={<><button className="btn" onClick={() => setPwdFor(null)}>{t('cancel')}</button><button className="btn primary" onClick={resetPwd}>{t('save')}</button></>}
        >
          <Field label={t('passwordReset')}>
            <input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder={t('min6')} autoComplete="new-password" />
          </Field>
        </Modal>
      )}
    </div>
  );
}
