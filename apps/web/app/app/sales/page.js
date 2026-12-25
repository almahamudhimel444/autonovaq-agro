'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT, dhakaToday } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, Loading, Stat, useToast } from '@/components/ui';
import { checkNonNegative } from '@/lib/validate';

const UNITS = ['kg', 'mon', 'pcs', 'litre', 'dozen', 'hali', 'bundle', 'aati', 'mon'];
const ACCS = ['cash', 'bank', 'bkash', 'nagad', 'rocket'];
const SALE_FIELDS = [
  ['qty', 'qty'], ['unit_price', 'unitPrice'], ['discount', 'discount'], ['commission', 'commission'],
  ['transport', 'transport'], ['toll', 'toll'], ['paid', 'paid'],
];

export default function SalesPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [sales, setSales] = useState(null);
  const [summary, setSummary] = useState(null);
  const [batches, setBatches] = useState([]);
  const [parties, setParties] = useState([]);
  const [items, setItems] = useState([]);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [payFor, setPayFor] = useState(null);
  const [pay, setPay] = useState({ amount: '', account: 'cash', notes: '' });
  const [form, setForm] = useState(null);
  const [override, setOverride] = useState('');
  const [invoice, setInvoice] = useState(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState({ party: '', due: false });

  function load() {
    api('/sales').then(setSales).catch((e) => { toast(e.message, true); setSales([]); });
    api('/accounts').then(setSummary).catch(() => {});
  }
  useEffect(() => {
    setMe(getUser()); load();
    api('/batches').then(setBatches).catch(() => {});
    api('/parties').then(setParties).catch(() => {});
    api('/stock-items').then(setItems).catch(() => {});
  }, []);

  const canMoney = !!me?.canMoney;
  const totalSaleDue = (sales || []).reduce((s, x) => s + Math.max(0, Number(x.total) - Number(x.paid)), 0);

  function openNew() {
    setEditing(null); setOverride('');
    setForm({ batch_id: '', party_id: '', item_id: '', qty: '', unit: 'kg', unit_price: '', discount: '', commission: '', transport: '', toll: '', paid: '', account: 'cash', date: dhakaToday(), notes: '' });
    setModal(true);
  }
  function openEdit(s) {
    setEditing(s); setOverride('');
    setForm({
      batch_id: s.batch_id || '', party_id: s.party_id || '', item_id: s.item_id || '', qty: s.qty, unit: s.unit,
      unit_price: s.unit_price, discount: s.discount || '', commission: s.commission || '', transport: s.transport || '',
      toll: s.toll || '', paid: s.paid, account: s.account || 'cash', date: s.date, notes: s.notes || '', invoice_no: s.invoice_no,
    });
    setModal(true);
  }

  async function save() {
    const err = checkNonNegative(form, SALE_FIELDS, t);
    if (err) { toast(err, true); return; }
    if (!(Number(form.qty) > 0) || !(Number(form.unit_price) > 0)) { toast(lang === 'bn' ? 'পরিমাণ ও দাম দিন' : 'Enter quantity and price', true); return; }
    try {
      let res;
      if (editing) {
        res = await api(`/sales/${editing.id}`, { method: 'PATCH', body: { ...form, batch_id: form.batch_id || null, party_id: form.party_id || null, item_id: form.item_id || null } });
      } else {
        res = await api('/sales', { method: 'POST', body: { ...form, batch_id: form.batch_id || null, party_id: form.party_id || null, item_id: form.item_id || null, override_reason: override || undefined } });
      }
      if (res.pending) toast(lang === 'bn' ? 'বাকির সীমা ছাড়িয়েছে; অনুমোদনের বাক্সে পাঠানো হয়েছে' : 'Credit limit exceeded; sent to approvals');
      else if (res.warning) toast(`${t('saved')} — ${res.warning}`, true);
      else {
        const hidden = editing ? false : ((filter.party && String(form.party_id) !== String(filter.party)) || (filter.due && Number(form.paid) > 0));
        toast(hidden ? `${t('saved')} — ${t('savedFiltered')}` : t('saved'));
      }
      setModal(false); load();
    } catch (e) { toast(e.message, true); }
  }

  async function savePayment() {
    try {
      const res = await api('/payments', { method: 'POST', body: { direction: 'receive', party_id: payFor.party_id, sale_id: payFor.id, amount: pay.amount, account: pay.account, notes: pay.notes } });
      toast(res.warning ? `${t('saved')} — ${res.warning}` : t('saved'), !!res.warning);
      setPayFor(null); setPay({ amount: '', account: 'cash', notes: '' }); load();
    } catch (e) { toast(e.message, true); }
  }

  async function removeSale(s) {
    if (!confirm(`${t('delete')} — ${s.invoice_no || '#' + s.id}? ${lang === 'bn' ? 'সংশ্লিষ্ট টাকার এন্ট্রি বিপরীত হবে।' : 'Linked money entries will be reversed.'}`)) return;
    const reason = prompt(t('reason'), lang === 'bn' ? 'বিক্রি মুছে ফেলা' : 'Sale deleted');
    if (reason === null) return;
    try { await api(`/sales/${s.id}?reason=${encodeURIComponent(reason || '')}`, { method: 'DELETE' }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }

  async function openInvoice(s) {
    try { setInvoice(await api(`/sales/${s.id}/invoice`)); } catch (e) { toast(e.message, true); }
  }

  if (!canMoney) return (<><PageHead title={t('sales')} /><div className="card"><Empty text={t('moneyHidden')} /></div></>);

  const needle = q.trim().toLowerCase();
  const shown = (sales || []).filter((s) => {
    if (filter.party && String(s.party_id || '') !== filter.party) return false;
    if (filter.due && !(Number(s.total) - Number(s.paid) > 0.001)) return false;
    if (!needle) return true;
    return [s.invoice_no, s.party_name, s.batch_name, s.item_name, s.notes].some((v) => String(v || '').toLowerCase().includes(needle));
  });

  return (
    <>
      <PageHead
        title={t('sales')}
        subtitle={`${t('receivables')}: ${money(summary ? summary.receivables : totalSaleDue)} · ${t('due')}: ${money(totalSaleDue)}`}
        actions={<button className="btn primary" onClick={openNew}>＋ {t('newSale')}</button>}
      />
      <div className="grid g2" style={{ marginBottom: 16 }}>
        <Stat label={t('receivables')} value={money(summary ? summary.receivables : totalSaleDue)} sub={`${t('accounts')} · ${t('parties')}`} />
        <Stat label={t('due')} value={money(totalSaleDue)} sub={t('sales')} />
      </div>
      <div className="card">
        <div className="filters">
          <div className="search-box">
            <span>🔍</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('search')} />
          </div>
          <Field label={t('party')}>
            <select value={filter.party} onChange={(e) => setFilter({ ...filter, party: e.target.value })}>
              <option value="">{t('allParties')}</option>
              {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <label className="field check" style={{ minHeight: 42 }}>
            <input type="checkbox" checked={filter.due} onChange={(e) => setFilter({ ...filter, due: e.target.checked })} /> {t('dueOnly')}
          </label>
        </div>
        {!sales ? <Loading text={t('loading')} /> : !shown.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('date')}</th><th>{t('invoice')}</th><th>{t('party')}</th><th>{t('batches')}</th><th className="num">{t('qty')}</th><th className="num">{t('unitPrice')}</th><th className="num">{t('total')}</th><th className="num">{t('paid')}</th><th className="num">{t('due')}</th><th>{t('notes')}</th><th>{t('actions')}</th></tr></thead>
              <tbody>
                {shown.map((s) => {
                  const due = Number(s.total) - Number(s.paid);
                  return (
                    <tr key={s.id}>
                      <td className="mono">{date(s.date)}</td>
                      <td className="mono small">{s.invoice_no}</td>
                      <td>{s.party_name || <span className="muted">{t('cashBuyer')}</span>}</td>
                      <td>{s.batch_name || '—'}</td>
                      <td className="num">{fmt(s.qty, 2)} {t(s.unit)}</td>
                      <td className="num">{money(s.unit_price)}</td>
                      <td className="num"><b>{money(s.total)}</b></td>
                      <td className="num">{money(s.paid)}</td>
                      <td className="num">{due > 0.001 ? <Badge status="pending">{money(due)}</Badge> : '—'}</td>
                      <td className="small muted">{s.notes || ''}</td>
                      <td className="right">
                        <div className="row" style={{ justifyContent: 'flex-end' }}>
                          {due > 0.001 && <button className="btn small approve" onClick={() => { setPayFor(s); setPay({ amount: due, account: 'cash', notes: '' }); }}>{t('receive')}</button>}
                          <button className="btn small" onClick={() => openInvoice(s)}>{t('invoice')}</button>
                          <button className="btn small" onClick={() => openEdit(s)}>{t('edit')}</button>
                          <button className="btn small ghost" onClick={() => removeSale(s)} aria-label={t('delete')}>🗑</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && form && (
        <Modal title={editing ? `${t('editSale')} — ${editing.invoice_no || ''}` : t('newSale')} wide onClose={() => setModal(false)}
          footer={<><button className="btn" onClick={() => setModal(false)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('batches')}>
              <select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
                <option value="">—</option>
                {batches.filter((b) => b.status !== 'closed' || String(b.id) === String(form.batch_id)).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label={t('party')}>
              <select value={form.party_id} onChange={(e) => setForm({ ...form, party_id: e.target.value })}>
                <option value="">{t('cashBuyer')}</option>
                {parties.map((p) => <option key={p.id} value={p.id}>{p.name} ({t(p.type)})</option>)}
              </select>
            </Field>
            <Field label={t('stockItem')}>
              <select value={form.item_id} onChange={(e) => setForm({ ...form, item_id: e.target.value })} disabled={!!editing}>
                <option value="">—</option>
                {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({fmt(it.qty, 1)} {t(it.unit)})</option>)}
              </select>
            </Field>
            <Field label={t('date')}><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label={t('qty')}><input type="number" min="0" step="any" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></Field>
            <Field label={t('unit')}>
              <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                {UNITS.map((u) => <option key={u} value={u}>{t(u)}</option>)}
              </select>
            </Field>
            <Field label={t('unitPrice')}><input type="number" min="0" step="any" value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} /></Field>
            <Field label={t('discount')}><input type="number" min="0" step="any" value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} /></Field>
            <Field label={t('commission')}><input type="number" min="0" step="any" value={form.commission} onChange={(e) => setForm({ ...form, commission: e.target.value })} /></Field>
            <Field label={t('transport')}><input type="number" min="0" step="any" value={form.transport} onChange={(e) => setForm({ ...form, transport: e.target.value })} /></Field>
            <Field label={t('toll')}><input type="number" min="0" step="any" value={form.toll} onChange={(e) => setForm({ ...form, toll: e.target.value })} /></Field>
            <Field label={lang === 'bn' ? 'পাওয়া টাকা (ফাঁকা = পুরো পাওয়া)' : 'Paid (empty = fully paid)'} hint={lang === 'bn' ? 'ফাঁকা রাখলে পুরো টাকা পাওয়া ধরা হবে' : 'Leave empty to mark fully paid'}>
              <input type="number" min="0" step="any" value={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.value })} />
            </Field>
            <Field label={t('account')}>
              <select value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value })}>
                {ACCS.map((a) => <option key={a} value={a}>{t(a)}</option>)}
              </select>
            </Field>
            <Field label={t('saleNote')}><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
          {!editing && (
            <div className="alert info" style={{ marginTop: 12 }}>
              {lang === 'bn' ? 'ওষুধের অপেক্ষাকাল চললে বিক্রি বন্ধ থাকবে। মালিক বা অনুমোদনসহ ম্যানেজার কারণ লিখে ওভাররাইড করতে পারবেন।' : 'A sale inside a withdrawal period is blocked. An owner or authorised manager can override with a reason.'}
              <input style={{ marginTop: 8 }} value={override} onChange={(e) => setOverride(e.target.value)} placeholder={lang === 'bn' ? 'ওভাররাইডের কারণ (ঐচ্ছিক)' : 'Override reason (optional)'} />
            </div>
          )}
          {editing && (
            <div className="alert info" style={{ marginTop: 12 }}>
              {lang === 'bn' ? 'টাকার পরিবর্তন হলে খতিয়ানে দৃশ্যমান সমন্বয় এন্ট্রি হবে; পুরনো এন্ট্রি মুছে যাবে না।' : 'Money changes post visible adjustment entries in the ledger; old entries are never erased.'}
            </div>
          )}
        </Modal>
      )}

      {payFor && (
        <Modal title={`${t('receive')} — ${payFor.party_name || t('cashBuyer')} (${money(payFor.total - payFor.paid)})`} onClose={() => setPayFor(null)}
          footer={<><button className="btn" onClick={() => setPayFor(null)}>{t('cancel')}</button><button className="btn primary" onClick={savePayment}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('amount')}><input type="number" min="0" step="any" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} autoFocus /></Field>
            <Field label={t('account')}>
              <select value={pay.account} onChange={(e) => setPay({ ...pay, account: e.target.value })}>
                {ACCS.map((a) => <option key={a} value={a}>{t(a)}</option>)}
              </select>
            </Field>
            <Field label={t('notes')}><input value={pay.notes} onChange={(e) => setPay({ ...pay, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {invoice && (
        <Modal title={`${t('invoiceView')} — ${invoice.sale.invoice_no || '#' + invoice.sale.id}`} onClose={() => setInvoice(null)}
          footer={<><button className="btn" onClick={() => setInvoice(null)}>{t('close')}</button><button className="btn primary" onClick={() => window.print()}>🖨 {t('printInvoice')}</button></>}>
          <div className="invoice-box">
            <h3 style={{ marginBottom: 4 }}>{invoice.org?.name || invoice.tenant?.name}</h3>
            <div className="muted small" style={{ marginBottom: 10 }}>{[invoice.org?.address, invoice.org?.phone].filter(Boolean).join(' · ')}</div>
            <div className="invoice-row"><span>{t('invoice')}</span><b>{invoice.sale.invoice_no}</b></div>
            <div className="invoice-row"><span>{t('date')}</span><b>{date(invoice.sale.date)}</b></div>
            <div className="invoice-row"><span>{t('party')}</span><b>{invoice.sale.party_name || t('cashBuyer')}</b></div>
            {invoice.sale.batch_name && <div className="invoice-row"><span>{t('batches')}</span><b>{invoice.sale.batch_name}</b></div>}
            {invoice.sale.item_name && <div className="invoice-row"><span>{t('itemName')}</span><b>{invoice.sale.item_name}</b></div>}
            <div className="invoice-row"><span>{t('qty')} × {t('unitPrice')}</span><b>{fmt(invoice.sale.qty, 2)} {t(invoice.sale.unit)} × {money(invoice.sale.unit_price)}</b></div>
            {Number(invoice.sale.discount) > 0 && <div className="invoice-row"><span>{t('discount')}</span><b>- {money(invoice.sale.discount)}</b></div>}
            {Number(invoice.sale.commission) > 0 && <div className="invoice-row"><span>{t('commission')}</span><b>- {money(invoice.sale.commission)}</b></div>}
            {Number(invoice.sale.transport) > 0 && <div className="invoice-row"><span>{t('transport')}</span><b>{money(invoice.sale.transport)}</b></div>}
            {Number(invoice.sale.toll) > 0 && <div className="invoice-row"><span>{t('toll')}</span><b>{money(invoice.sale.toll)}</b></div>}
            <div className="invoice-row"><span><b>{t('total')}</b></span><b>{money(invoice.sale.total)}</b></div>
            <div className="invoice-row"><span>{t('paid')}</span><b>{money(invoice.sale.paid)}</b></div>
            <div className="invoice-row"><span>{t('due')}</span><b>{money(invoice.sale.due)}</b></div>
            {invoice.sale.notes && <div className="invoice-row"><span>{t('notes')}</span><b>{invoice.sale.notes}</b></div>}
          </div>
        </Modal>
      )}
    </>
  );
}
