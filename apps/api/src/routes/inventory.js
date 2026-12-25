import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { audit, nowIso, num, dhakaDate, round2, firstNegative, firstNonNumeric } from '../util.js';

const inv = new Hono();

const SIGN = {
  purchase: 1, production: 1, transfer_in: 1,
  use: -1, sale: -1, wastage: -1, home_use: -1, gift: -1, transfer_out: -1,
};
const ITEM_CATEGORIES = ['seed', 'fertilizer', 'feed', 'medicine', 'fuel', 'packaging', 'produce', 'other'];
const USE_FOR_BATCH = ['use', 'home_use', 'wastage'];

// Average cost = total purchase cost / total purchased quantity (never the remaining quantity).
export function itemPurchaseAvg(tenantId, itemId) {
  const r = get(
    `SELECT COALESCE(SUM(amount),0) AS cost, COALESCE(SUM(qty),0) AS qty
       FROM stock_movements WHERE tenant_id = ? AND item_id = ? AND type = 'purchase' AND qty > 0`,
    tenantId, itemId);
  const q = num(r.qty);
  return q > 0 ? round2(num(r.cost) / q) : null;
}

export function stockBalances(tenantId) {
  const items = all('SELECT * FROM stock_items WHERE tenant_id = ? AND deleted_at IS NULL ORDER BY name', tenantId);
  return items.map((it) => {
    const rows = all('SELECT type, qty, unit_cost, amount FROM stock_movements WHERE tenant_id = ? AND item_id = ?', tenantId, it.id);
    let qty = 0;
    let buyQty = 0;
    let buyCost = 0;
    for (const m of rows) {
      const s = m.type === 'adjustment' ? 1 : (SIGN[m.type] ?? 0);
      qty += s * num(m.qty);
      if (m.type === 'purchase' && num(m.qty) > 0) {
        buyQty += num(m.qty);
        buyCost += num(m.amount) || num(m.qty) * num(m.unit_cost);
      }
    }
    const purchaseAvg = buyQty > 0 ? round2(buyCost / buyQty) : null;
    const avgCost = purchaseAvg !== null ? purchaseAvg : Math.max(0, num(it.avg_cost));
    const low = num(it.reorder_level) > 0 && qty <= num(it.reorder_level);
    return { ...it, qty: round2(qty), avg_cost: avgCost, value: round2(Math.max(0, qty) * avgCost), low };
  });
}

inv.get('/stock-items', (c) => c.json(stockBalances(c.get('tenantId'))));

const ITEM_NUM_FIELDS = [['reorder_level', 'Low stock level'], ['avg_cost', 'Average cost']];

inv.post('/stock-items', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!b.name || !String(b.name).trim()) return c.json({ error: 'Item name is required' }, 400);
  if (b.category && !ITEM_CATEGORIES.includes(b.category)) return c.json({ error: 'Invalid item category' }, 400);
  const bad = firstNegative(b, ITEM_NUM_FIELDS) || firstNonNumeric(b, ITEM_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  const r = run('INSERT INTO stock_items (tenant_id, name, category, unit, reorder_level, avg_cost, notes, created_at) VALUES (?,?,?,?,?,?,?,?)',
    u.tenantId, String(b.name).trim(), b.category || 'feed', b.unit || 'kg', num(b.reorder_level), num(b.avg_cost), b.notes || null, nowIso());
  return c.json(get('SELECT * FROM stock_items WHERE id = ?', r.id), 201);
});

inv.patch('/stock-items/:id', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const it = get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', id, u.tenantId);
  if (!it) return c.json({ error: 'Item not found' }, 404);
  const b = await c.req.json();
  if (b.name !== undefined && !String(b.name).trim()) return c.json({ error: 'Item name is required' }, 400);
  if (b.category && !ITEM_CATEGORIES.includes(b.category)) return c.json({ error: 'Invalid item category' }, 400);
  const bad = firstNegative(b, ITEM_NUM_FIELDS) || firstNonNumeric(b, ITEM_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  run('UPDATE stock_items SET name=?, category=?, unit=?, reorder_level=?, notes=? WHERE id=?',
    b.name ?? it.name, b.category ?? it.category, b.unit ?? it.unit,
    b.reorder_level !== undefined ? num(b.reorder_level) : it.reorder_level, b.notes ?? it.notes, id);
  return c.json(stockBalances(u.tenantId).find((x) => x.id === id) || get('SELECT * FROM stock_items WHERE id = ?', id));
});

