import { Hono } from 'hono';
import { all, get, run } from '../db.js';
import { audit, nowIso, num, dhakaDate, round2, accountBalances, batchProfit, setting } from '../util.js';
import { canApprove, canSeeMoney } from '../auth.js';

const org = new Hono();

// ---------- Farms ----------
org.get('/farms', (c) => c.json(all('SELECT * FROM farms WHERE tenant_id = ? ORDER BY id', c.get('tenantId'))));

org.post('/farms', async (c) => {
  const u = c.get('user');
  if (!['owner', 'manager'].includes(u.role)) return c.json({ error: 'Only owner or manager can add farms' }, 403);
  const b = await c.req.json();
  if (!b.name) return c.json({ error: 'Farm name is required' }, 400);
  const limit = Number(setting(u.tenantId, 'plan_farms', '2'));
  const count = get('SELECT COUNT(*) AS n FROM farms WHERE tenant_id = ?', u.tenantId).n;
  if (count >= limit) return c.json({ error: `Plan farm limit reached (${limit}). Upgrade the plan to add more farms.` }, 403);
  const r = run(
    'INSERT INTO farms (tenant_id, name, location, total_area, area_unit, owner_name, notes, created_at) VALUES (?,?,?,?,?,?,?,?)',
    u.tenantId, b.name, b.location || null, num(b.total_area), b.area_unit || 'shotok', b.owner_name || null, b.notes || null, nowIso()
  );
  audit(u.tenantId, u.sub, 'create', 'farm', r.id, { name: b.name });
  return c.json(get('SELECT * FROM farms WHERE id = ?', r.id), 201);
});

org.patch('/farms/:id', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM farms WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!row) return c.json({ error: 'Farm not found' }, 404);
  const b = await c.req.json();
  run('UPDATE farms SET name = ?, location = ?, total_area = ?, area_unit = ?, owner_name = ?, notes = ? WHERE id = ?',
    b.name ?? row.name, b.location ?? row.location, b.total_area !== undefined ? num(b.total_area) : row.total_area,
    b.area_unit ?? row.area_unit, b.owner_name ?? row.owner_name, b.notes ?? row.notes, id);
  return c.json(get('SELECT * FROM farms WHERE id = ?', id));
});

// ---------- Locations (plots, ponds, sheds, apiaries) ----------
org.get('/locations', (c) => {
  const farmId = c.req.query('farm_id');
  const rows = farmId
    ? all('SELECT l.*, f.name AS farm_name FROM locations l JOIN farms f ON f.id = l.farm_id WHERE l.tenant_id = ? AND l.farm_id = ? ORDER BY l.id', c.get('tenantId'), Number(farmId))
    : all('SELECT l.*, f.name AS farm_name FROM locations l JOIN farms f ON f.id = l.farm_id WHERE l.tenant_id = ? ORDER BY l.id', c.get('tenantId'));
  return c.json(rows);
});

org.post('/locations', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!b.name || !b.farm_id) return c.json({ error: 'Name and farm are required' }, 400);
  const farm = get('SELECT id FROM farms WHERE id = ? AND tenant_id = ?', Number(b.farm_id), u.tenantId);
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  const r = run(
    'INSERT INTO locations (tenant_id, farm_id, name, kind, size, size_unit, ownership, capacity, capacity_unit, rent_amount, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    u.tenantId, farm.id, b.name, b.kind || 'plot', num(b.size), b.size_unit || 'shotok', b.ownership || 'owned',
    num(b.capacity), b.capacity_unit || null, num(b.rent_amount), b.notes || null, nowIso()
  );
  audit(u.tenantId, u.sub, 'create', 'location', r.id, { name: b.name });
  return c.json(get('SELECT * FROM locations WHERE id = ?', r.id), 201);
});

org.patch('/locations/:id', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM locations WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!row) return c.json({ error: 'Location not found' }, 404);
  const b = await c.req.json();
  run(`UPDATE locations SET name=?, kind=?, size=?, size_unit=?, ownership=?, capacity=?, capacity_unit=?, rent_amount=?, notes=? WHERE id=?`,
    b.name ?? row.name, b.kind ?? row.kind, b.size !== undefined ? num(b.size) : row.size, b.size_unit ?? row.size_unit,
    b.ownership ?? row.ownership, b.capacity !== undefined ? num(b.capacity) : row.capacity, b.capacity_unit ?? row.capacity_unit,
    b.rent_amount !== undefined ? num(b.rent_amount) : row.rent_amount, b.notes ?? row.notes, id);
  return c.json(get('SELECT * FROM locations WHERE id = ?', id));
});

