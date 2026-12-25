'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, useToast } from '@/components/ui';

const KINDS = ['plot', 'pond', 'shed', 'apiary', 'shed_silk', 'house'];
const OWN = ['owned', 'leased', 'borga'];
const LOC_LABELS = { plot: 'জমি', pond: 'পুকুর', shed: 'শেড', apiary: 'মৌবক্স', shed_silk: 'রেশম ঘর', house: 'ঘর' };

export default function FarmsPage() {
  const { t, lang, fmt } = useT();
  const toast = useToast();
  const [farms, setFarms] = useState([]);
  const [locations, setLocations] = useState([]);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});

  function load() {
    api('/farms').then(setFarms).catch((e) => toast(e.message, true));
    api('/locations').then(setLocations).catch((e) => toast(e.message, true));
  }
  useEffect(() => { load(); }, []);

  function openFarm(f) { setForm(f || { name: '', location: '', total_area: '', area_unit: 'shotok', owner_name: '', notes: '' }); setModal('farm'); }
  function openLoc(l) { setForm(l || { farm_id: farms[0]?.id || '', name: '', kind: 'plot', size: '', size_unit: 'shotok', ownership: 'owned', capacity: '', capacity_unit: 'birds', rent_amount: '', notes: '' }); setModal('loc'); }

  async function save() {
    try {
      if (modal === 'farm') {
        if (form.id) await api(`/farms/${form.id}`, { method: 'PATCH', body: form });
        else await api('/farms', { method: 'POST', body: form });
      } else {
        if (form.id) await api(`/locations/${form.id}`, { method: 'PATCH', body: form });
        else await api('/locations', { method: 'POST', body: form });
      }
      toast(t('save')); setModal(null); load();
    } catch (e) { toast(e.message, true); }
  }
  async function delLoc(id) {
    if (!confirm(t('delete') + '?')) return;
    try { await api(`/locations/${id}`, { method: 'DELETE' }); load(); } catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead
        title={t('farms')} subtitle={t('landF6d')}
        actions={<><button className="btn" onClick={() => openLoc()}>＋ {t('location') || (lang === 'bn' ? 'জায়গা' : 'Place')}</button><button className="btn primary" onClick={() => openFarm()}>＋ {t('farm')}</button></>}
      />
      <div className="grid g2">
        {farms.map((f) => (
          <div className="card" key={f.id}>
            <div className="card-head">
              <h3>🏡 {f.name}</h3>
              <button className="btn small" onClick={() => openFarm(f)}>{t('edit')}</button>
            </div>
            <div className="muted small">{f.location || '—'} · {fmt(f.total_area)} {t(f.area_unit) || f.area_unit}{f.owner_name ? ` · ${f.owner_name}` : ''}</div>
            {f.notes && <div className="small" style={{ marginTop: 6 }}>{f.notes}</div>}
          </div>
        ))}
        {!farms.length && <Empty text={t('noData')} />}
      </div>

      <div className="card">
        <div className="card-head"><h3>{lang === 'bn' ? 'জমি, পুকুর, শেড, মৌবক্স' : 'Plots, ponds, sheds & apiaries'}</h3></div>
        {!locations.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('name')}</th><th>{t('farm')}</th><th>{t('kind')}</th><th className="num">{t('qty')}</th><th>{t('ownership') || 'মালিকানা'}</th><th className="num">{lang === 'bn' ? 'ধারণক্ষমতা' : 'Capacity'}</th><th></th></tr></thead>
              <tbody>
                {locations.map((l) => (
                  <tr key={l.id}>
                    <td><b>{l.name}</b></td>
                    <td>{l.farm_name}</td>
                    <td>{LOC_LABELS[l.kind] || l.kind}</td>
                    <td className="num">{fmt(l.size)} {t(l.size_unit) || l.size_unit}</td>
                    <td><Badge status={l.ownership}>{t(l.ownership) || l.ownership}</Badge></td>
                    <td className="num">{l.capacity ? `${fmt(l.capacity)} ${l.capacity_unit || ''}` : '—'}</td>
                    <td className="right">
                      <div className="row" style={{ justifyContent: 'flex-end' }}>
                        <button className="btn small" onClick={() => openLoc(l)}>{t('edit')}</button>
                        <button className="btn small ghost" onClick={() => delLoc(l.id)}>🗑</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal === 'farm' && (
        <Modal title={form.id ? t('edit') : t('farm')} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('name')}><input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
            <Field label={t('location') || (lang === 'bn' ? 'জায়গা' : 'Location')}><input value={form.location || ''} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
            <Field label={lang === 'bn' ? 'মোট আয়তন' : 'Total area'}><input type="number" value={form.total_area || ''} onChange={(e) => setForm({ ...form, total_area: e.target.value })} /></Field>
            <Field label={t('unit')}>
              <select value={form.area_unit || 'shotok'} onChange={(e) => setForm({ ...form, area_unit: e.target.value })}>
                {['shotok', 'katha', 'bigha', 'decimal'].map((u) => <option key={u} value={u}>{t(u)}</option>)}
              </select>
            </Field>
            <Field label={t('owner')}><input value={form.owner_name || ''} onChange={(e) => setForm({ ...form, owner_name: e.target.value })} /></Field>
            <Field label={t('notes')}><input value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
      {modal === 'loc' && (
        <Modal title={form.id ? t('edit') : (lang === 'bn' ? 'নতুন জায়গা' : 'New place')} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('name')}><input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
            <Field label={t('farm')}>
              <select value={form.farm_id || ''} onChange={(e) => setForm({ ...form, farm_id: e.target.value })}>
                {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            <Field label={t('kind')}>
              <select value={form.kind || 'plot'} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {KINDS.map((k) => <option key={k} value={k}>{LOC_LABELS[k] || k}</option>)}
              </select>
            </Field>
            <Field label={t('ownership') || 'মালিকানা'}>
              <select value={form.ownership || 'owned'} onChange={(e) => setForm({ ...form, ownership: e.target.value })}>
                {OWN.map((o) => <option key={o} value={o}>{t(o) || o}</option>)}
              </select>
            </Field>
            <Field label={lang === 'bn' ? 'আয়তন' : 'Size'}><input type="number" value={form.size || ''} onChange={(e) => setForm({ ...form, size: e.target.value })} /></Field>
            <Field label={t('unit')}>
              <select value={form.size_unit || 'shotok'} onChange={(e) => setForm({ ...form, size_unit: e.target.value })}>
                {['shotok', 'katha', 'bigha', 'sqft', 'decimal'].map((u) => <option key={u} value={u}>{t(u) || u}</option>)}
              </select>
            </Field>
            <Field label={lang === 'bn' ? 'ধারণক্ষমতা' : 'Capacity'}><input type="number" value={form.capacity || ''} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></Field>
            <Field label={t('unit')}><input value={form.capacity_unit || ''} onChange={(e) => setForm({ ...form, capacity_unit: e.target.value })} placeholder="birds / fish / kg" /></Field>
            <Field label={lang === 'bn' ? 'ভাড়া (টাকা)' : 'Rent (Tk)'}><input type="number" value={form.rent_amount || ''} onChange={(e) => setForm({ ...form, rent_amount: e.target.value })} /></Field>
            <Field label={t('notes')}><input value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
