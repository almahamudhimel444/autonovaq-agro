'use client';

const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000';

export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('agro_token');
}

export function getUser() {
  if (typeof window === 'undefined') return null;
  try { return JSON.parse(localStorage.getItem('agro_user') || 'null'); } catch { return null; }
}

export function setSession(token, user) {
  localStorage.setItem('agro_token', token);
  localStorage.setItem('agro_user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('agro_token');
  localStorage.removeItem('agro_user');
}

// Remember the last login on this device so the user does not type it again.
export function saveLogin(email, password) {
  try { localStorage.setItem('agro_saved_login', JSON.stringify({ email, password })); } catch {}
}

export function getSavedLogin() {
  if (typeof window === 'undefined') return null;
  try { return JSON.parse(localStorage.getItem('agro_saved_login') || 'null'); } catch { return null; }
}

export function clearSavedLogin() {
  localStorage.removeItem('agro_saved_login');
}

export async function api(path, opts = {}) {
  const token = getToken();
  const headers = { ...(opts.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  const res = await fetch(`${BASE}/api/v1${path}`, { method: opts.method || 'GET', headers, body, cache: 'no-store' });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err = new Error((data && data.error) || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function apiBase() {
  return BASE;
}

export async function downloadCsv(path, filename) {
  const res = await fetch(`${BASE}/api/v1${path}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error('Download failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'export.csv';
  a.click();
  URL.revokeObjectURL(url);
}
