'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Badge, Empty, useToast } from '@/components/ui';

const TYPE_LABEL = {
  expense: 'Expense above limit', deaths: 'Deaths above limit', batch_close: 'Batch closing',
  credit_sale: 'Credit sale above limit', correction: 'Correction entry', stock_adjustment: 'Stock adjustment',
  loan: 'Loan / Dadon', role_change: 'Role change',
};

export default function ApprovalsPage() {
  const { t, lang, money, date } = useT();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [me, setMe] = useState(null);
  const [tab, setTab] = useState('pending');

  function load() { api('/approvals').then(setRows).catch((e) => toast(e.message, true)); }
  useEffect(() => { load(); setMe(getUser()); }, []);

  async function decide(id, decision) {
    let reason = '';
    if (decision === 'rejected') { reason = prompt(lang === 'bn' ? 'বাতিলের কারণ' : 'Reason for rejection') || ''; }
    try { await api(`/approvals/${id}/decide`, { method: 'POST', body: { decision, reason } }); toast(t('save')); load(); } catch (e) { toast(e.message, true); }
  }

  const canApprove = me && (me.role === 'owner' || me.canApprove);
  const filtered = rows.filter((r) => tab === 'pending' ? r.status === 'pending' : r.status !== 'pending');
  const payload = (r) => { try { return JSON.parse(r.payload || '{}'); } catch { return {}; } };

  return (
    <>
      <PageHead title={t('approvals')} subtitle={lang === 'bn' ? 'সীমার বেশি খরচ, বাকি বিক্রি, মৃত্যু, ব্যাচ বন্ধ ও সংশোধনের এক জায়গায় অনুমোদন।' : 'One inbox for expenses, credit sales, deaths, batch closing and corrections.'} />
      {!canApprove && <div className="alert info">{lang === 'bn' ? 'আপনি শুধু দেখতে পারবেন; অনুমোদন মালিক বা অনুমোদনপ্রাপ্ত ব্যবহারকারীর কাজ।' : 'You can view only; approval is for the owner or an authorised user.'}</div>}
      <div className="pill-tabs">
        {[['pending', `${t('pending')} (${rows.filter((r) => r.status === 'pending').length})`], ['done', t('complete')]].map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {!filtered.length ? <div className="card"><Empty text={t('noData')} /></div> : filtered.map((r) => {
        const p = payload(r);
        return (
          <div className="card" key={r.id}>
            <div className="row between">
              <div>
                <div className="row"><Badge status={r.status}>{t(r.status) || r.status}</Badge> <b>{r.title}</b></div>
                <div className="muted small" style={{ marginTop: 4 }}>
                  {TYPE_LABEL[r.type] || r.type} · {r.requester || '—'} · {date((r.created_at || '').slice(0, 10))}
                </div>
                <div className="small" style={{ marginTop: 6 }}>
                  {p.amount ? <>{t('amount')}: <b>{money(p.amount)}</b> · </> : null}
                  {p.category ? <>{t('categoryLabel')}: {p.category} · </> : null}
                  {p.account ? <>{t('account')}: {t(p.account)} · </> : null}
                  {p.notes ? <span className="muted">{p.notes}</span> : null}
                  {p.principal ? <>{t('principal')}: <b>{money(p.principal)}</b> ({p.kind})</> : null}
                  {p.batch_id && <span className="muted"> · 🧺 #{p.batch_id}</span>}
                </div>
                {r.status !== 'pending' && r.reason && <div className="small muted" style={{ marginTop: 6 }}>{t('reason')}: {r.reason}</div>}
              </div>
              {r.status === 'pending' && canApprove && (
                <div className="row">
                  <button className="btn approve" onClick={() => decide(r.id, 'approved')}>{t('approve')}</button>
                  <button className="btn reject" onClick={() => decide(r.id, 'rejected')}>{t('reject')}</button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}
