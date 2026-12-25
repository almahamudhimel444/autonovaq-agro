import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { audit, nowIso, num, dhakaDate, round2, accountBalances, setting, firstNegative, firstNonNumeric } from '../util.js';
import { canApprove, canSeeMoney } from '../auth.js';
import { partyBalance, receivablesSummary } from './org.js';
import { stockBalances, itemPurchaseAvg } from './inventory.js';

const acc = new Hono();

const ACCOUNTS = ['cash', 'bank', 'bkash', 'nagad', 'rocket'];
const TX_TYPES = ['income', 'expense', 'transfer', 'capital'];

acc.use('/transactions*', async (c, next) => { if (!canSeeMoney(c.get('user'))) return c.json({ error: 'No money permission' }, 403); await next(); });
acc.use('/sales*', async (c, next) => { if (!canSeeMoney(c.get('user'))) return c.json({ error: 'No money permission' }, 403); await next(); });
acc.use('/payments*', async (c, next) => { if (!canSeeMoney(c.get('user'))) return c.json({ error: 'No money permission' }, 403); await next(); });
acc.use('/loans*', async (c, next) => { if (!canSeeMoney(c.get('user'))) return c.json({ error: 'No money permission' }, 403); await next(); });
acc.use('/accounts*', async (c, next) => { if (!canSeeMoney(c.get('user'))) return c.json({ error: 'No money permission' }, 403); await next(); });

// ---------- Accounts summary ----------
// Receivables and payables come from the party ledger (one source of truth for Dashboard, Accounts, Parties).
acc.get('/accounts', (c) => {
  const u = c.get('user');
  const balances = accountBalances(u.tenantId);
  const income = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND type = 'income'", u.tenantId).v;
  const expense = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND type = 'expense'", u.tenantId).v;
  const stockPurchase = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND type = 'stock_purchase'", u.tenantId).v;
  const rp = receivablesSummary(u.tenantId);
  const saleDue = get('SELECT COALESCE(SUM(total - paid),0) AS v FROM sales WHERE tenant_id = ? AND deleted_at IS NULL', u.tenantId).v;
  return c.json({
    balances, income: round2(income), expense: round2(expense), stockPurchase: round2(stockPurchase),
    receivables: rp.receivables, payables: rp.payables, saleDue: round2(Math.max(0, num(saleDue))),
    negativeAccounts: ACCOUNTS.filter((a) => num(balances[a]) < 0),
  });
});

// ---------- Transactions (money ledger) ----------
acc.get('/transactions', (c) => {
  const u = c.get('user');
  const { from, to, type, account, batch_id, party_id, category, q } = c.req.query();
  let sql = `SELECT t.*, b.name AS batch_name, f.name AS farm_name, p.name AS party_name
               FROM transactions t LEFT JOIN batches b ON b.id = t.batch_id LEFT JOIN farms f ON f.id = t.farm_id
               LEFT JOIN parties p ON p.id = t.party_id WHERE t.tenant_id = ?`;
  const p = [u.tenantId];
  if (from) { sql += ' AND t.date >= ?'; p.push(from); }
  if (to) { sql += ' AND t.date <= ?'; p.push(to); }
  if (type) { sql += ' AND t.type = ?'; p.push(type); }
  if (account) { sql += ' AND (t.account = ? OR t.to_account = ?)'; p.push(account, account); }
  if (batch_id) { sql += ' AND t.batch_id = ?'; p.push(Number(batch_id)); }
  if (party_id) { sql += ' AND t.party_id = ?'; p.push(Number(party_id)); }
  if (category) { sql += ' AND t.category = ?'; p.push(category); }
  if (q) {
    sql += " AND (t.notes LIKE ? OR t.head LIKE ? OR t.category LIKE ? OR p.name LIKE ? OR b.name LIKE ? OR t.amount LIKE ?)";
    const like = `%${q}%`;
    p.push(like, like, like, like, like, like);
  }
  sql += ' ORDER BY t.date DESC, t.id DESC LIMIT 1000';
  return c.json(all(sql, ...p));
});

