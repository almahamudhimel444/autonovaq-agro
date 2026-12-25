import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { audit, nowIso, num, dhakaDate, dhakaDay, round2, batchProfit, setting, firstNegative, firstNonNumeric } from '../util.js';
import { canApprove, canSeeMoney } from '../auth.js';
import { itemPurchaseAvg } from './inventory.js';

const batches = new Hono();

const KINDS = ['crop', 'poultry', 'fish', 'hatchery', 'livestock', 'bee', 'silk'];
const PRODUCTION_TYPES = ['milk', 'egg', 'harvest', 'honey', 'cocoon', 'home_use', 'gift'];
const STOCK_USE_TYPES = ['feed', 'fertilizer', 'medicine', 'pesticide', 'use'];
const EXPENSE_TYPES = ['feed', 'fertilizer', 'medicine', 'pesticide', 'vaccine', 'irrigation', 'labour', 'transport', 'insemination', 'breeding', 'other'];
const EVENT_TYPES = ['mortality', 'vaccine', 'medicine', 'weight', 'milk', 'egg', 'feed', 'water_test', 'irrigation', 'fertilizer', 'pesticide', 'sowing', 'harvest', 'insemination', 'calving', 'sampling', 'honey', 'cocoon', 'home_use', 'gift', 'other'];

export function batchAlerts(tenantId, batch) {
  const alerts = [];
  if (!batch) return alerts;
  const start = num(batch.opening_count);
  const deaths = get("SELECT COALESCE(SUM(qty),0) AS v FROM events WHERE tenant_id = ? AND batch_id = ? AND type = 'mortality'", tenantId, batch.id).v;
  const deathPct = start > 0 ? round2((num(deaths) / start) * 100) : 0;
  const threshold = num(setting(tenantId, 'alert_deaths_percent', '5'), 5);
  if (start > 0 && deathPct > threshold) {
    alerts.push({ level: 'high', type: 'mortality', text: `Mortality is ${deathPct}% of opening count (limit ${threshold}%)`, data: { pct: deathPct, limit: threshold } });
  }
  // Production drop: last 3 days average vs previous 7 days average for milk/egg
  for (const kind of ['milk', 'egg']) {
    const days = [];
    for (let i = 0; i < 10; i++) {
      days.push(get("SELECT COALESCE(SUM(qty),0) AS v FROM events WHERE tenant_id = ? AND batch_id = ? AND type = ? AND date = ? AND notes IS NULL", tenantId, batch.id, kind, dhakaDay(-i)).v);
    }
    const recent = (num(days[1]) + num(days[2])) / 2;
    const older = days.slice(3).reduce((a, b) => a + num(b), 0) / 7;
    const limit = num(setting(tenantId, kind === 'milk' ? 'alert_milk_drop_percent' : 'alert_egg_drop_percent', '20'), 20);
    if (older > 0 && recent < older * (1 - limit / 100)) {
      alerts.push({ level: 'medium', type: `${kind}_drop`, text: `${kind === 'milk' ? 'Milk' : 'Egg'} output fell ${round2((1 - recent / older) * 100)}% versus last week`, data: { pct: round2((1 - recent / older) * 100) } });
    }
  }
  const w = get(
    `SELECT MAX(date(date, '+' || withdrawal_days || ' days')) AS until FROM events
      WHERE tenant_id = ? AND batch_id = ? AND type IN ('medicine','vaccine','pesticide') AND withdrawal_days > 0`, tenantId, batch.id);
  if (w?.until && w.until >= dhakaDate()) {
    alerts.push({ level: 'high', type: 'withdrawal', text: `Withdrawal period active until ${w.until}. Sales are blocked.`, data: { until: w.until } });
  }
  return alerts;
}

