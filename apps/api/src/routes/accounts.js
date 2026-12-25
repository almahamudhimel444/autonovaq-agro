import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { audit, nowIso, num, dhakaDate, round2, accountBalances, setting } from '../util.js';
import { canApprove, canSeeMoney } from '../auth.js';
import { partyBalance } from './org.js';
import { stockBalances } from './inventory.js';

const acc = new Hono();

const ACCOUNTS = ['cash', 'bank', 'bkash', 'nagad', 'rocket'];

acc.use('/transactions*', async (c, next) => { if (!canSeeMoney(c.get('user'))) return c.json({ error: 'No money permission' }, 403); await next(); });
acc.use('/sales*', async (c, next) => { if (!canSeeMoney(c.get('user'))) return c.json({ error: 'No money permission' }, 403); await next(); });
acc.use('/payments*', async (c, next) => { if (!canSeeMoney(c.get('user'))) return c.json({ error: 'No money permission' }, 403); await next(); });
acc.use('/loans*', async (c, next) => { if (!canSeeMoney(c.get('user'))) return c.json({ error: 'No money permission' }, 403); await next(); });
acc.use('/accounts*', async (c, next) => { if (!canSeeMoney(c.get('user'))) return c.json({ error: 'No money permission' }, 403); await next(); });

// ---------- Accounts summary ----------
acc.get('/accounts', (c) => {
  const u = c.get('user');
  const balances = accountBalances(u.tenantId);
  const income = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND type = 'income'", u.tenantId).v;
  const expense = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND type = 'expense'", u.tenantId).v;
  const payables = all('SELECT id FROM parties WHERE tenant_id = ?', u.tenantId).reduce((s, p) => s + Math.min(0, partyBalance(u.tenantId, p.id)), 0);
  const receivables = all('SELECT id FROM parties WHERE tenant_id = ?', u.tenantId).reduce((s, p) => s + Math.max(0, partyBalance(u.tenantId, p.id)), 0);
  return c.json({ balances, income: round2(income), expense: round2(expense), receivables: round2(receivables), payables: round2(Math.abs(payables)) });
});

// ---------- Transactions (money ledger) ----------
acc.get('/transactions', (c) => {
  const u = c.get('user');
  const { from, to, type, account, batch_id, party_id, category } = c.req.query();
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
  sql += ' ORDER BY t.date DESC, t.id DESC LIMIT 1000';
  return c.json(all(sql, ...p));
});

acc.post('/transactions', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const type = b.type || 'expense';
  if (!['income', 'expense', 'transfer', 'capital'].includes(type)) return c.json({ error: 'Invalid type' }, 400);
  const amount = num(b.amount);
  if (amount <= 0) return c.json({ error: 'Amount must be more than 0' }, 400);
  if (!b.category) return c.json({ error: 'Category is required' }, 400);
  if (type === 'transfer' && (!b.to_account || !ACCOUNTS.includes(b.to_account) || b.to_account === (b.account || 'cash'))) {
    return c.json({ error: 'Choose two different accounts for a transfer' }, 400);
  }
  if (type === 'expense' && amount > num(setting(u.tenantId, 'approval_expense_limit', '10000'), 10000) && !canApprove(u)) {
    const r = run("INSERT INTO approvals (tenant_id, type, title, payload, status, requested_by, created_at) VALUES (?,?,?,?,?,?,?)",
      u.tenantId, 'expense', `Expense above limit: ${b.category} ৳${amount}`,
      JSON.stringify({ farm_id: b.farm_id || null, batch_id: b.batch_id || null, date: b.date || dhakaDate(), type: 'expense', category: b.category, head: b.head || null, account: b.account || 'cash', amount, notes: b.notes || null }),
      'pending', u.sub, nowIso());
    return c.json({ approval_id: r.id, pending: true }, 202);
  }
  const date = b.date || dhakaDate();
  const r = run(
    `INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, to_account, amount, qty, unit, notes, created_by, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    u.tenantId, b.farm_id || null, b.batch_id || null, b.party_id || null, date, type, b.category, b.head || null,
    b.account || 'cash', type === 'transfer' ? b.to_account : null, amount, b.qty !== undefined ? num(b.qty) : null, b.unit || null, b.notes || null, u.sub, nowIso()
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
  const r = run(
    `INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, to_account, amount, notes, reverses_id, created_by, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    u.tenantId, t.farm_id, t.batch_id, t.party_id, dhakaDate(),
    t.type === 'transfer' ? 'transfer' : (t.type === 'income' ? 'expense' : 'income'),
    t.category, `Reversal of #${t.id}`, t.type === 'transfer' ? t.to_account : t.account, t.type === 'transfer' ? t.account : null,
    num(t.amount), b.reason || 'Correction entry', t.id, u.sub, now
  );
  audit(u.tenantId, u.sub, 'reverse', 'transaction', id, { reversal_id: r.id, reason: b.reason || null });
  return c.json(get('SELECT * FROM transactions WHERE id = ?', r.id), 201);
});

// ---------- Sales ----------
acc.get('/sales', (c) => {
  const u = c.get('user');
  const rows = all(
    `SELECT s.*, p.name AS party_name, b.name AS batch_name, i.name AS item_name
       FROM sales s LEFT JOIN parties p ON p.id = s.party_id LEFT JOIN batches b ON b.id = s.batch_id
       LEFT JOIN stock_items i ON i.id = s.item_id WHERE s.tenant_id = ? ORDER BY s.date DESC, s.id DESC`, u.tenantId);
  return c.json(rows.map((s) => ({ ...s, due: round2(num(s.total) - num(s.paid)) })));
});

acc.post('/sales', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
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
  if (paid < 0) paid = 0;
  if (paid > total) paid = total;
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

  // Credit over the party limit goes to approvals.
  const party = b.party_id ? get('SELECT * FROM parties WHERE id = ? AND tenant_id = ?', Number(b.party_id), u.tenantId) : null;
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
  return c.json({ ...get('SELECT * FROM sales WHERE id = ?', out.id), due: round2(total - paid) }, 201);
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
  const amount = num(b.amount);
  if (amount <= 0) return c.json({ error: 'Amount must be more than 0' }, 400);
  if (!['receive', 'pay'].includes(b.direction)) return c.json({ error: 'Direction must be receive or pay' }, 400);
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
    if (b.sale_id) {
      const sale = get('SELECT * FROM sales WHERE id = ? AND tenant_id = ?', Number(b.sale_id), u.tenantId);
      if (sale) run('UPDATE sales SET paid = MIN(total, paid + ?) WHERE id = ?', amount, sale.id);
    }
    return p;
  });
  audit(u.tenantId, u.sub, 'create', 'payment', out.id, { direction: b.direction, amount });
  return c.json(get('SELECT * FROM payments WHERE id = ?', out.id), 201);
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
  const principal = num(b.principal);
  if (principal <= 0) return c.json({ error: 'Principal must be more than 0' }, 400);
  if (!['loan', 'dadon'].includes(b.kind)) return c.json({ error: 'Kind must be loan or dadon' }, 400);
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
  const principal = num(b.principal);
  const interest = num(b.interest);
  if (principal <= 0 && interest <= 0) return c.json({ error: 'Enter a principal or interest amount' }, 400);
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
