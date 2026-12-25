'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, Loading, useToast } from '@/components/ui';
import { checkNonNegative } from '@/lib/validate';

const KINDS = ['plot', 'pond', 'shed', 'apiary', 'shed_silk', 'house'];
const OWN = ['owned', 'leased', 'borga'];
const LOC_NUM_FIELDS = [['size', 'size'], ['capacity', 'capacity'], ['rent_amount', 'rentAmount']];

export default function FarmsPage() {
  const { t, fmt } = useT();
  const toast = useToast();
  const [farms, setFarms] = useState(null);
  const [locations, setLocations] = useState(null);
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});

  function load() {
    api('/farms').then(setFarms).catch((e) => { toast(e.message, true); setFarms([]); });
    api('/locations').then(setLocations).catch((e) => { toast(e.message, true); setLocations([]); });
  }
  useEffect(() => { load(); }, []);

  function openFarm(f) { setForm(f || { name: '', location: '', total_area: '', area_unit: 'shotok', owner_name: '', notes: '' }); setModal('farm'); }
  function openLoc(l) { setForm(l || { farm_id: farms?.[0]?.id || '', name: '', kind: 'plot', size: '', size_unit: 'shotok', ownership: 'owned', capacity: '', capacity_unit: 'birds', rent_amount: '', notes: '' }); setModal('loc'); }

  async function save() {
    if (!form.name || !String(form.name).trim()) { toast(t('name') + ' ⚠', true); return; }
    if (modal === 'farm') {
      const err = checkNonNegative(form, [['total_area', 'totalArea']], t);
      if (err) { toast(err, true); return; }
    } else {
      const err = checkNonNegative(form, LOC_NUM_FIELDS, t);
      if (err) { toast(err, true); return; }
    }
    try {
      if (modal === 'farm') {
        if (form.id) await api(`/farms/${form.id}`, { method: 'PATCH', body: form });
        else await api('/farms', { method: 'POST', body: form });
      } else {
        if (form.id) await api(`/locations/${form.id}`, { method: 'PATCH', body: form });
        else await api('/locations', { method: 'POST', body: form });
      }
      toast(t('saved')); setModal(null); load();
    } catch (e) { toast(e.message, true); }
  }
  async function delLoc(id) {
    if (!confirm(t('delete') + '?')) return;
    try { await api(`/locations/${id}`, { method: 'DELETE' }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }

  const needle = q.trim().toLowerCase();
  const shownFarms = (farms || []).filter((f) => !needle || [f.name, f.location, f.owner_name, f.notes].some((v) => String(v || '').toLowerCase().includes(needle)));
  const shownLocs = (locations || []).filter((l) => !needle || [l.name, l.farm_name, t(l.kind), t(l.ownership)].some((v) => String(v || '').toLowerCase().includes(needle)));

  return (
    <>
      <PageHead
        title={t('farms')} subtitle={t('landF6d')}
        actions={<><button className="btn" onClick={() => openLoc()}>＋ {t('location')}</button><button className="btn primary" onClick={() => openFarm()}>＋ {t('farm')}</button></>}
      />
      <div className="filters">
        <div className="search-box">
          <span>🔍</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('search')} />
        </div>
      </div>
      {!farms ? <div className="card"><Loading text={t('loading')} /></div> : (
        <div className="grid g2">
          {shownFarms.map((f) => (
            <div className="card" key={f.id}>
              <div className="card-head">
                <h3>🏡 {f.name}</h3>
                <button className="btn small" onClick={() => openFarm(f)}>{t('edit')}</button>
              </div>
              <div className="muted small">{f.location || '—'} · {fmt(f.total_area)} {t(f.area_unit)}{f.owner_name ? ` · ${f.owner_name}` : ''}</div>
              {f.notes && <div className="small" style={{ marginTop: 6 }}>{f.notes}</div>}
            </div>
          ))}
          {!shownFarms.length && <div className="card"><Empty text={t('noData')} /></div>}
        </div>
      )}

      <div className="card">
        <div className="card-head"><h3>{t('farms')} · {t('location')}</h3></div>
        {!locations ? <Loading text={t('loading')} /> : !shownLocs.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('name')}</th><th>{t('farm')}</th><th>{t('kind')}</th><th className="num">{t('size')}</th><th>{t('ownership')}</th><th className="num">{t('capacity')}</th><th></th></tr></thead>
              <tbody>
                {shownLocs.map((l) => (
                  <tr key={l.id}>
                    <td><b>{l.name}</b></td>
                    <td>{l.farm_name}</td>
                    <td>{t(l.kind)}</td>
                    <td className="num">{fmt(l.size)} {t(l.size_unit)}</td>
                    <td><Badge status={l.ownership}>{t(l.ownership)}</Badge></td>
                    <td className="num">{Number(l.capacity) > 0 ? `${fmt(l.capacity)} ${t(l.capacity_unit || '')}` : '—'}</td>
                    <td className="right">
                      <div className="row" style={{ justifyContent: 'flex-end' }}>
                        <button className="btn small" onClick={() => openLoc(l)}>{t('edit')}</button>
                        <button className="btn small ghost" onClick={() => delLoc(l.id)} aria-label={t('delete')}>🗑</button>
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
            <Field label={t('location')}><input value={form.location || ''} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
            <Field label={t('totalArea')}><input type="number" min="0" step="any" value={form.total_area || ''} onChange={(e) => setForm({ ...form, total_area: e.target.value })} /></Field>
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
        <Modal title={form.id ? t('edit') : t('location')} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('name')}><input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
            <Field label={t('farm')}>
              <select value={form.farm_id || ''} onChange={(e) => setForm({ ...form, farm_id: e.target.value })}>
                {(farms || []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            <Field label={t('kind')}>
              <select value={form.kind || 'plot'} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {KINDS.map((k) => <option key={k} value={k}>{t(k)}</option>)}
              </select>
            </Field>
            <Field label={t('ownership')}>
              <select value={form.ownership || 'owned'} onChange={(e) => setForm({ ...form, ownership: e.target.value })}>
                {OWN.map((o) => <option key={o} value={o}>{t(o)}</option>)}
              </select>
            </Field>
            <Field label={t('size')}><input type="number" min="0" step="any" value={form.size || ''} onChange={(e) => setForm({ ...form, size: e.target.value })} /></Field>
            <Field label={t('unit')}>
              <select value={form.size_unit || 'shotok'} onChange={(e) => setForm({ ...form, size_unit: e.target.value })}>
                {['shotok', 'katha', 'bigha', 'sqft', 'decimal'].map((u) => <option key={u} value={u}>{t(u)}</option>)}
              </select>
            </Field>
            <Field label={t('capacity')}><input type="number" min="0" step="any" value={form.capacity || ''} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></Field>
            <Field label={t('unit')}>
              <select value={form.capacity_unit || ''} onChange={(e) => setForm({ ...form, capacity_unit: e.target.value })}>
                <option value="">—</option>
                {['birds', 'fish', 'kg', 'pcs'].map((u) => <option key={u} value={u}>{t(u)}</option>)}
              </select>
            </Field>
            <Field label={t('rentAmount')}><input type="number" min="0" step="any" value={form.rent_amount || ''} onChange={(e) => setForm({ ...form, rent_amount: e.target.value })} /></Field>
            <Field label={t('notes')}><input value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