org.delete('/locations/:id', (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const used = get('SELECT COUNT(*) AS n FROM batches WHERE location_id = ? AND tenant_id = ?', id, u.tenantId).n;
  if (used) return c.json({ error: 'Location has batches. Close or move them first.' }, 400);
  run('DELETE FROM locations WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  return c.json({ ok: true });
});

// ---------- Parties (one ledger per party) ----------
org.get('/parties', (c) => {
  const u = c.get('user');
  const rows = all('SELECT * FROM parties WHERE tenant_id = ? ORDER BY id', u.tenantId);
  if (!canSeeMoney(u)) return c.json(rows.map((p) => ({ ...p, balance: null })));
  return c.json(rows.map((p) => ({ ...p, balance: partyBalance(u.tenantId, p.id) })));
});

export function partyBalance(tenantId, partyId) {
  const p = get('SELECT opening_balance FROM parties WHERE id = ? AND tenant_id = ?', partyId, tenantId);
  let bal = num(p?.opening_balance);
  const sales = get('SELECT COALESCE(SUM(total),0) AS t, COALESCE(SUM(paid),0) AS pd FROM sales WHERE tenant_id = ? AND party_id = ?', tenantId, partyId);
  bal += num(sales.t) - num(sales.pd); // buyer owes us
  const pay = get("SELECT COALESCE(SUM(CASE WHEN direction='receive' THEN amount ELSE -amount END),0) AS v FROM payments WHERE tenant_id = ? AND party_id = ? AND loan_id IS NULL", tenantId, partyId);
  bal -= num(pay.v); // received reduces what they owe; paid to supplier makes us owe (negative)
  const exp = get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE tenant_id = ? AND party_id = ? AND type='expense'", tenantId, partyId);
  bal -= num(exp.v); // unpaid supplier purchases
  const loan = get("SELECT COALESCE(SUM(principal),0) AS v FROM loans WHERE tenant_id = ? AND party_id = ? AND kind='loan'", tenantId, partyId);
  bal -= num(loan.v);
  const repaid = get(
    `SELECT COALESCE(SUM(li.principal),0) AS v FROM loan_instalments li JOIN loans l ON l.id = li.loan_id
      WHERE li.tenant_id = ? AND l.party_id = ? AND l.kind = 'loan'`, tenantId, partyId);
  bal += num(repaid.v);
  const dadon = get("SELECT COALESCE(SUM(principal),0) AS v FROM loans WHERE tenant_id = ? AND party_id = ? AND kind='dadon'", tenantId, partyId);
  bal += num(dadon.v); // dadon payable by us
  const dadonPaid = get(
    `SELECT COALESCE(SUM(li.principal),0) AS v FROM loan_instalments li JOIN loans l ON l.id = li.loan_id
      WHERE li.tenant_id = ? AND l.party_id = ? AND l.kind = 'dadon'`, tenantId, partyId);
  bal -= num(dadonPaid.v);
  return round2(bal);
}

org.get('/parties/:id/ledger', (c) => {
  const u = c.get('user');
  if (!canSeeMoney(u)) return c.json({ error: 'No money permission' }, 403);
  const id = Number(c.req.param('id'));
  const party = get('SELECT * FROM parties WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!party) return c.json({ error: 'Party not found' }, 404);
  const lines = [];
  lines.push({ date: null, type: 'opening', desc: 'Opening balance', amount: num(party.opening_balance) });
  for (const s of all('SELECT * FROM sales WHERE tenant_id = ? AND party_id = ? ORDER BY date', u.tenantId, id)) {
    lines.push({ date: s.date, type: 'sale', desc: `Sale #${s.id} ${s.qty} ${s.unit}`, amount: num(s.total) });
    if (num(s.paid)) lines.push({ date: s.date, type: 'payment', desc: `Paid on sale #${s.id}`, amount: -num(s.paid) });
  }
  for (const p of all('SELECT * FROM payments WHERE tenant_id = ? AND party_id = ? AND loan_id IS NULL ORDER BY date', u.tenantId, id)) {
    lines.push({ date: p.date, type: p.direction, desc: p.direction === 'receive' ? 'Payment received' : 'Payment made', amount: p.direction === 'receive' ? -num(p.amount) : num(p.amount) });
  }
  for (const t of all("SELECT * FROM transactions WHERE tenant_id = ? AND party_id = ? AND type='expense' ORDER BY date", u.tenantId, id)) {
    lines.push({ date: t.date, type: 'purchase', desc: t.head || t.category, amount: -num(t.amount) });
  }
  for (const l of all('SELECT * FROM loans WHERE tenant_id = ? AND party_id = ? ORDER BY start_date', u.tenantId, id)) {
    lines.push({ date: l.start_date, type: l.kind, desc: `${l.kind === 'dadon' ? 'Dadon' : 'Loan'} received #${l.id}`, amount: l.kind === 'dadon' ? num(l.principal) : -num(l.principal) });
    for (const i of all('SELECT * FROM loan_instalments WHERE tenant_id = ? AND loan_id = ? ORDER BY date', u.tenantId, l.id)) {
      if (l.kind === 'dadon') lines.push({ date: i.date, type: 'dadon_return', desc: i.notes || 'Dadon adjusted', amount: -num(i.principal) });
      else if (num(i.principal)) lines.push({ date: i.date, type: 'loan_repayment', desc: 'Loan principal repaid', amount: num(i.principal) });
    }
  }
  lines.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  return c.json({ party, balance: partyBalance(u.tenantId, id), lines });
});

org.post('/parties', async (c) => {
  const u = c.get('user');
  if (!['owner', 'manager', 'accountant'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json();
  if (!b.name) return c.json({ error: 'Party name is required' }, 400);
  const r = run(
    'INSERT INTO parties (tenant_id, name, type, phone, address, credit_limit, opening_balance, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    u.tenantId, b.name, b.type || 'buyer', b.phone || null, b.address || null, num(b.credit_limit), num(b.opening_balance), b.notes || null, nowIso()
  );
  audit(u.tenantId, u.sub, 'create', 'party', r.id, { name: b.name });
  return c.json(get('SELECT * FROM parties WHERE id = ?', r.id), 201);
});

org.patch('/parties/:id', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM parties WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!row) return c.json({ error: 'Party not found' }, 404);
  if (!['owner', 'manager', 'accountant'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json();
  run('UPDATE parties SET name=?, type=?, phone=?, address=?, credit_limit=?, notes=? WHERE id=?',
    b.name ?? row.name, b.type ?? row.type, b.phone ?? row.phone, b.address ?? row.address,
    b.credit_limit !== undefined ? num(b.credit_limit) : row.credit_limit, b.notes ?? row.notes, id);
  return c.json(get('SELECT * FROM parties WHERE id = ?', id));
});

// ---------- Settings ----------
org.get('/settings', (c) => {
  const u = c.get('user');
  const out = {};
  for (const r of all('SELECT key, value FROM settings WHERE tenant_id = ?', u.tenantId)) out[r.key] = r.value;
  return c.json(out);
});

org.put('/settings', async (c) => {
  const u = c.get('user');
  if (u.role !== 'owner') return c.json({ error: 'Only the owner can change settings' }, 403);
  const b = await c.req.json();
  const allowed = ['language', 'theme', 'land_unit', 'bigha_shotok', 'mon_kg', 'financial_year_start',
    'alert_deaths_percent', 'alert_milk_drop_percent', 'alert_egg_drop_percent',
    'approval_expense_limit', 'approval_credit_limit', 'approval_death_count',
    'org_name', 'org_phone', 'org_address', 'org_logo', 'current_season'];
  for (const [k, v] of Object.entries(b)) {
    if (allowed.includes(k)) run('INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?,?,?)', u.tenantId, k, v === null ? null : String(v));
  }
  if (b.org_name) run('UPDATE tenants SET name = ? WHERE id = ?', String(b.org_name), u.tenantId);
  audit(u.tenantId, u.sub, 'update_settings', 'settings', null, { keys: Object.keys(b).filter((k) => allowed.includes(k)) });
  return c.json({ ok: true });
});

// ---------- Machinery ----------
org.get('/machinery', (c) => c.json(all('SELECT * FROM machinery WHERE tenant_id = ? ORDER BY id', c.get('tenantId'))));

org.post('/machinery', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!b.name) return c.json({ error: 'Name is required' }, 400);
  const r = run(
    'INSERT INTO machinery (tenant_id, farm_id, name, kind, purchase_price, purchase_date, running_hours, service_due, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    u.tenantId, b.farm_id || null, b.name, b.kind || null, num(b.purchase_price), b.purchase_date || null, num(b.running_hours), b.service_due || null, b.notes || null, nowIso()
  );
  audit(u.tenantId, u.sub, 'create', 'machinery', r.id, { name: b.name });
  return c.json(get('SELECT * FROM machinery WHERE id = ?', r.id), 201);
});

org.patch('/machinery/:id', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM machinery WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!row) return c.json({ error: 'Not found' }, 404);
  const b = await c.req.json();
  run('UPDATE machinery SET name=?, kind=?, running_hours=?, service_due=?, notes=? WHERE id=?',
    b.name ?? row.name, b.kind ?? row.kind, b.running_hours !== undefined ? num(b.running_hours) : row.running_hours,
    b.service_due ?? row.service_due, b.notes ?? row.notes, id);
  return c.json(get('SELECT * FROM machinery WHERE id = ?', id));
});

