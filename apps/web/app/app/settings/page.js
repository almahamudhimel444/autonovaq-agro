'use client';

import { useEffect, useState } from 'react';
import { api, getUser, setSession, getToken } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Field, Empty, useToast } from '@/components/ui';

export default function SettingsPage() {
  const { t, lang, fmt, date, setLang } = useT();
  const toast = useToast();
  const [me, setMe] = useState(null);
  const [settings, setSettings] = useState(null);
  const [logs, setLogs] = useState([]);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });

  useEffect(() => {
    setMe(getUser());
    api('/settings').then(setSettings).catch((e) => toast(e.message, true));
  }, []);

  const isOwner = me?.role === 'owner';
  if (!settings) return <div className="empty">{t('loading')}</div>;

  const set = (k, v) => setSettings((s) => ({ ...s, [k]: v }));

  async function save() {
    try {
      const keys = ['org_name', 'org_phone', 'org_address', 'language', 'alert_deaths_percent', 'alert_milk_drop_percent', 'alert_egg_drop_percent', 'approval_expense_limit', 'approval_credit_limit', 'approval_death_count', 'bigha_shotok', 'mon_kg', 'financial_year_start'];
      const body = {};
      for (const k of keys) if (settings[k] !== undefined) body[k] = settings[k];
      await api('/settings', { method: 'PUT', body });
      if (body.language) setLang(body.language);
      toast(t('save'));
    } catch (e) { toast(e.message, true); }
  }

  async function changePw() {
    try { await api('/auth/change-password', { method: 'POST', body: pw }); toast(t('save')); setPw({ currentPassword: '', newPassword: '' }); } catch (e) { toast(e.message, true); }
  }

  async function loadLogs() {
    try { setLogs(await api('/audit-logs')); } catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={t('settings')} subtitle={isOwner ? t('unitSettings') : t('workerNote')} actions={isOwner && <button className="btn primary" onClick={save}>{t('saveSettings')}</button>} />

      {isOwner ? (
        <>
          <div className="card">
            <h3>🏡 {t('orgProfile')}</h3>
            <div className="form-grid">
              <Field label={t('orgName')}><input value={settings.org_name || ''} onChange={(e) => set('org_name', e.target.value)} /></Field>
              <Field label={t('phone')}><input value={settings.org_phone || ''} onChange={(e) => set('org_phone', e.target.value)} /></Field>
              <Field label={t('address')}><input value={settings.org_address || ''} onChange={(e) => set('org_address', e.target.value)} /></Field>
              <Field label={t('language')}>
                <select value={settings.language || 'bn'} onChange={(e) => set('language', e.target.value)}>
                  <option value="bn">বাংলা</option><option value="en">English</option>
                </select>
              </Field>
            </div>
          </div>
          <div className="card">
            <h3>⚠️ {t('alertSettings')}</h3>
            <div className="form-grid">
              <Field label={t('deathsPct')}><input type="number" value={settings.alert_deaths_percent || ''} onChange={(e) => set('alert_deaths_percent', e.target.value)} /></Field>
              <Field label={t('milkDrop')}><input type="number" value={settings.alert_milk_drop_percent || ''} onChange={(e) => set('alert_milk_drop_percent', e.target.value)} /></Field>
              <Field label={t('eggDrop')}><input type="number" value={settings.alert_egg_drop_percent || ''} onChange={(e) => set('alert_egg_drop_percent', e.target.value)} /></Field>
            </div>
          </div>
          <div className="card">
            <h3>✅ {t('approvalSettings')}</h3>
            <div className="form-grid">
              <Field label={t('expenseLimit')}><input type="number" value={settings.approval_expense_limit || ''} onChange={(e) => set('approval_expense_limit', e.target.value)} /></Field>
              <Field label={t('creditLimit2')}><input type="number" value={settings.approval_credit_limit || ''} onChange={(e) => set('approval_credit_limit', e.target.value)} /></Field>
              <Field label={t('deathCount')}><input type="number" value={settings.approval_death_count || ''} onChange={(e) => set('approval_death_count', e.target.value)} /></Field>
            </div>
          </div>
          <div className="card">
            <h3>📐 {t('unitSettings')}</h3>
            <div className="form-grid">
              <Field label={t('bighaEq')}><input type="number" value={settings.bigha_shotok || ''} onChange={(e) => set('bigha_shotok', e.target.value)} /></Field>
              <Field label={t('monKg')}><input type="number" value={settings.mon_kg || ''} onChange={(e) => set('mon_kg', e.target.value)} /></Field>
              <Field label={t('fyStart')}><input type="number" min="1" max="12" value={settings.financial_year_start || ''} onChange={(e) => set('financial_year_start', e.target.value)} /></Field>
            </div>
            <div className="muted small" style={{ marginTop: 10 }}>💰 {t('plan')}: <b>{settings.plan}</b> · {t('farmsLimit')}: {fmt(settings.plan_farms)} · {t('usersLimit')}: {fmt(settings.plan_users)}</div>
          </div>
        </>
      ) : (
        <div className="card"><div className="alert info">{t('workerNote')}</div></div>
      )}

      <div className="card">
        <h3>🔑 {t('password')}</h3>
        <div className="form-grid">
          <Field label={lang === 'bn' ? 'পুরনো পাসওয়ার্ড' : 'Current password'}><input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label={t('passwordReset')}><input type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
        </div>
        <button className="btn" style={{ marginTop: 10 }} onClick={changePw}>{t('save')}</button>
      </div>

      {['owner', 'manager', 'accountant'].includes(me?.role) && (
        <div className="card">
          <div className="card-head"><h3>📜 {t('auditLog')}</h3><button className="btn small" onClick={loadLogs}>{t('view')}</button></div>
          {!logs.length ? <Empty text={t('noData')} /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('date')}</th><th>{t('actions')}</th><th>{t('details')}</th></tr></thead>
                <tbody>{logs.map((l) => <tr key={l.id}><td className="mono small">{date((l.created_at || '').replace('T', ' ').slice(0, 16))}</td><td><b>{l.action}</b> {l.entity}</td><td className="small muted">{l.detail}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
