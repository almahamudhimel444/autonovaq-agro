'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT, dhakaToday } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, Stat, Loading, useToast } from '@/components/ui';
import { checkNonNegative } from '@/lib/validate';

export default function LoansPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [loans, setLoans] = useState(null);
  const [parties, setParties] = useState([]);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [insFor, setInsFor] = useState(null);
  const [ins, setIns] = useState({ principal: '', interest: '', date: dhakaToday(), account: 'cash', via_produce: false, notes: '' });

  function load() { api('/loans').then(setLoans).catch((e) => { toast(e.message, true); setLoans([]); }); }
  useEffect(() => { setMe(getUser()); load(); api('/parties').then(setParties).catch(() => {}); }, []);
  const canMoney = !!me?.canMoney;

  function openNew() { setForm({ kind: 'loan', party_id: '', principal: '', interest_rate: '', start_date: dhakaToday(), account: 'cash', notes: '' }); setModal('loan'); }
  async function saveLoan() {
    const err = checkNonNegative(form, [['principal', 'principal'], ['interest_rate', 'interestRate']], t);
    if (err) { toast(err, true); return; }
    if (!(Number(form.principal) > 0)) { toast(t('principal') + ' ⚠', true); return; }
    try { await api('/loans', { method: 'POST', body: { ...form, party_id: form.party_id || null } }); toast(t('saved')); setModal(null); load(); } catch (e) { toast(e.message, true); }
  }
  async function saveIns() {
    const err = checkNonNegative(ins, [['principal', 'principal'], ['interest', 'interest']], t);
    if (err) { toast(err, true); return; }
    if (!(Number(ins.principal) > 0) && !(Number(ins.interest) > 0)) { toast(t('enterQtyOrValue'), true); return; }
    try {
      const r = await api(`/loans/${insFor.id}/instalments`, { method: 'POST', body: { ...ins, via_produce: !!ins.via_produce } });
      toast(r.status === 'closed' ? (lang === 'bn' ? 'ঋণ পরিশোধ সম্পন্ন' : 'Loan closed') : t('saved'));
      setInsFor(null); setIns({ principal: '', interest: '', date: dhakaToday(), account: 'cash', via_produce: false, notes: '' }); load();
    } catch (e) { toast(e.message, true); }
  }

  if (!canMoney) return (<><PageHead title={t('loans')} /><div className="card"><Empty text={t('moneyHidden')} /></div></>);

  const totalLoan = (loans || []).filter((l) => l.kind === 'loan' && l.status === 'active').reduce((s, l) => s + Number(l.outstanding || 0), 0);
  const totalDadon = (loans || []).filter((l) => l.kind === 'dadon' && l.status === 'active').reduce((s, l) => s + Number(l.outstanding || 0), 0);

  return (
    <>
      <PageHead
        title={t('loans')} subtitle={lang === 'bn' ? 'ঋণের আসল টাকা আয় বা খরচ নয়, শুধু সুদ খরচ। দাদন আয় নয়, দেনা — ফসল বা টাকা দিলে কমবে।' : 'Loan principal is not income or expense, only interest is expense. Dadon is a liability, reduced when produce or money is returned.'}
        actions={<button className="btn primary" onClick={openNew}>＋ {t('newLoan')}</button>}
      />
      <div className="grid g2" style={{ marginBottom: 16 }}>
        <Stat label={lang === 'bn' ? 'বাকি ঋণ (আমরা দেব)' : 'Outstanding loans (we owe)'} value={money(totalLoan)} sub={t('payables')} tone="warn" />
        <Stat label={lang === 'bn' ? 'বাকি দাদন (আমরা দেব)' : 'Outstanding dadon (we owe)'} value={money(totalDadon)} sub={`${t('payables')} · ${t('parties')}`} tone="warn" />
      </div>
      <div className="card">
        {!loans ? <Loading text={t('loading')} /> : !loans.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('date')}</th><th>{t('party')}</th><th>{t('type')}</th><th className="num">{t('interestRate')}</th><th className="num">{t('principal')}</th><th className="num">{t('outstanding')}</th><th>{t('status')}</th><th>{t('notes')}</th><th></th></tr></thead>
              <tbody>
                {loans.map((l) => (
                  <tr key={l.id}>
                    <td className="mono">{date(l.start_date)}</td>
                    <td>{l.party_name || '—'}</td>
                    <td><Badge status={l.kind === 'dadon' ? 'dadon' : 'planned'}>{t(l.kind)}</Badge></td>
                    <td className="num">{fmt(l.interest_rate)}%</td>
                    <td className="num">{money(l.principal)}</td>
                    <td className="num"><b>{money(l.outstanding)}</b></td>
                    <td><Badge status={l.status === 'active' ? 'pending' : 'done'}>{t(l.status === 'active' ? 'active' : 'closed')}</Badge></td>
                    <td className="small muted">{l.notes || ''}</td>
                    <td className="right">{l.status === 'active' && <button className="btn small approve" onClick={() => setInsFor(l)}>{t('addInstalment')}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(loans || []).filter((l) => l.instalments?.length).map((l) => (
        <div className="card" key={`i${l.id}`}>
          <h3>{t('instalmentsOf')} — {l.party_name || '-'} #{l.id} ({t(l.kind)})</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('date')}</th><th className="num">{t('principal')}</th><th className="num">{t('interest')}</th><th>{t('account')}</th><th>{t('notes')}</th></tr></thead>
              <tbody>
                {l.instalments.map((i) => (
                  <tr key={i.id}>
                    <td className="mono">{date(i.date)}</td>
                    <td className="num">{money(i.principal)}</td>
                    <td className="num">{money(i.interest)}</td>
                    <td>{t(i.account)}</td>
                    <td className="small muted">{i.notes || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {modal === 'loan' && (
        <Modal title={t('newLoan')} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>{t('cancel')}</button><button className="btn primary" onClick={saveLoan}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('type')}>
              <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                <option value="loan">{t('loan')}</option>
                <option value="dadon">{t('dadon')}</option>
              </select>
            </Field>
            <Field label={t('party')}>
              <select value={form.party_id} onChange={(e) => setForm({ ...form, party_id: e.target.value })}>
                <option value="">—</option>
                {parties.map((p) => <option key={p.id} value={p.id}>{p.name} ({t(p.type) || p.type})</option>)}
              </select>
            </Field>
            <Field label={t('principal')}><input type="number" min="0" step="any" value={form.principal} onChange={(e) => setForm({ ...form, principal: e.target.value })} autoFocus /></Field>
            <Field label={t('interestRate')}><input type="number" min="0" step="any" value={form.interest_rate} onChange={(e) => setForm({ ...form, interest_rate: e.target.value })} /></Field>
            <Field label={t('date')}><input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></Field>
            <Field label={t('account')}>
              <select value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value })}>
                {['cash', 'bank', 'bkash', 'nagad', 'rocket'].map((a) => <option key={a} value={a}>{t(a)}</option>)}
              </select>
            </Field>
            <Field label={t('notes')}><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {insFor && (
        <Modal title={`${t('addInstalment')} — ${insFor.party_name || ''} (${money(insFor.outstanding)})`} onClose={() => setInsFor(null)}
          footer={<><button className="btn" onClick={() => setInsFor(null)}>{t('cancel')}</button><button className="btn primary" onClick={saveIns}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('principal')}><input type="number" min="0" step="any" value={ins.principal} onChange={(e) => setIns({ ...ins, principal: e.target.value })} autoFocus /></Field>
            <Field label={t('interest')}><input type="number" min="0" step="any" value={ins.interest} onChange={(e) => setIns({ ...ins, interest: e.target.value })} /></Field>
            <Field label={t('date')}><input type="date" value={ins.date} onChange={(e) => setIns({ ...ins, date: e.target.value })} /></Field>
            <Field label={t('account')}>
              <select value={ins.account} onChange={(e) => setIns({ ...ins, account: e.target.value })}>
                {['cash', 'bank', 'bkash', 'nagad', 'rocket'].map((a) => <option key={a} value={a}>{t(a)}</option>)}
              </select>
            </Field>
            {insFor.kind === 'dadon' && (
              <label className="field check full">
                <input type="checkbox" checked={ins.via_produce} onChange={(e) => setIns({ ...ins, via_produce: e.target.checked })} />
                {t('viaProduce')}
              </label>
            )}
            <Field label={t('notes')}><input value={ins.notes} onChange={(e) => setIns({ ...ins, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
