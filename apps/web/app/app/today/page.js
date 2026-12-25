'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useT, dhakaToday } from '@/lib/i18n';
import { PageHead, Modal, Field, Badge, Empty, Loading, useToast } from '@/components/ui';

const TASK_TYPES = ['vaccine', 'medicine', 'irrigation', 'harvest', 'calving', 'instalment', 'due_collection', 'feeding', 'service', 'other'];

export default function TodayPage() {
  const { t, fmt, date } = useT();
  const toast = useToast();
  const [tasks, setTasks] = useState(null);
  const [batches, setBatches] = useState([]);
  const [tab, setTab] = useState('today');
  const [modal, setModal] = useState(false);
  const today = dhakaToday();
  const [form, setForm] = useState({ title: '', type: 'vaccine', due_date: today, batch_id: '', repeat: 'none', notes: '' });

  function load() {
    api('/tasks').then(setTasks).catch((e) => { toast(e.message, true); setTasks([]); });
  }
  useEffect(() => {
    load();
    api('/batches').then(setBatches).catch(() => {});
  }, []);

  // Tabs never overlap: Today = due today only, Overdue = before today, Planned = after today, Done = finished.
  const bucket = (k) => {
    if (k.status === 'done') return 'done';
    if (k.due_date < today) return 'overdue';
    if (k.due_date > today) return 'planned';
    return 'today';
  };
  const list = tasks || [];
  const counts = { today: 0, overdue: 0, planned: 0, done: 0 };
  for (const k of list) counts[bucket(k)] += 1;
  const filtered = list.filter((k) => bucket(k) === tab);

  async function complete(id) {
    try { await api(`/tasks/${id}`, { method: 'PATCH', body: { status: 'done' } }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }
  async function remove(id) {
    if (!confirm(t('delete') + '?')) return;
    try { await api(`/tasks/${id}`, { method: 'DELETE' }); load(); } catch (e) { toast(e.message, true); }
  }
  async function save() {
    if (!form.title || !form.due_date) { toast(t('taskTitle') + ' ⚠', true); return; }
    try {
      await api('/tasks', { method: 'POST', body: { ...form, batch_id: form.batch_id || null } });
      toast(t('saved')); setModal(false); setForm({ title: '', type: 'vaccine', due_date: today, batch_id: '', repeat: 'none', notes: '' }); load();
    } catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead
        title={t('today')}
        subtitle={`${date(today)} · ${t('landF4d')}`}
        actions={<button className="btn primary" onClick={() => { setForm({ title: '', type: 'vaccine', due_date: today, batch_id: '', repeat: 'none', notes: '' }); setModal(true); }}>＋ {t('addTaskTitle')}</button>}
      />
      <div className="pill-tabs">
        {[['today', t('todayOnly')], ['overdue', t('overdue')], ['planned', t('plannedTab')], ['done', t('doneTab')]].map(([k, label]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {label} ({fmt(counts[k])})
          </button>
        ))}
      </div>
      <div className="card">
        {!tasks ? <Loading text={t('loading')} /> : !filtered.length ? <Empty text={t('noTasks')} /> : filtered.map((k) => (
          <div key={k.id} className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
            <div>
              <b>{k.title}</b>
              <div className="muted small">
                {t(k.type)}
                {k.batch_name ? <> · <Link href={`/app/batches/${k.batch_id}`}>{k.batch_name}</Link></> : null}
                {' · '}{k.due_date < today && k.status === 'pending' ? <Badge status="low">{t('overdue')} {date(k.due_date)}</Badge> : date(k.due_date)}
                {k.repeat !== 'none' && <> · 🔁 {t(k.repeat)}</>}
              </div>
              {k.notes && <div className="small muted">{k.notes}</div>}
            </div>
            <div className="row">
              {k.status === 'pending'
                ? <button className="btn small approve" onClick={() => complete(k.id)}>{t('markDone')}</button>
                : <Badge status="done">{t('complete')} {k.done_at ? date(k.done_at.slice(0, 10)) : ''}</Badge>}
              <button className="btn small ghost" onClick={() => remove(k.id)}>🗑</button>
            </div>
          </div>
        ))}
      </div>

      {modal && (
        <Modal
          title={t('addTaskTitle')} onClose={() => setModal(false)}
          footer={<><button className="btn" onClick={() => setModal(false)}>{t('cancel')}</button><button className="btn primary" onClick={save}>{t('save')}</button></>}
        >
          <div className="form-grid">
            <Field label={t('taskTitle')}><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
            <Field label={t('eventType')}>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {TASK_TYPES.map((x) => <option key={x} value={x}>{t(x)}</option>)}
              </select>
            </Field>
            <Field label={t('dueDate')}><input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></Field>
            <Field label={t('repeat')}>
              <select value={form.repeat} onChange={(e) => setForm({ ...form, repeat: e.target.value })}>
                {['none', 'daily', 'weekly', 'monthly'].map((x) => <option key={x} value={x}>{t(x)}</option>)}
              </select>
            </Field>
            <Field label={t('batches')}>
              <select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })}>
                <option value="">—</option>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label={t('notes')}><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
