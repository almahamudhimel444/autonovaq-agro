'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT, dhakaToday } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, Loading, useToast } from '@/components/ui';
import { checkNonNegative } from '@/lib/validate';

const LOG_TYPES = ['repair', 'fuel', 'service', 'usage'];
const ACCS = ['cash', 'bank', 'bkash', 'nagad', 'rocket'];

export default function MachineryPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [farms, setFarms] = useState([]);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({});
  const [logsFor, setLogsFor] = useState(null);
  const [logs, setLogs] = useState(null);
  const [logForm, setLogForm] = useState({ type: 'fuel', date: dhakaToday(), hours: '', cost: '', account: 'cash', notes: '' });

  function load() { api('/machinery').then(setRows).catch((e) => { toast(e.message, true); setRows([]); }); }
  useEffect(() => { load(); setMe(getUser()); api('/farms').then(setFarms).catch(() => {}); }, []);
  const canMoney = !!me?.canMoney;

  function open(m) { setForm(m ? { ...m } : { name: '', kind: '', farm_id: farms[0]?.id || '', purchase_price: '', purchase_date: '', running_hours: '', service_due: '', notes: '' }); setModal(true); }
  async function save() {
    if (!form.name || !String(form.name).trim()) { toast(t('name') + ' ⚠', true); return; }
    const err = checkNonNegative(form, [['purchase_price', 'purchasePrice'], ['running_hours', 'runningHours']], t);
    if (err) { toast(err, true); return; }
    try {
      if (form.id) await api(`/machinery/${form.id}`, { method: 'PATCH', body: form });
      else await api('/machinery', { method: 'POST', body: { ...form, farm_id: form.farm_id || null } });
      toast(t('saved')); setModal(false); load();
    } catch (e) { toast(e.message, true); }
  }
  async function remove(m) {
    if (!confirm(`${t('delete')} — ${m.name}?`)) return;
    try { await api(`/machinery/${m.id}`, { method: 'DELETE' }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }
  async function openLogs(m) {
    setLogsFor(m); setLogs(null);
    setLogForm({ type: 'fuel', date: dhakaToday(), hours: '', cost: '', account: 'cash', notes: '' });
    try { setLogs(await api(`/machinery/${m.id}/logs`)); } catch (e) { toast(e.message, true); setLogs([]); }
  }
  async function saveLog() {
    const err = checkNonNegative(logForm, [['hours', 'hours'], ['cost', 'cost']], t);
    if (err) { toast(err, true); return; }
    if (!(Number(logForm.hours) > 0) && !(Number(logForm.cost) > 0)) { toast(t('enterQtyOrValue'), true); return; }
    try {
      await api(`/machinery/${logsFor.id}/logs`, { method: 'POST', body: logForm });
      toast(t('saved'));
      setLogs(await api(`/machinery/${logsFor.id}/logs`));
      setLogForm({ type: 'fuel', date: dhakaToday(), hours: '', cost: '', account: 'cash', notes: '' });
      load();
    } catch (e) { toast(e.message, true); }
  }

  const today = dhakaToday();
  return (
    <>
      <PageHead title={t('machinery')} subtitle={lang === 'bn' ? 'কেনা, মেরামত, জ্বালানি, চলার ঘণ্টা আর সার্ভিসের রিমাইন্ডার।' : 'Purchase, repair, fuel, running hours and service reminders.'} actions={<button className="btn primary" onClick={() => open()}>＋ {t('machinery')}</button>} />
      <div className="card">
        {!rows ? <Loading text={t('loading')} /> : !rows.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('name')}</th><th>{t('kind')}</th><th className="num">{t('purchasePrice')}</th><th className="num">{t('runningHours')}</th><th>{t('nextService')}</th><th>{t('notes')}</th><th>{t('actions')}</th></tr></thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td><b>{m.name}</b></td><td>{m.kind ? (t(m.kind) === m.kind ? m.kind : t(m.kind)) : '—'}</td>
                    <td className="num">{canMoney ? money(m.purchase_price) : '—'}</td>
                    <td className="num">{fmt(m.running_hours)}</td>
                    <td>{m.service_due ? (m.service_due <= today ? <Badge status="low">{date(m.service_due)}</Badge> : date(m.service_due)) : '—'}</td>
                    <td className="small muted">{m.notes || ''}</td>
                    <td className="right">
                      <div className="row" style={{ justifyContent: 'flex-end' }}>
                        <button className="btn small" onClick={() => openLogs(m)}>{t('logs')}</button>
                        <button className="btn small" onClick={() => open(m)}>{t('edit')}</button>
                        <button className="btn small ghost" onClick={() => remove(m)} aria-label={t('delete')}>🗑</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {modal && (
        <Modal title={form.id ? t('edit') : t('machinery')} onClose={() => setModal(false)}
          footer={<><button className="btn" onClick={() => setModal(false)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('name')}><input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
            <Field label={t('kind')}><input value={form.kind || ''} onChange={(e) => setForm({ ...form, kind: e.target.value })} placeholder={`${t('pump')} / ${t('tractor')} / ${t('sprayer')}`} /></Field>
            <Field label={t('farm')}>
              <select value={form.farm_id || ''} onChange={(e) => setForm({ ...form, farm_id: e.target.value })}>
                <option value="">—</option>
                {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            <Field label={t('purchasePrice')}><input type="number" min="0" step="any" value={form.purchase_price ?? ''} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} /></Field>
            <Field label={t('purchaseDate')}><input type="date" value={form.purchase_date || ''} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} /></Field>
            <Field label={t('runningHours')}><input type="number" min="0" step="any" value={form.running_hours ?? ''} onChange={(e) => setForm({ ...form, running_hours: e.target.value })} /></Field>
            <Field label={t('nextService')}><input type="date" value={form.service_due || ''} onChange={(e) => setForm({ ...form, service_due: e.target.value })} /></Field>
            <Field label={t('notes')}><input value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {logsFor && (
        <Modal title={`${t('logs')} — ${logsFor.name}`} wide onClose={() => setLogsFor(null)} footer={<button className="btn" onClick={() => setLogsFor(null)}>{t('close')}</button>}>
          <div className="form-grid">
            <Field label={t('logType')}>
              <select value={logForm.type} onChange={(e) => setLogForm({ ...logForm, type: e.target.value })}>
                {LOG_TYPES.map((x) => <option key={x} value={x}>{t(x)}</option>)}
              </select>
            </Field>
            <Field label={t('date')}><input type="date" value={logForm.date} onChange={(e) => setLogForm({ ...logForm, date: e.target.value })} /></Field>
            <Field label={t('hours')}><input type="number" min="0" step="any" value={logForm.hours} onChange={(e) => setLogForm({ ...logForm, hours: e.target.value })} /></Field>
            <Field label={t('cost')}><input type="number" min="0" step="any" value={logForm.cost} onChange={(e) => setLogForm({ ...logForm, cost: e.target.value })} /></Field>
            <Field label={t('account')}>
              <select value={logForm.account} onChange={(e) => setLogForm({ ...logForm, account: e.target.value })}>
                {ACCS.map((a) => <option key={a} value={a}>{t(a)}</option>)}
              </select>
            </Field>
            <Field label={t('notes')}><input value={logForm.notes} onChange={(e) => setLogForm({ ...logForm, notes: e.target.value })} /></Field>
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn primary" onClick={saveLog}>＋ {t('addLog')}</button>
            <span className="muted small">{lang === 'bn' ? 'খরচ দিলে একবার খরচের এন্ট্রি হবে; ঘণ্টা দিলে চলার ঘণ্টা বাড়বে।' : 'A cost posts one expense entry; hours add to running hours.'}</span>
          </div>
          <div style={{ marginTop: 14 }}>
            {!logs ? <Loading text={t('loading')} /> : !logs.length ? <Empty text={t('noData')} /> : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>{t('date')}</th><th>{t('logType')}</th><th className="num">{t('hours')}</th><th className="num">{t('cost')}</th><th>{t('account')}</th><th>{t('notes')}</th></tr></thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td className="mono">{date(l.date)}</td>
                        <td><Badge status="planned">{t(l.type)}</Badge></td>
                        <td className="num">{Number(l.hours) > 0 ? fmt(l.hours, 2) : '—'}</td>
                        <td className="num">{canMoney && Number(l.cost) > 0 ? money(l.cost) : '—'}</td>
                        <td>{Number(l.cost) > 0 ? t(l.account || 'cash') : '—'}</td>
                        <td className="small muted">{l.notes || ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
