import { all, get, run } from './db.js';

export function nowIso() {
  return new Date().toISOString();
}

// YYYY-MM-DD in Asia/Dhaka
export function dhakaDate(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(d);
}

export function dhakaMonth(d = new Date()) {
  return dhakaDate(d).slice(0, 7);
}

export function num(v, fallback = 0) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

export function audit(tenantId, userId, action, entity, entityId, detail) {
  run(
    'INSERT INTO audit_logs (tenant_id, user_id, action, entity, entity_id, detail, created_at) VALUES (?,?,?,?,?,?,?)',
    tenantId, userId, action, entity, entityId, typeof detail === 'string' ? detail : JSON.stringify(detail || {}), nowIso()
  );
}

// Batch P&L: income + home use value + closing stock value − all expenses.
export function batchProfit(tenantId, batchId) {
  const batch = get('SELECT * FROM batches WHERE id = ? AND tenant_id = ?', batchId, tenantId);
  if (!batch) return null;
  const income = get(
    `SELECT COALESCE(SUM(total),0) AS v FROM sales WHERE tenant_id = ? AND batch_id = ?`,
    tenantId, batchId
  ).v;
  const expense = get(
    `SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND batch_id = ? AND type = 'expense'`,
    tenantId, batchId
  ).v;
  // Home use / internal use creates an income-equivalent value through events with value.
  // Feed and medicine costs that came in as stock 'use' movements are recorded as transactions.
  const otherIncome = get(
    `SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND batch_id = ? AND type = 'income' AND ref_type IS NULL`,
    tenantId, batchId
  ).v;
  const eventsValue = get(
    `SELECT COALESCE(SUM(value),0) AS v FROM events WHERE tenant_id = ? AND batch_id = ? AND type IN ('milk','egg','home_use','harvest','honey','cocoon')`,
    tenantId, batchId
  ).v;
  const opening = num(batch.opening_value);
  const pnl = round2(num(income) + num(otherIncome) + num(eventsValue) - num(expense) - opening);
  return {
    batch,
    income: round2(income),
    other_income: round2(otherIncome),
    events_value: round2(eventsValue),
    opening_value: round2(opening),
    expense: round2(num(expense) + opening),
    profit: pnl,
  };
}

export function accountBalances(tenantId) {
  const rows = all(
    `SELECT account,
            SUM(CASE WHEN type = 'income' THEN amount
                     WHEN type = 'expense' THEN -amount
                     WHEN type = 'transfer' THEN -amount
                     WHEN type IN ('loan_received','dadon_received','capital') THEN amount
                     WHEN type IN ('loan_repayment','dadon_return') THEN -amount
                     ELSE 0 END) AS bal
       FROM transactions WHERE tenant_id = ? GROUP BY account`,
    tenantId
  );
  const toRows = all(
    `SELECT to_account AS account, SUM(amount) AS bal FROM transactions
      WHERE tenant_id = ? AND type = 'transfer' AND to_account IS NOT NULL GROUP BY to_account`,
    tenantId
  );
  const out = { cash: 0, bank: 0, bkash: 0, nagad: 0, rocket: 0 };
  for (const r of rows) out[r.account] = round2((out[r.account] || 0) + num(r.bal));
  for (const r of toRows) out[r.account] = round2((out[r.account] || 0) + num(r.bal));
  return out;
}

export function setting(tenantId, key, fallback = null) {
  const row = get('SELECT value FROM settings WHERE tenant_id = ? AND key = ?', tenantId, key);
  if (!row || row.value === null) return fallback;
  return row.value;
}
