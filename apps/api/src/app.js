import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { authRoutes, secured } from './routes/auth.js';
import platform, { billing } from './routes/platform.js';
import org from './routes/org.js';
import batches from './routes/batches.js';
import inventory from './routes/inventory.js';
import accounts from './routes/accounts.js';
import dash from './routes/dashboard.js';
import reports from './routes/reports.js';
import { get } from './db.js';
import { requireAuth } from './auth.js';

const app = new Hono();

app.use('*', cors({
  origin: (origin) => origin || '*',
  allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  credentials: true,
}));

app.get('/health', (c) => c.json({ ok: true, service: 'autonovaq-agro-api' }));

const api = new Hono();
api.route('/', authRoutes);
api.route('/', secured);

// Platform (superadmin) routes
const superadmin = new Hono();
superadmin.use('*', requireAuth);
superadmin.route('/', platform);
api.route('/platform', superadmin);

// Session route for tenant users
const session = new Hono();
session.use('*', requireAuth);

// Tenant middleware: resolve tenant, block writes when the subscription is not active.
// An expired tenant can still read and export its data.
const tenant = new Hono();
tenant.use('*', async (c, next) => {
  const u = c.get('user');
  if (!u.tenantId) return c.json({ error: 'No farm organisation on this account' }, 403);
  const t = get('SELECT * FROM tenants WHERE id = ?', u.tenantId);
  if (!t) return c.json({ error: 'Farm organisation not found' }, 404);
  c.set('tenant', t);
  const writable = c.req.method === 'GET' || c.req.path.endsWith('/billing/pay');
  if (!writable) {
    const expired = t.status === 'expired' || (t.plan === 'trial' && t.trial_ends_at && t.trial_ends_at < new Date().toISOString().slice(0, 10));
    if (expired || t.status === 'suspended') {
      return c.json({ error: 'Subscription is not active. Data is read-only; renew from Billing.' }, 402);
    }
  }
  await next();
});
tenant.route('/', org);
tenant.route('/', batches);
tenant.route('/', inventory);
tenant.route('/', accounts);
tenant.route('/', dash);
tenant.route('/', reports);
tenant.route('/', billing);

session.route('/', tenant);
api.route('/', session);

app.route('/api/v1', api);

app.notFound((c) => c.json({ error: 'Route not found' }, 404));
app.onError((err, c) => {
  console.error('[api error]', err);
  return c.json({ error: err.message || 'Server error' }, 500);
});

export default app;
