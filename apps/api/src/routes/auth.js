import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { issueToken, hashPassword, checkPassword, requireAuth, canSeeMoney } from '../auth.js';
import { nowIso, audit, dhakaDate, num, validPhoneOrEmpty } from '../util.js';

const auth = new Hono();

const DEFAULT_SETTINGS = {
  language: 'bn',
  theme: 'light',
  land_unit: 'shotok',
  bigha_shotok: '33',
  mon_kg: '40',
  financial_year_start: '07',
  alert_deaths_percent: '5',
  alert_milk_drop_percent: '20',
  alert_egg_drop_percent: '20',
  approval_expense_limit: '10000',
  approval_credit_limit: '5000',
  approval_death_count: '10',
  plan: 'trial',
  plan_farms: '2',
  plan_users: '5',
};

function writeDefaults(tenantId) {
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    run('INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?,?,?)', tenantId, k, v);
  }
}

auth.post('/auth/register', async (c) => {
  const b = await c.req.json();
  const orgName = String(b.orgName || b.name || '').trim();
  const ownerName = String(b.ownerName || b.name || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const password = String(b.password || '');
  const phone = String(b.phone || '').trim();
  if (!orgName || !email || password.length < 6) {
    return c.json({ error: 'Farm organisation name, email and a password of at least 6 characters are required' }, 400);
  }
  if (!validPhoneOrEmpty(phone)) return c.json({ error: 'Phone must be a valid Bangladeshi mobile number (e.g. 01712345678)' }, 400);
  if (get('SELECT id FROM users WHERE email = ?', email)) return c.json({ error: 'Email already registered' }, 409);
  const now = nowIso();
  const trialEnds = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const out = tx(() => {
    const t = run(
      'INSERT INTO tenants (name, phone, email, plan, status, trial_ends_at, created_at) VALUES (?,?,?,?,?,?,?)',
      orgName, phone, email, 'trial', 'active', trialEnds, now
    );
    const u = run(
      'INSERT INTO users (tenant_id, name, email, phone, password_hash, role, can_money, can_approve, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      t.id, ownerName || orgName, email, phone, hashPassword(password), 'owner', 1, 1, now
    );
    writeDefaults(t.id);
    audit(t.id, u.id, 'register', 'tenant', t.id, { orgName });
    return { tenantId: t.id, userId: u.id };
  });
  const user = get('SELECT id, tenant_id, name, email, role FROM users WHERE id = ?', out.userId);
  const token = await issueToken(user);
  const tenant = get('SELECT * FROM tenants WHERE id = ?', out.tenantId);
  return c.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, tenantId: user.tenant_id }, tenant }, 201);
});

auth.post('/auth/login', async (c) => {
  const b = await c.req.json();
  const email = String(b.email || '').trim().toLowerCase();
  const user = get('SELECT * FROM users WHERE email = ?', email);
  if (!user || !user.active || !checkPassword(String(b.password || ''), user.password_hash)) {
    return c.json({ error: 'Email or password is wrong' }, 401);
  }
  run('INSERT INTO login_history (user_id, tenant_id, email, ip, created_at) VALUES (?,?,?,?,?)',
    user.id, user.tenant_id, user.email, c.req.header('x-forwarded-for') || '', nowIso());
  const token = await issueToken(user);
  const tenant = user.tenant_id ? get('SELECT * FROM tenants WHERE id = ?', user.tenant_id) : null;
  return c.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, tenantId: user.tenant_id, canMoney: canSeeMoney({ sub: user.id, role: user.role }), canApprove: Number(user.can_approve) === 1 || user.role === 'owner', farmIds: user.farm_ids },
    tenant,
  });
});

// Everything below needs a session
const secured = new Hono();
secured.use('*', requireAuth);

secured.get('/auth/me', (c) => {
  const u = c.get('user');
  const user = get('SELECT id, tenant_id, name, email, phone, role, farm_ids, can_money, can_approve FROM users WHERE id = ?', u.sub);
  if (!user) return c.json({ error: 'User not found' }, 404);
  const tenant = user.tenant_id ? get('SELECT * FROM tenants WHERE id = ?', user.tenant_id) : null;
  const settings = {};
  if (user.tenant_id) {
    for (const r of all('SELECT key, value FROM settings WHERE tenant_id = ?', user.tenant_id)) settings[r.key] = r.value;
  }
  return c.json({
    user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, tenantId: user.tenant_id, farmIds: user.farm_ids, canMoney: canSeeMoney(u), canApprove: Number(user.can_approve) === 1 || user.role === 'owner' },
    tenant,
    settings,
  });
});

secured.post('/auth/change-password', async (c) => {
  const u = c.get('user');
  const b = await c.req.json();
  const user = get('SELECT * FROM users WHERE id = ?', u.sub);
  if (!user || !checkPassword(String(b.currentPassword || ''), user.password_hash)) {
    return c.json({ error: 'Current password is wrong' }, 400);
  }
  if (String(b.newPassword || '').length < 6) return c.json({ error: 'New password must be at least 6 characters' }, 400);
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(String(b.newPassword)), u.sub);
  audit(u.tenantId, u.sub, 'change_password', 'user', u.sub);
  return c.json({ ok: true });
});