batches.get('/batches', (c) => {
  const u = c.get('user');
  const kind = c.req.query('kind');
  const status = c.req.query('status');
  let sql = `SELECT b.*, f.name AS farm_name, l.name AS location_name
               FROM batches b JOIN farms f ON f.id = b.farm_id LEFT JOIN locations l ON l.id = b.location_id
              WHERE b.tenant_id = ?`;
  const params = [u.tenantId];
  if (kind) { sql += ' AND b.kind = ?'; params.push(kind); }
  if (status) { sql += ' AND b.status = ?'; params.push(status); }
  sql += ' ORDER BY b.id DESC';
  const rows = all(sql, ...params);
  const money = canSeeMoney(u);
  return c.json(rows.map((b) => {
    const p = money ? batchProfit(u.tenantId, b.id) : null;
    return {
      ...b,
      deaths: get("SELECT COALESCE(SUM(qty),0) AS v FROM events WHERE tenant_id = ? AND batch_id = ? AND type='mortality'", u.tenantId, b.id).v,
      income: p?.income ?? null, expense: p?.expense ?? null, profit: p?.profit ?? null,
      alertCount: batchAlerts(u.tenantId, b).length,
    };
  }));
});

batches.get('/batches/:id', (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const batch = get(
    `SELECT b.*, f.name AS farm_name, l.name AS location_name FROM batches b JOIN farms f ON f.id = b.farm_id
      LEFT JOIN locations l ON l.id = b.location_id WHERE b.id = ? AND b.tenant_id = ?`, id, u.tenantId);
  if (!batch) return c.json({ error: 'Batch not found' }, 404);
  const money = canSeeMoney(u);
  return c.json({
    batch,
    pnl: money ? batchProfit(u.tenantId, id) : null,
    alerts: batchAlerts(u.tenantId, batch),
    events: all('SELECT * FROM events WHERE tenant_id = ? AND batch_id = ? ORDER BY date DESC, id DESC', u.tenantId, id),
    sales: money ? all('SELECT s.*, p.name AS party_name FROM sales s LEFT JOIN parties p ON p.id = s.party_id WHERE s.tenant_id = ? AND s.batch_id = ? ORDER BY s.date DESC', u.tenantId, id) : [],
    transactions: money ? all('SELECT * FROM transactions WHERE tenant_id = ? AND batch_id = ? ORDER BY date DESC, id DESC', u.tenantId, id) : [],
    stock: all(
      `SELECT m.item_id, i.name AS item_name, i.unit, SUM(CASE WHEN m.type IN ('purchase','production','transfer_in','adjustment') THEN m.qty ELSE -m.qty END) AS qty
         FROM stock_movements m JOIN stock_items i ON i.id = m.item_id
        WHERE m.tenant_id = ? AND m.batch_id = ? GROUP BY m.item_id ORDER BY i.name`, u.tenantId, id),
    tasks: all('SELECT * FROM tasks WHERE tenant_id = ? AND batch_id = ? ORDER BY due_date', u.tenantId, id),
    attachments: all("SELECT * FROM attachments WHERE tenant_id = ? AND ref_type = 'batch' AND ref_id = ? ORDER BY id DESC", u.tenantId, id),
  });
});

