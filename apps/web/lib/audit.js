'use client';

// Turns raw audit-log rows into readable sentences in the selected language.
// The API stores detail as JSON; users must never see raw JSON or database names.

const MONEY_KEYS = ['amount', 'total', 'paid', 'due', 'value', 'cost', 'principal', 'opening', 'interest'];

function label(key, t) {
  const k = `fld_${key}`;
  const v = t(k);
  return v === k ? key.replace(/_/g, ' ') : v;
}

export function auditAction(action, t) {
  const k = `act_${action}`;
  const v = t(k);
  return v === k ? action : v;
}

export function auditEntity(entity, t) {
  if (!entity) return '';
  const k = `ent_${entity}`;
  const v = t(k);
  return v === k ? String(entity).replace(/_/g, ' ') : v;
}

export function auditDetail(detail, t, money, fmt) {
  if (!detail) return '';
  let obj = detail;
  if (typeof detail === 'string') {
    try { obj = JSON.parse(detail); } catch { return detail; }
  }
  if (!obj || typeof obj !== 'object') return String(detail);
  const parts = [];
  for (const [key, raw] of Object.entries(obj)) {
    if (raw === null || raw === undefined || raw === '') continue;
    let val;
    if (Array.isArray(raw)) {
      val = raw.map((x) => (typeof x === 'string' ? label(x, t) : String(x))).join(', ');
    } else if (typeof raw === 'number') {
      val = MONEY_KEYS.includes(key) ? money(raw) : fmt(raw);
    } else if (typeof raw === 'object') {
      val = auditDetail(raw, t, money, fmt);
    } else if (key === 'type' || key === 'category' || key === 'status') {
      const tv = t(raw);
      val = tv === raw ? String(raw).replace(/_/g, ' ') : tv;
    } else if (key === 'direction') {
      val = t(raw === 'receive' ? 'receive' : 'pay');
    } else if (/date$/.test(key) && /^\d{4}-\d{2}-\d{2}/.test(raw)) {
      val = t('date') + ' ' + raw;
    } else {
      val = String(raw);
    }
    parts.push(`${label(key, t)}: ${val}`);
  }
  return parts.join(' · ');
}

export function auditLine(row, t, money, fmt) {
  const ent = auditEntity(row.entity, t);
  const id = row.entity_id ? ` #${row.entity_id}` : '';
  const act = auditAction(row.action, t);
  const detail = auditDetail(row.detail, t, money, fmt);
  return { act, what: `${ent}${id}`.trim(), detail };
}
