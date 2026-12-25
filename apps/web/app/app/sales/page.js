'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, useToast } from '@/components/ui';

const UNITS = ['kg', 'mon', 'pcs', 'litre', 'dozen', 'hali', 'bundle', 'aati'];

export default function SalesPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [sales, setSales] = useState([]);
  const [batches, setBatches] = useState([]);
  const [parties, setParties] = useState([]);
  const [items, setItems] = useState([]);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(false);
  const [payFor, setPayFor] = useState(null);
  const [pay, setPay] = useState({ amount: '', account: 'cash', notes: '' });
  const [form, setForm] = useState(null);
  const [override, setOverride] = useState('');

  function load() { api('/sales').then(setSales).catch((e) => toast(e.message, true)); }
  useEffect(() => {
    setMe(getUser()); load();
    api('/batches').then(setBatches).catch(() => {});
    api('/parties').then(setParties).catch(() => {});
    api('/stock-items').then(setItems).catch(() => {});
  }, []);

  const canMoney = !!me?.canMoney;
  const totalDue = sales.reduce((s, x) => s + Math.max(0, Number(x.total) - Number(x.paid)), 0);

  function openNew() {
    setOverride('');
    setForm({ batch_id: '', party_id: '', item_id: '', qty: '', unit: 'kg', unit_price: '', discount: '', commission: '', transport: '', toll: '', paid: '', account: 'cash', date: new Date().toISOString().slice(0, 10), notes: '' });
    setModal(true);
  }

  async function save() {
    if (!(Number(form.qty) > 0) || !(Number(form.unit_price) > 0)) { toast(lang === 'bn' ? 'পরিমাণ ও দাম দিন' : 'Enter quantity and price', true); return; }
    try {
      const res = await api('/sales', { method: 'POST', body: { ...form, batch_id: form.batch_id || null, party_id: form.party_id || null, item_id: form.item_id || null, override_reason: override || undefined } });
      if (res.pending) toast(lang === 'bn' ? 'বাকির সীমা ছাড়িয়েছে; অনুমোদনের বাক্সে পাঠানো হয়েছে' : 'Credit limit exceeded; sent to approvals');
      else toast(t('save'));
      setModal(false); load();
    } catch (e) {
      if (e.status === 423) toast(e.message, true);
      else toast(e.message, true);
    }
  }

  async function savePayment() {
    try {
      await api('/payments', { method: 'POST', body: { direction: 'receive', party_id: payFor.party_id, sale_id: payFor.id, amount: pay.amount, account: pay.account, notes: pay.notes } });
      toast(t('save')); setPayFor(null); setPay({ amount: '', account: 'cash', notes: '' }); load();
      api('/sales').then(setSales);
    } catch (e) { toast(e.message, true); }
  }

  if (!canMoney) return (<><PageHead title={t('sales')} /><div className="card"><Empty text={t('moneyHidden')} /></div></>);

  return (
    <>
      <PageHead
        title={t('sales')} subtitle={`${t('due')}: ${money(totalDue)}`}
        actions={<button className="btn primary" onClick={openNew}>＋ {t('newSale')}</button>}
      />
      <div className="card">
        {!sales.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('date')}</th><th>{t('invoice')}</th><th>{t('party')}</th><th>{t('batches')}</th><th className="num">{t('qty')}</th><th className="num">{t('unitPrice')}</th><th className="num">{t('total')}</th><th className="num">{t('paid')}</th><th className="num">{t('due')}</th><th></th></tr></thead>
              <tbody>
                {sales.map((s) => {
                  const due = Number(s.total) - Number(s.paid);
                  return (
                    <tr key={s.id}>
                      <td className="mono">{date(s.date)}</td>
                      <td className="mono small">{s.invoice_no}</td>
                      <td>{s.party_name || <span className="muted">{lang === 'bn' ? 'নগদ ক্রেতা' : 'Cash buyer'}</span>}</td>
                      <td>{s.batch_name || '—'}</td>
                      <td className="num">{fmt(s.qty, 2)} {t(s.unit) || s.unit}</td>
                      <td className="num">{money(s.unit_price)}</td>
                      <td className="num"><b>{money(s.total)}</b></td>
                      <td className="num">{money(s.paid)}</td>
                      <td className="num">{due > 0.001 ? <Badge status="pending">{money(due)}</Badge> : '—'}</td>
                      <td className="right">{due > 0.001 && <button className="btn small approve" onClick={() => { setPayFor(s); setPay({ amount: due, account: 'cash', notes: '' }); }}>{t('receive')}</button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && form && (
        <Modal title={t('newSale')} wide onClose={() => setModal(false)}
          footer={<><button className="btn" onClick={() => setModal(false)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('batches')}>
              <select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
                <option value="">—</option>
                {batches.filter((b) => b.status !== 'closed').map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label={t('party')}>
              <select value={form.party_id} onChange={(e) => setForm({ ...form, party_id: e.target.value })}>
                <option value="">{lang === 'bn' ? 'নগদ ক্রেতা' : 'Cash buyer'}</option>
                {parties.map((p) => <option key={p.id} value={p.id}>{p.name} ({t(p.type) || p.type})</option>)}
              </select>
            </Field>
            <Field label={t('stockItem')}>
              <select value={form.item_id} onChange={(e) => setForm({ ...form, item_id: e.target.value })}>
                <option value="">—</option>
                {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({fmt(it.qty, 1)} {it.unit})</option>)}
              </select>
            </Field>
            <Field label={t('date')}><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label={t('qty')}><input type="number" step="any" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></Field>
            <Field label={t('unit')}>
              <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                {UNITS.map((u) => <option key={u} value={u}>{t(u) || u}</option>)}
              </select>
            </Field>
            <Field label={t('unitPrice')}><input type="number" step="any" value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} /></Field>
            <Field label={t('discount')}><input type="number" step="any" value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} /></Field>
            <Field label={t('commission')}><input type="number" step="any" value={form.commission} onChange={(e) => setForm({ ...form, commission: e.target.value })} /></Field>
            <Field label={t('transport')}><input type="number" step="any" value={form.transport} onChange={(e) => setForm({ ...form, transport: e.target.value })} /></Field>
            <Field label={t('toll')}><input type="number" step="any" value={form.toll} onChange={(e) => setForm({ ...form, toll: e.target.value })} /></Field>
            <Field label={t('paid')} hint={lang === 'bn' ? 'ফাঁকা রাখলে পুরো টাকা পাওয়া ধরা হবে' : 'Leave empty to mark fully paid'}>
              <input type="number" step="any" value={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.value })} />
            </Field>
            <Field label={t('account')}>
              <select value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value })}>
                {['cash', 'bank', 'bkash', 'nagad', 'rocket'].map((a) => <option key={a} value={a}>{t(a)}</option>)}
              </select>
            </Field>
            <Field label={t('notes')}><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
          <div className="alert info" style={{ marginTop: 12 }}>
            {lang === 'bn' ? 'ওষুধের অপেক্ষাকাল চললে বিক্রি বন্ধ থাকবে। মালিক বা অনুমোদনসহ ম্যানেজার কারণ লিখে ওভাররাইড করতে পারবেন।' : 'A sale inside a withdrawal period is blocked. An owner or authorised manager can override with a reason.'}
            <input style={{ marginTop: 8 }} value={override} onChange={(e) => setOverride(e.target.value)} placeholder={lang === 'bn' ? 'ওভাররাইডের কারণ (ঐচ্ছিক)' : 'Override reason (optional)'} />
          </div>
        </Modal>
      )}

      {payFor && (
        <Modal title={`${t('receive')} — ${payFor.party_name || ''} (${money(payFor.total - payFor.paid)})`} onClose={() => setPayFor(null)}
          footer={<><button className="btn" onClick={() => setPayFor(null)}>{t('cancel')}</button><button className="btn primary" onClick={savePayment}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('amount')}><input type="number" step="any" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} autoFocus /></Field>
            <Field label={t('account')}>
              <select value={pay.account} onChange={(e) => setPay({ ...pay, account: e.target.value })}>
                {['cash', 'bank', 'bkash', 'nagad', 'rocket'].map((a) => <option key={a} value={a}>{t(a)}</option>)}
              </select>
            </Field>
            <Field label={t('notes')}><input value={pay.notes} onChange={(e) => setPay({ ...pay, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