// Tenant users (owner manages; manager can view)
secured.get('/users', (c) => {
  const u = c.get('user');
  if (!u.tenantId) return c.json([]);
  return c.json(all('SELECT id, name, email, phone, role, farm_ids, can_money, can_approve, active, created_at FROM users WHERE tenant_id = ? ORDER BY id', u.tenantId));
});

secured.post('/users', async (c) => {
  const u = c.get('user');
  if (u.role !== 'owner') return c.json({ error: 'Only the farm owner can manage users' }, 403);
  const b = await c.req.json();
  const email = String(b.email || '').trim().toLowerCase();
  if (!b.name || !email || String(b.password || '').length < 6) return c.json({ error: 'Name, email and password (6+ characters) are required' }, 400);
  if (get('SELECT id FROM users WHERE email = ?', email)) return c.json({ error: 'Email already used' }, 409);
  if (!validPhoneOrEmpty(b.phone)) return c.json({ error: 'Phone must be a valid Bangladeshi mobile number (e.g. 01712345678)' }, 400);
  const limit = num(get("SELECT value FROM settings WHERE tenant_id = ? AND key = 'plan_users'", u.tenantId)?.value, 5);
  const count = get('SELECT COUNT(*) AS n FROM users WHERE tenant_id = ? AND active = 1', u.tenantId).n;
  if (count >= limit) return c.json({ error: `Plan user limit reached (${limit}). Upgrade the plan to add more users.` }, 403);
  const role = ['manager', 'accountant', 'worker'].includes(b.role) ? b.role : 'worker';
  const r = run(
    'INSERT INTO users (tenant_id, name, email, phone, password_hash, role, farm_ids, can_money, can_approve, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,1,?)',
    u.tenantId, String(b.name).trim(), email, b.phone || null, hashPassword(String(b.password)), role,
    b.farm_ids || null, role === 'manager' && b.can_money ? 1 : 0, b.can_approve ? 1 : 0, nowIso()
  );
  audit(u.tenantId, u.sub, 'create_user', 'user', r.id, { email, role });
  return c.json(get('SELECT id, name, email, phone, role, farm_ids, can_money, can_approve, active FROM users WHERE id = ?', r.id), 201);
});

secured.patch('/users/:id', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const target = get('SELECT * FROM users WHERE id = ? AND tenant_id = ?', id, u.tenantId);
  if (!target) return c.json({ error: 'User not found' }, 404);
  if (u.role !== 'owner' && u.sub !== id) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json();
  if (!validPhoneOrEmpty(b.phone)) return c.json({ error: 'Phone must be a valid Bangladeshi mobile number (e.g. 01712345678)' }, 400);
  const fields = [];
  const vals = [];
  if (u.role === 'owner') {
    if (b.name !== undefined) { fields.push('name = ?'); vals.push(b.name); }
    if (b.phone !== undefined) { fields.push('phone = ?'); vals.push(b.phone); }
    if (b.role !== undefined && target.role !== 'owner' && ['manager', 'accountant', 'worker'].includes(b.role)) { fields.push('role = ?'); vals.push(b.role); }
    if (b.farm_ids !== undefined) { fields.push('farm_ids = ?'); vals.push(b.farm_ids || null); }
    if (b.can_money !== undefined) { fields.push('can_money = ?'); vals.push(b.can_money ? 1 : 0); }
    if (b.can_approve !== undefined) { fields.push('can_approve = ?'); vals.push(b.can_approve ? 1 : 0); }
    if (b.active !== undefined && target.role !== 'owner') { fields.push('active = ?'); vals.push(b.active ? 1 : 0); }
  }
  // Owner can reset a worker's password. A user can change own password with currentPassword.
  if (b.password) {
    if (String(b.password).length < 6) return c.json({ error: 'Password must be at least 6 characters' }, 400);
    if (u.role === 'owner') {
      fields.push('password_hash = ?'); vals.push(hashPassword(String(b.password)));
    } else if (b.currentPassword && checkPassword(String(b.currentPassword), target.password_hash)) {
      fields.push('password_hash = ?'); vals.push(hashPassword(String(b.password)));
    } else {
      return c.json({ error: 'Current password is wrong' }, 400);
    }
  }
  if (!fields.length) return c.json({ error: 'Nothing to update' }, 400);
  run(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, ...vals, id);
  audit(u.tenantId, u.sub, 'update_user', 'user', id, { fields: fields.map((f) => f.split(' ')[0]) });
  return c.json(get('SELECT id, name, email, phone, role, farm_ids, can_money, can_approve, active FROM users WHERE id = ?', id));
});

secured.get('/auth/login-history', (c) => {
  const u = c.get('user');
  return c.json(all('SELECT * FROM login_history WHERE user_id = ? ORDER BY id DESC LIMIT 30', u.sub));
});

secured.get('/audit-logs', (c) => {
  const u = c.get('user');
  if (!['owner', 'accountant', 'manager'].includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
  return c.json(all(
    `SELECT a.*, u.name AS user_name FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.tenant_id = ? ORDER BY a.id DESC LIMIT 200`, u.tenantId));
});

export { auth as authRoutes, secured, writeDefaults, DEFAULT_SETTINGS };
export default auth;