acc.post('/transactions', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const type = b.type || 'expense';
  if (!TX_TYPES.includes(type)) return c.json({ error: 'Invalid type' }, 400);
  const bad = firstNegative(b, [['amount', 'Amount'], ['qty', 'Quantity']]) || firstNonNumeric(b, [['amount', 'Amount'], ['qty', 'Quantity']]);
  if (bad) return c.json({ error: bad }, 400);
  const amount = num(b.amount);
  if (amount <= 0) return c.json({ error: 'Amount must be more than 0' }, 400);
  if (!b.category) return c.json({ error: 'Category is required' }, 400);
  if (b.account && !ACCOUNTS.includes(b.account)) return c.json({ error: 'Invalid account' }, 400);
  if (type === 'transfer' && (!b.to_account || !ACCOUNTS.includes(b.to_account) || b.to_account === (b.account || 'cash'))) {
    return c.json({ error: 'Choose two different accounts for a transfer' }, 400);
  }
  if (type === 'expense' && amount > num(setting(u.tenantId, 'approval_expense_limit', '10000'), 10000) && !canApprove(u)) {
    // Pending approval: nothing is posted to the ledger yet.
    const r = run("INSERT INTO approvals (tenant_id, type, title, payload, status, requested_by, created_at) VALUES (?,?,?,?,?,?,?)",
      u.tenantId, 'expense', `Expense above limit: ${b.category} ৳${amount}`,
      JSON.stringify({ farm_id: b.farm_id || null, batch_id: b.batch_id || null, party_id: b.party_id || null, date: b.date || dhakaDate(), type: 'expense', category: b.category, head: b.head || null, account: b.account || 'cash', amount, notes: b.notes || null }),
      'pending', u.sub, nowIso());
    return c.json({ approval_id: r.id, pending: true, message: 'Sent for approval' }, 202);
  }
  const date = b.date || dhakaDate();
  const r = run(
    `INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, to_account, amount, qty, unit, notes, created_by, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    u.tenantId, b.farm_id || null, b.batch_id || null, b.party_id || null, date, type, b.category, b.head || null,
    b.account || 'cash', type === 'transfer' ? b.to_account : null, amount, b.qty !== undefined && b.qty !== '' ? num(b.qty) : null,
    b.unit || null, b.notes || null, u.sub, nowIso()
  );
  audit(u.tenantId, u.sub, 'create', 'transaction', r.id, { type, category: b.category, amount });
  return c.json(get('SELECT * FROM transactions WHERE id = ?', r.id), 201);
});

// Money entries are never deleted. A reversal is a visible corrective line.
acc.post('/transactions/:id/reverse', async (c) => {
  const u = c.get('user');
  if (!['owner', 'accountant'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const t = get('SELECT * FROM transactions WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!t) return c.json({ error: 'Transaction not found' }, 404);
  if (t.reverses_id) return c.json({ error: 'A reversal line cannot be reversed' }, 400);
  if (get('SELECT id FROM transactions WHERE reverses_id = ? AND tenant_id = ?', id, u.tenantId)) return c.json({ error: 'Already reversed' }, 400);
  const b = await c.req.json().catch(() => ({}));
  const now = nowIso();
  // Opposite entry: income <-> expense, stock_purchase <-> expense (stock returned), transfer swaps accounts.
  const opposite = t.type === 'transfer' ? 'transfer' : t.type === 'income' ? 'expense' : t.type === 'expense' ? 'income' : 'expense';
  const r = run(
    `INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, to_account, amount, notes, reverses_id, created_by, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    u.tenantId, t.farm_id, t.batch_id, t.party_id, dhakaDate(),
    opposite,
    t.category, `Reversal of #${t.id}`, t.type === 'transfer' ? t.to_account : t.account, t.type === 'transfer' ? t.account : null,
    num(t.amount), b.reason || 'Correction entry', t.id, u.sub, now
  );
  audit(u.tenantId, u.sub, 'reverse', 'transaction', id, { reversal_id: r.id, reason: b.reason || null });
  return c.json(get('SELECT * FROM transactions WHERE id = ?', r.id), 201);
});

// ---------- Sales ----------
const SALE_NUM_FIELDS = [
  ['qty', 'Quantity'], ['unit_price', 'Unit price'], ['discount', 'Discount'], ['commission', 'Commission'],
  ['transport', 'Transport'], ['toll', 'Market toll'], ['paid', 'Paid amount'],
];

