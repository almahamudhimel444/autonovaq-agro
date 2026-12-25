import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
// db.js is the only DB touch point. On Cloudflare, swap DatabaseSync for the D1 binding.
const DB_PATH = process.env.DB_PATH
  ? resolve(process.env.DB_PATH)
  : resolve(__dirname, '../data/agro.db');

mkdirSync(dirname(DB_PATH), { recursive: true });

const raw = new DatabaseSync(DB_PATH);
raw.exec('PRAGMA journal_mode = WAL;');
raw.exec('PRAGMA foreign_keys = ON;');
raw.exec(readFileSync(resolve(__dirname, 'schema.sql'), 'utf8'));

// Add columns that older databases do not have yet. Safe to run on every start.
function ensureColumn(table, column, definition) {
  const cols = raw.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    raw.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
ensureColumn('parties', 'deleted_at', 'TEXT');
ensureColumn('stock_items', 'deleted_at', 'TEXT');
ensureColumn('sales', 'deleted_at', 'TEXT');
ensureColumn('machinery', 'deleted_at', 'TEXT');
ensureColumn('notices', 'deleted_at', 'TEXT');

function clean(params) {
  return params.map((p) => (p === undefined ? null : typeof p === 'boolean' ? (p ? 1 : 0) : p));
}

export function all(sql, ...params) {
  return raw.prepare(sql).all(...clean(params));
}

export function get(sql, ...params) {
  return raw.prepare(sql).get(...clean(params));
}

export function run(sql, ...params) {
  const r = raw.prepare(sql).run(...clean(params));
  return { changes: Number(r.changes), id: Number(r.lastInsertRowid) };
}

export function exec(sql) {
  raw.exec(sql);
}

export function tx(fn) {
  raw.exec('BEGIN');
  try {
    const out = fn();
    raw.exec('COMMIT');
    return out;
  } catch (e) {
    raw.exec('ROLLBACK');
    throw e;
  }
}

export { DB_PATH };
