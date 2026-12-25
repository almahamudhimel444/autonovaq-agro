import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { audit, nowIso, num, dhakaDate, round2, setting } from '../util.js';

const inv = new Hono();

const SIGN = {
  purchase: 1, production: 1, transfer_in: 1,
  use: -1, sale: -1, wastage: -1, home_use: -1, gift: -1, transfer_out: -1,
};

export function stockBalances(tenantId) {
  const items = all('SELECT * FROM stock_items WHERE tenant_id = ? ORDER BY name', tenantId);
  const thr = num(setting(tenantId, 'alert_low_stock', '1'), 1);
  return items.map((it) => {
    const rows = all('SELECT type, qty, unit_cost FROM stock_movements WHERE tenant_id = ? AND item_id = ?', tenantId, it.id);
    let qty = 0;
    let value = 0;
    for (const m of rows) {
      const s = m.type === 'adjustment' ? 1 : (SIGN[m.type] ?? 0);
      qty += s * num(m.qty);
      if (s > 0) value += num(m.amount) || num(m.qty) * num(m.unit_cost);
    }
    const avgCost = qty > 0 && value > 0 ? round2(value / qty) : num(it.avg_cost);
    const low = num(it.reorder_level) > 0 ? qty <= num(it.reorder_level) * thr : qty <= 0;
    return { ...it, qty: round2(qty), avg_cost: avgCost, value: round2(Math.max(0, qty) * avgCost), low };
  });
}

inv.get('/stock-items', (c) => c.json(stockBalances(c.get('tenantId'))));

inv.post('/stock-items', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!b.name) return c.json({ error: 'Item name is required' }, 400);
  const r = run('INSERT INTO stock_items (tenant_id, name, category, unit, reorder_level, avg_cost, notes, created_at) VALUES (?,?,?,?,?,?,?,?)',
    u.tenantId, b.name, b.category || 'feed', b.unit || 'kg', num(b.reorder_level), num(b.avg_cost), b.notes || null, nowIso());
  return c.json(get('SELECT * FROM stock_items WHERE id = ?', r.id), 201);
});

inv.patch('/stock-items/:id', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const it = get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!it) return c.json({ error: 'Item not found' }, 404);
  const b = await c.req.json();
  run('UPDATE stock_items SET name=?, category=?, unit=?, reorder_level=?, notes=? WHERE id=?',
    b.name ?? it.name, b.category ?? it.category, b.unit ?? it.unit,
    b.reorder_level !== undefined ? num(b.reorder_level) : it.reorder_level, b.notes ?? it.notes, id);
  return c.json(get('SELECT * FROM stock_items WHERE id = ?', id));
});

inv.get('/stock-movements', (c) => {
  const u = c.get('user');
  const itemId = c.req.query('item_id');
  let sql = `SELECT m.*, i.name AS item_name, i.unit, b.name AS batch_name, p.name AS party_name
               FROM stock_movements m JOIN stock_items i ON i.id = m.item_id
               LEFT JOIN batches b ON b.id = m.batch_id LEFT JOIN parties p ON p.id = m.party_id
              WHERE m.tenant_id = ?`;
  const p = [u.tenantId];
  if (itemId) { sql += ' AND m.item_id = ?'; p.push(Number(itemId)); }
  sql += ' ORDER BY m.date DESC, m.id DESC LIMIT 500';
  return c.json(all(sql, ...p));
});

// Stock movements are the single source of truth. Purchases also post a money expense.
inv.post('/stock-movements', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const item = get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ?', Number(b.item_id), u.tenantId);
  if (!item) return c.json({ error: 'Item not found' }, 404);
  const allowed = ['purchase', 'production', 'use', 'sale', 'wastage', 'adjustment', 'home_use', 'gift', 'transfer_in', 'transfer_out'];
  if (!allowed.includes(b.type)) return c.json({ error: 'Invalid movement type' }, 400);
  const qty = num(b.qty);
  if (qty <= 0) return c.json({ error: 'Quantity must be more than 0' }, 400);
  const unitCost = num(b.unit_cost);
  const amount = b.amount !== undefined && b.amount !== '' ? num(b.amount) : round2(qty * unitCost);
  const date = b.date || dhakaDate();
  const now = nowIso();
  const out = tx(() => {
    const m = run(
      `INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, expiry_date, party_id, account, notes, created_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      u.tenantId, item.id, b.batch_id || null, b.type, qty, unitCost, amount, date, b.expiry_date || null,
      b.party_id || null, b.account || 'cash', b.notes || null, u.sub, now
    );
    if (b.type === 'purchase' && amount > 0) {
      run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, amount, qty, unit, notes, ref_type, ref_id, created_by, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, b.farm_id || null, b.batch_id || null, b.party_id || null, date, 'expense', 'stock_purchase',
        `${item.name} purchase`, b.account || 'cash', amount, qty, item.unit, b.notes || null, 'stock_movement', m.id, u.sub, now);
    }
    // update item average cost on purchases
    if (b.type === 'purchase' && qty > 0) {
      const prev = num(item.avg_cost);
      const newAvg = round2((prev + unitCost) / 2);
      run('UPDATE stock_items SET avg_cost = ? WHERE id = ?', newAvg, item.id);
    }
    return m;
  });
  audit(u.tenantId, u.sub, 'create', 'stock_movement', out.id, { item: item.name, type: b.type, qty });
  return c.json(get('SELECT * FROM stock_movements WHERE id = ?', out.id), 201);
});

// Internal transfer: own produce used as feed, dung to a plot, chicks to grow-out.
inv.post('/stock-transfers', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const from = get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ?', Number(b.from_item_id), u.tenantId);
  const to = get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ?', Number(b.to_item_id), u.tenantId);
  if (!from || !to) return c.json({ error: 'Both stock items are required' }, 404);
  const qty = num(b.qty);
  if (qty <= 0) return c.json({ error: 'Quantity must be more than 0' }, 400);
  const date = b.date || dhakaDate();
  const now = nowIso();
  const out = tx(() => {
    run(`INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      u.tenantId, from.id, b.from_batch_id || null, 'transfer_out', qty, num(from.avg_cost), round2(qty * num(from.avg_cost)), date, b.notes || null, u.sub, now);
    const r = run(`INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      u.tenantId, to.id, b.to_batch_id || null, 'transfer_in', qty, num(from.avg_cost), round2(qty * num(from.avg_cost)), date, b.notes || null, u.sub, now);
    return r;
  });
  audit(u.tenantId, u.sub, 'transfer', 'stock', out.id, { from: from.name, to: to.name, qty });
  return c.json({ ok: true }, 201);
});

export default inv;