// ---------- Attachments (dated photos & documents; R2-ready URL links) ----------
org.get('/attachments', (c) => {
  const refType = c.req.query('ref_type');
  const refId = c.req.query('ref_id');
  if (refType && refId) {
    return c.json(all('SELECT * FROM attachments WHERE tenant_id = ? AND ref_type = ? AND ref_id = ? ORDER BY id DESC', c.get('tenantId'), refType, Number(refId)));
  }
  return c.json(all('SELECT * FROM attachments WHERE tenant_id = ? ORDER BY id DESC LIMIT 100', c.get('tenantId')));
});

org.post('/attachments', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!b.url || !b.ref_type) return c.json({ error: 'A file URL and a linked record are required' }, 400);
  const r = run('INSERT INTO attachments (tenant_id, ref_type, ref_id, url, caption, date, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)',
    u.tenantId, b.ref_type, b.ref_id || null, b.url, b.caption || null, b.date || dhakaDate(), u.sub, nowIso());
  return c.json(get('SELECT * FROM attachments WHERE id = ?', r.id), 201);
});

// ---------- Notices ----------
org.get('/notices', (c) => {
  const u = c.get('user');
  return c.json(all(
    `SELECT n.*, u.name AS author, (SELECT COUNT(*) FROM notice_reads r WHERE r.notice_id = n.id AND r.user_id = ?) AS is_read
       FROM notices n LEFT JOIN users u ON u.id = n.created_by WHERE n.tenant_id = ? ORDER BY n.id DESC`, u.sub, u.tenantId));
});

org.post('/notices', async (c) => {
  const u = c.get('user');
  if (!['owner', 'manager'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json();
  if (!b.title) return c.json({ error: 'Title is required' }, 400);
  const r = run('INSERT INTO notices (tenant_id, title, body, audience, created_by, created_at) VALUES (?,?,?,?,?,?)',
    u.tenantId, b.title, b.body || null, b.audience || 'all', u.sub, nowIso());
  audit(u.tenantId, u.sub, 'create', 'notice', r.id, { title: b.title });
  return c.json(get('SELECT * FROM notices WHERE id = ?', r.id), 201);
});

org.post('/notices/:id/read', (c) => {
  const u = c.get('user');
  run('INSERT OR REPLACE INTO notice_reads (notice_id, user_id, read_at) VALUES (?,?,?)', Number(c.req.param('id')), u.sub, nowIso());
  return c.json({ ok: true });
});

org.delete('/notices/:id', (c) => {
  const u = c.get('user');
  if (!['owner', 'manager'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  run('DELETE FROM notices WHERE id = ? AND tenant_id = ?', Number(c.req.param('id')), u.tenantId);
  return c.json({ ok: true });
});

export default org;
