'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, useToast } from '@/components/ui';

export default function MachineryPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [farms, setFarms] = useState([]);
  const [me, setMe] = useState(null);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({});

  function load() { api('/machinery').then(setRows).catch((e) => toast(e.message, true)); }
  useEffect(() => { load(); setMe(getUser()); api('/farms').then(setFarms).catch(() => {}); }, []);
  const canMoney = !!me?.canMoney;

  function open(m) { setForm(m || { name: '', kind: '', farm_id: farms[0]?.id || '', purchase_price: '', purchase_date: '', running_hours: '', service_due: '', notes: '' }); setModal(true); }
  async function save() {
    try {
      if (form.id) await api(`/machinery/${form.id}`, { method: 'PATCH', body: form });
      else await api('/machinery', { method: 'POST', body: { ...form, farm_id: form.farm_id || null } });
      toast(t('save')); setModal(false); load();
    } catch (e) { toast(e.message, true); }
  }

  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHead title={t('machinery')} subtitle={lang === 'bn' ? 'কেনা, মেরামত, জ্বালানি, চলার ঘণ্টা আর সার্ভিসের রিমাইন্ডার।' : 'Purchase, repair, fuel, running hours and service reminders.'} actions={<button className="btn primary" onClick={() => open()}>＋ {lang === 'bn' ? 'যন্ত্র যোগ করুন' : 'Add machinery'}</button>} />
      <div className="card">
        {!rows.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('name')}</th><th>{t('kind')}</th><th className="num">{lang === 'bn' ? 'দাম' : 'Price'}</th><th className="num">{lang === 'bn' ? 'চলার ঘণ্টা' : 'Hours'}</th><th>{lang === 'bn' ? 'সার্ভিস' : 'Service due'}</th><th>{t('notes')}</th><th></th></tr></thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td><b>{m.name}</b></td><td>{m.kind || '—'}</td>
                    <td className="num">{canMoney ? money(m.purchase_price) : '—'}</td>
                    <td className="num">{fmt(m.running_hours)}</td>
                    <td>{m.service_due ? (m.service_due <= today ? <Badge status="low">{date(m.service_due)}</Badge> : date(m.service_due)) : '—'}</td>
                    <td className="small muted">{m.notes || ''}</td>
                    <td className="right"><button className="btn small" onClick={() => open(m)}>{t('edit')}</button></td>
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
            <Field label={t('kind')}><input value={form.kind || ''} onChange={(e) => setForm({ ...form, kind: e.target.value })} placeholder="pump / tractor / sprayer" /></Field>
            <Field label={t('farm')}>
              <select value={form.farm_id || ''} onChange={(e) => setForm({ ...form, farm_id: e.target.value })}>
                <option value="">—</option>
                {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            <Field label={lang === 'bn' ? 'কেনার দাম' : 'Purchase price'}><input type="number" value={form.purchase_price || ''} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} /></Field>
            <Field label={lang === 'bn' ? 'কেনার তারিখ' : 'Purchase date'}><input type="date" value={form.purchase_date || ''} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} /></Field>
            <Field label={lang === 'bn' ? 'চলার ঘণ্টা' : 'Running hours'}><input type="number" value={form.running_hours || ''} onChange={(e) => setForm({ ...form, running_hours: e.target.value })} /></Field>
            <Field label={lang === 'bn' ? 'পরের সার্ভিস' : 'Next service'}><input type="date" value={form.service_due || ''} onChange={(e) => setForm({ ...form, service_due: e.target.value })} /></Field>
            <Field label={t('notes')}><input value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
