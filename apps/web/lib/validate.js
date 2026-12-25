'use client';

// Client-side guards that mirror the API rules, with messages in the selected language.
// `fields` is an array of [formKey, labelKey]; returns a ready-to-show message or null.
export function checkNonNegative(form, fields, t) {
  for (const [key, labelKey] of fields) {
    const v = form[key];
    if (v === undefined || v === null || v === '') continue;
    const n = Number(v);
    if (!Number.isFinite(n)) return `${t(labelKey)} — ${t('saveErrors')}`;
    if (n < 0) return `${t(labelKey)} ${t('negField')}`;
  }
  return null;
}

// Bangladeshi mobile: 01XXXXXXXXX or +8801XXXXXXXXX. Empty is allowed.
export function isBdPhone(v) {
  if (v === undefined || v === null || String(v).trim() === '') return true;
  return /^(?:\+?880|0)1[3-9]\d{8}$/.test(String(v).replace(/[\s-]/g, ''));
}

// Number input attributes so the browser also blocks negative values.
export const NON_NEG = { min: 0, step: 'any' };
