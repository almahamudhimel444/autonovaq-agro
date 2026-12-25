import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { audit, nowIso, num, dhakaDate, dhakaDay, dhakaMonth, round2, accountBalances, batchProfit, setting } from '../util.js';
import { canApprove, canSeeMoney } from '../auth.js';
import { batchAlerts } from './batches.js';
import { stockBalances, itemPurchaseAvg } from './inventory.js';
import { receivablesSummary } from './org.js';

const dash = new Hono();
const ACCOUNTS = ['cash', 'bank', 'bkash', 'nagad', 'rocket'];

function collectAlerts(u) {
  const today = dhakaDate();
  const alerts = [];
  const batches = all("SELECT b.*, f.name AS farm_name FROM batches b JOIN farms f ON f.id = b.farm_id WHERE b.tenant_id = ? AND b.status = 'active'", u.tenantId);
  for (const b of batches) for (const a of batchAlerts(u.tenantId, b)) alerts.push({ ...a, batch_id: b.id, batch_name: b.name });
  for (const s of stockBalances(u.tenantId)) if (s.low) alerts.push({ level: 'medium', type: 'low_stock', text: `Low stock: ${s.name} (${s.qty} ${s.unit})`, data: { item: s.name, qty: s.qty, unit: s.unit } });
  for (const t of all("SELECT * FROM tasks WHERE tenant_id = ? AND status = 'pending' AND due_date < ?", u.tenantId, today)) {
    alerts.push({ level: 'medium', type: 'overdue_task', text: `Overdue task: ${t.title} (${t.due_date})`, data: { title: t.title, due_date: t.due_date }, task_id: t.id });
  }
  const expiryDays = 30;
  const soon = dhakaDay(expiryDays);
  for (const m of all(
    `SELECT m.*, i.name AS item_name FROM stock_movements m JOIN stock_items i ON i.id = m.item_id
      WHERE m.tenant_id = ? AND m.expiry_date IS NOT NULL AND m.expiry_date <= ? ORDER BY m.expiry_date`, u.tenantId, soon)) {
    alerts.push({ level: 'high', type: 'expiry', text: `Expiring: ${m.item_name} on ${m.expiry_date}`, data: { item: m.item_name, date: m.expiry_date } });
  }
  return alerts;
}

dash.get('/dashboard', (c) => {
  const u = c.get('user');
  const today = dhakaDate();
  const month = dhakaMonth();
  const money = canSeeMoney(u);
  const batches = all("SELECT b.*, f.name AS farm_name FROM batches b JOIN farms f ON f.id = b.farm_id WHERE b.tenant_id = ? AND b.status = 'active'", u.tenantId);
  const alerts = collectAlerts(u);
  // Today's list = due today only. Overdue tasks are counted separately so the tabs never overlap.
  const todayTasks = all(
    `SELECT t.*, b.name AS batch_name FROM tasks t LEFT JOIN batches b ON b.id = t.batch_id
      WHERE t.tenant_id = ? AND t.status = 'pending' AND t.due_date = ? ORDER BY t.id`, u.tenantId, today);
  const overdueCount = get("SELECT COUNT(*) AS n FROM tasks WHERE tenant_id = ? AND status = 'pending' AND due_date < ?", u.tenantId, today).n;
  const plannedCount = get("SELECT COUNT(*) AS n FROM tasks WHERE tenant_id = ? AND status = 'pending' AND due_date > ?", u.tenantId, today).n;
  const pendingApprovals = get("SELECT COUNT(*) AS n FROM approvals WHERE tenant_id = ? AND status = 'pending'", u.tenantId).n;
  const monthSales = get("SELECT COALESCE(SUM(total),0) AS v FROM sales WHERE tenant_id = ? AND deleted_at IS NULL AND date LIKE ?", u.tenantId, `${month}%`).v;
  const monthExpense = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND type = 'expense' AND date LIKE ?", u.tenantId, `${month}%`).v;
  const balances = money ? accountBalances(u.tenantId) : null;
  const rp = money ? receivablesSummary(u.tenantId) : null;
  return c.json({
    today, month,
    activeBatches: batches.length,
    closedBatches: get("SELECT COUNT(*) AS n FROM batches WHERE tenant_id = ? AND status = 'closed'", u.tenantId).n,
    farms: get('SELECT COUNT(*) AS n FROM farms WHERE tenant_id = ?', u.tenantId).n,
    animals: get("SELECT COALESCE(SUM(opening_count),0) AS v FROM batches WHERE tenant_id = ? AND status = 'active' AND kind IN ('poultry','livestock','fish')", u.tenantId).v,
    lowStock: stockBalances(u.tenantId).filter((s) => s.low).length,
    todayTasks,
    overdueCount,
    plannedTasks: plannedCount,
    alerts,
    pendingApprovals,
    monthSales: round2(monthSales),
    monthExpense: round2(monthExpense),
    balances,
    negativeAccounts: balances ? ACCOUNTS.filter((a) => num(balances[a]) < 0) : [],
    receivables: rp ? rp.receivables : null,
    payables: rp ? rp.payables : null,
    batches: batches.map((b) => ({
      id: b.id, name: b.name, kind: b.kind, farm_name: b.farm_name, status: b.status,
      deaths: get("SELECT COALESCE(SUM(qty),0) AS v FROM events WHERE tenant_id = ? AND batch_id = ? AND type='mortality'", u.tenantId, b.id).v,
      profit: money ? batchProfit(u.tenantId, b.id)?.profit : null,
    })),
  });
});