batches.post('/batches', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!b.name || !b.farm_id || !KINDS.includes(b.kind)) return c.json({ error: 'Name, farm and a valid kind are required' }, 400);
  const BATCH_NUM_FIELDS = [['opening_count', 'Opening count'], ['opening_weight_kg', 'Opening weight'], ['opening_value', 'Opening value']];
  const bad = firstNegative(b, BATCH_NUM_FIELDS) || firstNonNumeric(b, BATCH_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  const farm = get('SELECT id FROM farms WHERE id = ? AND tenant_id = ?', Number(b.farm_id), u.tenantId);
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  const r = run(
    `INSERT INTO batches (tenant_id, farm_id, location_id, name, kind, commodity, category, season, start_date, expected_end, status, opening_count, opening_weight_kg, opening_value, notes, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    u.tenantId, farm.id, b.location_id || null, b.name, b.kind, b.commodity || null, b.category || null, b.season || null,
    b.start_date || dhakaDate(), b.expected_end || null, b.status || 'active', num(b.opening_count), num(b.opening_weight_kg), num(b.opening_value), b.notes || null, nowIso()
  );
  audit(u.tenantId, u.sub, 'create', 'batch', r.id, { name: b.name, kind: b.kind });
  return c.json(get('SELECT * FROM batches WHERE id = ?', r.id), 201);
});

batches.patch('/batches/:id', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM batches WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!row) return c.json({ error: 'Batch not found' }, 404);
  const b = await c.req.json();
  if (row.status === 'closed' && !b.reopen) {
    // Closed batches change only through an approval correction.
    return c.json({ error: 'Batch is closed. Send a correction request through Approvals.' }, 403);
  }
  run(`UPDATE batches SET name=?, commodity=?, category=?, season=?, expected_end=?, status=?, notes=?, end_date=? WHERE id=?`,
    b.name ?? row.name, b.commodity ?? row.commodity, b.category ?? row.category, b.season ?? row.season,
    b.expected_end ?? row.expected_end, b.reopen ? 'active' : row.status, b.notes ?? row.notes, b.reopen ? null : row.end_date, id);
  return c.json(get('SELECT * FROM batches WHERE id = ?', id));
});

batches.post('/batches/:id/close', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const batch = get('SELECT * FROM batches WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!batch) return c.json({ error: 'Batch not found' }, 404);
  if (batch.status === 'closed') return c.json({ error: 'Batch is already closed' }, 400);
  const limit = num(setting(u.tenantId, 'approval_expense_limit', '10000'), 10000);
  // Closing always goes through approval for owner/manager; owner can close directly if no approver needed.
  if (u.role === 'owner') {
    run("UPDATE batches SET status = 'closed', end_date = ? WHERE id = ?", dhakaDate(), id);
    audit(u.tenantId, u.sub, 'close', 'batch', id);
    return c.json({ closed: true });
  }
  const r = run("INSERT INTO approvals (tenant_id, type, title, payload, status, requested_by, created_at) VALUES (?,?,?,?,?,?,?)",
    u.tenantId, 'batch_close', `Close batch: ${batch.name}`, JSON.stringify({ batch_id: id, limit }), 'pending', u.sub, nowIso());
  return c.json({ closed: false, approval_id: r.id }, 202);
});

// ---------- Events (daily operations) ----------
batches.get('/events', (c) => {
  const u = c.get('user');
  const batchId = c.req.query('batch_id');
  const type = c.req.query('type');
  const from = c.req.query('from');
  const to = c.req.query('to');
  let sql = `SELECT e.*, b.name AS batch_name FROM events e LEFT JOIN batches b ON b.id = e.batch_id WHERE e.tenant_id = ?`;
  const p = [u.tenantId];
  if (batchId) { sql += ' AND e.batch_id = ?'; p.push(Number(batchId)); }
  if (type) { sql += ' AND e.type = ?'; p.push(type); }
  if (from) { sql += ' AND e.date >= ?'; p.push(from); }
  if (to) { sql += ' AND e.date <= ?'; p.push(to); }
  sql += ' ORDER BY e.date DESC, e.id DESC LIMIT 500';
  return c.json(all(sql, ...p));
});

batches.post('/events', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!b.type || !b.date) return c.json({ error: 'Event type and date are required' }, 400);
  if (!EVENT_TYPES.includes(b.type)) return c.json({ error: 'Invalid event type' }, 400);
  const batch = b.batch_id ? get('SELECT * FROM batches WHERE id = ? AND tenant_id = ?', Number(b.batch_id), u.tenantId) : null;
  if (b.batch_id && !batch) return c.json({ error: 'Batch not found' }, 404);
  if (batch?.status === 'closed') return c.json({ error: 'Batch is closed. Use a correction through Approvals.' }, 403);
  const bad = firstNegative(b, [['qty', 'Quantity'], ['value', 'Value'], ['withdrawal_days', 'Withdrawal days']])
    || firstNonNumeric(b, [['qty', 'Quantity'], ['value', 'Value'], ['withdrawal_days', 'Withdrawal days']]);
  if (bad) return c.json({ error: bad }, 400);
  const qty = num(b.qty);
  const value = num(b.value);
  // An empty daily entry is not a record: require at least one real value.
  if (qty <= 0 && value <= 0) return c.json({ error: 'Enter a quantity or a value' }, 400);
  const item = b.item_id ? get('SELECT * FROM stock_items WHERE id = ? AND tenant_id = ?', Number(b.item_id), u.tenantId) : null;
  const withdrawalDays = Math.max(0, Math.round(num(b.withdrawal_days)));
  const now = nowIso();

  // Mortality above the tenant threshold goes to the approval inbox.
  if (b.type === 'mortality') {
    const limit = num(setting(u.tenantId, 'approval_death_count', '10'), 10);
    if (qty > limit && !canApprove(u)) {
      const r = run("INSERT INTO approvals (tenant_id, type, title, payload, status, requested_by, created_at) VALUES (?,?,?,?,?,?,?)",
        u.tenantId, 'deaths', `Deaths above limit: ${batch?.name || ''} (${qty})`,
        JSON.stringify({ batch_id: b.batch_id, farm_id: batch?.farm_id, type: b.type, date: b.date, qty, notes: b.notes }), 'pending', u.sub, now);
      return c.json({ approval_id: r.id, pending: true }, 202);
    }
  }

  // Stock consumption cost: the quantity used x average purchase cost.
  const stockUse = !!item && STOCK_USE_TYPES.includes(b.type) && qty > 0;
  const avg = stockUse ? (itemPurchaseAvg(u.tenantId, item.id) ?? Math.max(0, num(item.avg_cost))) : 0;
  const usageCost = stockUse ? round2(qty * avg) : 0;
  // A feed/fertilizer/medicine event with a stock item is expensed at stock cost (never at the entered purchase value).
  // Without a stock item, the entered value is the expense. Usage costs are never counted twice.
  const expenseAmount = stockUse ? usageCost : (EXPENSE_TYPES.includes(b.type) ? value : 0);
  const limit = num(setting(u.tenantId, 'approval_expense_limit', '10000'), 10000);
  const pendingApproval = expenseAmount > limit && expenseAmount > 0 && !canApprove(u);

  const out = tx(() => {
    const e = run(
      `INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, item_id, withdrawal_days, meta, notes, created_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      u.tenantId, batch?.farm_id || null, b.batch_id || null, b.date, b.type, qty, b.unit || null, value,
      item?.id || null, withdrawalDays, b.meta ? JSON.stringify(b.meta) : null, b.notes || null, u.sub, now
    );
    if (!pendingApproval) {
      // Event-driven stock movement: consumption or harvest production.
      if (stockUse) {
        run(`INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, notes, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, item.id, b.batch_id || null, 'use', qty, avg, usageCost, b.date, b.notes || null, u.sub, now);
      }
      if (item && b.type === 'harvest' && qty > 0) {
        run(`INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, notes, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, item.id, b.batch_id || null, 'production', qty, 0, value, b.date, b.notes || null, u.sub, now);
      }
      if (expenseAmount > 0) {
        run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, date, type, category, head, account, amount, qty, unit, notes, ref_type, ref_id, created_by, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          u.tenantId, batch?.farm_id || null, b.batch_id || null, b.date, 'expense', b.type,
          stockUse ? `${item.name} used` : (b.category || b.type), b.account || 'cash', expenseAmount, qty, b.unit || null,
          b.notes || null, 'event', e.id, u.sub, now);
      }
    }
    if (pendingApproval) {
      // Nothing touches the books until approval. The ledger entry is created once, on approval.
      run("INSERT INTO approvals (tenant_id, type, title, payload, status, requested_by, created_at) VALUES (?,?,?,?,?,?,?)",
        u.tenantId, 'expense', `Expense above limit: ${b.type} ৳${expenseAmount}`,
        JSON.stringify({ batch_id: b.batch_id, farm_id: batch?.farm_id, date: b.date, type: 'expense', category: b.type, amount: expenseAmount, account: b.account || 'cash', notes: b.notes || null, item_id: item?.id || null, qty, unit: b.unit || null, event_id: e.id, head: stockUse ? `${item.name} used` : (b.category || b.type) }),
        'pending', u.sub, now);
    }
    return e;
  });
  audit(u.tenantId, u.sub, 'create', 'event', out.id, { type: b.type, qty, value, pending: pendingApproval });
  return c.json({ ...get('SELECT * FROM events WHERE id = ?', out.id), pending: pendingApproval }, pendingApproval ? 202 : 201);
});

