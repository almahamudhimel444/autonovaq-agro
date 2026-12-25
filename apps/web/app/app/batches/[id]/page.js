'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useT, dhakaToday } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, Stat, Loading, useToast } from '@/components/ui';
import { alertText } from '@/lib/alerts';
import { checkNonNegative } from '@/lib/validate';

const EVENT_TYPES = ['feed', 'mortality', 'vaccine', 'medicine', 'weight', 'egg', 'milk', 'harvest', 'honey', 'cocoon', 'irrigation', 'fertilizer', 'sowing', 'water_test', 'sampling', 'insemination', 'calving', 'other'];
const STOCK_USE = ['feed', 'fertilizer', 'medicine', 'vaccine', 'irrigation', 'harvest'];
const WITHDRAWAL = ['medicine', 'vaccine'];

export default function BatchDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const id = params.id;
  const [data, setData] = useState(null);
  const [items, setItems] = useState([]);
  const [tab, setTab] = useState('entries');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ type: 'feed', date: '', qty: '', unit: '', value: '', item_id: '', withdrawal_days: '', notes: '' });
  const [taskForm, setTaskForm] = useState(null);
  const [photoUrl, setPhotoUrl] = useState('');

  function load() {
    api(`/batches/${id}`).then(setData).catch((e) => { toast(e.message, true); if (e.status === 404) router.replace('/app/batches'); });
  }
  useEffect(() => {
    load();
    api('/stock-items').then(setItems).catch(() => {});
    setForm((f) => ({ ...f, date: dhakaToday() }));
  }, [id]);

  const suggestionUnits = useMemo(() => ({ feed: 'kg', mortality: 'pcs', egg: 'pcs', milk: 'litre', weight: 'pcs', harvest: 'kg', honey: 'kg', cocoon: 'kg', water_test: 'pH', sampling: 'pcs', fertilizer: 'kg', medicine: 'ml', vaccine: 'dose', insemination: 'time', calving: 'pcs', irrigation: 'time', sowing: 'kg' }), []);

  async function saveEvent() {
    const err = checkNonNegative(form, [['qty', 'qty'], ['value', 'value'], ['withdrawal_days', 'withdrawalDays']], t);
    if (err) { toast(err, true); return; }
    if (!(Number(form.qty) > 0) && !(Number(form.value) > 0)) { toast(t('enterQtyOrValue'), true); return; }
    try {
      const res = await api('/events', { method: 'POST', body: { ...form, batch_id: Number(id), item_id: form.item_id || null, unit: form.unit || suggestionUnits[form.type] || '' } });
      if (res.pending) toast(lang === 'bn' ? 'অনুমোদনের জন্য পাঠানো হয়েছে' : 'Sent for approval');
      else toast(t('saved'));
      setModal(false);
      setForm({ type: 'feed', date: dhakaToday(), qty: '', unit: '', value: '', item_id: '', withdrawal_days: '', notes: '' });
      load();
    } catch (e) { toast(e.message, true); }
  }
  async function delEvent(eid) {
    if (!confirm(t('delete') + '?')) return;
    try { await api(`/events/${eid}`, { method: 'DELETE' }); load(); } catch (e) { toast(e.message, true); }
  }
  async function closeBatch() {
    if (!confirm(t('closeBatch') + '?')) return;
    try {
      const r = await api(`/batches/${id}/close`, { method: 'POST' });
      toast(r.closed ? t('closed') : (lang === 'bn' ? 'অনুমোদনের জন্য পাঠানো হয়েছে' : 'Sent for approval'));
      load();
    } catch (e) { toast(e.message, true); }
  }
  async function saveTask() {
    try {
      await api('/tasks', { method: 'POST', body: { ...taskForm, batch_id: Number(id), farm_id: data.batch.farm_id } });
      toast(t('saved')); setTaskForm(null); load();
    } catch (e) { toast(e.message, true); }
  }
  async function addPhoto() {
    if (!photoUrl) return;
    try { await api('/attachments', { method: 'POST', body: { ref_type: 'batch', ref_id: Number(id), url: photoUrl } }); setPhotoUrl(''); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }

  if (!data) return <Loading text={t('loading')} />;
  const { batch: b, pnl, alerts, events } = data;
  const tabs = [['entries', t('events')], ['money', t('costEntries')], ['sales', t('sales')], ['stock', t('stockUsed')], ['tasks', t('tasks')], ['photos', lang === 'bn' ? 'ছবি' : 'Photos']];

  return (
    <>
      <PageHead
        title={`${b.name} ${b.status === 'closed' ? '🔒' : ''}`}
        subtitle={<Link href="/app/batches">← {t('batches')}</Link>}
        actions={<>
          {b.status !== 'closed' && <button className="btn" onClick={() => setModal(true)}>＋ {t('addEvent')}</button>}
          {b.status !== 'closed' && <button className="btn" onClick={() => setTaskForm({ title: '', type: 'vaccine', due_date: dhakaToday(), repeat: 'none', notes: '' })}>＋ {t('addTaskTitle')}</button>}
          {b.status !== 'closed' && <button className="btn danger" onClick={closeBatch}>{t('closeBatch')}</button>}
        </>}
      />

      <div className="card">
        <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
          <Badge status={b.status}>{t(b.status)}</Badge>
          <Badge status="planned">{t(b.kind)}</Badge>
          <span>🏡 {b.farm_name}{b.location_name ? ` · ${b.location_name}` : ''}</span>
          <span>🌱 {b.commodity || t(b.kind)} {b.category ? `(${b.category})` : ''}{b.season ? ` · ${t(b.season)}` : ''}</span>
          <span>📅 {date(b.start_date)}{b.expected_end ? ` → ${date(b.expected_end)}` : ''}{b.end_date ? ` · ${t('closed')}: ${date(b.end_date)}` : ''}</span>
          {Number(b.opening_count) > 0 && <span>🐾 {t('openingCount')}: {fmt(b.opening_count)}</span>}
          {Number(b.opening_value) > 0 && <span>💵 {t('openingValue')}: {money(b.opening_value)}</span>}
        </div>
        {b.notes && <div className="muted small" style={{ marginTop: 8 }}>{b.notes}</div>}
      </div>

      {pnl && (
        <div className="grid g4" style={{ marginBottom: 16 }}>
          <Stat label={t('income')} value={money(pnl.income + pnl.other_income + pnl.events_value)} />
          <Stat label={t('expense')} value={money(pnl.expense)} />
          <Stat label={t('profit')} value={money(pnl.profit)} tone={pnl.profit >= 0 ? 'good' : 'bad'} />
          <Stat label={t('deaths')} value={fmt(events.filter((e) => e.type === 'mortality').reduce((s, e) => s + Number(e.qty || 0), 0))} sub={Number(b.opening_count) > 0 ? `${fmt((events.filter((e) => e.type === 'mortality').reduce((s, e) => s + Number(e.qty || 0), 0) / b.opening_count) * 100)}%` : ''} />
        </div>
      )}

      {alerts.map((a, i) => (
        <div key={i} className={`alert ${a.level}`}><span>{a.level === 'high' ? '🔴' : '🟡'}</span><b>{alertText(a, t, fmt, date, lang)}</b></div>
      ))}

      <div className="pill-tabs">
        {tabs.map(([k, label]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}
      </div>

      {tab === 'entries' && (
        <div className="card">
          {!events.length ? <Empty text={t('noData')} /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('date')}</th><th>{t('eventType')}</th><th className="num">{t('qty')}</th><th className="num">{t('value')}</th><th>{t('notes')}</th><th></th></tr></thead>
                <tbody>
                  {events.map((e) => (
                    <tr key={e.id}>
                      <td className="mono">{date(e.date)}</td>
                      <td><Badge status={e.type === 'mortality' ? 'low' : 'active'}>{t(e.type)}</Badge>{e.withdrawal_days > 0 && <span className="small muted"> ⏳ {fmt(e.withdrawal_days)} {lang === 'bn' ? 'দিন' : 'd'}</span>}</td>
                      <td className="num">{fmt(e.qty, Number(e.qty) % 1 ? 2 : 0)} {t(e.unit || '') === e.unit ? (e.unit || '') : t(e.unit)}</td>
                      <td className="num">{e.value ? money(e.value) : '—'}</td>
                      <td className="small">{e.notes || (e.meta ? <code className="small">{e.meta}</code> : '')}</td>
                      <td className="right">{b.status !== 'closed' && <button className="btn small ghost" onClick={() => delEvent(e.id)}>🗑</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'money' && (
        <div className="card">
          {!pnl ? <Empty text={t('moneyHidden')} /> : !data.transactions.length ? <Empty text={t('noData')} /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('date')}</th><th>{t('type')}</th><th>{t('categoryLabel')}</th><th>{t('account')}</th><th className="num">{t('amount')}</th><th>{t('notes')}</th></tr></thead>
                <tbody>
                  {data.transactions.map((x) => (
                    <tr key={x.id}>
                      <td className="mono">{date(x.date)}</td>
                      <td><Badge status={x.type === 'income' ? 'active' : 'low'}>{t(x.type) || x.type}</Badge></td>
                      <td>{x.head || x.category}</td>
                      <td>{t(x.account) || x.account}</td>
                      <td className="num">{money(x.amount)}</td>
                      <td className="small muted">{x.notes || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'sales' && (
        <div className="card">
          {!data.sales.length ? <Empty text={t('noData')} /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('date')}</th><th>{t('invoice')}</th><th>{t('party')}</th><th className="num">{t('qty')}</th><th className="num">{t('unitPrice')}</th><th className="num">{t('total')}</th><th className="num">{t('paid')}</th><th className="num">{t('due')}</th></tr></thead>
                <tbody>
                  {data.sales.map((s) => (
                    <tr key={s.id}>
                      <td className="mono">{date(s.date)}</td>
                      <td className="mono">{s.invoice_no}</td>
                      <td>{s.party_name || '—'}</td>
                      <td className="num">{fmt(s.qty)} {t(s.unit) || s.unit}</td>
                      <td className="num">{money(s.unit_price)}</td>
                      <td className="num"><b>{money(s.total)}</b></td>
                      <td className="num">{money(s.paid)}</td>
                      <td className="num">{s.total - s.paid > 0 ? <Badge status="pending">{money(s.total - s.paid)}</Badge> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'stock' && (
        <div className="card">
          {!data.stock.length ? <Empty text={t('noData')} /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('itemName')}</th><th className="num">{t('stockQty')}</th></tr></thead>
                <tbody>{data.stock.map((s) => <tr key={s.item_id}><td>{s.item_name}</td><td className="num">{fmt(s.qty, 2)} {t(s.unit) || s.unit}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'tasks' && (
        <div className="card">
          {!data.tasks.length ? <Empty text={t('noData')} /> : data.tasks.map((k) => (
            <div key={k.id} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <div><b>{k.title}</b><div className="muted small">{t(k.type) || k.type} · {date(k.due_date)}</div></div>
              <Badge status={k.status === 'done' ? 'done' : 'pending'}>{t(k.status === 'done' ? 'complete' : 'pending')}</Badge>
            </div>
          ))}
        </div>
      )}

      {tab === 'photos' && (
        <div className="card">
          <div className="row" style={{ marginBottom: 12 }}>
            <input style={{ flex: 1, minWidth: 240 }} value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder={lang === 'bn' ? 'ছবির লিংক (URL) দিন' : 'Paste photo or document URL'} />
            <button className="btn" onClick={addPhoto}>{t('add')}</button>
          </div>
          {!data.attachments.length ? <Empty text={t('noData')} /> : (
            <div className="grid g3">
              {data.attachments.map((a) => (
                <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="card" style={{ margin: 0, padding: 12 }}>
                  <b className="small">{a.caption || a.url}</b>
                  <div className="muted small">{date(a.date)}</div>
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {modal && (
        <Modal title={t('addEvent')} onClose={() => setModal(false)}
          footer={<><button className="btn" onClick={() => setModal(false)}>{t('cancel')}</button><button className="btn primary" onClick={saveEvent}>{t('addEventBtn')}</button></>}>
          <div className="form-grid">
            <Field label={t('eventType')}>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value, unit: suggestionUnits[e.target.value] || '', item_id: '' })}>
                {EVENT_TYPES.map((x) => <option key={x} value={x}>{t(x) || x}</option>)}
              </select>
            </Field>
            <Field label={t('date')}><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label={t('qty')}><input type="number" min="0" step="any" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></Field>
            <Field label={t('unit')}><input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder={suggestionUnits[form.type] || ''} /></Field>
            {STOCK_USE.includes(form.type) && (
              <Field label={t('stockItem')} hint={form.type === 'harvest' ? (lang === 'bn' ? 'ফসল স্টকে যোগ হবে' : 'Harvest adds to stock') : (lang === 'bn' ? 'স্টক থেকে কমে যাবে' : 'Stock is reduced')}>
                <select value={form.item_id} onChange={(e) => setForm({ ...form, item_id: e.target.value })}>
                  <option value="">—</option>
                  {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({fmt(it.qty, 1)} {it.unit})</option>)}
                </select>
              </Field>
            )}
            <Field label={t('cost')} hint={lang === 'bn' ? 'খরচ হলে টাকা; দুধ, ডিম, ফসলের দাম হলে আয়' : 'Cost for expenses; income value for milk, eggs or harvest'}>
              <input type="number" min="0" step="any" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
            </Field>
            {WITHDRAWAL.includes(form.type) && (
              <Field label={t('withdrawalDays')} hint={lang === 'bn' ? 'লেবেল বা ডাক্তারের বলা দিন। এই দিনে বিক্রি বন্ধ থাকবে।' : 'Days from the label or vet. Sales stay blocked until then.'}>
                <input type="number" min="0" value={form.withdrawal_days} onChange={(e) => setForm({ ...form, withdrawal_days: e.target.value })} />
              </Field>
            )}
            {form.type === 'weight' && (
              <Field label={lang === 'bn' ? 'গড় ওজন (কেজি) — নোটে লিখুন' : 'Average weight note'} hint={lang === 'bn' ? 'যেমন: avg_weight_kg=1.2 total_weight_kg=560' : 'e.g. avg_weight_kg=1.2 total_weight_kg=560'}>
                <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="avg_weight_kg=1.2 total_weight_kg=560" />
              </Field>
            )}
            {form.type !== 'weight' && <Field label={t('notes')}><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>}
          </div>
          {form.type === 'mortality' && <div className="alert medium" style={{ marginTop: 12 }}>{lang === 'bn' ? 'সীমার বেশি মৃত্যু হলে অনুমোদনের বাক্সে যাবে।' : 'Deaths above the tenant limit go to the approval inbox.'}</div>}
        </Modal>
      )}

      {taskForm && (
        <Modal title={t('addTaskTitle')} onClose={() => setTaskForm(null)}
          footer={<><button className="btn" onClick={() => setTaskForm(null)}>{t('cancel')}</button><button className="btn primary" onClick={saveTask}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('taskTitle')}><input value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} autoFocus /></Field>
            <Field label={t('eventType')}>
              <select value={taskForm.type} onChange={(e) => setTaskForm({ ...taskForm, type: e.target.value })}>
                {['vaccine', 'medicine', 'irrigation', 'harvest', 'calving', 'feeding', 'other'].map((x) => <option key={x} value={x}>{t(x) || x}</option>)}
              </select>
            </Field>
            <Field label={t('dueDate')}><input type="date" value={taskForm.due_date} onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })} /></Field>
            <Field label={t('repeat')}>
              <select value={taskForm.repeat} onChange={(e) => setTaskForm({ ...taskForm, repeat: e.target.value })}>
                {['none', 'daily', 'weekly', 'monthly'].map((x) => <option key={x} value={x}>{t(x)}</option>)}
              </select>
            </Field>
            <Field label={t('notes')}><input value={taskForm.notes} onChange={(e) => setTaskForm({ ...taskForm, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
