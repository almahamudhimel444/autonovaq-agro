'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, setSession } from '@/lib/api';
import { useT } from '@/lib/i18n';

export default function RegisterPage() {
  const { t, lang, setLang } = useT();
  const router = useRouter();
  const [form, setForm] = useState({ orgName: '', ownerName: '', email: '', phone: '', password: '', confirm: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (form.password !== form.confirm) { setErr(lang === 'bn' ? 'দুটি পাসওয়ার্ড মিলছে না।' : 'The two passwords do not match.'); return; }
    if (form.phone && !/^(?:\+?880|0)1[3-9]\d{8}$/.test(String(form.phone).replace(/[\s-]/g, ''))) { setErr(t('invalidPhone')); return; }
    setBusy(true);
    try {
      const res = await api('/auth/register', { method: 'POST', body: form });
      setSession(res.token, res.user);
      router.replace('/app');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card wide">
        <div className="row between" style={{ marginBottom: 10 }}>
          <Link href="/" className="brand-mark" style={{ margin: 0, width: 44, height: 44 }}>🌿</Link>
          <div className="lang-switch">
            <button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')}>বাংলা</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
          </div>
        </div>
        <h1>{t('authRegisterTitle')}</h1>
        <p className="sub">{t('authRegisterSub')}</p>
        {err && <div className="err-box" style={{ marginBottom: 12 }}>{err}</div>}
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field">
              <span>{t('orgName')}</span>
              <input value={form.orgName} onChange={(e) => set('orgName', e.target.value)} required />
            </label>
            <label className="field">
              <span>{t('ownerName')}</span>
              <input value={form.ownerName} onChange={(e) => set('ownerName', e.target.value)} required />
            </label>
            <label className="field">
              <span>{t('email')}</span>
              <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} required />
            </label>
            <label className="field">
              <span>{t('phone')}</span>
              <input type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="01XXXXXXXXX" pattern="(?:\+?880|0)1[3-9][0-9]{8}" title={t('invalidPhone')} />
            </label>
            <label className="field">
              <span>{t('password')}</span>
              <input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} minLength={6} required />
            </label>
            <label className="field">
              <span>{t('confirmPassword')}</span>
              <input type="password" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} minLength={6} required />
            </label>
          </div>
          <button className="btn primary" type="submit" disabled={busy}>{busy ? t('loading') : t('createAccount')}</button>
        </form>
        <div className="auth-foot">
          {t('haveAccount')} <Link href="/login">{t('signIn')}</Link>
        </div>
      </div>
    </div>
  );
}
