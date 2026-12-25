import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { audit, nowIso, num, dhakaDate } from '../util.js';
import { hashPassword } from '../auth.js';
import { writeDefaults } from './auth.js';

const platform = new Hono();

async function requireSuperadmin(c, next) {
  const u = c.get('user');
  if (!u || u.role !== 'superadmin') return c.json({ error: 'Superadmin only' }, 403);
  await next();
}
platform.use('*', requireSuperadmin);

const PLANS = {
  trial: { name: 'Trial', price: 0, farms: 2, users: 5, months: 1 },
  basic: { name: 'Basic', price: 500, farms: 2, users: 5, months: 1 },
  standard: { name: 'Standard', price: 1500, farms: 5, users: 20, months: 1 },
  pro: { name: 'Pro', price: 4000, farms: 20, users: 100, months: 1 },
};

platform.get('/plans', (c) => c.json(PLANS));

platform.get('/overview', (c) => {
  const tenants = all('SELECT * FROM tenants ORDER BY id DESC');
  const stats = {
    tenants: tenants.length,
    active: tenants.filter((t) => t.status === 'active').length,
    suspended: tenants.filter((t) => t.status === 'suspended').length,
    expired: tenants.filter((t) => t.status === 'expired').length,
    users: get('SELECT COUNT(*) AS n FROM users WHERE role != ?', 'superadmin').n,
    farms: get('SELECT COUNT(*) AS n FROM farms').n,
    batches: get('SELECT COUNT(*) AS n FROM batches').n,
    pendingPayments: get("SELECT COUNT(*) AS n FROM subscriptions WHERE status = 'pending' AND amount > 0").n,
    revenue: get("SELECT COALESCE(SUM(amount),0) AS v FROM subscriptions WHERE status = 'verified'").v,
  };
  const list = tenants.map((t) => ({
    ...t,
    users: get('SELECT COUNT(*) AS n FROM users WHERE tenant_id = ?', t.id).n,
    farms: get('SELECT COUNT(*) AS n FROM farms WHERE tenant_id = ?', t.id).n,
    batches: get('SELECT COUNT(*) AS n FROM batches WHERE tenant_id = ?', t.id).n,
  }));
  const payments = all(
    `SELECT s.*, t.name AS tenant_name FROM subscriptions s JOIN tenants t ON t.id = s.tenant_id
      WHERE s.amount > 0 ORDER BY CASE s.status WHEN 'pending' THEN 0 ELSE 1 END, s.id DESC LIMIT 100`);
  const activity = all(
    `SELECT a.*, t.name AS tenant_name, u.name AS user_name FROM audit_logs a LEFT JOIN tenants t ON t.id = a.tenant_id
      LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 60`);
  return c.json({ stats, tenants: list, payments, activity, plans: PLANS });
});

platform.post('/tenants/:id/status', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const t = get('SELECT * FROM tenants WHERE id = ?', id);
  if (!t) return c.json({ error: 'Tenant not found' }, 404);
  const b = await c.req.json();
  const status = ['active', 'suspended', 'expired'].includes(b.status) ? b.status : 'active';
  run('UPDATE tenants SET status = ? WHERE id = ?', status, id);
  audit(id, u.sub, 'platform_status', 'tenant', id, { status });
  return c.json(get('SELECT * FROM tenants WHERE id = ?', id));
});

platform.post('/tenants/:id/plan', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const b = await c.req.json();
  const plan = PLANS[b.plan];
  if (!plan) return c.json({ error: 'Unknown plan' }, 400);
  const months = Math.max(1, Math.round(num(b.months, 1)));
  const ends = new Date(Date.now() + months * 30 * 86400000).toISOString().slice(0, 10);
  tx(() => {
    run('UPDATE tenants SET plan = ?, trial_ends_at = ?, status = ? WHERE id = ?', b.plan, ends, 'active', id);
    run('INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?,?,?)', id, 'plan', b.plan);
    run('INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?,?,?)', id, 'plan_farms', String(plan.farms));
    run('INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?,?,?)', id, 'plan_users', String(plan.users));
  });
  audit(id, u.sub, 'platform_plan', 'tenant', id, { plan: b.plan, months });
  return c.json(get('SELECT * FROM tenants WHERE id = ?', id));
});

