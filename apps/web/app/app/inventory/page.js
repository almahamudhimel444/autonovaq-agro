'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, useToast } from '@/components/ui';

const CATS = ['feed', 'seed', 'fertilizer', 'medicine', 'fuel', 'packaging', 'produce', 'other'];
const MOVES = ['purchase', 'use', 'production', 'wastage', 'adjustment', 'home_use', 'gift'];
const UNITS = ['kg', 'mon', 'pcs', 'litre', 'dose', 'bag', 'bundle'];

export default function InventoryPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [moves, setMoves] = useState([]);
  const [batches, setBatches] = useState([]);
  const [parties, setParties] = useState([]);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [transfer, setTransfer] = useState(null);

  function load() {
    api('/stock-items').then(setItems).catch((e) => toast(e.message, true));
    api('/stock-movements').then(setMoves).catch((e) => toast(e.message, true));
  }
  useEffect(() => {
    load(); setMe(getUser());
    api('/batches').then(setBatches).catch(() => {});
    api('/parties').then(setParties).catch(() => {});
  }, []);

  const canMoney = !!me?.canMoney;

  function openItem(it) { setForm(it || { name: '', category: 'feed', unit: 'kg', reorder_level: '', avg_cost: '', notes: '' }); setModal('item'); }
  function openMove(type) { setForm({ item_id: items[0]?.id || '', type: type || 'purchase', qty: '', unit_cost: '', amount: '', date: new Date().toISOString().slice(0, 10), batch_id: '', party_id: '', account: 'cash', expiry_date: '', notes: '' }); setModal('move'); }

  async function saveItem() {
    try {
      if (form.id) await api(`/stock-items/${form.id}`, { method: 'PATCH', body: form });
      else await api('/stock-items', { method: 'POST', body: form });
      toast(t('save')); setModal(null); load();
    } catch (e) { toast(e.message, true); }
  }
  async function saveMove() {
    try {
      await api('/stock-movements', { method: 'POST', body: { ...form, batch_id: form.batch_id || null, party_id: form.party_id || null } });
      toast(t('save')); setModal(null); load();
    } catch (e) { toast(e.message, true); }
  }
  async function saveTransfer() {
    try {
      await api('/stock-transfers', { method: 'POST', body: { ...transfer, from_batch_id: transfer.from_batch_id || null, to_batch_id: transfer.to_batch_id || null } });
      toast(t('save')); setTransfer(null); load();
    } catch (e) { toast(e.message, true); }
  }

  const lowCount = items.filter((i) => i.low).length;
  const totalValue = items.reduce((s, i) => s + Number(i.value || 0), 0);

  return (
    <>
      <PageHead
        title={t('inventory')} subtitle={t('landF3d')}
        actions={<>
          <button className="btn" onClick={() => setTransfer({ from_item_id: items[0]?.id || '', to_item_id: items[0]?.id || '', qty: '', date: new Date().toISOString().slice(0, 10), notes: '' })}>⇄ {t('transfer')}</button>
          <button className="btn" onClick={() => openMove('purchase')}>＋ {t('addMovement')}</button>
          <button className="btn primary" onClick={() => openItem()}>＋ {t('addItem')}</button>
        </>}
      />
      {lowCount > 0 && <div className="alert medium">🟡 {lang === 'bn' ? `${fmt(lowCount)}টি আইটেমের স্টক কম` : `${fmt(lowCount)} item(s) are low in stock`}</div>}

      <div className="card">
        <div className="card-head"><h3>{t('stockQty')}</h3>{canMoney && <span className="muted small">{t('stockValue')}: <b>{money(totalValue)}</b></span>}</div>
        {!items.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('itemName')}</th><th>{t('categoryLabel')}</th><th className="num">{t('stockQty')}</th><th className="num">{t('reorder')}</th>{canMoney && <th className="num">{t('avgCost')}</th>}{canMoney && <th className="num">{t('stockValue')}</th>}<th></th></tr></thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td><b>{it.name}</b> {it.low && <Badge status="low">{t('low')}</Badge>}</td>
                    <td>{it.category}</td>
                    <td className="num">{fmt(it.qty, 2)} {t(it.unit) || it.unit}</td>
                    <td className="num">{fmt(it.reorder_level)}</td>
                    {canMoney && <td className="num">{money(it.avg_cost)}</td>}
                    {canMoney && <td className="num">{money(it.value)}</td>}
                    <td className="right"><button className="btn small" onClick={() => openItem(it)}>{t('edit')}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head"><h3>{t('movements')}</h3></div>
        {!moves.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('date')}</th><th>{t('itemName')}</th><th>{t('movementType')}</th><th className="num">{t('qty')}</th><th>{t('batches')}</th><th>{t('party')}</th>{canMoney && <th className="num">{t('amount')}</th>}<th>{t('notes')}</th></tr></thead>
              <tbody>
                {moves.map((m) => (
                  <tr key={m.id}>
                    <td className="mono">{date(m.date)}</td>
                    <td><b>{m.item_name}</b></td>
                    <td><Badge status={m.type === 'use' || m.type === 'wastage' ? 'low' : 'active'}>{t(m.type) || m.type}</Badge></td>
                    <td className="num">{fmt(m.qty, 2)} {t(m.unit) || m.unit}</td>
                    <td>{m.batch_name || '—'}</td>
                    <td>{m.party_name || '—'}</td>
                    {canMoney && <td className="num">{money(m.amount)}</td>}
                    <td className="small muted">{m.notes || ''}{m.expiry_date ? ` · exp ${date(m.expiry_date)}` : ''}</td>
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
                {CATS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label={t('unit')}>
              <select value={form.unit || 'kg'} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                {UNITS.map((u) => <option key={u} value={u}>{t(u) || u}</option>)}
              </select>
            </Field>
            <Field label={t('reorder')}><input type="number" value={form.reorder_level || ''} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} /></Field>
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
                {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({fmt(it.qty, 1)} {it.unit})</option>)}
              </select>
            </Field>
            <Field label={t('movementType')}>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {MOVES.map((m) => <option key={m} value={m}>{t(m) || m}</option>)}
              </select>
            </Field>
            <Field label={t('qty')}><input type="number" step="any" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></Field>
            <Field label={t('unitCost')}><input type="number" step="any" value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: e.target.value })} /></Field>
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
        </Modal>
      )}

      {transfer && (
        <Modal title={t('transfer')} onClose={() => setTransfer(null)}
          footer={<><button className="btn" onClick={() => setTransfer(null)}>{t('cancel')}</button><button className="btn primary" onClick={saveTransfer}>{t('save')}</button></>}>
          <p className="muted small" style={{ marginTop: 0 }}>{lang === 'bn' ? 'যেমন: নিজের ভুট্টা থেকে মুরগির খাবার, গোবর থেকে সার, বাচ্চা নতুন ব্যাচে।' : 'Example: own maize to poultry feed, cow dung to a plot, chicks to a new batch.'}</p>
          <div className="form-grid">
            <Field label={t('fromItem')}>
              <select value={transfer.from_item_id} onChange={(e) => setTransfer({ ...transfer, from_item_id: e.target.value })}>
                {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({fmt(it.qty, 1)} {it.unit})</option>)}
              </select>
            </Field>
            <Field label={t('toItem')}>
              <select value={transfer.to_item_id} onChange={(e) => setTransfer({ ...transfer, to_item_id: e.target.value })}>
                {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({fmt(it.qty, 1)} {it.unit})</option>)}
              </select>
            </Field>
            <Field label={t('qty')}><input type="number" step="any" value={transfer.qty} onChange={(e) => setTransfer({ ...transfer, qty: e.target.value })} /></Field>
            <Field label={t('date')}><input type="date" value={transfer.date} onChange={(e) => setTransfer({ ...transfer, date: e.target.value })} /></Field>
            <Field label={t('notes')}><input value={transfer.notes} onChange={(e) => setTransfer({ ...transfer, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
