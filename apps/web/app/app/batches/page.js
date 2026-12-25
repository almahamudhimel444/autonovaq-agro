'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useT, dhakaToday } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, Loading, useToast } from '@/components/ui';
import { checkNonNegative } from '@/lib/validate';

export const BATCH_KINDS = ['crop', 'poultry', 'fish', 'hatchery', 'livestock', 'bee', 'silk'];
const SEASONS = ['rabi', 'kharif-1', 'kharif-2'];
const BATCH_NUM_FIELDS = [['opening_count', 'openingCount'], ['opening_weight_kg', 'openingWeight'], ['opening_value', 'openingValue']];

export default function BatchesPage() {
  const { t, money, fmt, date } = useT();
  const toast = useToast();
  const [batches, setBatches] = useState(null);
  const [farms, setFarms] = useState([]);
  const [locs, setLocs] = useState([]);
  const [filter, setFilter] = useState({ kind: '', status: '' });
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(null);

  function load() {
    const p = new URLSearchParams();
    if (filter.kind) p.set('kind', filter.kind);
    if (filter.status) p.set('status', filter.status);
    api(`/batches?${p}`).then(setBatches).catch((e) => { toast(e.message, true); setBatches([]); });
  }
  useEffect(() => { load(); }, [filter]);
  useEffect(() => {
    api('/farms').then(setFarms).catch(() => {});
    api('/locations').then(setLocs).catch(() => {});
  }, []);

  function openNew() {
    setForm({ name: '', kind: 'poultry', commodity: '', category: '', season: '', farm_id: farms[0]?.id || '', location_id: '', start_date: dhakaToday(), expected_end: '', opening_count: '', opening_weight_kg: '', opening_value: '', notes: '', status: 'active' });
    setModal(true);
  }

  async function save() {
    if (!form.name || !form.farm_id) { toast(t('batchName') + ' ⚠', true); return; }
    const err = checkNonNegative(form, BATCH_NUM_FIELDS, t);
    if (err) { toast(err, true); return; }
    try {
      await api('/batches', { method: 'POST', body: { ...form, location_id: form.location_id || null } });
      const hidden = (filter.kind && form.kind !== filter.kind) || (filter.status && form.status !== filter.status);
      toast(hidden ? `${t('saved')} — ${t('savedFiltered')}` : t('saved'));
      setModal(false); load();
    } catch (e) { toast(e.message, true); }
  }

  const needle = q.trim().toLowerCase();
  const shown = (batches || []).filter((b) => !needle || [b.name, b.commodity, b.farm_name, b.location_name].some((v) => String(v || '').toLowerCase().includes(needle)));

  return (
    <>
      <PageHead
        title={t('batches')} subtitle={t('landF1d')}
        actions={<button className="btn primary" onClick={openNew} disabled={!farms.length}>＋ {t('addBatch')}</button>}
      />
      {!farms.length && <div className="alert info">{t('farms')} → <Link href="/app/farms">{t('farm')}</Link></div>}
      <div className="filters">
        <div className="search-box">
          <span>🔍</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('search')} />
        </div>
        <Field label={t('kind')}>
          <select value={filter.kind} onChange={(e) => setFilter({ ...filter, kind: e.target.value })}>
            <option value="">{t('all')}</option>
            {BATCH_KINDS.map((k) => <option key={k} value={k}>{t(k)}</option>)}
          </select>
        </Field>
        <Field label={t('status')}>
          <select value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })}>
            <option value="">{t('all')}</option>
            {['planned', 'active', 'closed'].map((s) => <option key={s} value={s}>{t(s)}</option>)}
          </select>
        </Field>
      </div>

      {!batches ? <div className="card"><Loading text={t('loading')} /></div> : !shown.length ? <div className="card"><Empty text={t('noData')} /></div> : (
        <div className="grid g2">
          {shown.map((b) => (
            <div className="card" key={b.id}>
              <div className="card-head">
                <div>
                  <h3><Link href={`/app/batches/${b.id}`}>{b.name}</Link></h3>
                  <div className="muted small">{t(b.kind)} · {b.commodity || t(b.kind)} · {b.farm_name}{b.location_name ? ` · ${b.location_name}` : ''}</div>
                </div>
                <div className="row">
                  {b.alertCount > 0 && <Badge status="low">⚠ {fmt(b.alertCount)}</Badge>}
                  <Badge status={b.status}>{t(b.status)}</Badge>
                </div>
              </div>
              <div className="row" style={{ gap: 18, fontSize: 13 }}>
                <span>📅 {date(b.start_date)}{b.expected_end ? ` → ${date(b.expected_end)}` : ''}</span>
                {Number(b.opening_count) > 0 && <span>🐾 {fmt(b.opening_count)}</span>}
                {Number(b.deaths) > 0 && <span>💀 {fmt(b.deaths)}</span>}
              </div>
              <div className="row between" style={{ marginTop: 12 }}>
                <div>
                  {b.profit != null
                    ? <><span className="muted small">{t('profit')}: </span><b className={b.profit >= 0 ? '' : 'muted'}>{money(b.profit)}</b><div className="muted small">{t('income')} {money(b.income)} · {t('expense')} {money(b.expense)}</div></>
                    : <span className="muted small">{t('moneyHidden')}</span>}
                </div>
                <Link href={`/app/batches/${b.id}`} className="btn small">{t('details')}</Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && form && (
        <Modal title={t('addBatch')} wide onClose={() => setModal(false)}
          footer={<><button className="btn" onClick={() => setModal(false)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('batchName')}><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
            <Field label={t('kind')}>
              <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {BATCH_KINDS.map((k) => <option key={k} value={k}>{t(k)}</option>)}
              </select>
            </Field>
            <Field label={t('farm')}>
              <select value={form.farm_id} onChange={(e) => setForm({ ...form, farm_id: e.target.value, location_id: '' })}>
                {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            <Field label={t('location')}>
              <select value={form.location_id} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
                <option value="">—</option>
                {locs.filter((l) => String(l.farm_id) === String(form.farm_id)).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </Field>
            <Field label={t('commodity')}><input value={form.commodity} onChange={(e) => setForm({ ...form, commodity: e.target.value })} /></Field>
            <Field label={t('category')}><input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></Field>
            {form.kind === 'crop' && (
              <Field label={t('season')}>
                <select value={form.season} onChange={(e) => setForm({ ...form, season: e.target.value })}>
                  <option value="">—</option>
                  {SEASONS.map((s) => <option key={s} value={s}>{t(s)}</option>)}
                </select>
              </Field>
            )}
            <Field label={t('startDate')}><input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></Field>
            <Field label={t('expectedEnd')}><input type="date" value={form.expected_end} onChange={(e) => setForm({ ...form, expected_end: e.target.value })} /></Field>
            <Field label={t('openingCount')}>
              <input type="number" min="0" step="any" value={form.opening_count} onChange={(e) => setForm({ ...form, opening_count: e.target.value })} />
            </Field>
            <Field label={t('openingWeight')}><input type="number" min="0" step="any" value={form.opening_weight_kg} onChange={(e) => setForm({ ...form, opening_weight_kg: e.target.value })} /></Field>
            <Field label={t('openingValue')}><input type="number" min="0" step="any" value={form.opening_value} onChange={(e) => setForm({ ...form, opening_value: e.target.value })} /></Field>
            <Field label={t('notes')}><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