platform.post('/payments/:id/decide', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const pay = get("SELECT * FROM subscriptions WHERE id = ? AND status = 'pending' AND amount > 0", id);
  if (!pay) return c.json({ error: 'Payment not found or already decided' }, 404);
  const b = await c.req.json();
  if (b.decision !== 'verified') {
    run("UPDATE subscriptions SET status = 'rejected', verified_at = ?, verified_by = ? WHERE id = ?", nowIso(), u.sub, id);
    return c.json({ ok: true, status: 'rejected' });
  }
  const plan = PLANS[pay.plan] || PLANS.basic;
  const ends = new Date(Date.now() + pay.months * 30 * 86400000).toISOString().slice(0, 10);
  tx(() => {
    run("UPDATE subscriptions SET status = 'verified', verified_at = ?, verified_by = ? WHERE id = ?", nowIso(), u.sub, id);
    run('UPDATE tenants SET plan = ?, trial_ends_at = ?, status = ? WHERE id = ?', pay.plan, ends, 'active', pay.tenant_id);
    run('INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?,?,?)', pay.tenant_id, 'plan', pay.plan);
    run('INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?,?,?)', pay.tenant_id, 'plan_farms', String(plan.farms));
    run('INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?,?,?)', pay.tenant_id, 'plan_users', String(plan.users));
  });
  audit(pay.tenant_id, u.sub, 'platform_payment_verified', 'subscription', id, { plan: pay.plan, amount: pay.amount });
  return c.json({ ok: true, status: 'verified' });
});

platform.post('/tenants/:id/owner-password', async (c) => {
  const u = c.get('user');
  const id = Number(c.req.param('id'));
  const b = await c.req.json();
  if (String(b.password || '').length < 6) return c.json({ error: 'Password must be at least 6 characters' }, 400);
  const owner = get("SELECT * FROM users WHERE tenant_id = ? AND role = 'owner' ORDER BY id LIMIT 1", id);
  if (!owner) return c.json({ error: 'Owner not found' }, 404);
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(String(b.password)), owner.id);
  audit(id, u.sub, 'platform_reset_owner_password', 'user', owner.id);
  return c.json({ ok: true });
});

// Tenant-side subscription payment submission
export const billing = new Hono();
billing.get('/billing', (c) => {
  const u = c.get('user');
  const tenant = get('SELECT * FROM tenants WHERE id = ?', u.tenantId);
  return c.json({
    tenant,
    plans: PLANS,
    payments: all('SELECT * FROM subscriptions WHERE tenant_id = ? ORDER BY id DESC', u.tenantId),
  });
});
billing.post('/billing/pay', async (c) => {
  const u = c.get('user');
  if (u.role !== 'owner') return c.json({ error: 'Only the owner can submit a payment' }, 403);
  const b = await c.req.json();
  const plan = PLANS[b.plan];
  if (!plan || plan.price <= 0) return c.json({ error: 'Choose a paid plan' }, 400);
  if (!b.trx_id) return c.json({ error: 'Transaction ID is required' }, 400);
  const months = Math.max(1, Math.round(num(b.months, 1)));
  const amount = plan.price * months;
  if (!(amount > 0)) return c.json({ error: 'Payment amount must be more than 0' }, 400);
  const r = run('INSERT INTO subscriptions (tenant_id, plan, months, amount, method, trx_id, status, created_at) VALUES (?,?,?,?,?,?,?,?)',
    u.tenantId, b.plan, months, amount, ['bkash', 'nagad', 'bank'].includes(b.method) ? b.method : 'bkash', b.trx_id, 'pending', nowIso());
  return c.json({ ...get('SELECT * FROM subscriptions WHERE id = ?', r.id), message: 'Pending verification' }, 201);
});

export default platform;
