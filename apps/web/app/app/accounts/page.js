'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT, dhakaToday } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, Stat, Loading, useToast } from '@/components/ui';
import { checkNonNegative } from '@/lib/validate';

const ACCS = ['cash', 'bank', 'bkash', 'nagad', 'rocket'];
const EXP_CATS = ['feed', 'fertilizer', 'medicine', 'pesticide', 'labour', 'irrigation', 'transport', 'rent', 'equipment', 'breed', 'other'];
const INC_CATS = ['other_income', 'subsidy', 'rental', 'interest_income'];
const TX_FILTER_TYPES = ['income', 'expense', 'stock_purchase', 'transfer', 'capital', 'loan_received', 'loan_repayment', 'dadon_received', 'dadon_return'];

export default function AccountsPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [summary, setSummary] = useState(null);
  const [txs, setTxs] = useState(null);
  const [batches, setBatches] = useState([]);
  const [parties, setParties] = useState([]);
  const [farms, setFarms] = useState([]);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [filter, setFilter] = useState({ from: '', to: '', type: '', account: '', q: '' });

  function load() {
    api('/accounts').then(setSummary).catch((e) => { toast(e.message, true); setSummary(null); });
    const p = new URLSearchParams();
    Object.entries(filter).forEach(([k, v]) => { if (v) p.set(k, v); });
    api(`/transactions?${p}`).then(setTxs).catch((e) => { toast(e.message, true); setTxs([]); });
  }
  useEffect(() => { setMe(getUser()); }, []);
  useEffect(() => { load(); }, [filter]);
  useEffect(() => {
    api('/batches').then(setBatches).catch(() => {});
    api('/parties').then(setParties).catch(() => {});
    api('/farms').then(setFarms).catch(() => {});
  }, []);

  const canMoney = !!me?.canMoney;

  function openNew(type) {
    setForm({ type, category: type === 'income' ? 'other_income' : type === 'transfer' ? 'transfer' : 'labour', amount: '', date: dhakaToday(), account: 'cash', to_account: 'bkash', batch_id: '', party_id: '', farm_id: '', head: '', notes: '' });
    setModal('tx');
  }
  async function save() {
    const err = checkNonNegative(form, [['amount', 'amount']], t);
    if (err) { toast(err, true); return; }
    if (!(Number(form.amount) > 0)) { toast(t('amount') + ' ⚠', true); return; }
    try {
      const r = await api('/transactions', { method: 'POST', body: { ...form, batch_id: form.batch_id || null, party_id: form.party_id || null, farm_id: form.farm_id || null } });
      if (r.pending) toast(lang === 'bn' ? 'অনুমোদনের জন্য পাঠানো হয়েছে — অনুমোদনের আগে হিসাবে যাবে না' : 'Sent for approval — not in the books until approved');
      else toast(t('saved'));
      setModal(null); load();
    } catch (e) { toast(e.message, true); }
  }
  async function reverse(id) {
    const reason = prompt(lang === 'bn' ? 'বাতিলের কারণ লিখুন' : 'Reason for reversal');
    if (reason === null) return;
    try { await api(`/transactions/${id}/reverse`, { method: 'POST', body: { reason } }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }

  if (!canMoney) return (<><PageHead title={t('accounts')} /><div className="card"><Empty text={t('moneyHidden')} /></div></>);

  const typeLabel = (x) => { const v = t(x); return v === x ? String(x).replace(/_/g, ' ') : v; };
  const catLabel = (c) => { if (!c) return '—'; const v = t(c); return v === c ? String(c).replace(/_/g, ' ') : v; };

  return (
    <>
      <PageHead
        title={t('accounts')} subtitle={lang === 'bn' ? 'হিসাব, খতিয়ান আর সব লেনদেন এক জায়গায়।' : 'Money summary, ledger and every transaction in one place.'}
        actions={<>
          <button className="btn" onClick={() => openNew('income')}>＋ {t('income')}</button>
          <button className="btn" onClick={() => openNew('transfer')}>⇄ {t('transferTitle')}</button>
          <button className="btn" onClick={() => openNew('capital')}>＋ {t('capital')}</button>
          <button className="btn primary" onClick={() => openNew('expense')}>＋ {t('expense')}</button>
        </>}
      />

      {!summary ? <div className="card"><Loading text={t('loading')} /></div> : (
        <>
          {(summary.negativeAccounts || []).length > 0 && (
            <div className="alert high">
              <span>🔴</span>
              <div><b>{t('negativeAccountsWarn')}</b> {summary.negativeAccounts.map((a) => `${t(a)}: ${money(summary.balances[a])}`).join(' · ')}</div>
            </div>
          )}
          <div className="grid g4" style={{ marginBottom: 14 }}>
            {ACCS.map((a) => <Stat key={a} label={t(a)} value={money(summary.balances[a] || 0)} tone={Number(summary.balances[a]) < 0 ? 'bad' : ''} />)}
          </div>
          <div className="grid g4" style={{ marginBottom: 16 }}>
            <Stat label={t('income')} value={money(summary.income)} tone="good" />
            <Stat label={t('expense')} value={money(summary.expense)} tone="bad" />
            <Stat label={t('stockPurchase')} value={money(summary.stockPurchase || 0)} sub={lang === 'bn' ? 'স্টক বাড়ে, নগদ কমে (খরচ নয়)' : 'Adds stock, reduces cash (not an expense)'} />
            <Stat label={t('receivables')} value={money(summary.receivables)} sub={`${t('payables')}: ${money(summary.payables)}`} />
          </div>
        </>
      )}

      <div className="card">
        <div className="card-head"><h3>{t('transactionLedger')}</h3></div>
        <div className="filters">
          <Field label={t('date')}><input type="date" value={filter.from} onChange={(e) => setFilter({ ...filter, from: e.target.value, to: e.target.value })} /></Field>
          <Field label="→"><input type="date" value={filter.to} onChange={(e) => setFilter({ ...filter, to: e.target.value })} /></Field>
          <Field label={t('type')}>
            <select value={filter.type} onChange={(e) => setFilter({ ...filter, type: e.target.value })}>
              <option value="">{t('all')}</option>
              {TX_FILTER_TYPES.map((x) => <option key={x} value={x}>{typeLabel(x)}</option>)}
            </select>
          </Field>
          <Field label={t('account')}>
            <select value={filter.account} onChange={(e) => setFilter({ ...filter, account: e.target.value })}>
              <option value="">{t('all')}</option>
              {ACCS.map((a) => <option key={a} value={a}>{t(a)}</option>)}
            </select>
          </Field>
          <div className="search-box">
            <span>🔍</span>
            <input type="search" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} placeholder={t('searchPlaceholder')} aria-label={t('search')} />
          </div>
        </div>
        {!txs ? <Loading text={t('loading')} /> : !txs.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('date')}</th><th>{t('type')}</th><th>{t('categoryLabel')}</th><th>{t('account')}</th><th>{t('batches')}</th><th>{t('party')}</th><th className="num">{t('amount')}</th><th>{t('notes')}</th><th></th></tr></thead>
              <tbody>
                {txs.map((x) => (
                  <tr key={x.id} style={x.reverses_id ? { opacity: 0.65 } : undefined}>
                    <td className="mono">{date(x.date)}</td>
                    <td><Badge status={x.type === 'income' ? 'active' : x.type === 'expense' ? 'low' : 'planned'}>{typeLabel(x.type)}</Badge></td>
                    <td>{catLabel(x.category)}</td>
                    <td>{t(x.account)}{x.type === 'transfer' && x.to_account ? ` → ${t(x.to_account)}` : ''}</td>
                    <td>{x.batch_name || '—'}</td>
                    <td>{x.party_name || '—'}</td>
                    <td className="num"><b>{money(x.amount)}</b></td>
                    <td className="small muted">{[x.head, x.notes].filter(Boolean).join(' — ')}</td>
                    <td className="right">{!x.reverses_id && <button className="btn small ghost" onClick={() => reverse(x.id)} title={t('reverse')} aria-label={t('reverse')}>↩</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="muted small" style={{ marginTop: 10 }}>{lang === 'bn' ? 'টাকার এন্ট্রি মোছে না — ভুল হলে বিপরীত এন্ট্রি (↩) হয়। অনুমোদনের অপেক্ষায় থাকা খরচ হিসাবে ধরা হয় না।' : 'Money entries are never deleted — a correction is a visible reversal line (↩). Pending approvals are not in the books.'}</div>
      </div>

      {modal === 'tx' && (
        <Modal title={t('addExpenseTitle')} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('type')}>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value, category: e.target.value === 'income' ? 'other_income' : e.target.value === 'transfer' ? 'transfer' : 'labour' })}>
                {['expense', 'income', 'transfer', 'capital'].map((x) => <option key={x} value={x}>{t(x)}</option>)}
              </select>
            </Field>
            <Field label={t('date')}><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            {form.type !== 'transfer' && (
              <Field label={t('categoryLabel')}>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {(form.type === 'income' ? INC_CATS : EXP_CATS).map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
                </select>
              </Field>
            )}
            <Field label={t('amount')}><input type="number" min="0" step="any" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
            <Field label={t('account')}>
              <select value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value })}>
                {ACCS.map((a) => <option key={a} value={a}>{t(a)}</option>)}
              </select>
            </Field>
            {form.type === 'transfer' && (
              <Field label={t('toAccount')}>
                <select value={form.to_account} onChange={(e) => setForm({ ...form, to_account: e.target.value })}>
                  {ACCS.map((a) => <option key={a} value={a}>{t(a)}</option>)}
                </select>
              </Field>
            )}
            <Field label={t('batches')}>
              <select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
                <option value="">{t('sharedCosts')}</option>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label={t('farm')}>
              <select value={form.farm_id} onChange={(e) => setForm({ ...form, farm_id: e.target.value })}>
                <option value="">—</option>
                {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            <Field label={t('party')}>
              <select value={form.party_id} onChange={(e) => setForm({ ...form, party_id: e.target.value })}>
                <option value="">—</option>
                {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label={t('notes')}><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
          {form.type === 'expense' && <div className="muted small" style={{ marginTop: 10 }}>{lang === 'bn' ? 'সীমার বেশি খরচ অনুমোদনের বাক্সে যাবে; অনুমোদনের আগে হিসাবে যাবে না।' : 'Expenses above the limit go to the approval inbox and are not in the books until approved.'}</div>}
        </Modal>
      )}
    </>
  );
}
