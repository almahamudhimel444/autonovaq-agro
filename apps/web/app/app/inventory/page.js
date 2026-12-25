'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT, dhakaToday } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, Loading, useToast } from '@/components/ui';
import { checkNonNegative } from '@/lib/validate';

const CATS = ['feed', 'seed', 'fertilizer', 'medicine', 'fuel', 'packaging', 'produce', 'other'];
const MOVES = ['purchase', 'use', 'production', 'wastage', 'adjustment', 'home_use', 'gift'];
const UNITS = ['kg', 'mon', 'pcs', 'litre', 'dose', 'bag', 'bundle'];

export default function InventoryPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [moves, setMoves] = useState(null);
  const [batches, setBatches] = useState([]);
  const [parties, setParties] = useState([]);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [transfer, setTransfer] = useState(null);
  const [q, setQ] = useState('');
  const [mFilter, setMFilter] = useState({ item: '', type: '' });

  function load() {
    api('/stock-items').then(setItems).catch((e) => { toast(e.message, true); setItems([]); });
    api('/stock-movements').then(setMoves).catch((e) => { toast(e.message, true); setMoves([]); });
  }
  useEffect(() => {
    load(); setMe(getUser());
    api('/batches').then(setBatches).catch(() => {});
    api('/parties').then(setParties).catch(() => {});
  }, []);

  const canMoney = !!me?.canMoney;

  function openItem(it) { setForm(it ? { ...it } : { name: '', category: 'feed', unit: 'kg', reorder_level: '', notes: '' }); setModal('item'); }
  function openMove(type) { setForm({ item_id: items?.[0]?.id || '', type: type || 'purchase', qty: '', unit_cost: '', amount: '', date: dhakaToday(), batch_id: '', party_id: '', account: 'cash', expiry_date: '', notes: '' }); setModal('move'); }

  async function saveItem() {
    if (!form.name || !String(form.name).trim()) { toast(t('itemName') + ' ⚠', true); return; }
    const err = checkNonNegative(form, [['reorder_level', 'reorder']], t);
    if (err) { toast(err, true); return; }
    try {
      if (form.id) await api(`/stock-items/${form.id}`, { method: 'PATCH', body: form });
      else await api('/stock-items', { method: 'POST', body: form });
      toast(t('saved')); setModal(null); load();
    } catch (e) { toast(e.message, true); }
  }
  async function delItem(it) {
    if (!confirm(`${t('delete')} — ${it.name}?`)) return;
    try { await api(`/stock-items/${it.id}`, { method: 'DELETE' }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }
  async function saveMove() {
    const err = checkNonNegative(form, [['qty', 'qty'], ['unit_cost', 'unitCost'], ['amount', 'amount']], t);
    if (err) { toast(err, true); return; }
    if (!(Number(form.qty) > 0)) { toast(t('enterQty'), true); return; }
    try {
      await api('/stock-movements', { method: 'POST', body: { ...form, batch_id: form.batch_id || null, party_id: form.party_id || null } });
      const hidden = (mFilter.item && String(form.item_id) !== String(mFilter.item)) || (mFilter.type && form.type !== mFilter.type);
      toast(hidden ? `${t('saved')} — ${t('savedFiltered')}` : t('saved'));
      setModal(null); load();
    } catch (e) { toast(e.message, true); }
  }
  async function saveTransfer() {
    const err = checkNonNegative(transfer, [['qty', 'qty']], t);
    if (err) { toast(err, true); return; }
    if (!(Number(transfer.qty) > 0)) { toast(t('enterQty'), true); return; }
    try {
      await api('/stock-transfers', { method: 'POST', body: { ...transfer, from_batch_id: transfer.from_batch_id || null, to_batch_id: transfer.to_batch_id || null } });
      toast(t('saved')); setTransfer(null); load();
    } catch (e) { toast(e.message, true); }
  }

  const lowCount = (items || []).filter((i) => i.low).length;
  const totalValue = (items || []).reduce((s, i) => s + Number(i.value || 0), 0);
  const needle = q.trim().toLowerCase();
  const shownItems = (items || []).filter((it) => !needle || [it.name, t(it.category), it.notes].some((v) => String(v || '').toLowerCase().includes(needle)));
  const shownMoves = (moves || []).filter((m) => {
    if (mFilter.item && String(m.item_id) !== String(mFilter.item)) return false;
    if (mFilter.type && m.type !== mFilter.type) return false;
    if (!needle) return true;
    return [m.item_name, m.batch_name, m.party_name, m.notes, t(m.type)].some((v) => String(v || '').toLowerCase().includes(needle));
  });

  return (
    <>
      <PageHead
        title={t('inventory')} subtitle={t('landF3d')}
        actions={<>
          <button className="btn" onClick={() => setTransfer({ from_item_id: items?.[0]?.id || '', to_item_id: items?.[0]?.id || '', qty: '', date: dhakaToday(), notes: '' })}>⇄ {t('transfer')}</button>
          <button className="btn" onClick={() => openMove('purchase')}>＋ {t('addMovement')}</button>
          <button className="btn primary" onClick={() => openItem()}>＋ {t('addItem')}</button>
        </>}
      />
      {lowCount > 0 && <div className="alert medium">🟡 {lang === 'bn' ? `${fmt(lowCount)}টি আইটেমের স্টক কম` : `${fmt(lowCount)} item(s) are low in stock`}</div>}

      <div className="card">
        <div className="card-head"><h3>{t('stockQty')}</h3>{canMoney && <span className="muted small">{t('stockValue')}: <b>{money(totalValue)}</b></span>}</div>
        <div className="filters">
          <div className="search-box">
            <span>🔍</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('search')} />
          </div>
        </div>
        {!items ? <Loading text={t('loading')} /> : !shownItems.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('itemName')}</th><th>{t('categoryLabel')}</th><th className="num">{t('stockQty')}</th><th className="num">{t('reorder')}</th>{canMoney && <th className="num">{t('avgCost')}</th>}{canMoney && <th className="num">{t('stockValue')}</th>}<th></th></tr></thead>
              <tbody>
                {shownItems.map((it) => (
                  <tr key={it.id}>
                    <td><b>{it.name}</b> {it.low && <Badge status="low">{t('low')}</Badge>}</td>
                    <td>{t(it.category)}</td>
                    <td className="num">{fmt(it.qty, 2)} {t(it.unit)}</td>
                    <td className="num">{fmt(it.reorder_level)}</td>
                    {canMoney && <td className="num">{money(it.avg_cost)}</td>}
                    {canMoney && <td className="num">{money(it.value)}</td>}
                    <td className="right">
                      <div className="row" style={{ justifyContent: 'flex-end' }}>
                        <button className="btn small" onClick={() => openItem(it)}>{t('edit')}</button>
                        <button className="btn small ghost" onClick={() => delItem(it)} aria-label={t('delete')}>🗑</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head"><h3>{t('movements')}</h3></div>
        <div className="filters">
          <Field label={t('itemName')}>
            <select value={mFilter.item} onChange={(e) => setMFilter({ ...mFilter, item: e.target.value })}>
              <option value="">{t('all')}</option>
              {(items || []).map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
            </select>
          </Field>
          <Field label={t('movementType')}>
            <select value={mFilter.type} onChange={(e) => setMFilter({ ...mFilter, type: e.target.value })}>
              <option value="">{t('allMovements')}</option>
              {['purchase', 'use', 'production', 'wastage', 'adjustment', 'home_use', 'gift', 'sale', 'transfer_in', 'transfer_out'].map((m) => <option key={m} value={m}>{t(m)}</option>)}
            </select>
          </Field>
        </div>
        {!moves ? <Loading text={t('loading')} /> : !shownMoves.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('date')}</th><th>{t('itemName')}</th><th>{t('movementType')}</th><th className="num">{t('qty')}</th><th>{t('batches')}</th><th>{t('party')}</th>{canMoney && <th className="num">{t('amount')}</th>}<th>{t('notes')}</th></tr></thead>
              <tbody>
                {shownMoves.map((m) => (
                  <tr key={m.id}>
                    <td className="mono">{date(m.date)}</td>
                    <td><b>{m.item_name}</b></td>
                    <td><Badge status={m.type === 'use' || m.type === 'wastage' ? 'low' : 'active'}>{t(m.type)}</Badge></td>
                    <td className="num">{fmt(m.qty, 2)} {t(m.unit)}</td>
                    <td>{m.batch_name || '—'}</td>
                    <td>{m.party_name || '—'}</td>
                    {canMoney && <td className="num">{money(m.amount)}</td>}
                    <td className="small muted">{[m.notes, m.expiry_date ? `${t('expiryDate')}: ${date(m.expiry_date)}` : null].filter(Boolean).join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal === 'item' && (
        <Modal title={form.id ? t('edit') : t('addItem')} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>{t('cancel')}</button><button className="btn primary" onClick={saveItem}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('itemName')}><input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
            <Field label={t('categoryLabel')}>
              <select value={form.category || 'feed'} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATS.map((c) => <option key={c} value={c}>{t(c)}</option>)}
              </select>
            </Field>
            <Field label={t('unit')}>
              <select value={form.unit || 'kg'} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                {UNITS.map((u) => <option key={u} value={u}>{t(u)}</option>)}
              </select>
            </Field>
            <Field label={t('reorder')}><input type="number" min="0" step="any" value={form.reorder_level ?? ''} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} /></Field>
            <Field label={t('notes')}><input value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {modal === 'move' && (
        <Modal title={t('addMovement')} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>{t('cancel')}</button><button className="btn primary" onClick={saveMove}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('itemName')}>
              <select value={form.item_id} onChange={(e) => setForm({ ...form, item_id: e.target.value })}>
                {(items || []).map((it) => <option key={it.id} value={it.id}>{it.name} ({fmt(it.qty, 1)} {t(it.unit)})</option>)}
              </select>
            </Field>
            <Field label={t('movementType')}>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {MOVES.map((m) => <option key={m} value={m}>{t(m)}</option>)}
              </select>
            </Field>
            <Field label={t('qty')}><input type="number" min="0" step="any" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></Field>
            <Field label={t('unitCost')}><input type="number" min="0" step="any" value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: e.target.value })} /></Field>
            <Field label={t('date')}><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label={t('batches')}>
              <select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
                <option value="">—</option>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label={t('supplier')}>
              <select value={form.party_id} onChange={(e) => setForm({ ...form, party_id: e.target.value })}>
                <option value="">—</option>
                {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label={t('account')}>
              <select value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value })}>
                {['cash', 'bank', 'bkash', 'nagad', 'rocket'].map((a) => <option key={a} value={a}>{t(a)}</option>)}
              </select>
            </Field>
            <Field label={t('expiryDate')}><input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} /></Field>
            <Field label={t('notes')}><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
          <div className="muted small" style={{ marginTop: 10 }}>
            {lang === 'bn'
              ? 'কেনা স্টক হিসেবে যোগ হয় আর নগদ কমে (লাভ-লসে খরচ নয়)। ব্যাচে ব্যবহার করলে ব্যবহৃত পরিমাণের দাম খরচ হিসেবে ধরা হয়।'
              : 'A purchase adds stock and reduces cash (not a profit & loss expense). Using stock for a batch books the used quantity cost as an expense.'}
          </div>
        </Modal>
      )}

      {transfer && (
        <Modal title={t('transfer')} onClose={() => setTransfer(null)}
          footer={<><button className="btn" onClick={() => setTransfer(null)}>{t('cancel')}</button><button className="btn primary" onClick={saveTransfer}>{t('save')}</button></>}>
          <p className="muted small" style={{ marginTop: 0 }}>{lang === 'bn' ? 'যেমন: নিজের ভুট্টা থেকে মুরগির খাবার, গোবর থেকে সার, বাচ্চা নতুন ব্যাচে।' : 'Example: own maize to poultry feed, cow dung to a plot, chicks to a new batch.'}</p>
          <div className="form-grid">
            <Field label={t('fromItem')}>
              <select value={transfer.from_item_id} onChange={(e) => setTransfer({ ...transfer, from_item_id: e.target.value })}>
                {(items || []).map((it) => <option key={it.id} value={it.id}>{it.name} ({fmt(it.qty, 1)} {t(it.unit)})</option>)}
              </select>
            </Field>
            <Field label={t('toItem')}>
              <select value={transfer.to_item_id} onChange={(e) => setTransfer({ ...transfer, to_item_id: e.target.value })}>
                {(items || []).map((it) => <option key={it.id} value={it.id}>{it.name} ({fmt(it.qty, 1)} {t(it.unit)})</option>)}
              </select>
            </Field>
            <Field label={t('qty')}><input type="number" min="0" step="any" value={transfer.qty} onChange={(e) => setTransfer({ ...transfer, qty: e.target.value })} /></Field>
            <Field label={t('date')}><input type="date" value={transfer.date} onChange={(e) => setTransfer({ ...transfer, date: e.target.value })} /></Field>
            <Field label={t('notes')}><input value={transfer.notes} onChange={(e) => setTransfer({ ...transfer, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
