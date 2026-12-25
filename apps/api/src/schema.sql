-- AutoNovaQ Agro schema (SQLite / Cloudflare D1 compatible dialect)

CREATE TABLE IF NOT EXISTS tenants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  plan TEXT NOT NULL DEFAULT 'trial',
  status TEXT NOT NULL DEFAULT 'active',
  trial_ends_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner', -- superadmin | owner | manager | accountant | worker
  farm_ids TEXT,                        -- comma separated farm ids; NULL = all farms
  can_money INTEGER NOT NULL DEFAULT 1,
  can_approve INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  tenant_id INTEGER NOT NULL,
  key TEXT NOT NULL,
  value TEXT,
  PRIMARY KEY (tenant_id, key)
);

CREATE TABLE IF NOT EXISTS farms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  location TEXT,
  total_area REAL DEFAULT 0,
  area_unit TEXT NOT NULL DEFAULT 'shotok',
  owner_name TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  farm_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'plot', -- plot | pond | shed | apiary | shed_silk | house
  size REAL DEFAULT 0,
  size_unit TEXT NOT NULL DEFAULT 'shotok',
  ownership TEXT NOT NULL DEFAULT 'owned', -- owned | leased | borga
  capacity REAL DEFAULT 0,
  capacity_unit TEXT,
  rent_amount REAL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  farm_id INTEGER NOT NULL,
  location_id INTEGER,
  name TEXT NOT NULL,
  kind TEXT NOT NULL, -- crop | poultry | fish | hatchery | livestock | bee | silk
  commodity TEXT,
  category TEXT,
  season TEXT,
  start_date TEXT,
  expected_end TEXT,
  end_date TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- planned | active | closed
  opening_count REAL DEFAULT 0,
  opening_weight_kg REAL DEFAULT 0,
  opening_value REAL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parties (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'buyer', -- buyer | supplier | arotdar | lender | partner | worker
  phone TEXT,
  address TEXT,
  credit_limit REAL DEFAULT 0,
  opening_balance REAL DEFAULT 0,
  notes TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'feed', -- seed | fertilizer | feed | medicine | fuel | packaging | produce | other
  unit TEXT NOT NULL DEFAULT 'kg',
  reorder_level REAL DEFAULT 0,
  avg_cost REAL DEFAULT 0,
  notes TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);

-- Stock is always derived from movements; nobody types a balance.
CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  batch_id INTEGER,
  type TEXT NOT NULL, -- purchase | production | use | sale | wastage | adjustment | home_use | gift | transfer_in | transfer_out
  qty REAL NOT NULL,
  unit_cost REAL DEFAULT 0,
  amount REAL DEFAULT 0,
  date TEXT NOT NULL,
  expiry_date TEXT,
  party_id INTEGER,
  account TEXT,
  notes TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  farm_id INTEGER,
  batch_id INTEGER,
  party_id INTEGER,
  date TEXT NOT NULL,
  type TEXT NOT NULL, -- income | expense | transfer
  category TEXT NOT NULL,
  head TEXT,
  account TEXT NOT NULL DEFAULT 'cash', -- cash | bank | bkash | nagad | rocket
  to_account TEXT,
  amount REAL NOT NULL,
  qty REAL,
  unit TEXT,
  notes TEXT,
  ref_type TEXT,
  ref_id INTEGER,
  reverses_id INTEGER,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  batch_id INTEGER,
  party_id INTEGER,
  item_id INTEGER,
  invoice_no TEXT,
  date TEXT NOT NULL,
  qty REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'kg',
  unit_price REAL NOT NULL DEFAULT 0,
  discount REAL DEFAULT 0,
  commission REAL DEFAULT 0,
  transport REAL DEFAULT 0,
  toll REAL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  paid REAL NOT NULL DEFAULT 0,
  account TEXT DEFAULT 'cash',
  notes TEXT,
  deleted_at TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  party_id INTEGER,
  sale_id INTEGER,
  loan_id INTEGER,
  direction TEXT NOT NULL, -- receive | pay
  account TEXT NOT NULL DEFAULT 'cash',
  amount REAL NOT NULL,
  date TEXT NOT NULL,
  notes TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  party_id INTEGER,
  kind TEXT NOT NULL DEFAULT 'loan', -- loan | dadon
  principal REAL NOT NULL DEFAULT 0,
  interest_rate REAL DEFAULT 0,
  start_date TEXT NOT NULL,
  account TEXT DEFAULT 'cash',
  status TEXT NOT NULL DEFAULT 'active', -- active | closed
  notes TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS loan_instalments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  loan_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  principal REAL NOT NULL DEFAULT 0,
  interest REAL NOT NULL DEFAULT 0,
  account TEXT DEFAULT 'cash',
  notes TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  farm_id INTEGER,
  batch_id INTEGER,
  date TEXT NOT NULL,
  type TEXT NOT NULL, -- mortality | vaccine | medicine | weight | milk | egg | feed | water_test | irrigation | fertilizer | sowing | harvest | insemination | calving | sampling | honey | cocoon | other
  qty REAL DEFAULT 0,
  unit TEXT,
  value REAL DEFAULT 0,
  item_id INTEGER,
  withdrawal_days INTEGER DEFAULT 0,
  meta TEXT,
  notes TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  farm_id INTEGER,
  batch_id INTEGER,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'other', -- vaccine | medicine | irrigation | harvest | calving | instalment | due_collection | feeding | service | other
  due_date TEXT NOT NULL,
  repeat TEXT NOT NULL DEFAULT 'none', -- none | daily | weekly | monthly
  status TEXT NOT NULL DEFAULT 'pending', -- pending | done
  notes TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  done_at TEXT
);

CREATE TABLE IF NOT EXISTS approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  payload TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  requested_by INTEGER,
  decided_by INTEGER,
  reason TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT
);

CREATE TABLE IF NOT EXISTS notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  audience TEXT NOT NULL DEFAULT 'all', -- all | role:worker | farm:1
  created_by INTEGER,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notice_reads (
  notice_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  read_at TEXT NOT NULL,
  PRIMARY KEY (notice_id, user_id)
);

CREATE TABLE IF NOT EXISTS machinery (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  farm_id INTEGER,
  name TEXT NOT NULL,
  kind TEXT,
  purchase_price REAL DEFAULT 0,
  purchase_date TEXT,
  running_hours REAL DEFAULT 0,
  service_due TEXT,
  notes TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);

-- Repair / fuel / service / usage log for each machine.
CREATE TABLE IF NOT EXISTS machinery_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  machinery_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  type TEXT NOT NULL, -- repair | fuel | service | usage
  hours REAL DEFAULT 0,
  cost REAL DEFAULT 0,
  account TEXT DEFAULT 'cash',
  notes TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  ref_type TEXT NOT NULL,
  ref_id INTEGER,
  url TEXT NOT NULL,
  caption TEXT,
  date TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  plan TEXT NOT NULL DEFAULT 'basic',
  months INTEGER NOT NULL DEFAULT 1,
  amount REAL NOT NULL DEFAULT 0,
  method TEXT NOT NULL DEFAULT 'bkash', -- bkash | nagad | bank
  trx_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | verified | rejected
  created_at TEXT NOT NULL,
  verified_at TEXT,
  verified_by INTEGER
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER,
  user_id INTEGER,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id INTEGER,
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  tenant_id INTEGER,
  email TEXT,
  ip TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tx_tenant_date ON transactions(tenant_id, date);
CREATE INDEX IF NOT EXISTS idx_mov_item ON stock_movements(tenant_id, item_id);
CREATE INDEX IF NOT EXISTS idx_events_batch ON events(tenant_id, batch_id, date);
