'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Badge, Empty, Loading, useToast } from '@/components/ui';

export default function ApprovalsPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [me, setMe] = useState(null);
  const [tab, setTab] = useState('pending');
  const [busy, setBusy] = useState(null);

  function load() { api('/approvals').then(setRows).catch((e) => { toast(e.message, true); setRows([]); }); }
  useEffect(() => { load(); setMe(getUser()); }, []);

  async function decide(id, decision) {
    let reason = '';
    if (decision === 'rejected') { reason = prompt(lang === 'bn' ? 'বাতিলের কারণ' : 'Reason for rejection') || ''; }
    setBusy(id);
    try { await api(`/approvals/${id}/decide`, { method: 'POST', body: { decision, reason } }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); } finally { setBusy(null); }
  }

  const canApprove = me && (me.role === 'owner' || me.canApprove);
  const list = rows || [];
  const filtered = list.filter((r) => tab === 'pending' ? r.status === 'pending' : r.status !== 'pending');
  const payload = (r) => { try { return JSON.parse(r.payload || '{}'); } catch { return {}; } };
  const tlabel = (x) => { const k = `apv_${x}`; const v = t(k); return v === k ? String(x || '').replace(/_/g, ' ') : v; };
  const catLabel = (c) => { if (!c) return ''; const v = t(c); return v === c ? String(c).replace(/_/g, ' ') : v; };

  return (
    <>
      <PageHead title={t('approvals')} subtitle={lang === 'bn' ? 'সীমার বেশি খরচ, বাকি বিক্রি, মৃত্যু, ব্যাচ বন্ধ ও সংশোধনের এক জায়গায় অনুমোদন। অনুমোদনের আগে কিছুই হিসাবে যায় না।' : 'One inbox for expenses, credit sales, deaths, batch closing and corrections. Nothing is in the books until approved.'} />
      {!canApprove && <div className="alert info">{lang === 'bn' ? 'আপনি শুধু দেখতে পারবেন; অনুমোদন মালিক বা অনুমোদনপ্রাপ্ত ব্যবহারকারীর কাজ।' : 'You can view only; approval is for the owner or an authorised user.'}</div>}
      <div className="pill-tabs">
        {[['pending', `${t('pending')} (${fmt(list.filter((r) => r.status === 'pending').length)})`], ['done', t('complete')]].map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {!rows ? <div className="card"><Loading text={t('loading')} /></div> : !filtered.length ? <div className="card"><Empty text={t('noData')} /></div> : filtered.map((r) => {
        const p = payload(r);
        return (
          <div className="card" key={r.id}>
            <div className="row between">
              <div>
                <div className="row"><Badge status={r.status}>{t(r.status) || r.status}</Badge> <b>{r.title}</b></div>
                <div className="muted small" style={{ marginTop: 4 }}>
                  {tlabel(r.type)} · {r.requester || '—'} · {date((r.created_at || '').slice(0, 10))}
                </div>
                <div className="small" style={{ marginTop: 6 }}>
                  {p.amount ? <>{t('amount')}: <b>{money(p.amount)}</b> · </> : null}
                  {p.category ? <>{t('categoryLabel')}: {catLabel(p.category)} · </> : null}
                  {p.account ? <>{t('account')}: {t(p.account)} · </> : null}
                  {p.type ? <>{t('type')}: {catLabel(p.type)} · </> : null}
                  {p.notes ? <span className="muted">{p.notes}</span> : null}
                  {p.principal ? <>{t('principal')}: <b>{money(p.principal)}</b> ({t(p.kind) || p.kind})</> : null}
                  {p.batch_name ? <span className="muted"> · 🧺 {p.batch_name}</span> : p.batch_id ? <span className="muted"> · 🧺 #{p.batch_id}</span> : null}
                </div>
                {r.status !== 'pending' && r.reason && <div className="small muted" style={{ marginTop: 6 }}>{t('reason')}: {r.reason}</div>}
              </div>
              {r.status === 'pending' && canApprove && (
                <div className="row">
                  <button className="btn approve" disabled={busy === r.id} onClick={() => decide(r.id, 'approved')}>{t('approve')}</button>
                  <button className="btn reject" disabled={busy === r.id} onClick={() => decide(r.id, 'rejected')}>{t('reject')}</button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}