function saleRow(u, id) {
  return get(
    `SELECT s.*, p.name AS party_name, b.name AS batch_name, i.name AS item_name
       FROM sales s LEFT JOIN parties p ON p.id = s.party_id LEFT JOIN batches b ON b.id = s.batch_id
       LEFT JOIN stock_items i ON i.id = s.item_id WHERE s.id = ? AND s.tenant_id = ?`, id, u.tenantId);
}

acc.get('/sales', (c) => {
  const u = c.get('user');
  const rows = all(
    `SELECT s.*, p.name AS party_name, b.name AS batch_name, i.name AS item_name
       FROM sales s LEFT JOIN parties p ON p.id = s.party_id LEFT JOIN batches b ON b.id = s.batch_id
       LEFT JOIN stock_items i ON i.id = s.item_id WHERE s.tenant_id = ? AND s.deleted_at IS NULL ORDER BY s.date DESC, s.id DESC`, u.tenantId);
  return c.json(rows.map((s) => ({ ...s, due: round2(num(s.total) - num(s.paid)) })));
});

acc.get('/sales/:id/invoice', (c) => {
  const u = c.get('user');
  const s = saleRow(u, Number(c.req.param('id')));
  if (!s || s.deleted_at) return c.json({ error: 'Sale not found' }, 404);
  const tenant = get('SELECT id, name, phone, email FROM tenants WHERE id = ?', u.tenantId);
  const settings = {};
  for (const r of all('SELECT key, value FROM settings WHERE tenant_id = ?', u.tenantId)) settings[r.key] = r.value;
  return c.json({ sale: { ...s, due: round2(num(s.total) - num(s.paid)) }, tenant, org: { name: settings.org_name || tenant?.name, phone: settings.org_phone || tenant?.phone, address: settings.org_address || null } });
});

acc.post('/sales', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const bad = firstNegative(b, SALE_NUM_FIELDS) || firstNonNumeric(b, SALE_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  const qty = num(b.qty);
  const unitPrice = num(b.unit_price);
  if (qty <= 0 || unitPrice <= 0) return c.json({ error: 'Quantity and unit price must be more than 0' }, 400);
  const discount = num(b.discount);
  const commission = num(b.commission);
  const transport = num(b.transport);
  const toll = num(b.toll);
  const total = round2(qty * unitPrice - discount - commission);
  if (total <= 0) return c.json({ error: 'Sale total must be more than 0' }, 400);
  let paid = b.paid === undefined || b.paid === '' ? total : num(b.paid);
  let warning = null;
  if (paid > total) { paid = total; warning = 'Paid amount was more than the sale total. It was limited to the total.'; }
  if (paid < 0) paid = 0;
  const date = b.date || dhakaDate();
  const batch = b.batch_id ? get('SELECT * FROM batches WHERE id = ? AND tenant_id = ?', Number(b.batch_id), u.tenantId) : null;

  // Withdrawal period check: sale inside the waiting days is blocked unless an authorised user overrides with a reason.
  if (batch) {
    const w = get(
      `SELECT MAX(date(date, '+' || withdrawal_days || ' days')) AS until FROM events
        WHERE tenant_id = ? AND batch_id = ? AND type IN ('medicine','vaccine','pesticide') AND withdrawal_days > 0`, u.tenantId, batch.id);
    if (w?.until && date <= w.until) {
      if (!(b.override_reason && ['owner', 'manager'].includes(u.role) && (u.role === 'owner' || canApprove(u)))) {
        return c.json({ error: `Withdrawal period is active until ${w.until}. Sale is blocked. An authorised user can override with a reason.`, withdrawal_until: w.until }, 423);
      }
    }
  }

  // Credit over the party limit goes to approvals. Nothing is posted yet.
  const party = b.party_id ? get('SELECT * FROM parties WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', Number(b.party_id), u.tenantId) : null;
  const due = round2(total - paid);
  if (party && due > 0 && num(party.credit_limit) > 0) {
    const bal = partyBalance(u.tenantId, party.id);
    if (bal + due > num(party.credit_limit) && !canApprove(u)) {
      const r = run("INSERT INTO approvals (tenant_id, type, title, payload, status, requested_by, created_at) VALUES (?,?,?,?,?,?,?)",
        u.tenantId, 'credit_sale', `Credit sale above limit: ${party.name} ৳${due}`, JSON.stringify(b), 'pending', u.sub, nowIso());
      return c.json({ approval_id: r.id, pending: true, message: 'Credit limit exceeded; sent to Approvals' }, 202);
    }
  }

  const now = nowIso();
  const out = tx(() => {
    const item = b.item_id ? get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ?', Number(b.item_id), u.tenantId) : null;
    const s = run(
      `INSERT INTO sales (tenant_id, batch_id, party_id, item_id, invoice_no, date, qty, unit, unit_price, discount, commission, transport, toll, total, paid, account, notes, created_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      u.tenantId, b.batch_id || null, b.party_id || null, b.item_id || null, b.invoice_no || `INV-${Date.now().toString().slice(-6)}`,
      date, qty, b.unit || 'kg', unitPrice, discount, commission, transport, toll, total, paid, b.account || 'cash', b.notes || null, u.sub, now
    );
    if (item) {
      run(`INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, party_id, notes, created_by, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, item.id, b.batch_id || null, 'sale', qty, unitPrice, total, date, b.party_id || null, `Sale ${s.id}`, u.sub, now);
    }
    if (paid > 0) {
      run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, batch?.farm_id || null, b.batch_id || null, b.party_id || null, date, 'income', 'sale', `Sale #${s.id}${item ? ' ' + item.name : ''}`,
        b.account || 'cash', paid, b.notes || null, 'sale', s.id, u.sub, now);
    }
    if (transport > 0) {
      run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, batch?.farm_id || null, b.batch_id || null, date, 'expense', 'transport', `Transport on sale #${s.id}`, b.account || 'cash', transport, null, 'sale', s.id, u.sub, now);
    }
    if (toll > 0) {
      run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, batch?.farm_id || null, b.batch_id || null, date, 'expense', 'toll', `Market toll on sale #${s.id}`, b.account || 'cash', toll, null, 'sale', s.id, u.sub, now);
    }
    return s;
  });
  if (b.override_reason) audit(u.tenantId, u.sub, 'withdrawal_override', 'sale', out.id, { reason: b.override_reason });
  audit(u.tenantId, u.sub, 'create', 'sale', out.id, { total, paid, due });
  return c.json({ ...get('SELECT * FROM sales WHERE id = ?', out.id), due: round2(total - paid), ...(warning ? { warning } : {}) }, 201);
});

