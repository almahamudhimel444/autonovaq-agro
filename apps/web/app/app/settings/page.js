'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Field, Empty, Loading, useToast } from '@/components/ui';
import { checkNonNegative, isBdPhone } from '@/lib/validate';
import { auditLine } from '@/lib/audit';

const NUM_KEYS = ['alert_deaths_percent', 'alert_milk_drop_percent', 'alert_egg_drop_percent', 'approval_expense_limit', 'approval_credit_limit', 'approval_death_count', 'bigha_shotok', 'mon_kg'];

export default function SettingsPage() {
  const { t, lang, money, fmt, dateTime, setLang } = useT();
  const toast = useToast();
  const [me, setMe] = useState(null);
  const [settings, setSettings] = useState(null);
  const [logs, setLogs] = useState(null);
  const [planInfo, setPlanInfo] = useState(null);
  const [logsOpen, setLogsOpen] = useState(false);
  const [langChanged, setLangChanged] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });

  useEffect(() => {
    setMe(getUser());
    api('/settings').then(setSettings).catch((e) => toast(e.message, true));
    api('/billing').then((d) => setPlanInfo({ tenant: d.tenant, plan: d.plans?.[d.tenant?.plan] || null })).catch(() => {});
  }, []);

  const isOwner = me?.role === 'owner';
  if (!settings) return <Loading text={t('loading')} />;

  const set = (k, v) => setSettings((s) => ({ ...s, [k]: v }));

  async function save() {
    if (!String(settings.org_name || '').trim()) { toast(`${t('orgName')} — ${t('requiredField')}`, true); return; }
    if (!isBdPhone(settings.org_phone)) { toast(t('invalidPhone'), true); return; }
    const numObj = {};
    for (const k of NUM_KEYS) numObj[k] = settings[k];
    numObj.financial_year_start = settings.financial_year_start;
    const err = checkNonNegative(numObj, NUM_KEYS.map((k) => [k, k]).concat([['financial_year_start', 'fyStart']]), t);
    if (err) { toast(err, true); return; }
    const fy = Number(settings.financial_year_start);
    if (settings.financial_year_start !== '' && settings.financial_year_start !== undefined && (fy < 1 || fy > 12)) { toast(`${t('fyStart')} (1–12)`, true); return; }
    try {
      const keys = ['org_name', 'org_phone', 'org_address', 'alert_deaths_percent', 'alert_milk_drop_percent', 'alert_egg_drop_percent', 'approval_expense_limit', 'approval_credit_limit', 'approval_death_count', 'bigha_shotok', 'mon_kg', 'financial_year_start'];
      const body = {};
      for (const k of keys) if (settings[k] !== undefined) body[k] = settings[k];
      // Language is saved ONLY when the user actually changed the dropdown. Saving other fields never flips it.
      if (langChanged) body.language = settings.language || lang;
      await api('/settings', { method: 'PUT', body });
      if (langChanged) setLang(body.language);
      setLangChanged(false);
      toast(t('saved'));
      const fresh = await api('/settings'); setSettings(fresh);
    } catch (e) { toast(e.message, true); }
  }

  async function changePw() {
    if (!pw.currentPassword || !pw.newPassword) { toast(t('password') + ' ⚠', true); return; }
    if (pw.newPassword.length < 6) { toast(lang === 'bn' ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে' : 'New password must be at least 6 characters', true); return; }
    try { await api('/auth/change-password', { method: 'POST', body: pw }); toast(t('saved')); setPw({ currentPassword: '', newPassword: '' }); } catch (e) { toast(e.message, true); }
  }

  async function loadLogs() {
    setLogsOpen(true);
    if (logs) return;
    setLogs([]);
    try { setLogs(await api('/audit-logs')); } catch (e) { toast(e.message, true); }
  }

  const planNames = { trial: t('planTrial'), basic: t('planBasic'), standard: t('planStandard'), pro: t('planPro') };

  return (
    <>
      <PageHead title={t('settings')} subtitle={isOwner ? t('unitSettings') : t('workerNote')} actions={isOwner && <button className="btn primary" onClick={save}>{t('saveSettings')}</button>} />

      {isOwner ? (
        <>
          <div className="card">
            <h3>🏡 {t('orgProfile')}</h3>
            <div className="form-grid">
              <Field label={t('orgName')}><input value={settings.org_name || ''} onChange={(e) => set('org_name', e.target.value)} /></Field>
              <Field label={t('phone')} hint="01XXXXXXXXX"><input type="tel" value={settings.org_phone || ''} onChange={(e) => set('org_phone', e.target.value)} /></Field>
              <Field label={t('address')}><input value={settings.org_address || ''} onChange={(e) => set('org_address', e.target.value)} /></Field>
              <Field label={t('language')} hint={lang === 'bn' ? 'শুধু এখানে বদলালে ভাষা সংরক্ষিত হবে' : 'Language is saved only when you change this dropdown'}>
                <select
                  value={lang}
                  onChange={(e) => {
                    const v = e.target.value;
                    set('language', v); setLang(v); setLangChanged(true);
                  }}
                >
                  <option value="bn">বাংলা</option><option value="en">English</option>
                </select>
              </Field>
            </div>
          </div>
          <div className="card">
            <h3>⚠️ {t('alertSettings')}</h3>
            <div className="form-grid">
              <Field label={t('deathsPct')}><input type="number" min="0" step="any" value={settings.alert_deaths_percent ?? ''} onChange={(e) => set('alert_deaths_percent', e.target.value)} /></Field>
              <Field label={t('milkDrop')}><input type="number" min="0" step="any" value={settings.alert_milk_drop_percent ?? ''} onChange={(e) => set('alert_milk_drop_percent', e.target.value)} /></Field>
              <Field label={t('eggDrop')}><input type="number" min="0" step="any" value={settings.alert_egg_drop_percent ?? ''} onChange={(e) => set('alert_egg_drop_percent', e.target.value)} /></Field>
            </div>
          </div>
          <div className="card">
            <h3>✅ {t('approvalSettings')}</h3>
            <div className="form-grid">
              <Field label={t('expenseLimit')}><input type="number" min="0" step="any" value={settings.approval_expense_limit ?? ''} onChange={(e) => set('approval_expense_limit', e.target.value)} /></Field>
              <Field label={t('creditLimit2')}><input type="number" min="0" step="any" value={settings.approval_credit_limit ?? ''} onChange={(e) => set('approval_credit_limit', e.target.value)} /></Field>
              <Field label={t('deathCount')}><input type="number" min="0" step="any" value={settings.approval_death_count ?? ''} onChange={(e) => set('approval_death_count', e.target.value)} /></Field>
            </div>
          </div>
          <div className="card">
            <h3>📐 {t('unitSettings')}</h3>
            <div className="form-grid">
              <Field label={t('bighaEq')}><input type="number" min="0" step="any" value={settings.bigha_shotok ?? ''} onChange={(e) => set('bigha_shotok', e.target.value)} /></Field>
              <Field label={t('monKg')}><input type="number" min="0" step="any" value={settings.mon_kg ?? ''} onChange={(e) => set('mon_kg', e.target.value)} /></Field>
              <Field label={t('fyStart')}><input type="number" min="1" max="12" value={settings.financial_year_start ?? ''} onChange={(e) => set('financial_year_start', e.target.value)} /></Field>
            </div>
            {planInfo && <div className="muted small" style={{ marginTop: 10 }}>💰 {t('currentPlan')}: <b>{planNames[planInfo.tenant?.plan] || planInfo.tenant?.plan || '—'}</b>{planInfo.plan ? <> · {t('farmsLimit')}: {fmt(planInfo.plan.farms)} · {t('usersLimit')}: {fmt(planInfo.plan.users)}</> : null} · <a href="/app/billing">{t('billing')}</a></div>}
          </div>
        </>
      ) : (
        <div className="card"><div className="alert info">{t('workerNote')}</div></div>
      )}

      <div className="card">
        <h3>🔑 {t('password')}</h3>
        <div className="form-grid">
          <Field label={t('currentPassword')}><input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label={t('newPassword')}><input type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
        </div>
        <button className="btn" style={{ marginTop: 10 }} onClick={changePw}>{t('changePassword')}</button>
      </div>

      {['owner', 'manager', 'accountant'].includes(me?.role) && (
        <div className="card">
          <div className="card-head"><h3>📜 {t('auditLog')}</h3><button className="btn small" onClick={loadLogs}>{t('view')}</button></div>
          {logsOpen && (!logs ? <Loading text={t('loading')} /> : !logs.length ? <Empty text={t('noData')} /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('date')}</th><th>{t('actions')}</th><th>{t('details')}</th></tr></thead>
                <tbody>{logs.map((l) => {
                  const a = auditLine(l, t, money, fmt);
                  return (
                    <tr key={l.id}>
                      <td className="mono small">{dateTime(l.created_at)}</td>
                      <td><b>{a.act}</b> {a.what}</td>
                      <td className="small muted">{a.detail}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
