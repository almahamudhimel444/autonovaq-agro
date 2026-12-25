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

// Date string shifted by N days from today in Asia/Dhaka.
export function dhakaDay(offset = 0) {
  return dhakaDate(new Date(Date.now() + offset * 86400000));
}

export function num(v, fallback = 0) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

// Validation helpers. They return an error message (string) or null.
export function firstNegative(body, fields) {
  for (const [key, label] of fields) {
    const v = body[key];
    if (v === undefined || v === null || v === '') continue;
    const n = Number(v);
    if (!Number.isFinite(n)) return `${label} must be a number`;
    if (n < 0) return `${label} cannot be negative`;
  }
  return null;
}

export function firstNonNumeric(body, fields) {
  for (const [key, label] of fields) {
    const v = body[key];
    if (v === undefined || v === null || v === '') continue;
    if (!Number.isFinite(Number(v))) return `${label} must be a number`;
  }
  return null;
}

// Bangladeshi mobile number: 01XXXXXXXXX or +8801XXXXXXXXX (also 8801...).
export function isBdPhone(v) {
  const s = String(v || '').replace(/[\s-]/g, '');
  return /^(?:\+?880|0)1[3-9]\d{8}$/.test(s);
}

export function validPhoneOrEmpty(v) {
  if (v === undefined || v === null || String(v).trim() === '') return true;
  return isBdPhone(v);
}

export function audit(tenantId, userId, action, entity, entityId, detail) {
  run(
    'INSERT INTO audit_logs (tenant_id, user_id, action, entity, entity_id, detail, created_at) VALUES (?,?,?,?,?,?,?)',
    tenantId, userId, action, entity, entityId, typeof detail === 'string' ? detail : JSON.stringify(detail || {}), nowIso()
  );
}

// Batch P&L: income + home use value + closing stock value − all operating expenses.
// Stock purchases are asset purchases (type 'stock_purchase'), not P&L expenses.
// The batch expense is the cost of stock USED (event/use movement), never the full purchase.
export function batchProfit(tenantId, batchId) {
  const batch = get('SELECT * FROM batches WHERE id = ? AND tenant_id = ?', batchId, tenantId);
  if (!batch) return null;
  const income = get(
    `SELECT COALESCE(SUM(total),0) AS v FROM sales WHERE tenant_id = ? AND batch_id = ? AND deleted_at IS NULL`,
    tenantId, batchId
  ).v;
  const expense = get(
    `SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND batch_id = ? AND type = 'expense'`,
    tenantId, batchId
  ).v;
  // Home use / internal use creates an income-equivalent value through events with value.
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

// Cash / bank / mobile money balances. Stock purchases move cash out (asset swap),
// loan/dadon receipts are financing inflows, repayments are outflows.
export function accountBalances(tenantId) {
  const rows = all(
    `SELECT account,
            SUM(CASE WHEN type = 'income' THEN amount
                     WHEN type = 'expense' THEN -amount
                     WHEN type = 'stock_purchase' THEN -amount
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