// Edit a sale. Money records are corrected with visible adjustment entries, never rewritten silently.
acc.patch('/sales/:id', async (c) => {
  const u = c.get('user');
  if (!['owner', 'manager', 'accountant'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const old = saleRow(u, id);
  if (!old || old.deleted_at) return c.json({ error: 'Sale not found' }, 404);
  const b = await c.req.json();
  const bad = firstNegative(b, SALE_NUM_FIELDS) || firstNonNumeric(b, SALE_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  const qty = b.qty !== undefined ? num(b.qty) : num(old.qty);
  const unitPrice = b.unit_price !== undefined ? num(b.unit_price) : num(old.unit_price);
  if (qty <= 0 || unitPrice <= 0) return c.json({ error: 'Quantity and unit price must be more than 0' }, 400);
  const discount = b.discount !== undefined ? num(b.discount) : num(old.discount);
  const commission = b.commission !== undefined ? num(b.commission) : num(old.commission);
  const transport = b.transport !== undefined ? num(b.transport) : num(old.transport);
  const toll = b.toll !== undefined ? num(b.toll) : num(old.toll);
  const total = round2(qty * unitPrice - discount - commission);
  if (total <= 0) return c.json({ error: 'Sale total must be more than 0' }, 400);
  let paid = b.paid !== undefined && b.paid !== '' ? num(b.paid) : num(old.paid);
  let warning = null;
  if (paid > total) { paid = total; warning = 'Paid amount was more than the sale total. It was limited to the total.'; }
  const date = b.date || old.date;
  const account = b.account || old.account || 'cash';
  const notes = b.notes !== undefined ? (b.notes || null) : old.notes;
  const partyId = b.party_id !== undefined ? (b.party_id ? Number(b.party_id) : null) : old.party_id;
  const batchId = b.batch_id !== undefined ? (b.batch_id ? Number(b.batch_id) : null) : old.batch_id;
  const batch = batchId ? get('SELECT * FROM batches WHERE id = ? AND tenant_id = ?', batchId, u.tenantId) : null;
  const now = nowIso();
  const warn = [];
  if (warning) warn.push(warning);

  tx(() => {
    // Describe changes + post visible adjustment lines for the parts that move cash.
    const paidDiff = round2(paid - num(old.paid));
    const transportDiff = round2(transport - num(old.transport));
    const tollDiff = round2(toll - num(old.toll));
    run(`UPDATE sales SET batch_id=?, party_id=?, date=?, qty=?, unit=?, unit_price=?, discount=?, commission=?, transport=?, toll=?, total=?, paid=?, account=?, notes=?, invoice_no=? WHERE id=? AND tenant_id=?`,
      batchId, partyId, date, qty, b.unit || old.unit, unitPrice, discount, commission, transport, toll, total, paid, account, notes,
      b.invoice_no || old.invoice_no, id, u.tenantId);
    const adj = (type, category, head, amount) => {
      if (amount === 0) return;
      run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, batch?.farm_id || null, batchId, partyId, dhakaDate(), type, category, `${head} #${id} correction`, account,
        round2(Math.abs(amount)), `Sale #${id} edit adjustment`, 'sale_correction', id, u.sub, now);
    };
    if (paidDiff !== 0) adj(paidDiff > 0 ? 'income' : 'expense', 'sale', paidDiff > 0 ? 'Extra payment on sale' : 'Refund on sale', paidDiff);
    if (transportDiff !== 0) adj(transportDiff > 0 ? 'expense' : 'income', 'transport', 'Transport', transportDiff);
    if (tollDiff !== 0) adj(tollDiff > 0 ? 'expense' : 'income', 'toll', 'Market toll', tollDiff);
    audit(u.tenantId, u.sub, 'update', 'sale', id, { total, paid, due: round2(total - paid) });
  });
  return c.json({ ...saleRow(u, id), due: round2(total - paid), ...(warn.length ? { warning: warn[0] } : {}) });
});

// Soft delete a sale. Linked cash entries are reversed with visible lines; nothing is erased.
acc.delete('/sales/:id', async (c) => {
  const u = c.get('user');
  if (!['owner', 'manager', 'accountant'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const sale = get('SELECT * FROM sales WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', id, u.tenantId);
  if (!sale) return c.json({ error: 'Sale not found' }, 404);
  const reason = c.req.query('reason') || 'Sale deleted';
  const now = nowIso();
  tx(() => {
    run('UPDATE sales SET deleted_at = ? WHERE id = ? AND tenant_id = ?', now, id, u.tenantId);
    const linked = all("SELECT * FROM transactions WHERE tenant_id = ? AND ref_type = 'sale' AND ref_id = ? AND reverses_id IS NULL", u.tenantId, id);
    for (const t of linked) {
      if (get('SELECT id FROM transactions WHERE reverses_id = ? AND tenant_id = ?', t.id, u.tenantId)) continue;
      run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, to_account, amount, notes, reverses_id, created_by, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, t.farm_id, t.batch_id, t.party_id, dhakaDate(), t.type === 'income' ? 'expense' : 'income', t.category,
        `Reversal of #${t.id} (sale deleted)`, t.account, null, num(t.amount), reason, t.id, u.sub, now);
    }
    if (sale.item_id) {
      const avg = itemPurchaseAvg(u.tenantId, sale.item_id) ?? 0;
      run(`INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, notes, created_by, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, sale.item_id, sale.batch_id || null, 'adjustment', num(sale.qty), avg, round2(num(sale.qty) * avg), dhakaDate(), `Sale #${id} deleted`, u.sub, now);
    }
    audit(u.tenantId, u.sub, 'delete', 'sale', id, { reason, total: sale.total, paid: sale.paid });
  });
  return c.json({ ok: true });
});

// ---------- Payments ----------
acc.get('/payments', (c) => {
  const u = c.get('user');
  return c.json(all(
    `SELECT p.*, pt.name AS party_name FROM payments p LEFT JOIN parties pt ON pt.id = p.party_id
      WHERE p.tenant_id = ? ORDER BY p.date DESC, p.id DESC LIMIT 500`, u.tenantId));
});

acc.post('/payments', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const bad = firstNegative(b, [['amount', 'Amount']]) || firstNonNumeric(b, [['amount', 'Amount']]);
  if (bad) return c.json({ error: bad }, 400);
  let amount = num(b.amount);
  if (amount <= 0) return c.json({ error: 'Amount must be more than 0' }, 400);
  if (!['receive', 'pay'].includes(b.direction)) return c.json({ error: 'Direction must be receive or pay' }, 400);
  if (b.party_id) {
    const party = get('SELECT id FROM parties WHERE id = ? AND tenant_id = ?', Number(b.party_id), u.tenantId);
    if (!party) return c.json({ error: 'Party not found' }, 404);
  }
  let warning = null;
  let sale = null;
  if (b.sale_id) {
    sale = get('SELECT * FROM sales WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', Number(b.sale_id), u.tenantId);
    if (!sale) return c.json({ error: 'Sale not found' }, 404);
    const due = round2(num(sale.total) - num(sale.paid));
    if (due <= 0) return c.json({ error: 'This sale is already fully paid' }, 400);
    if (amount > due) { amount = due; warning = 'Payment was more than the sale due. It was limited to the due amount.'; }
  }
  const date = b.date || dhakaDate();
  const now = nowIso();
  const out = tx(() => {
    const p = run('INSERT INTO payments (tenant_id, party_id, sale_id, direction, account, amount, date, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      u.tenantId, b.party_id || null, b.sale_id || null, b.direction, b.account || 'cash', amount, date, b.notes || null, u.sub, now);
    run(`INSERT INTO transactions (tenant_id, party_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      u.tenantId, b.party_id || null, date, b.direction === 'receive' ? 'income' : 'expense',
      b.direction === 'receive' ? 'due_collection' : 'supplier_payment', b.notes || (b.direction === 'receive' ? 'Payment received' : 'Payment made'),
      b.account || 'cash', amount, null, 'payment', p.id, u.sub, now);
    if (sale) run('UPDATE sales SET paid = MIN(total, paid + ?) WHERE id = ?', amount, sale.id);
    return p;
  });
  audit(u.tenantId, u.sub, 'create', 'payment', out.id, { direction: b.direction, amount, sale_id: b.sale_id || null });
  return c.json({ ...get('SELECT * FROM payments WHERE id = ?', out.id), ...(warning ? { warning } : {}) }, 201);
});

// ---------- Loans, instalments and দাদন ----------
acc.get('/loans', (c) => {
  const u = c.get('user');
  const rows = all(`SELECT l.*, p.name AS party_name FROM loans l LEFT JOIN parties p ON p.id = l.party_id WHERE l.tenant_id = ? ORDER BY l.id DESC`, u.tenantId);
  return c.json(rows.map((l) => {
    const paid = get('SELECT COALESCE(SUM(principal),0) AS p, COALESCE(SUM(interest),0) AS i FROM loan_instalments WHERE tenant_id = ? AND loan_id = ?', u.tenantId, l.id);
    const outstanding = round2(num(l.principal) - num(paid.p));
    return { ...l, paid_principal: round2(paid.p), paid_interest: round2(paid.i), outstanding, instalments: all('SELECT * FROM loan_instalments WHERE tenant_id = ? AND loan_id = ? ORDER BY date DESC', u.tenantId, l.id) };
  }));
});

acc.post('/loans', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const bad = firstNegative(b, [['principal', 'Principal'], ['interest_rate', 'Interest rate']]) || firstNonNumeric(b, [['principal', 'Principal'], ['interest_rate', 'Interest rate']]);
  if (bad) return c.json({ error: bad }, 400);
  const principal = num(b.principal);
  if (principal <= 0) return c.json({ error: 'Principal must be more than 0' }, 400);
  if (!['loan', 'dadon'].includes(b.kind)) return c.json({ error: 'Kind must be loan or dadon' }, 400);
  if (num(b.interest_rate) < 0) return c.json({ error: 'Interest rate cannot be negative' }, 400);
  if (b.party_id) {
    const party = get('SELECT id FROM parties WHERE id = ? AND tenant_id = ?', Number(b.party_id), u.tenantId);
    if (!party) return c.json({ error: 'Party not found' }, 404);
  }
  const date = b.start_date || dhakaDate();
  const now = nowIso();
  const out = tx(() => {
    const l = run('INSERT INTO loans (tenant_id, party_id, kind, principal, interest_rate, start_date, account, status, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      u.tenantId, b.party_id || null, b.kind, principal, num(b.interest_rate), date, b.account || 'cash', 'active', b.notes || null, u.sub, now);
    run(`INSERT INTO transactions (tenant_id, party_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      u.tenantId, b.party_id || null, date, b.kind === 'dadon' ? 'dadon_received' : 'loan_received', b.kind,
      b.kind === 'dadon' ? 'দাদন received (liability)' : 'Loan received (liability)', b.account || 'cash', principal, b.notes || null, 'loan', l.id, u.sub, now);
    return l;
  });
  audit(u.tenantId, u.sub, 'create', 'loan', out.id, { kind: b.kind, principal });
  return c.json(get('SELECT * FROM loans WHERE id = ?', out.id), 201);
});

acc.post('/loans/:id/instalments', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const loan = get('SELECT * FROM loans WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!loan) return c.json({ error: 'Loan not found' }, 404);
  const b = await c.req.json();
  const bad = firstNegative(b, [['principal', 'Principal'], ['interest', 'Interest']]) || firstNonNumeric(b, [['principal', 'Principal'], ['interest', 'Interest']]);
  if (bad) return c.json({ error: bad }, 400);
  const principal = num(b.principal);
  const interest = num(b.interest);
  if (principal <= 0 && interest <= 0) return c.json({ error: 'Enter a principal or interest amount' }, 400);
  const paidBefore = get('SELECT COALESCE(SUM(principal),0) AS p FROM loan_instalments WHERE tenant_id = ? AND loan_id = ?', u.tenantId, id).p;
  const outstanding = round2(num(loan.principal) - num(paidBefore));
  if (principal > outstanding) return c.json({ error: `Principal cannot be more than the outstanding (${outstanding})` }, 400);
  const date = b.date || dhakaDate();
  const now = nowIso();
  const out = tx(() => {
    const ins = run('INSERT INTO loan_instalments (tenant_id, loan_id, date, principal, interest, account, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      u.tenantId, id, date, principal, interest, b.account || 'cash', b.notes || (loan.kind === 'dadon' ? 'Dadon adjusted' : null), u.sub, now);
    if (loan.kind === 'dadon') {
      // Produce delivered as repayment does not move cash; a money return does.
      if (!b.via_produce && principal > 0) {
        run(`INSERT INTO transactions (tenant_id, party_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, loan.party_id, date, 'dadon_return', 'dadon_return', `Dadon returned #${id}`, b.account || 'cash', principal, null, 'instalment', ins.id, u.sub, now);
      }
      if (interest > 0) {
        run(`INSERT INTO transactions (tenant_id, party_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, loan.party_id, date, 'expense', 'interest', `Interest on dadon #${id}`, b.account || 'cash', interest, null, 'instalment', ins.id, u.sub, now);
      }
    } else {
      if (principal > 0) {
        run(`INSERT INTO transactions (tenant_id, party_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, loan.party_id, date, 'loan_repayment', 'loan_repayment', `Loan principal repaid #${id}`, b.account || 'cash', principal, null, 'instalment', ins.id, u.sub, now);
      }
      if (interest > 0) {
        run(`INSERT INTO transactions (tenant_id, party_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, loan.party_id, date, 'expense', 'interest', `Loan interest #${id}`, b.account || 'cash', interest, null, 'instalment', ins.id, u.sub, now);
      }
    }
    const paid = get('SELECT COALESCE(SUM(principal),0) AS p FROM loan_instalments WHERE tenant_id = ? AND loan_id = ?', u.tenantId, id).p;
    if (num(paid) >= num(loan.principal)) run("UPDATE loans SET status = 'closed' WHERE id = ?", id);
    return ins;
  });
  audit(u.tenantId, u.sub, 'instalment', 'loan', id, { principal, interest });
  return c.json({ ...get('SELECT * FROM loan_instalments WHERE id = ?', out.id), status: get('SELECT status FROM loans WHERE id = ?', id).status }, 201);
});

export default acc;
