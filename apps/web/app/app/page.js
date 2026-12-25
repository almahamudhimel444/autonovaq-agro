'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Stat, Badge, Empty, Loading, useToast } from '@/components/ui';
import { alertText } from '@/lib/alerts';

const ACCOUNTS = ['cash', 'bkash', 'bank', 'nagad', 'rocket'];

export default function DashboardPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [me, setMe] = useState(null);

  function load() { api('/dashboard').then(setD).catch((e) => toast(e.message, true)); }
  useEffect(() => { load(); setMe(getUser()); }, []);

  async function complete(id) {
    try { await api(`/tasks/${id}`, { method: 'PATCH', body: { status: 'done' } }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }

  if (!d) return <Loading text={t('loading')} />;
  const cash = d.balances ? Object.values(d.balances).reduce((a, b) => a + Number(b || 0), 0) : null;
  const negAccounts = (d.negativeAccounts || []).filter((a) => d.balances && Number(d.balances[a]) < 0);
  return (
    <>
      <PageHead
        title={t('dashboard')}
        subtitle={`${date(d.today)} · ${t('cashPosition')} (${t('cashPositionParts')}): ${d.balances ? money(cash) : t('moneyHidden')}`}
        actions={<>
          <Link href="/app/batches" className="btn small primary">＋ {t('addEvent')}</Link>
          <Link href="/app/sales" className="btn small">{t('addSale')}</Link>
          <Link href="/app/accounts" className="btn small">{t('addExpense')}</Link>
        </>}
      />
      {negAccounts.length > 0 && (
        <div className="alert high">
          <span>🔴</span>
          <div>
            <b>{t('negativeAccountsWarn')}</b>{' '}
            {negAccounts.map((a) => `${t(a)}: ${money(d.balances[a])}`).join(' · ')}
            {' · '}<Link href="/app/accounts">{t('accounts')}</Link>
          </div>
        </div>
      )}
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Stat label={t('kpiBatches')} value={fmt(d.activeBatches)} sub={`${t('kpiFarms')}: ${fmt(d.farms)} · ${t('closedBatch')}: ${fmt(d.closedBatches)}`} />
        <Stat label={t('kpiTasks')} value={fmt(d.todayTasks.length)} sub={`${t('overdue')}: ${fmt(d.overdueCount || 0)} · ${t('plannedTab')}: ${fmt(d.plannedTasks || 0)}`} tone={d.todayTasks.length || d.overdueCount ? 'warn' : ''} />
        <Stat label={t('kpiAlerts')} value={fmt(d.alerts.length)} sub={`${t('low')} ${t('inventory')}: ${fmt(d.lowStock)}`} tone={d.alerts.length ? 'bad' : 'good'} />
        {d.balances && (
          <Stat
            label={`${t('cashPosition')} (${t('cashPositionParts')})`}
            value={money(cash)}
            tone={negAccounts.length ? 'bad' : ''}
            sub={ACCOUNTS.map((a) => `${t(a)}: ${money(d.balances[a])}`).join(' · ')}
          />
        )}
      </div>
      {d.balances && (
        <div className="grid g4" style={{ marginBottom: 16 }}>
          <Stat label={t('kpiMonthSales')} value={money(d.monthSales)} />
          <Stat label={t('kpiMonthExpense')} value={money(d.monthExpense)} tone="bad" />
          <Stat label={t('receivables')} value={money(d.receivables || 0)} sub={`${t('navMoney')} → ${t('parties')}`} />
          <Stat label={t('kpiApprovals')} value={fmt(d.pendingApprovals)} tone={d.pendingApprovals ? 'warn' : ''} />
        </div>
      )}

      <div className="grid g2">
        <div className="card">
          <div className="card-head">
            <h3>📅 {t('todayList')}</h3>
            <Link href="/app/today" className="btn small">{t('view')}</Link>
          </div>
          {!d.todayTasks.length ? <Empty text={t('noTasks')} /> : d.todayTasks.slice(0, 8).map((k) => (
            <div key={k.id} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <div>
                <b>{k.title}</b>
                <div className="muted small">{t(k.type)}{k.batch_name ? ` · ${k.batch_name}` : ''} · {date(k.due_date)}</div>
              </div>
              <button className="btn small approve" onClick={() => complete(k.id)}>{t('markDone')}</button>
            </div>
          ))}
          {(d.overdueCount || 0) > 0 && (
            <div className="muted small" style={{ marginTop: 8 }}>{t('overdue')}: {fmt(d.overdueCount)} → <Link href="/app/today">{t('today')}</Link></div>
          )}
        </div>

        <div className="card">
          <h3>⚠️ {t('alertsTitle')}</h3>
          {!d.alerts.length ? <Empty text={t('noAlerts')} /> : d.alerts.slice(0, 10).map((a, i) => (
            <div key={i} className={`alert ${a.level || 'medium'}`}>
              <span>{a.level === 'high' ? '🔴' : '🟡'}</span>
              <div>{alertText(a, t, fmt, date, lang)}{a.batch_name ? <b> · {a.batch_name}</b> : ''}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>{t('activeBatches')}</h3>
          <Link href="/app/batches" className="btn small">{t('batches')}</Link>
        </div>
        {!d.batches.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('batchName')}</th><th>{t('kind')}</th><th>{t('farm')}</th><th className="num">{t('deaths')}</th><th className="num">{t('profit')}</th><th></th></tr></thead>
              <tbody>
                {d.batches.map((b) => (
                  <tr key={b.id}>
                    <td><b>{b.name}</b></td>
                    <td><Badge status="active">{t(b.kind)}</Badge></td>
                    <td>{b.farm_name}</td>
                    <td className="num">{fmt(b.deaths)}</td>
                    <td className={`num ${b.profit == null ? '' : b.profit >= 0 ? '' : 'muted'}`}>{b.profit == null ? '—' : money(b.profit)}</td>
                    <td className="right"><Link href={`/app/batches/${b.id}`} className="btn small">{t('view')}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
