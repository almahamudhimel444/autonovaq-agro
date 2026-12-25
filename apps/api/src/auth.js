import { sign, verify } from 'hono/jwt';
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { get } from './db.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'autonovaq-agro-dev-secret-change-me';

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function checkPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export async function issueToken(user) {
  return sign(
    {
      sub: user.id,
      tenantId: user.tenant_id ?? null,
      role: user.role,
      name: user.name,
      email: user.email,
      exp: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
    },
    JWT_SECRET
  );
}

export async function requireAuth(c, next) {
  const header = c.req.header('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return c.json({ error: 'Authentication required' }, 401);
  try {
    const payload = await verify(token, JWT_SECRET, 'HS256');
    c.set('user', payload);
    c.set('tenantId', payload.tenantId ?? null);
  } catch {
    return c.json({ error: 'Invalid or expired token' }, 401);
  }
  await next();
}

const ROLE_RANK = { worker: 1, accountant: 2, manager: 3, owner: 4, superadmin: 5 };

export function hasRole(user, ...roles) {
  return !!user && roles.includes(user.role);
}

// Only owner-level roles can see money when the role has no explicit grant.
export function canSeeMoney(user) {
  if (!user) return false;
  if (['owner', 'accountant', 'superadmin'].includes(user.role)) return true;
  if (user.role === 'manager') {
    const row = get('SELECT can_money FROM users WHERE id = ?', user.sub);
    return Number(row?.can_money || 0) === 1;
  }
  return false;
}

export function canApprove(user) {
  if (!user) return false;
  if (['owner', 'superadmin'].includes(user.role)) return true;
  const row = get('SELECT can_approve FROM users WHERE id = ?', user.sub);
  return Number(row?.can_approve || 0) === 1;
}

export function requireWriter(c, next) {
  const u = c.get('user');
  if (!u || ROLE_RANK[u.role] < 1) return c.json({ error: 'Not allowed' }, 403);
  if (u.role === 'superadmin') return c.json({ error: 'Not allowed' }, 403);
  next();
}
