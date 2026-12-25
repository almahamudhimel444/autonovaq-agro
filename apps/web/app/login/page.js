'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, setSession } from '@/lib/api';
import { useT } from '@/lib/i18n';

export default function LoginPage() {
  const { t, lang, setLang } = useT();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await api('/auth/login', { method: 'POST', body: { email, password } });
      setSession(res.token, res.user);
      if (res.user.role === 'superadmin') router.replace('/superadmin');
      else router.replace('/app');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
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
        <form onSubmit={submit}>
          <label className="field">
            <span>{t('email')}</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@autonovaq.com" required autoFocus />
          </label>
          <label className="field">
            <span>{t('password')}</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
          </label>
          <button className="btn primary" type="submit" disabled={busy}>{busy ? t('loading') : t('signIn')}</button>
        </form>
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
