import { Hono } from 'hono';
import { all, get } from '../db.js';
import { num, dhakaDate, dhakaMonth, round2, accountBalances, batchProfit } from '../util.js';
import { canSeeMoney } from '../auth.js';
import { stockBalances } from './inventory.js';
import { partyBalance } from './org.js';
import { batchAlerts } from './batches.js';

const reports = new Hono();

function csv(rows, cols) {
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

function moneyOnly(c, next) {
  if (!canSeeMoney(c.get('user'))) return c.json({ error: 'No money permission' }, 403);
  return next();
}

// Profit & loss: farm-wise and batch-wise
reports.get('/reports/pl', moneyOnly, (c) => {
  const u = c.get('user');
  const from = c.req.query('from');
  const to = c.req.query('to');
  const batches = all('SELECT b.*, f.name AS farm_name FROM batches b JOIN farms f ON f.id = b.farm_id WHERE b.tenant_id = ? ORDER BY b.id DESC', u.tenantId);
  const rows = batches.map((b) => {
    const salesQ = get(
      `SELECT COALESCE(SUM(total),0) AS v FROM sales WHERE tenant_id = ? AND batch_id = ? AND deleted_at IS NULL ${from ? 'AND date >= ?' : ''} ${to ? 'AND date <= ?' : ''}`,
      ...[u.tenantId, b.id, ...(from ? [from] : []), ...(to ? [to] : [])]);
    const expQ = get(
      `SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND batch_id = ? AND type = 'expense' ${from ? 'AND date >= ?' : ''} ${to ? 'AND date <= ?' : ''}`,
      ...[u.tenantId, b.id, ...(from ? [from] : []), ...(to ? [to] : [])]);
    const otherQ = get(
      `SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND batch_id = ? AND type = 'income' AND ref_type IS NULL ${from ? 'AND date >= ?' : ''} ${to ? 'AND date <= ?' : ''}`,
      ...[u.tenantId, b.id, ...(from ? [from] : []), ...(to ? [to] : [])]);
    const evQ = get(
      `SELECT COALESCE(SUM(value),0) AS v FROM events WHERE tenant_id = ? AND batch_id = ? AND type IN ('milk','egg','home_use','harvest','honey','cocoon') ${from ? 'AND date >= ?' : ''} ${to ? 'AND date <= ?' : ''}`,
      ...[u.tenantId, b.id, ...(from ? [from] : []), ...(to ? [to] : [])]);
    const opening = from || to ? 0 : num(b.opening_value);
    const income = round2(num(salesQ.v) + num(otherQ.v) + num(evQ.v));
    const expense = round2(num(expQ.v) + opening);
    return {
      batch_id: b.id, batch: b.name, kind: b.kind, farm: b.farm_name, status: b.status,
      income, expense, profit: round2(income - expense),
    };
  });
  const farms = {};
  for (const r of rows) {
    farms[r.farm] = farms[r.farm] || { farm: r.farm, income: 0, expense: 0, profit: 0 };
    farms[r.farm].income = round2(farms[r.farm].income + r.income);
    farms[r.farm].expense = round2(farms[r.farm].expense + r.expense);
    farms[r.farm].profit = round2(farms[r.farm].profit + r.profit);
  }
  const sharedRow = get(
    `SELECT COALESCE(SUM(CASE WHEN type='expense' THEN amount ELSE 0 END),0) AS exp,
            COALESCE(SUM(CASE WHEN type='income' THEN amount ELSE 0 END),0) AS inc
       FROM transactions WHERE tenant_id = ? AND batch_id IS NULL ${from ? 'AND date >= ?' : ''} ${to ? 'AND date <= ?' : ''}`,
    ...[u.tenantId, ...(from ? [from] : []), ...(to ? [to] : [])]);
  const shared = { income: round2(sharedRow.inc), expense: round2(sharedRow.exp) };
  shared.profit = round2(shared.income - shared.expense);
  // Overall totals INCLUDE shared / general farm costs, so the totals match the rows below.
  const totals = rows.reduce((t, r) => ({ income: round2(t.income + r.income), expense: round2(t.expense + r.expense), profit: round2(t.profit + r.profit) }), { income: 0, expense: 0, profit: 0 });
  totals.income = round2(totals.income + shared.income);
  totals.expense = round2(totals.expense + shared.expense);
  totals.profit = round2(totals.income - totals.expense);
  return c.json({ batches: rows, farms: Object.values(farms), shared, totals });
});

// Cash flow by month
reports.get('/reports/cashflow', moneyOnly, (c) => {
  const u = c.get('user');
  const rows = all(
    `SELECT substr(date,1,7) AS month,
            COALESCE(SUM(CASE WHEN type IN ('income','loan_received','dadon_received','capital') THEN amount ELSE 0 END),0) AS inflow,
            COALESCE(SUM(CASE WHEN type IN ('expense','stock_purchase','loan_repayment','dadon_return') THEN amount ELSE 0 END),0) AS outflow
       FROM transactions WHERE tenant_id = ? GROUP BY substr(date,1,7) ORDER BY month DESC LIMIT 24`, u.tenantId);
  return c.json(rows.map((r) => ({ ...r, inflow: round2(r.inflow), outflow: round2(r.outflow), net: round2(r.inflow - r.outflow) })));
});

// Due aging by party
// Due aging: each live unpaid sale is aged from its own date (the due date) to today (Asia/Dhaka).
// The buckets always add up to the party balance. Negative balance (we owe the party) sits in `current` and is flagged payable.
reports.get('/reports/due-aging', moneyOnly, (c) => {
  const u = c.get('user');
  const today = dhakaDate();
  const rows = [];
  for (const p of all('SELECT * FROM parties WHERE tenant_id = ? AND deleted_at IS NULL ORDER BY id', u.tenantId)) {
    const bal = partyBalance(u.tenantId, p.id);
    if (Math.abs(bal) < 0.01) continue;
    const aging = { current: 0, d30: 0, d60: 0, d90: 0 };
    const payable = bal < 0;
    if (payable) {
      aging.current = bal;
    } else {
      const unpaid = all(
        `SELECT s.*, CAST(julianday(?) - julianday(s.date) AS INTEGER) AS age_days
           FROM sales s WHERE s.tenant_id = ? AND s.party_id = ? AND s.deleted_at IS NULL AND s.total > s.paid ORDER BY s.date`, today, u.tenantId, p.id);
      let left = bal;
      for (const s of unpaid) {
        if (left <= 0.001) break;
        const due = round2(num(s.total) - num(s.paid));
        const take = round2(Math.min(left, due));
        const age = Math.max(0, num(s.age_days));
        if (age <= 30) aging.current = round2(aging.current + take);
        else if (age <= 60) aging.d30 = round2(aging.d30 + take);
        else if (age <= 90) aging.d60 = round2(aging.d60 + take);
        else aging.d90 = round2(aging.d90 + take);
        left = round2(left - take);
      }
      // Any remaining part (opening balance, unlinked payments) is the current bucket.
      if (left > 0.001) aging.current = round2(aging.current + left);
    }
    rows.push({ party_id: p.id, party: p.name, type: p.type, balance: bal, payable, ...aging });
  }
  return c.json(rows);
});

// Stock report
reports.get('/reports/stock', (c) => {
  const u = c.get('user');
  const items = stockBalances(u.tenantId);
  return c.json({ items, totalValue: round2(items.reduce((s, i) => s + i.value, 0)) });
});

// Mortality and production
reports.get('/reports/mortality', (c) => {
  const u = c.get('user');
  const batches = all("SELECT * FROM batches WHERE tenant_id = ? AND (opening_count > 0 OR kind IN ('poultry','fish','livestock')) ORDER BY id DESC", u.tenantId);
  return c.json(batches.map((b) => {
    const deaths = get("SELECT COALESCE(SUM(qty),0) AS v FROM events WHERE tenant_id = ? AND batch_id = ? AND type='mortality'", u.tenantId, b.id).v;
    const start = num(b.opening_count);
    const feed = get("SELECT COALESCE(SUM(qty),0) AS v FROM events WHERE tenant_id = ? AND batch_id = ? AND type='feed'", u.tenantId, b.id).v;
    const weighted = all("SELECT meta FROM events WHERE tenant_id = ? AND batch_id = ? AND type='weight' AND meta IS NOT NULL", u.tenantId, b.id);
    let gain = 0;
    let prev = num(b.opening_weight_kg);
    // FCR uses manual meta: {total_weight_kg} when provided, else latest sample weight
    let sample = 0;
    for (const w of weighted) {
      try { const m = JSON.parse(w.meta); if (m.total_weight_kg) sample = Math.max(sample, num(m.total_weight_kg)); else if (m.avg_weight_kg) sample = Math.max(sample, num(m.avg_weight_kg)); } catch { /* ignore */ }
    }
    gain = sample > prev ? sample - prev : 0;
    return {
      batch_id: b.id, batch: b.name, kind: b.kind, status: b.status,
      opening_count: start, deaths: round2(deaths),
      mortality_percent: start > 0 ? round2((num(deaths) / start) * 100) : 0,
      alive: round2(start - num(deaths)),
      feed_kg: round2(feed),
      weight_kg: sample > 0 ? round2(sample) : null,
      fcr: gain > 0 && num(feed) > 0 ? round2(num(feed) / gain) : null,
      alerts: batchAlerts(u.tenantId, b).length,
    };
  }));
});

// Production summary
reports.get('/reports/production', (c) => {
  const u = c.get('user');
  return c.json(all(
    `SELECT e.batch_id, b.name AS batch_name, e.type, e.unit, ROUND(SUM(e.qty),2) AS qty, ROUND(SUM(e.value),2) AS value, COUNT(*) AS entries
       FROM events e JOIN batches b ON b.id = e.batch_id WHERE e.tenant_id = ?
      GROUP BY e.batch_id, e.type ORDER BY b.name, e.type`, u.tenantId));
});

// Monthly summary (daily & monthly reports)
reports.get('/reports/monthly', moneyOnly, (c) => {
  const u = c.get('user');
  const month = c.req.query('month') || dhakaMonth();
  const income = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND type='income' AND date LIKE ?", u.tenantId, `${month}%`).v;
  const expense = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND type='expense' AND date LIKE ?", u.tenantId, `${month}%`).v;
  const sales = get("SELECT COALESCE(SUM(total),0) AS v, COALESCE(SUM(paid),0) AS p FROM sales WHERE tenant_id = ? AND deleted_at IS NULL AND date LIKE ?", u.tenantId, `${month}%`);
  const stockBuy = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND type='stock_purchase' AND date LIKE ?", u.tenantId, `${month}%`).v;
  const byCategory = all("SELECT category, type, ROUND(SUM(amount),2) AS amount FROM transactions WHERE tenant_id = ? AND date LIKE ? GROUP BY category, type ORDER BY amount DESC", u.tenantId, `${month}%`);
  return c.json({ month, income: round2(income), expense: round2(expense), profit: round2(num(income) - num(expense)), stockPurchase: round2(stockBuy), sales: round2(sales.v), collected: round2(sales.p), balances: accountBalances(u.tenantId), byCategory });
});

// CSV export of a report type
reports.get('/reports/export', moneyOnly, (c) => {
  const u = c.get('user');
  const type = c.req.query('type') || 'pl';
  let data = [];
  let cols = [];
  if (type === 'pl') {
    data = all(
      `SELECT b.id AS batch_id, b.name AS batch, b.kind, f.name AS farm, b.status,
              ROUND(COALESCE((SELECT SUM(total) FROM sales s WHERE s.batch_id = b.id AND s.deleted_at IS NULL),0),2) AS sales,
              ROUND(COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.batch_id = b.id AND t.type='expense'),0),2) AS expense
         FROM batches b JOIN farms f ON f.id = b.farm_id WHERE b.tenant_id = ?`, u.tenantId);
    cols = ['batch_id', 'batch', 'kind', 'farm', 'status', 'sales', 'expense'];
  } else if (type === 'stock') {
    data = stockBalances(u.tenantId);
    cols = ['id', 'name', 'category', 'unit', 'qty', 'reorder_level', 'avg_cost', 'value'];
  } else if (type === 'transactions') {
    data = all('SELECT id, date, type, category, head, account, amount, notes FROM transactions WHERE tenant_id = ? ORDER BY date', u.tenantId);
    cols = ['id', 'date', 'type', 'category', 'head', 'account', 'amount', 'notes'];
  } else if (type === 'parties') {
    data = all('SELECT id, name, type, phone, address FROM parties WHERE tenant_id = ?', u.tenantId);
    cols = ['id', 'name', 'type', 'phone', 'address'];
  } else if (type === 'batches') {
    data = all('SELECT id, name, kind, commodity, season, start_date, expected_end, end_date, status, opening_count FROM batches WHERE tenant_id = ?', u.tenantId);
    cols = ['id', 'name', 'kind', 'commodity', 'season', 'start_date', 'expected_end', 'end_date', 'status', 'opening_count'];
  } else if (type === 'events') {
    data = all('SELECT id, batch_id, date, type, qty, unit, value, notes FROM events WHERE tenant_id = ? ORDER BY date', u.tenantId);
    cols = ['id', 'batch_id', 'date', 'type', 'qty', 'unit', 'value', 'notes'];
  }
  return new Response(csv(data, cols), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${type}-${dhakaDate()}.csv"` },
  });
});