batches.delete('/events/:id', (c) => {
  const u = c.get('user');
  if (!['owner', 'manager'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const e = get('SELECT * FROM events WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!e) return c.json({ error: 'Not found' }, 404);
  // An event that already posted a money entry cannot be deleted; correct it instead.
  const linked = get("SELECT id FROM transactions WHERE tenant_id = ? AND ref_type = 'event' AND ref_id = ?", u.tenantId, id);
  if (linked) return c.json({ error: 'This entry has a money record. Reverse the money entry from Accounts instead of deleting the entry.' }, 400);
  run("DELETE FROM events WHERE id = ? AND tenant_id = ?", id, u.tenantId);
  audit(u.tenantId, u.sub, 'delete', 'event', id, { type: e.type });
  return c.json({ ok: true });
});

// ---------- Tasks ("Today" list) ----------
function nextRepeatDate(date, repeat) {
  const d = new Date(date + 'T00:00:00Z');
  if (repeat === 'daily') d.setUTCDate(d.getUTCDate() + 1);
  else if (repeat === 'weekly') d.setUTCDate(d.getUTCDate() + 7);
  else if (repeat === 'monthly') d.setUTCMonth(d.getUTCMonth() + 1);
  else return null;
  return d.toISOString().slice(0, 10);
}

batches.get('/tasks', (c) => {
  const u = c.get('user');
  const from = c.req.query('from');
  const to = c.req.query('to');
  const status = c.req.query('status');
  let sql = `SELECT t.*, b.name AS batch_name, f.name AS farm_name FROM tasks t
             LEFT JOIN batches b ON b.id = t.batch_id LEFT JOIN farms f ON f.id = t.farm_id WHERE t.tenant_id = ?`;
  const p = [u.tenantId];
  if (from) { sql += ' AND t.due_date >= ?'; p.push(from); }
  if (to) { sql += ' AND t.due_date <= ?'; p.push(to); }
  if (status) { sql += ' AND t.status = ?'; p.push(status); }
  sql += ' ORDER BY t.due_date, t.id';
  return c.json(all(sql, ...p));
});

batches.post('/tasks', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!b.title || !b.due_date) return c.json({ error: 'Title and due date are required' }, 400);
  const r = run(
    'INSERT INTO tasks (tenant_id, farm_id, batch_id, title, type, due_date, repeat, status, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    u.tenantId, b.farm_id || null, b.batch_id || null, b.title, b.type || 'other', b.due_date, ['none', 'daily', 'weekly', 'monthly'].includes(b.repeat) ? b.repeat : 'none', 'pending', b.notes || null, u.sub, nowIso()
  );
  return c.json(get('SELECT * FROM tasks WHERE id = ?', r.id), 201);
});

batches.patch('/tasks/:id', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM tasks WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!row) return c.json({ error: 'Task not found' }, 404);
  const b = await c.req.json();
  const done = b.status === 'done' || b.complete === true;
  if (done && row.status !== 'done') {
    run("UPDATE tasks SET status = 'done', done_at = ?, notes = COALESCE(?, notes) WHERE id = ?", nowIso(), b.notes || null, id);
    if (row.repeat !== 'none') {
      const next = nextRepeatDate(row.due_date, row.repeat);
      run('INSERT INTO tasks (tenant_id, farm_id, batch_id, title, type, due_date, repeat, status, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        u.tenantId, row.farm_id, row.batch_id, row.title, row.type, next, row.repeat, 'pending', row.notes, row.created_by, nowIso());
    }
  } else {
    run('UPDATE tasks SET title = ?, type = ?, due_date = ?, notes = ?, status = ? WHERE id = ?',
      b.title ?? row.title, b.type ?? row.type, b.due_date ?? row.due_date, b.notes ?? row.notes, b.status ?? row.status, id);
  }
  return c.json(get('SELECT * FROM tasks WHERE id = ?', id));
});

batches.delete('/tasks/:id', (c) => {
  const u = c.get('user');
  run('DELETE FROM tasks WHERE id = ? AND tenant_id = ?', Number(c.req.param('id')), u.tenantId);
  return c.json({ ok: true });
});

export default batches;
