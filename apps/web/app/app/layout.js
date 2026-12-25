'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api, getUser, clearSession, getToken } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import { Loading } from '@/components/ui';

const FULL_NAV = [
  { group: 'navMain', items: [['dashboard', '/app', '🏠'], ['today', '/app/today', '📅']] },
  { group: 'navManage', items: [
    ['farms', '/app/farms', '🏡'], ['batches', '/app/batches', '🧺'], ['inventory', '/app/inventory', '📦'],
    ['machinery', '/app/machinery', '🚜'], ['notices', '/app/notices', '📢'],
  ] },
  { group: 'navMoney', items: [
    ['sales', '/app/sales', '🧾'], ['parties', '/app/parties', '👥'], ['accounts', '/app/accounts', '💵'],
    ['loans', '/app/loans', '🏦'],
  ] },
  { group: 'navSystem', items: [
    ['approvals', '/app/approvals', '✅'], ['reports', '/app/reports', '📊'],
    ['users', '/app/users', '👤'], ['settings', '/app/settings', '⚙️'], ['billing', '/app/billing', '💳'],
  ] },
];

const WORKER_NAV = [
  { group: 'navMain', items: [['dashboard', '/app', '🏠'], ['today', '/app/today', '📅']] },
  { group: 'navManage', items: [['batches', '/app/batches', '🧺'], ['inventory', '/app/inventory', '📦'], ['notices', '/app/notices', '📢']] },
  { group: 'navSystem', items: [['settings', '/app/settings', '⚙️']] },
];

export default function AppLayout({ children }) {
  const { t, lang, setLang } = useT();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    setUser(getUser());
    api('/auth/me').then((res) => {
      if (res.user.role === 'superadmin') { router.replace('/superadmin'); return; }
      setUser(res.user);
      setTenant(res.tenant);
      if (res.settings?.language && ['bn', 'en'].includes(res.settings.language) && !localStorage.getItem('agro_lang')) setLang(res.settings.language);
      setReady(true);
    }).catch(() => { clearSession(); router.replace('/login'); });
  }, [router, setLang]);

  useEffect(() => { setMenuOpen(false); }, [pathname]);

  const isWorker = user?.role === 'worker';
  const canApprove = user && (user.role === 'owner' || user.canApprove);
  useEffect(() => {
    if (!canApprove) return;
    api('/approvals').then((rows) => setPendingCount(rows.filter((r) => r.status === 'pending').length)).catch(() => {});
  }, [canApprove, pathname]);

  function logout() {
    clearSession();
    router.replace('/login');
  }

  const nav = isWorker ? WORKER_NAV : FULL_NAV;
  const initials = (user?.name || 'U').replace(/[()\[\]{}.,/\\_-]/g, ' ').split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className="shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <Link href="/app" className="brand">
          <span className="brand-mark">🌿</span>
          <div>
            <b>{t('appName')}</b>
            <span>{t('brandSub')}</span>
          </div>
        </Link>
        <nav className="nav">
          {nav.map((grp) => (
            <div key={grp.group}>
              <div className="nav-label">{t(grp.group)}</div>
              {grp.items.map(([key, href, ic]) => {
                const active = href === '/app' ? pathname === '/app' : pathname.startsWith(href);
                return (
                  <Link key={href} href={href} className={active ? 'active' : ''}>
                    <span className="ico">{ic}</span>
                    <span>{t(key)}</span>
                    {href === '/app/approvals' && pendingCount > 0 && <span className="count">{pendingCount}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <div>{tenant?.name || ''}</div>
          <button onClick={logout}>{t('logout')}</button>
        </div>
      </aside>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="btn small menu-btn" onClick={() => setMenuOpen(true)}>☰</button>
          <div className="spacer" />
          <button className="icon-btn" onClick={toggleTheme} aria-label={t('theme')}>{theme === 'dark' ? '☀️' : '🌙'}</button>
          <div className="lang-switch">
            <button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')}>বাংলা</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
          </div>
          <div className="who">
            <b>{user?.name || ''}</b>
            <span>{t(user?.role || '')}</span>
          </div>
          <div className="avatar">{initials}</div>
        </header>
        <div className="content">{ready ? children : <Loading text={t('loading')} />}</div>
      </div>
    </div>
  );
}