// ---------- Alerts ----------
dash.get('/alerts', (c) => {
  const u = c.get('user');
  return c.json(collectAlerts(u));
});

// ---------- Approvals ----------
dash.get('/approvals', (c) => {
  const u = c.get('user');
  return c.json(all(
    `SELECT a.*, u.name AS requester,
            (SELECT b.name FROM batches b WHERE b.id = CAST(json_extract(a.payload, '$.batch_id') AS INTEGER)) AS batch_name
       FROM approvals a LEFT JOIN users u ON u.id = a.requested_by
      WHERE a.tenant_id = ? ORDER BY CASE a.status WHEN 'pending' THEN 0 ELSE 1 END, a.id DESC LIMIT 200`, u.tenantId));
});

// Pending approvals never touch the books. On approval the ledger entry is created exactly once.
dash.post('/approvals/:id/decide', async (c) => {
  const u = c.get('user');
  if (!canApprove(u)) return c.json({ error: 'You cannot approve' }, 403);
  const id = Number(c.req.param('id'));
  const a = get("SELECT * FROM approvals WHERE id = ? AND tenant_id = ? AND status = 'pending'", id, u.tenantId);
  if (!a) return c.json({ error: 'Approval not found or already decided' }, 404);
  const b = await c.req.json();
  const decision = b.decision === 'approved' ? 'approved' : 'rejected';
  let payload = {};
  try { payload = JSON.parse(a.payload || '{}'); } catch { payload = {}; }
  const result = tx(() => {
    const upd = run("UPDATE approvals SET status = ?, decided_by = ?, reason = ?, decided_at = ? WHERE id = ? AND status = 'pending'", decision, u.sub, b.reason || null, nowIso(), id);
    if (upd.changes === 0) return { already: true };
    if (decision !== 'approved') return { ok: true };
    const now = nowIso();
    // Guard: this approval must never post a ledger entry twice.
    const posted = get("SELECT id FROM transactions WHERE tenant_id = ? AND ref_type = 'approval' AND ref_id = ?", u.tenantId, id);
    if (posted) return { ok: true };
    if (a.type === 'expense') {
      const amount = num(payload.amount);
      const date = payload.date || dhakaDate();
      run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, payload.farm_id || null, payload.batch_id || null, payload.party_id || null, date,
        'expense', payload.category || 'other', payload.head || null, payload.account || 'cash', amount, payload.notes || `Approved #${id}`, 'approval', id, u.sub, now);
      // An approved stock-use expense also consumes the stock now.
      if (payload.item_id && num(payload.qty) > 0) {
        const item = get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ?', Number(payload.item_id), u.tenantId);
        if (item) {
          const avg = itemPurchaseAvg(u.tenantId, item.id) ?? Math.max(0, num(item.avg_cost));
          run(`INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, notes, created_by, created_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
            u.tenantId, item.id, payload.batch_id || null, 'use', num(payload.qty), avg, round2(num(payload.qty) * avg), date, `Approved #${id}`, u.sub, now);
        }
      }
    } else if (a.type === 'deaths') {
      run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
        u.tenantId, payload.farm_id || null, payload.batch_id || null, payload.date || dhakaDate(), 'mortality', num(payload.qty), payload.notes || `Approved #${id}`, u.sub, now);
    } else if (a.type === 'batch_close') {
      run("UPDATE batches SET status = 'closed', end_date = ? WHERE id = ? AND tenant_id = ?", dhakaDate(), payload.batch_id, u.tenantId);
    } else if (a.type === 'credit_sale') {
      // Re-run the sale as an approved authorised user.
      const qty = num(payload.qty), unitPrice = num(payload.unit_price);
      const total = round2(qty * unitPrice - num(payload.discount) - num(payload.commission));
      const paid = Math.min(total, payload.paid === undefined || payload.paid === '' ? total : num(payload.paid));
      const transport = num(payload.transport), toll = num(payload.toll);
      const date = payload.date || dhakaDate();
      const batch = payload.batch_id ? get('SELECT * FROM batches WHERE id = ? AND tenant_id = ?', Number(payload.batch_id), u.tenantId) : null;
      const item = payload.item_id ? get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ?', Number(payload.item_id), u.tenantId) : null;
      const s = run(
        `INSERT INTO sales (tenant_id, batch_id, party_id, item_id, invoice_no, date, qty, unit, unit_price, discount, commission, transport, toll, total, paid, account, notes, created_by, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, payload.batch_id || null, payload.party_id || null, payload.item_id || null, `INV-${Date.now().toString().slice(-6)}`,
        date, qty, payload.unit || 'kg', unitPrice, num(payload.discount), num(payload.commission), transport, toll, total, paid, payload.account || 'cash', payload.notes || `Approved #${id}`, u.sub, now);
      if (item) {
        run(`INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, party_id, notes, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, item.id, payload.batch_id || null, 'sale', qty, unitPrice, total, date, payload.party_id || null, `Sale ${s.id}`, u.sub, now);
      }
      if (paid > 0) {
        run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, batch?.farm_id || null, payload.batch_id || null, payload.party_id || null, date, 'income', 'sale', `Sale #${s.id}`,
          payload.account || 'cash', paid, payload.notes || null, 'sale', s.id, u.sub, now);
      }
      if (transport > 0) {
        run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, batch?.farm_id || null, payload.batch_id || null, date, 'expense', 'transport', `Transport on sale #${s.id}`, payload.account || 'cash', transport, null, 'sale', s.id, u.sub, now);
      }
      if (toll > 0) {
        run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, batch?.farm_id || null, payload.batch_id || null, date, 'expense', 'toll', `Market toll on sale #${s.id}`, payload.account || 'cash', toll, null, 'sale', s.id, u.sub, now);
      }
    } else if (a.type === 'correction') {
      const allowed = { transactions: ['notes'] };
      if (payload.table && allowed[payload.table] && payload.fields) {
        for (const f of allowed[payload.table]) {
          if (payload.fields[f] !== undefined) run(`UPDATE ${payload.table} SET ${f} = ? WHERE id = ? AND tenant_id = ?`, payload.fields[f], Number(payload.id), u.tenantId);
        }
      }
    }
    return { ok: true };
  });
  if (result?.already) return c.json({ error: 'Approval not found or already decided' }, 404);
  audit(u.tenantId, u.sub, decision, 'approval', id, { type: a.type, title: a.title });
  return c.json(get('SELECT * FROM approvals WHERE id = ?', id));
});

export default dash;