// ---------- Custom report builder ----------
const TABLES = {
  batches: ['id', 'name', 'kind', 'commodity', 'season', 'start_date', 'expected_end', 'status', 'opening_count'],
  events: ['id', 'batch_id', 'date', 'type', 'qty', 'unit', 'value', 'notes'],
  sales: ['id', 'batch_id', 'party_id', 'invoice_no', 'date', 'qty', 'unit', 'unit_price', 'total', 'paid', 'account'],
  transactions: ['id', 'date', 'type', 'category', 'head', 'account', 'amount', 'batch_id', 'party_id', 'notes'],
  parties: ['id', 'name', 'type', 'phone', 'address', 'credit_limit'],
  stock_movements: ['id', 'item_id', 'batch_id', 'type', 'qty', 'unit_cost', 'amount', 'date'],
  tasks: ['id', 'title', 'type', 'due_date', 'status', 'batch_id', 'repeat'],
  loans: ['id', 'party_id', 'kind', 'principal', 'interest_rate', 'start_date', 'status'],
};
const MONEY_TABLES = ['sales', 'transactions', 'loans', 'stock_movements'];

reports.get('/reports/custom', moneyOnly, (c) => {
  const u = c.get('user');
  const source = c.req.query('source') || 'batches';
  const cols = String(c.req.query('cols') || TABLES[source]?.join(',') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const filters = JSON.parse(c.req.query('filters') || '[]');
  const sort = c.req.query('sort') || 'id';
  const dir = String(c.req.query('dir') || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  if (!TABLES[source]) return c.json({ error: 'Unknown data source' }, 400);
  if (MONEY_TABLES.includes(source) && !canSeeMoney(u)) return c.json({ error: 'No money permission' }, 403);
  const safeCols = cols.filter((col) => TABLES[source].includes(col));
  if (!safeCols.length) return c.json({ error: 'Pick at least one valid column' }, 400);
  let sql = `SELECT ${safeCols.join(', ')} FROM ${source} WHERE tenant_id = ?`;
  const p = [u.tenantId];
  for (const f of filters) {
    if (!f || !TABLES[source].includes(f.col)) continue;
    if (f.op === 'like') { sql += ` AND ${f.col} LIKE ?`; p.push(`%${f.value}%`); }
    else if (f.op === '>=') { sql += ` AND ${f.col} >= ?`; p.push(f.value); }
    else if (f.op === '<=') { sql += ` AND ${f.col} <= ?`; p.push(f.value); }
    else { sql += ` AND ${f.col} = ?`; p.push(f.value); }
  }
  if (TABLES[source].includes(sort)) sql += ` ORDER BY ${sort} ${dir}`;
  sql += ' LIMIT 2000';
  return c.json({ columns: safeCols, rows: all(sql, ...p) });
});

reports.get('/reports/custom/export', moneyOnly, (c) => {
  const u = c.get('user');
  const source = c.req.query('source') || 'batches';
  const cols = String(c.req.query('cols') || TABLES[source]?.join(',') || '').split(',').map((s) => s.trim()).filter((col) => TABLES[source]?.includes(col));
  if (!TABLES[source] || !cols.length) return c.json({ error: 'Invalid report' }, 400);
  const rows = all(`SELECT ${cols.join(', ')} FROM ${source} WHERE tenant_id = ? ORDER BY id DESC LIMIT 2000`, u.tenantId);
  return new Response(csv(rows, cols), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="custom-${source}-${dhakaDate()}.csv"` },
  });
});

reports.get('/reports/sources', (c) => c.json(TABLES));

export default reports;