// Soft delete. An item that still holds stock must be adjusted to zero first.
inv.delete('/stock-items/:id', (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const it = get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', id, u.tenantId);
  if (!it) return c.json({ error: 'Item not found' }, 404);
  const stock = stockBalances(u.tenantId).find((x) => x.id === id);
  if (stock && Math.abs(stock.qty) > 0.0001) return c.json({ error: 'Stock is not zero. Adjust the stock to zero before deleting.' }, 400);
  run('UPDATE stock_items SET deleted_at = ? WHERE id = ? AND tenant_id = ?', nowIso(), id, u.tenantId);
  audit(u.tenantId, u.sub, 'delete', 'stock_item', id, { name: it.name });
  return c.json({ ok: true });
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

// Stock movements are the single source of truth.
// Purchase: stock in, cash out as an ASSET purchase (type stock_purchase) — not a P&L expense.
// Use/consumption for a batch: stock out and the cost of the quantity used becomes a batch expense.
inv.post('/stock-movements', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const item = get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', Number(b.item_id), u.tenantId);
  if (!item) return c.json({ error: 'Item not found' }, 404);
  const allowed = ['purchase', 'production', 'use', 'sale', 'wastage', 'adjustment', 'home_use', 'gift', 'transfer_in', 'transfer_out'];
  if (!allowed.includes(b.type)) return c.json({ error: 'Invalid movement type' }, 400);
  const bad = firstNegative(b, [['qty', 'Quantity'], ['unit_cost', 'Unit cost'], ['amount', 'Amount']])
    || firstNonNumeric(b, [['qty', 'Quantity'], ['unit_cost', 'Unit cost'], ['amount', 'Amount']]);
  if (bad) return c.json({ error: bad }, 400);
  const qty = num(b.qty);
  if (qty <= 0) return c.json({ error: 'Quantity must be more than 0' }, 400);
  if (b.type === 'purchase' && num(b.unit_cost) <= 0 && !(num(b.amount) > 0)) {
    return c.json({ error: 'Purchase unit cost must be more than 0' }, 400);
  }
  const date = b.date || dhakaDate();
  const now = nowIso();
  const prevAvg = itemPurchaseAvg(u.tenantId, item.id) ?? Math.max(0, num(item.avg_cost));
  const unitCost = b.unit_cost !== undefined && b.unit_cost !== '' ? num(b.unit_cost) : prevAvg;
  let amount;
  if (b.amount !== undefined && b.amount !== '') amount = num(b.amount);
  else amount = round2(qty * unitCost);
  const out = tx(() => {
    const m = run(
      `INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, expiry_date, party_id, account, notes, created_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      u.tenantId, item.id, b.batch_id || null, b.type, qty, unitCost, amount, date, b.expiry_date || null,
      b.party_id || null, b.account || 'cash', b.notes || null, u.sub, now
    );
    if (b.type === 'purchase') {
      if (amount > 0) {
        run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, amount, qty, unit, notes, ref_type, ref_id, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, b.farm_id || null, b.batch_id || null, b.party_id || null, date, 'stock_purchase', 'stock_purchase',
          `${item.name} purchase`, b.account || 'cash', amount, qty, item.unit, b.notes || null, 'stock_movement', m.id, u.sub, now);
      }
      const newAvg = itemPurchaseAvg(u.tenantId, item.id);
      if (newAvg !== null) run('UPDATE stock_items SET avg_cost = ? WHERE id = ?', newAvg, item.id);
    }
    // Consumption for a batch is the expense; the purchase itself never hits profit & loss.
    if (USE_FOR_BATCH.includes(b.type) && b.batch_id && amount > 0) {
      run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, date, type, category, head, account, amount, qty, unit, notes, ref_type, ref_id, created_by, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, b.farm_id || null, b.batch_id, date, 'expense', item.category, `${item.name} used`, b.account || 'cash',
        amount, qty, item.unit, b.notes || null, 'stock_movement', m.id, u.sub, now);
    }
    return m;
  });
  audit(u.tenantId, u.sub, 'create', 'stock_movement', out.id, { item: item.name, type: b.type, qty, amount });
  return c.json(get('SELECT * FROM stock_movements WHERE id = ?', out.id), 201);
});

// Internal transfer: own produce used as feed, dung to a plot, chicks to grow-out.
inv.post('/stock-transfers', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const from = get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', Number(b.from_item_id), u.tenantId);
  const to = get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', Number(b.to_item_id), u.tenantId);
  if (!from || !to) return c.json({ error: 'Both stock items are required' }, 404);
  if (from.id === to.id) return c.json({ error: 'Choose two different items for a transfer' }, 400);
  const bad = firstNegative(b, [['qty', 'Quantity']]) || firstNonNumeric(b, [['qty', 'Quantity']]);
  if (bad) return c.json({ error: bad }, 400);
  const qty = num(b.qty);
  if (qty <= 0) return c.json({ error: 'Quantity must be more than 0' }, 400);
  const date = b.date || dhakaDate();
  const now = nowIso();
  const avg = itemPurchaseAvg(u.tenantId, from.id) ?? Math.max(0, num(from.avg_cost));
  const out = tx(() => {
    run(`INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      u.tenantId, from.id, b.from_batch_id || null, 'transfer_out', qty, avg, round2(qty * avg), date, b.notes || null, u.sub, now);
    const r = run(`INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      u.tenantId, to.id, b.to_batch_id || null, 'transfer_in', qty, avg, round2(qty * avg), date, b.notes || null, u.sub, now);
    return r;
  });
  audit(u.tenantId, u.sub, 'transfer', 'stock', out.id, { from: from.name, to: to.name, qty });
  return c.json({ ok: true }, 201);
});

export default inv;
