import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { audit, nowIso, num, dhakaDate, round2, accountBalances, batchProfit, setting, firstNegative, firstNonNumeric, validPhoneOrEmpty, isBdPhone } from '../util.js';
import { canApprove, canSeeMoney } from '../auth.js';

const org = new Hono();

const OWNERSHIP = ['owned', 'leased', 'borga'];
const LOC_KINDS = ['plot', 'pond', 'shed', 'apiary', 'shed_silk', 'house'];
const PARTY_TYPES = ['buyer', 'supplier', 'arotdar', 'lender', 'partner', 'worker'];
const MACHINE_LOG_TYPES = ['repair', 'fuel', 'service', 'usage'];

// ---------- Farms ----------
org.get('/farms', (c) => c.json(all('SELECT * FROM farms WHERE tenant_id = ? ORDER BY id', c.get('tenantId'))));

org.post('/farms', async (c) => {
  const u = c.get('user');
  if (!['owner', 'manager'].includes(u.role)) return c.json({ error: 'Only owner or manager can add farms' }, 403);
  const b = await c.req.json();
  if (!b.name || !String(b.name).trim()) return c.json({ error: 'Farm name is required' }, 400);
  const bad = firstNegative(b, [['total_area', 'Total area']]) || firstNonNumeric(b, [['total_area', 'Total area']]);
  if (bad) return c.json({ error: bad }, 400);
  const limit = Number(setting(u.tenantId, 'plan_farms', '2'));
  const count = get('SELECT COUNT(*) AS n FROM farms WHERE tenant_id = ?', u.tenantId).n;
  if (count >= limit) return c.json({ error: `Plan farm limit reached (${limit}). Upgrade the plan to add more farms.` }, 403);
  const r = run(
    'INSERT INTO farms (tenant_id, name, location, total_area, area_unit, owner_name, notes, created_at) VALUES (?,?,?,?,?,?,?,?)',
    u.tenantId, String(b.name).trim(), b.location || null, num(b.total_area), b.area_unit || 'shotok', b.owner_name || null, b.notes || null, nowIso()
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
  if (b.name !== undefined && !String(b.name).trim()) return c.json({ error: 'Farm name is required' }, 400);
  const bad = firstNegative(b, [['total_area', 'Total area']]) || firstNonNumeric(b, [['total_area', 'Total area']]);
  if (bad) return c.json({ error: bad }, 400);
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

const LOC_NUM_FIELDS = [['size', 'Size'], ['capacity', 'Capacity'], ['rent_amount', 'Rent']];

org.post('/locations', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!b.name || !b.farm_id) return c.json({ error: 'Name and farm are required' }, 400);
  const farm = get('SELECT id FROM farms WHERE id = ? AND tenant_id = ?', Number(b.farm_id), u.tenantId);
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  const bad = firstNegative(b, LOC_NUM_FIELDS) || firstNonNumeric(b, LOC_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  if (b.kind && !LOC_KINDS.includes(b.kind)) return c.json({ error: 'Invalid place kind' }, 400);
  if (b.ownership && !OWNERSHIP.includes(b.ownership)) return c.json({ error: 'Invalid ownership' }, 400);
  const r = run(
    'INSERT INTO locations (tenant_id, farm_id, name, kind, size, size_unit, ownership, capacity, capacity_unit, rent_amount, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    u.tenantId, farm.id, String(b.name).trim(), b.kind || 'plot', num(b.size), b.size_unit || 'shotok', b.ownership || 'owned',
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
  const bad = firstNegative(b, LOC_NUM_FIELDS) || firstNonNumeric(b, LOC_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  if (b.kind && !LOC_KINDS.includes(b.kind)) return c.json({ error: 'Invalid place kind' }, 400);
  if (b.ownership && !OWNERSHIP.includes(b.ownership)) return c.json({ error: 'Invalid ownership' }, 400);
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
// Sign convention (one rule everywhere, including Loans and Accounts):
//   positive balance = the party owes us (receivable)
//   negative balance = we owe the party (payable) — unpaid credit sales, loans we took, dadon we received.
// A dadon is an advance received against future produce, so it is a LIABILITY: we owe the giver.
org.get('/parties', (c) => {
  const u = c.get('user');
  const rows = all('SELECT * FROM parties WHERE tenant_id = ? AND deleted_at IS NULL ORDER BY id', u.tenantId);
  if (!canSeeMoney(u)) return c.json(rows.map((p) => ({ ...p, balance: null })));
  return c.json(rows.map((p) => ({ ...p, balance: partyBalance(u.tenantId, p.id) })));
});

export function partyBalance(tenantId, partyId) {
  const p = get('SELECT opening_balance FROM parties WHERE id = ? AND tenant_id = ?', partyId, tenantId);
  let bal = num(p?.opening_balance);
  // Sales: the buyer owes the unpaid part of every live sale.
  const sales = get('SELECT COALESCE(SUM(total),0) AS t, COALESCE(SUM(paid),0) AS pd FROM sales WHERE tenant_id = ? AND party_id = ? AND deleted_at IS NULL', tenantId, partyId);
  bal += num(sales.t) - num(sales.pd);
  // Payments not linked to a sale: money received reduces the balance, money paid increases it (we owe more).
  // A payment linked to a sale is already inside sales.paid, so it is never counted twice.
  const pay = get("SELECT COALESCE(SUM(CASE WHEN direction='receive' THEN amount ELSE -amount END),0) AS v FROM payments WHERE tenant_id = ? AND party_id = ? AND loan_id IS NULL AND sale_id IS NULL", tenantId, partyId);
  bal -= num(pay.v);
  // Loans we took from this party are a liability. Repaid principal moves the balance back toward zero.
  const loan = get("SELECT COALESCE(SUM(principal),0) AS v FROM loans WHERE tenant_id = ? AND party_id = ? AND kind='loan'", tenantId, partyId);
  bal -= num(loan.v);
  const repaid = get(
    `SELECT COALESCE(SUM(li.principal),0) AS v FROM loan_instalments li JOIN loans l ON l.id = li.loan_id
      WHERE li.tenant_id = ? AND l.party_id = ? AND l.kind = 'loan'`, tenantId, partyId);
  bal += num(repaid.v);
  // Dadon received is a liability too. Produce delivered or money returned moves the balance back toward zero.
  const dadon = get("SELECT COALESCE(SUM(principal),0) AS v FROM loans WHERE tenant_id = ? AND party_id = ? AND kind='dadon'", tenantId, partyId);
  bal -= num(dadon.v);
  const dadonReturned = get(
    `SELECT COALESCE(SUM(li.principal),0) AS v FROM loan_instalments li JOIN loans l ON l.id = li.loan_id
      WHERE li.tenant_id = ? AND l.party_id = ? AND l.kind = 'dadon'`, tenantId, partyId);
  bal += num(dadonReturned.v);
  return round2(bal);
}

// Single source of truth for receivables and payables (Dashboard, Accounts, Parties, Reports use this).
export function receivablesSummary(tenantId) {
  let receivables = 0;
  let payables = 0;
  for (const p of all('SELECT id FROM parties WHERE tenant_id = ? AND deleted_at IS NULL', tenantId)) {
    const bal = partyBalance(tenantId, p.id);
    if (bal > 0) receivables += bal;
    else payables += -bal;
  }
  return { receivables: round2(receivables), payables: round2(payables) };
}

org.get('/parties/:id/ledger', (c) => {
  const u = c.get('user');
  if (!canSeeMoney(u)) return c.json({ error: 'No money permission' }, 403);
  const id = Number(c.req.param('id'));
  const party = get('SELECT * FROM parties WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!party) return c.json({ error: 'Party not found' }, 404);
  const lines = [];
  lines.push({ date: null, type: 'opening', desc: 'Opening balance', amount: num(party.opening_balance) });
  for (const s of all('SELECT * FROM sales WHERE tenant_id = ? AND party_id = ? AND deleted_at IS NULL ORDER BY date', u.tenantId, id)) {
    lines.push({ date: s.date, type: 'sale', desc: `Sale #${s.id} ${s.qty} ${s.unit}${s.notes ? ' — ' + s.notes : ''}`, amount: num(s.total) });
    if (num(s.paid)) lines.push({ date: s.date, type: 'payment', desc: `Paid on sale #${s.id}`, amount: -num(s.paid) });
  }
  for (const p of all('SELECT * FROM payments WHERE tenant_id = ? AND party_id = ? AND loan_id IS NULL AND sale_id IS NULL ORDER BY date', u.tenantId, id)) {
    lines.push({ date: p.date, type: p.direction, desc: p.direction === 'receive' ? 'Payment received' : 'Payment made', amount: p.direction === 'receive' ? -num(p.amount) : num(p.amount) });
  }
  for (const l of all('SELECT * FROM loans WHERE tenant_id = ? AND party_id = ? ORDER BY start_date', u.tenantId, id)) {
    lines.push({ date: l.start_date, type: l.kind, desc: `${l.kind === 'dadon' ? 'Dadon' : 'Loan'} received #${l.id}`, amount: -num(l.principal) });
    for (const i of all('SELECT * FROM loan_instalments WHERE tenant_id = ? AND loan_id = ? ORDER BY date', u.tenantId, l.id)) {
      if (l.kind === 'dadon') lines.push({ date: i.date, type: 'dadon_return', desc: i.notes || 'Dadon adjusted', amount: num(i.principal) });
      else if (num(i.principal)) lines.push({ date: i.date, type: 'loan_repayment', desc: 'Loan principal repaid', amount: num(i.principal) });
    }
  }
  lines.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  return c.json({ party, balance: partyBalance(u.tenantId, id), lines });
});

const PARTY_NUM_FIELDS = [['credit_limit', 'Credit limit'], ['opening_balance', 'Opening balance']];

org.post('/parties', async (c) => {
  const u = c.get('user');
  if (!['owner', 'manager', 'accountant'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json();
  if (!b.name || !String(b.name).trim()) return c.json({ error: 'Party name is required' }, 400);
  if (b.type && !PARTY_TYPES.includes(b.type)) return c.json({ error: 'Invalid party type' }, 400);
  if (!validPhoneOrEmpty(b.phone)) return c.json({ error: 'Phone must be a valid Bangladeshi mobile number (e.g. 01712345678)' }, 400);
  const bad = firstNegative(b, PARTY_NUM_FIELDS) || firstNonNumeric(b, PARTY_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  const r = run(
    'INSERT INTO parties (tenant_id, name, type, phone, address, credit_limit, opening_balance, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    u.tenantId, String(b.name).trim(), b.type || 'buyer', b.phone ? String(b.phone).trim() : null, b.address || null,
    num(b.credit_limit), num(b.opening_balance), b.notes || null, nowIso()
  );
  audit(u.tenantId, u.sub, 'create', 'party', r.id, { name: b.name });
  return c.json({ ...get('SELECT * FROM parties WHERE id = ?', r.id), balance: partyBalance(u.tenantId, r.id) }, 201);
});

org.patch('/parties/:id', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM parties WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', id, u.tenantId);
  if (!row) return c.json({ error: 'Party not found' }, 404);
  if (!['owner', 'manager', 'accountant'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json();
  if (b.name !== undefined && !String(b.name).trim()) return c.json({ error: 'Party name is required' }, 400);
  if (b.type && !PARTY_TYPES.includes(b.type)) return c.json({ error: 'Invalid party type' }, 400);
  if (!validPhoneOrEmpty(b.phone)) return c.json({ error: 'Phone must be a valid Bangladeshi mobile number (e.g. 01712345678)' }, 400);
  const bad = firstNegative(b, PARTY_NUM_FIELDS) || firstNonNumeric(b, PARTY_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  run('UPDATE parties SET name=?, type=?, phone=?, address=?, credit_limit=?, opening_balance=?, notes=? WHERE id=?',
    b.name ?? row.name, b.type ?? row.type, b.phone ?? row.phone, b.address ?? row.address,
    b.credit_limit !== undefined ? num(b.credit_limit) : row.credit_limit,
    b.opening_balance !== undefined ? num(b.opening_balance) : row.opening_balance,
    b.notes ?? row.notes, id);
  return c.json({ ...get('SELECT * FROM parties WHERE id = ?', id), balance: partyBalance(u.tenantId, id) });
});

// Soft delete: the party stays in the database for old ledgers, but leaves the lists.
org.delete('/parties/:id', async (c) => {
  const u = c.get('user');
  if (!['owner', 'manager', 'accountant'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM parties WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', id, u.tenantId);
  if (!row) return c.json({ error: 'Party not found' }, 404);
  const bal = partyBalance(u.tenantId, id);
  if (Math.abs(bal) >= 0.01) return c.json({ error: 'Settle the balance before deleting this party' }, 400);
  run('UPDATE parties SET deleted_at = ? WHERE id = ? AND tenant_id = ?', nowIso(), id, u.tenantId);
  audit(u.tenantId, u.sub, 'delete', 'party', id, { name: row.name });
  return c.json({ ok: true });
});

// ---------- Settings ----------
org.get('/settings', (c) => {
  const u = c.get('user');
  const out = {};
  for (const r of all('SELECT key, value FROM settings WHERE tenant_id = ?', u.tenantId)) out[r.key] = r.value;
  // Organisation profile falls back to the tenant record so the form never opens blank.
  const t = get('SELECT name, phone FROM tenants WHERE id = ?', u.tenantId);
  if ((out.org_name === undefined || out.org_name === null || out.org_name === '') && t) out.org_name = t.name;
  if ((out.org_phone === undefined || out.org_phone === null || out.org_phone === '') && t && t.phone) out.org_phone = t.phone;
  out.language = out.language || 'bn';
  return c.json(out);
});

const SETTING_NUM_FIELDS = [
  ['alert_deaths_percent', 'Death alert %'], ['alert_milk_drop_percent', 'Milk drop alert %'],
  ['alert_egg_drop_percent', 'Egg drop alert %'], ['approval_expense_limit', 'Expense approval limit'],
  ['approval_credit_limit', 'Credit sale limit'], ['approval_death_count', 'Death approval count'],
  ['bigha_shotok', 'Shotok per bigha'], ['mon_kg', 'Kg per mon'],
];

org.put('/settings', async (c) => {
  const u = c.get('user');
  if (u.role !== 'owner') return c.json({ error: 'Only the owner can change settings' }, 403);
  const b = await c.req.json();
  const allowed = ['language', 'theme', 'land_unit', 'bigha_shotok', 'mon_kg', 'financial_year_start',
    'alert_deaths_percent', 'alert_milk_drop_percent', 'alert_egg_drop_percent',
    'approval_expense_limit', 'approval_credit_limit', 'approval_death_count',
    'org_name', 'org_phone', 'org_address', 'org_logo', 'current_season'];
  if (b.org_name !== undefined && !String(b.org_name).trim()) return c.json({ error: 'Organisation name cannot be blank' }, 400);
  if (b.language !== undefined && !['bn', 'en'].includes(b.language)) return c.json({ error: 'Language must be bn or en' }, 400);
  if (b.financial_year_start !== undefined && b.financial_year_start !== '') {
    const m = Number(b.financial_year_start);
    if (!Number.isFinite(m) || m < 1 || m > 12) return c.json({ error: 'Financial year start month must be 1 to 12' }, 400);
  }
  if (b.bigha_shotok !== undefined && b.bigha_shotok !== '' && Number(b.bigha_shotok) <= 0) return c.json({ error: 'Shotok per bigha must be more than 0' }, 400);
  if (b.mon_kg !== undefined && b.mon_kg !== '' && Number(b.mon_kg) <= 0) return c.json({ error: 'Kg per mon must be more than 0' }, 400);
  const bad = firstNegative(b, SETTING_NUM_FIELDS) || firstNonNumeric(b, SETTING_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  for (const [k, v] of Object.entries(b)) {
    if (allowed.includes(k)) run('INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?,?,?)', u.tenantId, k, v === null ? null : String(v));
  }
  if (b.org_name !== undefined) run('UPDATE tenants SET name = ? WHERE id = ?', String(b.org_name).trim(), u.tenantId);
  if (b.org_phone !== undefined) run('UPDATE tenants SET phone = ? WHERE id = ?', b.org_phone ? String(b.org_phone).trim() : null, u.tenantId);
  audit(u.tenantId, u.sub, 'update_settings', 'settings', null, { keys: Object.keys(b).filter((k) => allowed.includes(k)) });
  return c.json({ ok: true });
});

// ---------- Machinery ----------
org.get('/machinery', (c) => c.json(all('SELECT * FROM machinery WHERE tenant_id = ? AND deleted_at IS NULL ORDER BY id', c.get('tenantId'))));

const MACHINE_NUM_FIELDS = [['purchase_price', 'Purchase price'], ['running_hours', 'Running hours']];

org.post('/machinery', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  if (!b.name || !String(b.name).trim()) return c.json({ error: 'Name is required' }, 400);
  const bad = firstNegative(b, MACHINE_NUM_FIELDS) || firstNonNumeric(b, MACHINE_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  const r = run(
    'INSERT INTO machinery (tenant_id, farm_id, name, kind, purchase_price, purchase_date, running_hours, service_due, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    u.tenantId, b.farm_id || null, String(b.name).trim(), b.kind || null, num(b.purchase_price), b.purchase_date || null,
    num(b.running_hours), b.service_due || null, b.notes || null, nowIso()
  );
  audit(u.tenantId, u.sub, 'create', 'machinery', r.id, { name: b.name });
  return c.json(get('SELECT * FROM machinery WHERE id = ?', r.id), 201);
});

org.patch('/machinery/:id', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM machinery WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', id, u.tenantId);
  if (!row) return c.json({ error: 'Not found' }, 404);
  const b = await c.req.json();
  const bad = firstNegative(b, MACHINE_NUM_FIELDS) || firstNonNumeric(b, MACHINE_NUM_FIELDS);
  if (bad) return c.json({ error: bad }, 400);
  run('UPDATE machinery SET name=?, kind=?, farm_id=?, purchase_price=?, purchase_date=?, running_hours=?, service_due=?, notes=? WHERE id=?',
    b.name ?? row.name, b.kind ?? row.kind, b.farm_id !== undefined ? (b.farm_id || null) : row.farm_id,
    b.purchase_price !== undefined ? num(b.purchase_price) : row.purchase_price,
    b.purchase_date ?? row.purchase_date, b.running_hours !== undefined ? num(b.running_hours) : row.running_hours,
    b.service_due ?? row.service_due, b.notes ?? row.notes, id);
  return c.json(get('SELECT * FROM machinery WHERE id = ?', id));
});

org.delete('/machinery/:id', (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM machinery WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', id, u.tenantId);
  if (!row) return c.json({ error: 'Not found' }, 404);
  run('UPDATE machinery SET deleted_at = ? WHERE id = ? AND tenant_id = ?', nowIso(), id, u.tenantId);
  audit(u.tenantId, u.sub, 'delete', 'machinery', id, { name: row.name });
  return c.json({ ok: true });
});

// Machine logs: repair, fuel, service and hourly usage. A cost log also posts one expense entry.
org.get('/machinery/:id/logs', (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const m = get('SELECT * FROM machinery WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!m) return c.json({ error: 'Not found' }, 404);
  return c.json(all('SELECT * FROM machinery_logs WHERE tenant_id = ? AND machinery_id = ? ORDER BY date DESC, id DESC', u.tenantId, id));
});

org.post('/machinery/:id/logs', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const m = get('SELECT * FROM machinery WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', id, u.tenantId);
  if (!m) return c.json({ error: 'Not found' }, 404);
  const b = await c.req.json();
  if (!MACHINE_LOG_TYPES.includes(b.type)) return c.json({ error: 'Invalid log type' }, 400);
  const bad = firstNegative(b, [['hours', 'Hours'], ['cost', 'Cost']]) || firstNonNumeric(b, [['hours', 'Hours'], ['cost', 'Cost']]);
  if (bad) return c.json({ error: bad }, 400);
  const hours = num(b.hours);
  const cost = num(b.cost);
  const date = b.date || dhakaDate();
  const now = nowIso();
  const out = tx(() => {
    const log = run(
      'INSERT INTO machinery_logs (tenant_id, machinery_id, date, type, hours, cost, account, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      u.tenantId, id, date, b.type, hours, cost, b.account || 'cash', b.notes || null, u.sub, now
    );
    if (b.type === 'usage' && hours > 0) {
      run('UPDATE machinery SET running_hours = COALESCE(running_hours, 0) + ? WHERE id = ?', hours, id);
    }
    if (cost > 0) {
      const category = b.type === 'repair' ? 'machinery_repair' : b.type === 'fuel' ? 'fuel' : b.type === 'service' ? 'machinery_service' : 'machinery';
      run(`INSERT INTO transactions (tenant_id, farm_id, date, type, category, head, account, amount, notes, ref_type, ref_id, created_by, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.tenantId, m.farm_id || null, date, 'expense', category, `${m.name} — ${b.type}`, b.account || 'cash', cost,
        b.notes || null, 'machinery_log', log.id, u.sub, now);
    }
    return log;
  });
  audit(u.tenantId, u.sub, 'create', 'machinery_log', out.id, { machinery: m.name, type: b.type, hours, cost });
  return c.json(get('SELECT * FROM machinery_logs WHERE id = ?', out.id), 201);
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
       FROM notices n LEFT JOIN users u ON u.id = n.created_by WHERE n.tenant_id = ? AND n.deleted_at IS NULL ORDER BY n.id DESC`, u.sub, u.tenantId));
});

org.post('/notices', async (c) => {
  const u = c.get('user');
  if (!['owner', 'manager'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json();
  if (!b.title || !String(b.title).trim()) return c.json({ error: 'Title is required' }, 400);
  const r = run('INSERT INTO notices (tenant_id, title, body, audience, created_by, created_at) VALUES (?,?,?,?,?,?)',
    u.tenantId, String(b.title).trim(), b.body || null, b.audience || 'all', u.sub, nowIso());
  audit(u.tenantId, u.sub, 'create', 'notice', r.id, { title: b.title });
  return c.json(get('SELECT * FROM notices WHERE id = ?', r.id), 201);
});

org.patch('/notices/:id', async (c) => {
  const u = c.get('user');
  if (!['owner', 'manager'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM notices WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', id, u.tenantId);
  if (!row) return c.json({ error: 'Notice not found' }, 404);
  const b = await c.req.json();
  if (b.title !== undefined && !String(b.title).trim()) return c.json({ error: 'Title is required' }, 400);
  run('UPDATE notices SET title = ?, body = ?, audience = ? WHERE id = ? AND tenant_id = ?',
    b.title ?? row.title, b.body ?? row.body, b.audience ?? row.audience, id, u.tenantId);
  audit(u.tenantId, u.sub, 'update', 'notice', id, { title: b.title ?? row.title });
  return c.json(get('SELECT * FROM notices WHERE id = ?', id));
});

org.post('/notices/:id/read', (c) => {
  const u = c.get('user');
  run('INSERT OR REPLACE INTO notice_reads (notice_id, user_id, read_at) VALUES (?,?,?)', Number(c.req.param('id')), u.sub, nowIso());
  return c.json({ ok: true });
});

org.delete('/notices/:id', (c) => {
  const u = c.get('user');
  if (!['owner', 'manager'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  run('UPDATE notices SET deleted_at = ? WHERE id = ? AND tenant_id = ?', nowIso(), Number(c.req.param('id')), u.tenantId);
  return c.json({ ok: true });
});

export default org;
