'use client';

import { useEffect, useState } from 'react';
import { api, getUser, downloadCsv } from '@/lib/api';
import { useT, dhakaMonthNow } from '@/lib/i18n';
import { PageHead, Field, Empty, Badge, Loading, useToast } from '@/components/ui';

export default function ReportsPage() {
  const { t, lang, money, fmt, date } = useT();
  const toast = useToast();
  const [tab, setTab] = useState('pl');
  const [me, setMe] = useState(null);
  const [pl, setPl] = useState(null);
  const [cashflow, setCashflow] = useState(null);
  const [aging, setAging] = useState(null);
  const [stock, setStock] = useState(null);
  const [mortality, setMortality] = useState(null);
  const [production, setProduction] = useState(null);
  const [monthly, setMonthly] = useState(null);
  const [month, setMonth] = useState(dhakaMonthNow());
  const [sources, setSources] = useState({});
  const [builder, setBuilder] = useState({ source: 'batches', cols: [], sort: 'id', dir: 'desc' });
  const [result, setResult] = useState(null);

  useEffect(() => { setMe(getUser()); }, []);
  useEffect(() => {
    if (tab === 'pl') api('/reports/pl').then(setPl).catch((e) => toast(e.message, true));
    if (tab === 'cashflow') api('/reports/cashflow').then(setCashflow).catch((e) => toast(e.message, true));
    if (tab === 'aging') api('/reports/due-aging').then(setAging).catch((e) => toast(e.message, true));
    if (tab === 'stock') api('/reports/stock').then(setStock).catch((e) => toast(e.message, true));
    if (tab === 'mortality') api('/reports/mortality').then(setMortality).catch((e) => toast(e.message, true));
    if (tab === 'production') api('/reports/production').then(setProduction).catch((e) => toast(e.message, true));
    if (tab === 'monthly') api(`/reports/monthly?month=${month}`).then(setMonthly).catch((e) => toast(e.message, true));
    if (tab === 'builder') api('/reports/sources').then((s) => { setSources(s); if (!s[builder.source]) setBuilder((b) => ({ ...b, source: Object.keys(s)[0] })); }).catch(() => {});
  }, [tab, month]);

  const canMoney = !!me?.canMoney;
  const moneyTabs = ['pl', 'cashflow', 'aging', 'monthly', 'builder'];
  if (!canMoney && moneyTabs.includes(tab)) {
    return (<><PageHead title={t('reports')} /><div className="card"><Empty text={t('moneyHidden')} /></div></>);
  }

  const tabs = [['pl', t('reportPL')], ['monthly', t('reportMonthly')], ['cashflow', t('reportCashflow')], ['aging', t('reportAging')], ['stock', t('reportStock')], ['mortality', t('reportMortality')], ['production', t('reportProduction')], ['builder', t('reportBuilder')]];

  const catLabel = (c) => { if (!c) return '—'; const v = t(c); return v === c ? String(c).replace(/_/g, ' ') : v; };
  const bnDigits = (s) => (lang === 'bn' ? String(s).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]) : s);
  const tabLoading = { pl: !pl, cashflow: !cashflow, aging: !aging, stock: !stock, mortality: !mortality, production: !production, monthly: !monthly }[tab];

  async function runBuilder() {
    try {
      const q = new URLSearchParams({ source: builder.source, sort: builder.sort, dir: builder.dir });
      if (builder.cols.length) q.set('cols', builder.cols.join(','));
      setResult(await api(`/reports/custom?${q}`));
    } catch (e) { toast(e.message, true); }
  }
  function toggleCol(col) {
    setBuilder((b) => ({ ...b, cols: b.cols.includes(col) ? b.cols.filter((c) => c !== col) : [...b.cols, col] }));
  }
  async function exportCsv() {
    try {
      if (tab === 'builder') {
        const q = new URLSearchParams({ source: builder.source, cols: (builder.cols.length ? builder.cols : sources[builder.source]).join(',') });
        await downloadCsv(`/reports/custom/export?${q}`, `custom-${builder.source}.csv`);
      } else {
        const map = { pl: 'pl', stock: 'stock', cashflow: 'transactions', aging: 'parties' };
        await downloadCsv(`/reports/export?type=${map[tab] || 'pl'}`, `${tab}.csv`);
      }
    } catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead
        title={t('reports')}
        actions={<>
          {['pl', 'stock', 'builder'].includes(tab) && <button className="btn" onClick={exportCsv}>⬇ {t('export')} CSV</button>}
          <button className="btn" onClick={() => window.print()}>🖨 {t('print')}</button>
        </>}
      />
      <div className="pill-tabs">
        {tabs.map(([k, label]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setResult(null); }}>{label}</button>)}
      </div>

      {tabLoading && <div className="card"><Loading text={t('loading')} /></div>}

      {tab === 'pl' && pl && (
        <>
          <div className="grid g3" style={{ marginBottom: 14 }}>
            {pl.farms.map((f) => (
              <div className="card" key={f.farm} style={{ margin: 0 }}>
                <h3>🏡 {f.farm}</h3>
                <div className="row" style={{ gap: 18 }}>
                  <div><div className="muted small">{t('income')}</div><b>{money(f.income)}</b></div>
                  <div><div className="muted small">{t('expense')}</div><b>{money(f.expense)}</b></div>
                  <div><div className="muted small">{t('profit')}</div><b style={{ color: f.profit >= 0 ? 'var(--green)' : 'var(--red)' }}>{money(f.profit)}</b></div>
                </div>
              </div>
            ))}
            <div className="card" style={{ margin: 0, borderStyle: 'dashed' }}>
              <h3>🏢 {t('sharedCosts')}</h3>
              <div className="row" style={{ gap: 18 }}>
                <div><div className="muted small">{t('income')}</div><b>{money(pl.shared.income)}</b></div>
                <div><div className="muted small">{t('expense')}</div><b>{money(pl.shared.expense)}</b></div>
                <div><div className="muted small">{t('profit')}</div><b style={{ color: pl.shared.profit >= 0 ? 'var(--green)' : 'var(--red)' }}>{money(pl.shared.profit)}</b></div>
              </div>
            </div>
          </div>
          <div className="grid g3" style={{ marginBottom: 14 }}>
            <div className="stat"><span>{t('total')} {t('income')} ({t('sharedCosts')} {lang === 'bn' ? 'সহ' : 'included'})</span><b>{money(pl.totals.income)}</b></div>
            <div className="stat"><span>{t('total')} {t('expense')} ({t('sharedCosts')} {lang === 'bn' ? 'সহ' : 'included'})</span><b>{money(pl.totals.expense)}</b></div>
            <div className={`stat ${pl.totals.profit >= 0 ? 'good' : 'bad'}`}><span>{t('total')} {t('profit')}</span><b>{money(pl.totals.profit)}</b></div>
          </div>
          <div className="card">
            <h3>{t('batchWise')}</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('batchName')}</th><th>{t('kind')}</th><th>{t('farm')}</th><th>{t('status')}</th><th className="num">{t('income')}</th><th className="num">{t('expense')}</th><th className="num">{t('profit')}</th></tr></thead>
                <tbody>
                  {pl.batches.map((b) => (
                    <tr key={b.batch_id}>
                      <td><b>{b.batch}</b></td><td>{t(b.kind)}</td><td>{b.farm}</td>
                      <td><Badge status={b.status}>{t(b.status)}</Badge></td>
                      <td className="num">{money(b.income)}</td><td className="num">{money(b.expense)}</td>
                      <td className="num"><b style={{ color: b.profit >= 0 ? 'var(--green)' : 'var(--red)' }}>{money(b.profit)}</b></td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={4}><b>{t('sharedCosts')}</b> <span className="muted small">({lang === 'bn' ? 'খামার/ব্যাচ ছাড়া সাধারণ খরচ' : 'general costs not tied to a batch'})</span></td>
                    <td className="num">{money(pl.shared.income)}</td><td className="num">{money(pl.shared.expense)}</td>
                    <td className="num"><b>{money(pl.shared.profit)}</b></td>
                  </tr>
                  <tr style={{ background: 'var(--brand-soft)' }}>
                    <td colSpan={4}><b>{t('grandTotal')}</b></td>
                    <td className="num"><b>{money(pl.totals.income)}</b></td><td className="num"><b>{money(pl.totals.expense)}</b></td>
                    <td className="num"><b>{money(pl.totals.profit)}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'monthly' && (
        <>
          <div className="filters"><Field label={t('month')}><input type="month" value={month} onChange={(e) => { setMonth(e.target.value); setMonthly(null); }} /></Field></div>
          {monthly && (
            <>
              <div className="grid g4" style={{ marginBottom: 14 }}>
                <div className="stat"><span>{t('income')}</span><b>{money(monthly.income)}</b></div>
                <div className="stat"><span>{t('expense')}</span><b>{money(monthly.expense)}</b></div>
                <div className="stat"><span>{t('profit')}</span><b>{money(monthly.profit)}</b></div>
                <div className="stat"><span>{t('sales')} / {t('paid')}</span><b>{money(monthly.sales)}</b><small>{money(monthly.collected)}{monthly.stockPurchase ? ` · ${t('stockPurchase')}: ${money(monthly.stockPurchase)}` : ''}</small></div>
              </div>
              <div className="card">
                <h3>{t('categoryLabel')}</h3>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>{t('type')}</th><th>{t('categoryLabel')}</th><th className="num">{t('amount')}</th></tr></thead>
                    <tbody>{monthly.byCategory.map((c, i) => <tr key={i}><td><Badge status={c.type === 'income' ? 'active' : 'low'}>{t(c.type) || c.type}</Badge></td><td>{catLabel(c.category)}</td><td className="num">{money(c.amount)}</td></tr>)}</tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {tab === 'cashflow' && cashflow && (
        <div className="card">
          {!cashflow.length ? <Empty text={t('noData')} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('month')}</th><th className="num">{lang === 'bn' ? 'ঢোকা' : 'Inflow'}</th><th className="num">{lang === 'bn' ? 'বের হওয়া' : 'Outflow'}</th><th className="num">{lang === 'bn' ? 'নিট' : 'Net'}</th></tr></thead>
              <tbody>{cashflow.map((c) => <tr key={c.month}><td className="mono">{lang === 'bn' ? bnDigits(c.month, fmt) : c.month}</td><td className="num">{money(c.inflow)}</td><td className="num">{money(c.outflow)}</td><td className="num"><b style={{ color: c.net >= 0 ? 'var(--green)' : 'var(--red)' }}>{money(c.net)}</b></td></tr>)}</tbody>
            </table>
          </div>
          )}
          <div className="muted small" style={{ marginTop: 8 }}>{lang === 'bn' ? 'স্টক কেনা নগদ বের হওয়া হিসেবে ধরা হয় (খরচ নয়)।' : 'Stock purchases count as cash outflow (not an expense).'}</div>
        </div>
      )}

      {tab === 'aging' && aging && (
        <div className="card">
          {!aging.length ? <Empty text={t('noData')} /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('party')}</th><th>{t('partyType')}</th><th className="num">{t('balance')}</th><th className="num">{t('current')}</th><th className="num">{t('d30')}</th><th className="num">{t('d60')}</th><th className="num">{t('d90')}</th></tr></thead>
                <tbody>{aging.map((a) => <tr key={a.party_id}><td><b>{a.party}</b>{a.payable && <> <Badge status="pending">{t('payable')}</Badge></>}</td><td>{t(a.type) || a.type}</td><td className="num">{money(a.balance)}</td><td className="num">{money(a.current)}</td><td className="num">{money(a.d30)}</td><td className="num">{money(a.d60)}</td><td className="num">{money(a.d90)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          <div className="muted small" style={{ marginTop: 8 }}>{lang === 'bn' ? 'বাকি বিক্রির তারিখ থেকে বয়স হিসাব হয় (এশিয়া/ঢাকা)। প্রতিটি পক্ষের বালতি যোগফল ব্যালেন্সের সমান। ঋণাত্মক ব্যালেন্স মানে আমরা পক্ষকে দেব — সেটি বর্তমান ঘরে।' : 'Age is counted from each unpaid sale date (Asia/Dhaka). Buckets always add up to the balance. A negative balance means we owe the party and sits in Current.'}</div>
        </div>
      )}

      {tab === 'stock' && stock && (
        <div className="card">
          <div className="card-head"><h3>{t('stockValue')}: {money(stock.totalValue)}</h3></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('itemName')}</th><th>{t('categoryLabel')}</th><th className="num">{t('stockQty')}</th><th className="num">{t('avgCost')}</th><th className="num">{t('stockValue')}</th><th>{t('status')}</th></tr></thead>
                                <tbody>{stock.items.map((i) => <tr key={i.id}><td><b>{i.name}</b></td><td>{catLabel(i.category)}</td><td className="num">{fmt(i.qty, 2)} {t(i.unit) || i.unit}</td><td className="num">{money(i.avg_cost)}</td><td className="num">{money(i.value)}</td><td>{i.low ? <Badge status="low">{t('low')}</Badge> : <Badge status="done">{t('ok')}</Badge>}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'mortality' && mortality && (
        <div className="card">
          {!mortality.length ? <Empty text={t('noData')} /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('batches')}</th><th>{t('kind')}</th><th className="num">{t('openingCount')}</th><th className="num">{t('deaths')}</th><th className="num">{t('mortalityPct')}</th><th className="num">{t('alive')}</th><th className="num">{t('feedKg')}</th><th className="num">{t('gainKg')}</th><th className="num">{t('fcr')}</th></tr></thead>
                <tbody>{mortality.map((m) => (
                  <tr key={m.batch_id}>
                    <td><b>{m.batch}</b></td><td>{t(m.kind)}</td>
                    <td className="num">{fmt(m.opening_count)}</td><td className="num">{fmt(m.deaths)}</td>
                    <td className="num">{m.mortality_percent > 5 ? <Badge status="low">{fmt(m.mortality_percent, 2)}%</Badge> : `${fmt(m.mortality_percent, 2)}%`}</td>
                    <td className="num">{fmt(m.alive)}</td><td className="num">{fmt(m.feed_kg)}</td>
                    <td className="num">{m.weight_kg == null ? '—' : fmt(m.weight_kg)}</td><td className="num">{m.fcr == null ? '—' : fmt(m.fcr, 2)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <div className="muted small" style={{ marginTop: 10 }}>{lang === 'bn' ? 'FCR = খাওয়া খাবার (কেজি) ÷ ওজন বৃদ্ধি (কেজি)। ওজন এন্ট্রিতে মোট বা গড় ওজন লিখুন।' : 'FCR = feed eaten (kg) ÷ weight gain (kg). Add total or average weight in a weight entry.'}</div>
        </div>
      )}

      {tab === 'production' && production && (
        <div className="card">
          {!production.length ? <Empty text={t('noData')} /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('batches')}</th><th>{t('eventType')}</th><th className="num">{t('qty')}</th><th className="num">{t('value')}</th><th className="num">{t('events')}</th></tr></thead>
                <tbody>{production.map((p, i) => <tr key={i}><td>{p.batch_name}</td><td>{t(p.type) || p.type}</td><td className="num">{fmt(p.qty, 2)} {t(p.unit || '') || p.unit || ''}</td><td className="num">{p.value ? money(p.value) : '—'}</td><td className="num">{fmt(p.entries)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'builder' && (
        <>
          <div className="card">
            <div className="form-grid">
              <Field label={t('dataSource')}>
                <select value={builder.source} onChange={(e) => { setBuilder({ ...builder, source: e.target.value, cols: [] }); setResult(null); }}>
                  {Object.keys(sources).map((s) => <option key={s} value={s}>{catLabel(s)}</option>)}
                </select>
              </Field>
              <Field label={t('sortBy')}>
                <select value={builder.sort} onChange={(e) => setBuilder({ ...builder, sort: e.target.value })}>
                  {(sources[builder.source] || []).map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
                </select>
              </Field>
              <Field label={t('sortBy')}>
                <select value={builder.dir} onChange={(e) => setBuilder({ ...builder, dir: e.target.value })}>
                  <option value="desc">↓</option><option value="asc">↑</option>
                </select>
              </Field>
            </div>
            <div style={{ marginTop: 12 }}>
              <div className="muted small" style={{ marginBottom: 6 }}>{t('columns')} ({lang === 'bn' ? 'না বাছলে সব' : 'empty = all'}):</div>
              <div className="row">
                {(sources[builder.source] || []).map((c) => (
                  <label key={c} className="row" style={{ gap: 5, border: '1px solid var(--line)', padding: '4px 10px', borderRadius: 99, fontSize: 12.5 }}>
                    <input type="checkbox" checked={builder.cols.includes(c)} onChange={() => toggleCol(c)} /> {catLabel(c)}
                  </label>
                ))}
              </div>
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn primary" onClick={runBuilder}>{t('runReport')}</button>
              {result && <button className="btn" onClick={exportCsv}>⬇ {t('export')} CSV</button>}
            </div>
          </div>
          {result && (
            <div className="card">
              {!result.rows.length ? <Empty text={t('noData')} /> : (
                <div className="table-wrap">
                  <table>
                    <thead><tr>{result.columns.map((c) => <th key={c}>{catLabel(c)}</th>)}</tr></thead>
                    <tbody>{result.rows.map((r, i) => <tr key={i}>{result.columns.map((c) => <td key={c}>{typeof r[c] === 'number' && /amount|total|principal|value/.test(c) ? money(r[c]) : String(r[c] ?? '—')}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
              <div className="muted small" style={{ marginTop: 8 }}>{lang === 'bn' ? `${fmt(result.rows.length)}টি সারি` : `${fmt(result.rows.length)} rows`}</div>
            </div>
          )}
        </>
      )}
    </>
  );
}
