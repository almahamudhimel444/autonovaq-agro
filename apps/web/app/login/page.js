'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, setSession, getToken, getUser, getSavedLogin, saveLogin, clearSavedLogin } from '@/lib/api';
import { useT } from '@/lib/i18n';

export default function LoginPage() {
  const { t, lang, setLang } = useT();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [floatMsg, setFloatMsg] = useState('');

  useEffect(() => {
    // Already signed in on this device: go straight to the app.
    if (getToken()) {
      const u = getUser();
      router.replace(u?.role === 'superadmin' ? '/superadmin' : '/app');
      return;
    }
    // Saved login on this device: fill it and sign in automatically.
    const saved = getSavedLogin();
    if (saved && saved.email && saved.password) {
      setEmail(saved.email);
      setPassword(saved.password);
      doLogin(saved.email, saved.password, true);
    }
  }, []);

  async function doLogin(em, pw, auto) {
    setErr('');
    setBusy(true);
    try {
      const res = await api('/auth/login', { method: 'POST', body: { email: em, password: pw } });
      setSession(res.token, res.user);
      saveLogin(em, pw);
      if (res.user.role === 'superadmin') router.replace('/superadmin');
      else router.replace('/app');
    } catch (e2) {
      // Saved login no longer works: keep the form filled and show the error.
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    await doLogin(email, password, false);
  }

  function forget() {
    clearSavedLogin();
    setPassword('');
    setFloatMsg(lang === 'bn' ? 'সেভ করা লগইন মুছে ফেলা হয়েছে' : 'Saved login cleared');
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="row between" style={{ marginBottom: 10 }}>
          <Link href="/" className="brand-mark" style={{ margin: 0, width: 44, height: 44 }}>🌿</Link>
          <div className="lang-switch">
            <button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')}>বাংলা</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
          </div>
        </div>
        <h1>{t('authLoginTitle')}</h1>
        <p className="sub">{t('authLoginSub')}</p>
        {err && <div className="err-box" style={{ marginBottom: 12 }}>{err}</div>}
        {floatMsg && <div className="err-box" style={{ marginBottom: 12 }}>{floatMsg}</div>}
        <form onSubmit={submit}>
          <label className="field">
            <span>{t('email')}</span>
            <input type="email" name="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@autonovaq.com" required autoFocus />
          </label>
          <label className="field">
            <span>{t('password')}</span>
            <input type="password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
          </label>
          <button className="btn primary" type="submit" disabled={busy}>{busy ? t('loading') : t('signIn')}</button>
        </form>
        <div className="auth-foot" style={{ marginTop: 10 }}>
          <button type="button" className="btn" onClick={forget} style={{ padding: '4px 10px', fontSize: 12 }}>
            {lang === 'bn' ? 'সেভ করা লগইন মুছুন' : 'Clear saved login'}
          </button>
        </div>
        <div className="demo-box">
          <b>{t('demoAccounts')}</b>
          <div><span>{t('owner')}</span><code>admin@autonovaq.com / admin123</code></div>
          <div><span>{t('manager')}</span><code>manager@autonovaq.com / mgr123</code></div>
          <div><span>{t('accountant')}</span><code>accountant@autonovaq.com / acc123</code></div>
          <div><span>{t('workerType')}</span><code>worker@autonovaq.com / worker123</code></div>
          <div><span>Superadmin</span><code>superadmin@autonovaq.com / super123</code></div>
        </div>
        <div className="auth-foot">
          {t('noAccount')} <Link href="/register">{t('register')}</Link>
        </div>
      </div>
    </div>
  );
}
