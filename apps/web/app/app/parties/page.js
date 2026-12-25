'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, useToast } from '@/components/ui';

const TYPES = ['buyer', 'supplier', 'arotdar', 'lender', 'partner', 'worker'];

export default function PartiesPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [parties, setParties] = useState([]);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [form, setForm] = useState({});
  const [pay, setPay] = useState(null);

  function load() {
    api('/parties').then(setParties).catch((e) => toast(e.message, true));
  }
  useEffect(() => { load(); setMe(getUser()); }, []);
  const canMoney = !!me?.canMoney;

  function openNew() { setForm({ name: '', type: 'buyer', phone: '', address: '', credit_limit: '', opening_balance: '', notes: '' }); setModal('party'); }
  async function save() {
    try {
      if (form.id) await api(`/parties/${form.id}`, { method: 'PATCH', body: form });
      else await api('/parties', { method: 'POST', body: form });
      toast(t('save')); setModal(null); load();
    } catch (e) { toast(e.message, true); }
  }
  async function openLedger(p) {
    try { setLedger(await api(`/parties/${p.id}/ledger`)); } catch (e) { toast(e.message, true); }
  }
  async function savePayment() {
    try {
      await api('/payments', { method: 'POST', body: { party_id: pay.party_id, direction: pay.direction, amount: pay.amount, account: pay.account, notes: pay.notes } });
      toast(t('save')); setPay(null); load(); if (ledger) openLedger(ledger.party);
    } catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead
        title={t('parties')} subtitle={lang === 'bn' ? 'ক্রেতা, সরবরাহকারী, আড়তদার, ঋণদাতা, অংশীদার, কর্মী — প্রত্যেকের আলাদা খতিয়ান।' : 'Buyers, suppliers, arotdars, lenders, partners and workers — one ledger each.'}
        actions={<button className="btn primary" onClick={openNew}>＋ {t('addParty')}</button>}
      />
      <div className="card">
        {!parties.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('partyName')}</th><th>{t('partyType')}</th><th>{t('phone')}</th>{canMoney && <th className="num">{t('balance')}</th>}<th></th></tr></thead>
              <tbody>
                {parties.map((p) => {
                  const bal = p.balance;
                  return (
                    <tr key={p.id}>
                      <td><b>{p.name}</b>{p.address ? <div className="muted small">{p.address}</div> : null}</td>
                      <td><Badge status="planned">{t(p.type) || p.type}</Badge></td>
                      <td className="mono">{p.phone || '—'}</td>
                      {canMoney && (
                        <td className="num">
                          {bal == null ? '—' : Math.abs(bal) < 0.01 ? <Badge status="done">{t('settled')}</Badge> : (
                            <div>
                              <b className={bal > 0 ? '' : 'muted'}>{money(Math.abs(bal))}</b>
                              <div className="small muted">{bal > 0 ? t('owesYou') : t('youOwe')}</div>
                            </div>
                          )}
                        </td>
                      )}
                      <td className="right">
                        <div className="row" style={{ justifyContent: 'flex-end' }}>
                          {canMoney && <button className="btn small" onClick={() => openLedger(p)}>{t('ledger')}</button>}
                          {canMoney && <button className="btn small approve" onClick={() => setPay({ party_id: p.id, name: p.name, direction: 'receive', amount: '', account: 'cash', notes: '' })}>{t('addPayment')}</button>}
                          <button className="btn small" onClick={() => { setForm(p); setModal('party'); }}>{t('edit')}</button>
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

      {modal === 'party' && (
        <Modal title={form.id ? t('edit') : t('addParty')} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('partyName')}><input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
            <Field label={t('partyType')}>
              <select value={form.type || 'buyer'} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {TYPES.map((x) => <option key={x} value={x}>{t(x) || x}</option>)}
              </select>
            </Field>
            <Field label={t('phone')}><input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label={t('address')}><input value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
            {!form.id && <Field label={t('creditLimit')}><input type="number" value={form.credit_limit || ''} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} /></Field>}
            {!form.id && <Field label={lang === 'bn' ? 'শুরুর জের' : 'Opening balance'} hint={lang === 'bn' ? 'সে আপনাকে দেবে = ধনাত্মক; আপনি দেবেন = ঋণাত্মক' : 'Positive = they owe you; negative = you owe them'}>
              <input type="number" step="any" value={form.opening_balance || ''} onChange={(e) => setForm({ ...form, opening_balance: e.target.value })} />
            </Field>}
            <Field label={t('notes')}><input value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {ledger && (
        <Modal title={`${t('ledger')} — ${ledger.party.name}`} wide onClose={() => setLedger(null)}
          footer={<button className="btn" onClick={() => setLedger(null)}>{t('close')}</button>}>
          <div className="row between" style={{ marginBottom: 10 }}>
            <div><span className="muted">{t('balance')}: </span><b className="big-num">{money(Math.abs(ledger.balance))}</b> <span className="muted small">{ledger.balance >= 0 ? t('owesYou') : t('youOwe')}</span></div>
            <button className="btn small approve" onClick={() => setPay({ party_id: ledger.party.id, name: ledger.party.name, direction: 'receive', amount: '', account: 'cash', notes: '' })}>{t('addPayment')}</button>
          </div>
          {!ledger.lines.length ? <Empty text={t('noData')} /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('date')}</th><th>{t('details')}</th><th className="num">{t('amount')}</th></tr></thead>
                <tbody>
                  {ledger.lines.map((l, i) => (
                    <tr key={i}>
                      <td className="mono">{l.date ? date(l.date) : '—'}</td>
                      <td>{l.desc} <span className="muted small">({l.type})</span></td>
                      <td className="num" style={{ color: l.amount < 0 ? 'var(--red)' : '' }}>{money(l.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}

      {pay && (
        <Modal title={`${t('addPayment')} — ${pay.name}`} onClose={() => setPay(null)}
          footer={<><button className="btn" onClick={() => setPay(null)}>{t('cancel')}</button><button className="btn primary" onClick={savePayment}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('direction')}>
              <select value={pay.direction} onChange={(e) => setPay({ ...pay, direction: e.target.value })}>
                <option value="receive">{t('receive')}</option>
                <option value="pay">{t('pay')}</option>
              </select>
            </Field>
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
