'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Field, Badge, Empty, Loading, useToast } from '@/components/ui';

export default function BillingPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ plan: 'standard', months: 1, method: 'bkash', trx_id: '' });

  function load() { api('/billing').then((d) => { setData(d); }).catch((e) => toast(e.message, true)); }
  useEffect(() => { load(); }, []);

  async function pay() {
    if (!form.trx_id) { toast(t('trxId') + ' ⚠', true); return; }
    try {
      await api('/billing/pay', { method: 'POST', body: form });
      toast(lang === 'bn' ? 'যাচাইয়ের অপেক্ষায়' : 'Pending verification');
      setForm({ ...form, trx_id: '' });
      load();
    } catch (e) { toast(e.message, true); }
  }

  if (!data) return <Loading text={t('loading')} />;
  const tn = data.tenant;
  const methodLabel = (m) => { const v = t(m); return v === m ? m : v; };
  const planNames = { trial: t('planTrial'), basic: t('planBasic'), standard: t('planStandard'), pro: t('planPro') };
  const expired = tn.status !== 'active' || (tn.trial_ends_at && tn.trial_ends_at < new Date().toISOString().slice(0, 10) && tn.plan === 'trial');
  return (
    <>
      <PageHead title={t('billing')} subtitle={expired ? (lang === 'bn' ? 'সাবস্ক্রিপশন সক্রিয় নয় — তথ্য পড়া ও এক্সপোর্ট চালু আছে।' : 'Subscription is not active — reading and export still work.') : null} />
      <div className="card">
        <div className="row" style={{ gap: 20 }}>
          <div><div className="muted small">{t('currentPlan')}</div><b className="big-num">{planNames[tn.plan] || t(tn.plan)}</b></div>
          <div><div className="muted small">{t('status')}</div><Badge status={tn.status}>{t(tn.status) || tn.status}</Badge></div>
          {tn.plan === 'trial' && <div><div className="muted small">{t('trialEnds')}</div><b>{date(tn.trial_ends_at)}</b></div>}
        </div>
      </div>

      <div className="grid g3" style={{ marginBottom: 16 }}>
        {Object.entries(data.plans).filter(([k]) => k !== 'trial').map(([k, p]) => (
          <div className={`card ${form.plan === k ? '' : ''}`} key={k} style={form.plan === k ? { borderColor: 'var(--brand)', boxShadow: '0 0 0 2px var(--brand-soft)' } : undefined}>
            <h3>{planNames[k] || p.name}</h3>
            <div className="big-num">{money(p.price)}<span className="muted small"> {t('perMonth')}</span></div>
            <div className="muted small" style={{ margin: '8px 0 12px' }}>{t('farmsLimit')}: {fmt(p.farms)} · {t('usersLimit')}: {fmt(p.users)}</div>
            <button className={`btn ${form.plan === k ? 'primary' : ''}`} onClick={() => setForm({ ...form, plan: k })}>{form.plan === k ? '✓' : t('select')}</button>
          </div>
        ))}
      </div>

      <div className="card">
        <h3>💳 {t('submitPayment')}</h3>
        <div className="alert info">{lang === 'bn' ? 'বিকাশ/নগদ/ব্যাংকে টাকা পাঠিয়ে ট্রানজেকশন আইডি দিন। অ্যাডমিন যাচাই করলে প্ল্যান চালু হবে।' : 'Send money by bKash, Nagad or bank, then submit the transaction ID. The plan turns on after admin verification.'}</div>
        <div className="form-grid">
          <Field label={t('plan')}>
            <select value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>
              {['basic', 'standard', 'pro'].map((k) => <option key={k} value={k}>{planNames[k]} — {money(data.plans[k].price)}</option>)}
            </select>
          </Field>
          <Field label={t('months')}><input type="number" min="1" value={form.months} onChange={(e) => setForm({ ...form, months: e.target.value })} /></Field>
          <Field label={t('method')}>
            <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
              <option value="bkash">{t('bkash')}</option><option value="nagad">{t('nagad')}</option><option value="bank">{t('bank')}</option>
            </select>
          </Field>
          <Field label={t('trxId')}><input value={form.trx_id} onChange={(e) => setForm({ ...form, trx_id: e.target.value })} /></Field>
        </div>
        <button className="btn primary" style={{ marginTop: 12 }} onClick={pay}>{t('payNow')}</button>
      </div>

      <div className="card">
        <h3>{t('pendingPayments')}</h3>
        {!data.payments.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('date')}</th><th>{t('plan')}</th><th className="num">{t('amount')}</th><th>{t('method')}</th><th>{t('trxId')}</th><th>{t('status')}</th></tr></thead>
              <tbody>{data.payments.map((p) => <tr key={p.id}><td className="mono">{date((p.created_at || '').slice(0, 10))}</td><td>{planNames[p.plan] || t(p.plan)}</td><td className="num">{money(p.amount)}</td><td>{methodLabel(p.method)}</td><td className="mono">{p.trx_id}</td><td><Badge status={p.status}>{t(p.status) || p.status}</Badge></td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
