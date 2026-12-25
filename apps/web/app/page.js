'use client';

import Link from 'next/link';
import { useT } from '@/lib/i18n';

export default function LandingPage() {
  const { t, lang, setLang } = useT();
  const features = [
    ['🌾', 'landF1', 'landF1d'],
    ['💰', 'landF2', 'landF2d'],
    ['📦', 'landF3', 'landF3d'],
    ['📅', 'landF4', 'landF4d'],
    ['🛡️', 'landF5', 'landF5d'],
    ['👥', 'landF6', 'landF6d'],
  ];
  return (
    <div className="land">
      <nav className="land-nav">
        <Link href="/" className="land-brand">
          <span className="brand-mark">🌿</span>
          {t('appName')}
        </Link>
        <div className="land-actions">
          <div className="lang-switch">
            <button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')}>বাংলা</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
          </div>
          <Link href="/login" className="btn small">{t('signIn')}</Link>
          <Link href="/register" className="btn small primary">{t('register')}</Link>
        </div>
      </nav>
      <section className="land-hero">
        <span className="tag">{t('landTag')}</span>
        <h1>{t('landTitle')}</h1>
        <p>{t('landLead')}</p>
        <div className="cta">
          <Link href="/register" className="btn primary">{t('landStart')}</Link>
          <Link href="/login" className="btn">{t('landLogin')}</Link>
        </div>
      </section>
      <section className="land-features">
        {features.map(([ico, title, desc]) => (
          <div className="card" key={title}>
            <span className="ico">{ico}</span>
            <h3>{t(title)}</h3>
            <p className="muted small" style={{ margin: '6px 0 0' }}>{t(desc)}</p>
          </div>
        ))}
      </section>
      <footer className="land-foot">
        © {new Date().getFullYear()} AutoNovaQ Agro · agro.autonovaq.com · {lang === 'bn' ? 'অটোনোভাক-এর একটি প্রতিষ্ঠান' : 'An AutoNovaQ product'}
      </footer>
    </div>
  );
}
