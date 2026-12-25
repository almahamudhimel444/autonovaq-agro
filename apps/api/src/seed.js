import { get, run, all, exec, tx } from './db.js';
import { hashPassword } from './auth.js';
import { writeDefaults } from './routes/auth.js';
import { nowIso, dhakaDate } from './util.js';

function day(offset) {
  return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
}

const now = nowIso();

// ---------- Superadmin ----------
if (!get("SELECT id FROM users WHERE email = 'superadmin@autonovaq.com'")) {
  run('INSERT INTO users (tenant_id, name, email, password_hash, role, created_at) VALUES (?,?,?,?,?,?)',
    null, 'Platform Super Admin', 'superadmin@autonovaq.com', hashPassword('super123'), 'superadmin', now);
}

if (get("SELECT id FROM tenants WHERE name = 'AutoNovaQ Agro Demo Farm'")) {
  console.log('Seed already present.');
  process.exit(0);
}

const demo = tx(() => {
  const t = run('INSERT INTO tenants (name, phone, email, plan, status, trial_ends_at, created_at) VALUES (?,?,?,?,?,?,?)',
    'AutoNovaQ Agro Demo Farm', '01700000000', 'admin@autonovaq.com', 'standard', 'active', day(30), now);
  const tid = t.id;
  writeDefaults(tid);
  const set = (k, v) => run('INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?,?,?)', tid, k, String(v));
  set('plan', 'standard');
  set('plan_farms', '5');
  set('plan_users', '20');
  set('language', 'bn');
  set('org_address', 'মিরপুর, ঢাকা');

  const owner = run('INSERT INTO users (tenant_id, name, email, phone, password_hash, role, can_money, can_approve, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    tid, 'হিমেল (মালিক)', 'admin@autonovaq.com', '01700000000', hashPassword('admin123'), 'owner', 1, 1, now);
  const manager = run('INSERT INTO users (tenant_id, name, email, phone, password_hash, role, can_money, can_approve, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    tid, 'রফিক (ম্যানেজার)', 'manager@autonovaq.com', '01700000001', hashPassword('mgr123'), 'manager', 1, 1, now);
  const worker = run('INSERT INTO users (tenant_id, name, email, phone, password_hash, role, can_money, can_approve, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    tid, 'করিম (কর্মী)', 'worker@autonovaq.com', '01700000002', hashPassword('worker123'), 'worker', 0, 0, now);
  const accountant = run('INSERT INTO users (tenant_id, name, email, phone, password_hash, role, can_money, can_approve, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    tid, 'নাসরিন (হিসাবরক্ষক)', 'accountant@autonovaq.com', '01700000003', hashPassword('acc123'), 'accountant', 1, 0, now);

  // Farms & locations
  const f1 = run('INSERT INTO farms (tenant_id, name, location, total_area, area_unit, owner_name, created_at) VALUES (?,?,?,?,?,?,?)',
    tid, 'বাড়ির খামার', 'মিরপুর, ঢাকা', 150, 'shotok', 'হিমেল', now);
  const f2 = run('INSERT INTO farms (tenant_id, name, location, total_area, area_unit, owner_name, created_at) VALUES (?,?,?,?,?,?,?)',
    tid, 'সাভার শাখা', 'সাভার, ঢাকা', 2, 'bigha', 'হিমেল', now);
  const l1 = run('INSERT INTO locations (tenant_id, farm_id, name, kind, size, size_unit, ownership, capacity, capacity_unit, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    tid, f1.id, 'উত্তর জমি', 'plot', 60, 'shotok', 'owned', 0, null, now);
  const l2 = run('INSERT INTO locations (tenant_id, farm_id, name, kind, size, size_unit, ownership, capacity, capacity_unit, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    tid, f1.id, 'মুরগির শেড ১', 'shed', 2000, 'sqft', 'owned', 600, 'birds', now);
  const l3 = run('INSERT INTO locations (tenant_id, farm_id, name, kind, size, size_unit, ownership, capacity, capacity_unit, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    tid, f1.id, 'পুকুর ১', 'pond', 25, 'shotok', 'leased', 800, 'fish', now);
  const l4 = run('INSERT INTO locations (tenant_id, farm_id, name, kind, size, size_unit, ownership, capacity, capacity_unit, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    tid, f2.id, 'বর্গা জমি', 'plot', 1, 'bigha', 'borga', 0, null, now);

  // Batches
  const bRice = run(`INSERT INTO batches (tenant_id, farm_id, location_id, name, kind, commodity, category, season, start_date, expected_end, status, opening_count, opening_weight_kg, opening_value, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, l1.id, 'বোরো ধান ২০২৬', 'crop', 'ধান', 'cereals', 'rabi', day(-60), day(60), 'active', 0, 0, 8000, 'ব্রি-ধান ২৯', now);
  const bBroiler = run(`INSERT INTO batches (tenant_id, farm_id, location_id, name, kind, commodity, category, season, start_date, expected_end, status, opening_count, opening_weight_kg, opening_value, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, l2.id, 'ব্রয়লার ব্যাচ ১', 'poultry', 'মুরগি', 'broiler', null, day(-25), day(10), 'active', 500, 0, 22000, null, now);
  const bFish = run(`INSERT INTO batches (tenant_id, farm_id, location_id, name, kind, commodity, category, season, start_date, expected_end, status, opening_count, opening_weight_kg, opening_value, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, l3.id, 'রুই পুকুর ১', 'fish', 'রুই', 'carp', null, day(-45), day(180), 'active', 800, 0, 12000, null, now);
  const bCow = run(`INSERT INTO batches (tenant_id, farm_id, location_id, name, kind, commodity, category, season, start_date, expected_end, status, opening_count, opening_weight_kg, opening_value, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, null, 'গাভী লালী', 'livestock', 'গরু', 'dairy', null, day(-200), null, 'active', 1, 380, 95000, 'দুধ উৎপাদন', now);
  const bOld = run(`INSERT INTO batches (tenant_id, farm_id, location_id, name, kind, commodity, category, season, start_date, expected_end, status, opening_count, opening_weight_kg, opening_value, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f2.id, l4.id, 'আমন ধান ২০২৫', 'crop', 'ধান', 'cereals', 'kharif-2', day(-240), day(-110), 'closed', 0, 0, 5000, null, now);

  // Parties
  const pBuyer = run('INSERT INTO parties (tenant_id, name, type, phone, address, credit_limit, created_at) VALUES (?,?,?,?,?,?,?)',
    tid, 'মেসার্স রহমান ট্রেডার্স', 'buyer', '01811111111', 'মিরপুর বাজার', 50000, now);
  const pArot = run('INSERT INTO parties (tenant_id, name, type, phone, address, credit_limit, created_at) VALUES (?,?,?,?,?,?,?)',
    tid, 'মিরপুর আড়ত', 'arotdar', '01822222222', 'মিরপুর', 30000, now);
  const pFeed = run('INSERT INTO parties (tenant_id, name, type, phone, address, credit_limit, created_at) VALUES (?,?,?,?,?,?,?)',
    tid, 'নিউ ফিড ডিলার্স', 'supplier', '01833333333', 'ঢাকা', 0, now);
  const pLender = run('INSERT INTO parties (tenant_id, name, type, phone, address, credit_limit, created_at) VALUES (?,?,?,?,?,?,?)',
    tid, 'জনাব সালাম (ঋণদাতা)', 'lender', '01844444444', 'গ্রাম', 0, now);
  const pDadon = run('INSERT INTO parties (tenant_id, name, type, phone, address, credit_limit, created_at) VALUES (?,?,?,?,?,?,?)',
    tid, 'ইসলাম মৎস্য আড়ত', 'arotdar', '01855555555', 'সাভার', 0, now);

  // Stock items
  const items = {};
  const addItem = (name, category, unit, reorder, cost) => {
    const r = run('INSERT INTO stock_items (tenant_id, name, category, unit, reorder_level, avg_cost, created_at) VALUES (?,?,?,?,?,?,?)',
      tid, name, category, unit, reorder, cost, now);
    items[name] = r.id;
    return r.id;
  };
  addItem('ব্রয়লার ফিড', 'feed', 'kg', 100, 62);
  addItem('রুই পোনা', 'seed', 'pcs', 0, 8);
  addItem('ইউরিয়া সার', 'fertilizer', 'kg', 20, 27);
  addItem('ধান বীজ (ব্রি-ধান ২৯)', 'seed', 'kg', 10, 55);
  addItem('ভ্যাকসিন (রানীক্ষেত)', 'medicine', 'dose', 50, 12);
  addItem('রুই মাছ (জীবিত)', 'produce', 'kg', 0, 0);
  addItem('ব্রয়লার মুরগি (জীবিত)', 'produce', 'kg', 0, 0);
  addItem('ধান', 'produce', 'মন', 0, 0);
  addItem('ডিজেল', 'fuel', 'litre', 20, 105);

  const mov = (itemId, batchId, type, qty, unitCost, amount, date, extra = {}) => {
    const r = run(
      `INSERT INTO stock_movements (tenant_id, item_id, batch_id, type, qty, unit_cost, amount, date, expiry_date, party_id, account, notes, created_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      tid, itemId, batchId || null, type, qty, unitCost, amount, date, extra.expiry || null, extra.party || null, extra.account || 'cash', extra.notes || null, owner.id, now
    );
    return r.id;
  };
  const tx = (batchId, farmId, type, category, head, account, amount, date, extra = {}) => {
    const r = run(
      `INSERT INTO transactions (tenant_id, farm_id, batch_id, party_id, date, type, category, head, account, to_account, amount, qty, unit, notes, ref_type, ref_id, created_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      tid, farmId || null, batchId || null, extra.party || null, date, type, category, head || null, account || 'cash',
      extra.to_account || null, amount, extra.qty ?? null, extra.unit || null, extra.notes || null, extra.ref_type || null, extra.ref_id || null, owner.id, now
    );
    return r.id;
  };

  // Opening cash capital
  tx(null, null, 'capital', 'capital', 'Opening capital', 'cash', 150000, day(-90));
  tx(null, null, 'capital', 'capital', 'Opening bank balance', 'bank', 50000, day(-90));

  // ---- Poultry batch ----
  // Stock purchase is an asset purchase (type stock_purchase): stock in, cash out, NOT a profit & loss expense.
  const feedBuy = mov(items['ব্রয়লার ফিড'], bBroiler.id, 'purchase', 2500, 62, 155000, day(-25), { party: pFeed.id, notes: 'প্রথম চালান' });
  tx(bBroiler.id, f1.id, 'stock_purchase', 'stock_purchase', 'ব্রয়লার ফিড purchase', 'cash', 155000, day(-25), { party: pFeed.id, ref_type: 'stock_movement', ref_id: feedBuy, qty: 2500, unit: 'kg' });
  // Consumption is the batch expense (1600 kg x 62 = 99,200).
  const feedUse1 = mov(items['ব্রয়লার ফিড'], bBroiler.id, 'use', 1600, 62, 99200, day(-10), { notes: '২৫ দিনের খাবার' });
  tx(bBroiler.id, f1.id, 'expense', 'feed', 'ব্রয়লার ফিড used', 'cash', 99200, day(-10), { ref_type: 'stock_movement', ref_id: feedUse1, qty: 1600, unit: 'kg', notes: '২৫ দিনের খাবার' });
  // Events: daily feed, mortality, weight, vaccine
  for (let i = 0; i < 10; i++) {
    const d = day(-i - 1);
    // The bulk 1600 kg usage above covers this feed; item_id is empty so it is not expensed a second time.
    run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, item_id, withdrawal_days, meta, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      tid, f1.id, bBroiler.id, d, 'feed', 150, 'kg', 0, null, 0, null, null, owner.id, now);
  }
  run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, withdrawal_days, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, bBroiler.id, day(-20), 'mortality', 8, 'pcs', 0, 0, 'প্রথম সপ্তাহ', owner.id, now);
  run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, withdrawal_days, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, bBroiler.id, day(-12), 'mortality', 5, 'pcs', 0, 0, null, owner.id, now);
  run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, withdrawal_days, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, bBroiler.id, day(-15), 'vaccine', 500, 'dose', 6000, 0, 'রানীক্ষেত টিকা', owner.id, now);
  run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, withdrawal_days, meta, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, bBroiler.id, day(-5), 'weight', 20, 'pcs', 0, 0, JSON.stringify({ avg_weight_kg: 1.2, total_weight_kg: 560 }), 'স্যাম্পল ওজন', owner.id, now);
  tx(bBroiler.id, f1.id, 'expense', 'vaccine', 'ভ্যাকসিন', 'cash', 6000, day(-15));
  tx(bBroiler.id, f1.id, 'expense', 'labour', 'শেড পরিষ্কার মজুরি', 'cash', 2500, day(-24));
  // Sale of 150 birds @ 165
  const s1total = 24750;
  const s1 = run(`INSERT INTO sales (tenant_id, batch_id, party_id, item_id, invoice_no, date, qty, unit, unit_price, total, paid, account, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, bBroiler.id, pBuyer.id, items['ব্রয়লার মুরগি (জীবিত)'], 'INV-1001', day(-2), 150, 'kg', 165, s1total, 15000, 'cash', owner.id, now);
  tx(bBroiler.id, f1.id, 'income', 'sale', 'Sale #1', 'cash', 15000, day(-2), { party: pBuyer.id, ref_type: 'sale', ref_id: s1.id });

  // ---- Fish batch ----
  const fry = mov(items['রুই পোনা'], bFish.id, 'purchase', 800, 8, 6400, day(-45), { party: pArot.id });
  tx(bFish.id, f1.id, 'stock_purchase', 'stock_purchase', 'রুই পোনা purchase', 'bkash', 6400, day(-45), { party: pArot.id, ref_type: 'stock_movement', ref_id: fry, qty: 800, unit: 'pcs' });
  const feedBuy2 = mov(items['ব্রয়লার ফিড'], bFish.id, 'purchase', 600, 58, 34800, day(-30));
  tx(bFish.id, f1.id, 'stock_purchase', 'stock_purchase', 'মাছের খাবার', 'cash', 34800, day(-30), { ref_type: 'stock_movement', ref_id: feedBuy2, qty: 600, unit: 'kg' });
  const feedUse2 = mov(items['ব্রয়লার ফিড'], bFish.id, 'use', 400, 58, 23200, day(-5));
  tx(bFish.id, f1.id, 'expense', 'feed', 'মাছের খাবার ব্যবহার', 'cash', 23200, day(-5), { ref_type: 'stock_movement', ref_id: feedUse2, qty: 400, unit: 'kg' });
  run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, withdrawal_days, meta, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, bFish.id, day(-18), 'water_test', 7.4, 'pH', 0, 0, JSON.stringify({ oxygen: '5.2 mg/L', ammonia: '0.02 mg/L' }), 'পানির পরীক্ষা', owner.id, now);
  run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, withdrawal_days, meta, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, bFish.id, day(-8), 'sampling', 10, 'pcs', 0, 0, JSON.stringify({ avg_weight_g: 320 }), 'স্যাম্পলিং', owner.id, now);

  // ---- Crop batch ----
  const seed = mov(items['ধান বীজ (ব্রি-ধান ২৯)'], bRice.id, 'purchase', 20, 55, 1100, day(-60));
  tx(bRice.id, f1.id, 'stock_purchase', 'stock_purchase', 'ধান বীজ', 'cash', 1100, day(-60), { ref_type: 'stock_movement', ref_id: seed, qty: 20, unit: 'kg' });
  const seedUse = mov(items['ধান বীজ (ব্রি-ধান ২৯)'], bRice.id, 'use', 20, 55, 1100, day(-58));
  tx(bRice.id, f1.id, 'expense', 'seed', 'ধান বীজ used', 'cash', 1100, day(-58), { ref_type: 'stock_movement', ref_id: seedUse, qty: 20, unit: 'kg' });
  tx(null, f2.id, 'expense', 'rent', 'বর্গা জমির ভাড়া', 'cash', 4000, day(-50));
  const ureaBuy = mov(items['ইউরিয়া সার'], bRice.id, 'purchase', 100, 27, 2700, day(-40), { party: pFeed.id });
  tx(bRice.id, f1.id, 'stock_purchase', 'stock_purchase', 'ইউরিয়া সার', 'cash', 2700, day(-40), { ref_type: 'stock_movement', ref_id: ureaBuy, qty: 100, unit: 'kg' });
  const ureaUse = mov(items['ইউরিয়া সার'], bRice.id, 'use', 60, 27, 1620, day(-30));
  tx(bRice.id, f1.id, 'expense', 'fertilizer', 'ইউরিয়া সার প্রয়োগ', 'cash', 1620, day(-30), { ref_type: 'stock_movement', ref_id: ureaUse, qty: 60, unit: 'kg' });
  tx(bRice.id, f1.id, 'expense', 'irrigation', 'সেচ (ডিজেল)', 'cash', 1800, day(-35));
  tx(bRice.id, f1.id, 'expense', 'labour', 'রোপণ দিনমজুর', 'cash', 6000, day(-57));
  run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, withdrawal_days, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, bRice.id, day(-57), 'sowing', 20, 'kg', 0, 0, 'ব্রি-ধান ২৯ রোপণ', owner.id, now);
  run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, withdrawal_days, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, bRice.id, day(-35), 'irrigation', 1, 'time', 0, 0, 'সেচ', owner.id, now);

  // ---- Livestock (cow) ----
  for (let i = 0; i < 14; i++) {
    run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, withdrawal_days, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      tid, f1.id, bCow.id, day(-i), 'milk', 10 + (i % 3), 'litre', 0, 0, null, owner.id, now);
  }
  run(`INSERT INTO events (tenant_id, farm_id, batch_id, date, type, qty, unit, value, withdrawal_days, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, f1.id, bCow.id, day(-4), 'insemination', 1, 'time', 1500, 0, 'কৃত্রিম প্রজনন', owner.id, now);
  tx(bCow.id, f1.id, 'expense', 'breeding', 'কৃত্রিম প্রজনন খরচ', 'cash', 1500, day(-4));
  tx(bCow.id, f1.id, 'expense', 'feed', 'গাভীর খাবার', 'cash', 4500, day(-10));
  const s2 = run(`INSERT INTO sales (tenant_id, batch_id, party_id, item_id, invoice_no, date, qty, unit, unit_price, total, paid, account, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, bCow.id, null, null, 'INV-1002', day(-1), 30, 'litre', 65, 1950, 1950, 'bkash', owner.id, now);
  tx(bCow.id, f1.id, 'income', 'sale', 'Sale #2 (দুধ)', 'bkash', 1950, day(-1), { ref_type: 'sale', ref_id: s2.id });

  // ---- Closed batch (harvest + sale) ----
  tx(bOld.id, f2.id, 'expense', 'labour', 'আমন ধান মজুরি', 'cash', 7000, day(-200));
  const oldSale = run(`INSERT INTO sales (tenant_id, batch_id, party_id, item_id, invoice_no, date, qty, unit, unit_price, total, paid, account, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    tid, bOld.id, pArot.id, items['ধান'], 'INV-0950', day(-110), 60, 'মন', 1150, 69000, 69000, 'bank', owner.id, now);
  tx(bOld.id, f2.id, 'income', 'sale', 'Sale #3 (ধান)', 'bank', 69000, day(-110), { party: pArot.id, ref_type: 'sale', ref_id: oldSale.id, qty: 60, unit: 'মন' });

  // Loan and দাদন
  const loan = run('INSERT INTO loans (tenant_id, party_id, kind, principal, interest_rate, start_date, account, status, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    tid, pLender.id, 'loan', 30000, 10, day(-80), 'cash', 'active', 'মুরগির শেডের জন্য', owner.id, now);
  tx(null, null, 'loan_received', 'loan', 'Loan received (liability)', 'cash', 30000, day(-80), { party: pLender.id, ref_type: 'loan', ref_id: loan.id });
  const ins = run('INSERT INTO loan_instalments (tenant_id, loan_id, date, principal, interest, account, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)',
    tid, loan.id, day(-10), 5000, 750, 'cash', owner.id, now);
  tx(null, null, 'loan_repayment', 'loan_repayment', 'Loan principal repaid', 'cash', 5000, day(-10), { party: pLender.id, ref_type: 'instalment', ref_id: ins.id });
  tx(null, null, 'expense', 'interest', 'Loan interest', 'cash', 750, day(-10), { party: pLender.id, ref_type: 'instalment', ref_id: ins.id });

  const dadon = run('INSERT INTO loans (tenant_id, party_id, kind, principal, interest_rate, start_date, account, status, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    tid, pDadon.id, 'dadon', 20000, 0, day(-50), 'bkash', 'active', 'মাছের দাদন', owner.id, now);
  tx(null, null, 'dadon_received', 'dadon', 'দাদন received (liability)', 'bkash', 20000, day(-50), { party: pDadon.id, ref_type: 'loan', ref_id: dadon.id });

  // Payment received against credit sale #1
  const pay = run('INSERT INTO payments (tenant_id, party_id, sale_id, direction, account, amount, date, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    tid, pBuyer.id, s1.id, 'receive', 'bkash', 5000, day(-1), 'বাকি আদায়', owner.id, now);
  tx(null, null, 'income', 'due_collection', 'বাকি আদায়', 'bkash', 5000, day(-1), { party: pBuyer.id, ref_type: 'payment', ref_id: pay.id });
  run('UPDATE sales SET paid = MIN(total, paid + ?) WHERE id = ?', 5000, s1.id);

  // ---------- Tasks ----------
  const task = (title, type, due, extra = {}) => run(
    'INSERT INTO tasks (tenant_id, farm_id, batch_id, title, type, due_date, repeat, status, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    tid, extra.farm_id || f1.id, extra.batch_id || null, title, type, due, extra.repeat || 'none', 'pending', extra.notes || null, owner.id, now
  );
  task('ব্রয়লার ব্যাচে রানীক্ষেত বুস্টার টিকা', 'vaccine', dhakaDate(), { batch_id: bBroiler.id });
  task('পুকুরে পানির pH পরীক্ষা', 'other', day(1), { batch_id: bFish.id, repeat: 'weekly' });
  task('ধান জমিতে সেচ', 'irrigation', day(2), { batch_id: bRice.id });
  task('গাভী লালীর সংক্রমণ পরীক্ষা', 'calving', day(3), { batch_id: bCow.id });
  task('সালাম সাহেবের কিস্তি পরিশোধ', 'instalment', day(5));
  task('মেসার্স রহমান ট্রেডার্সের বাকি আদায়', 'due_collection', dhakaDate());
  task('ব্রয়লার ব্যাচের ওজন স্যাম্পলিং', 'other', day(-1), { batch_id: bBroiler.id, notes: 'দেরি হয়েছে' });
  task('ফিড স্টক যাচাই', 'feeding', day(4), { repeat: 'monthly' });

  // ---------- Notices ----------
  run('INSERT INTO notices (tenant_id, title, body, audience, created_by, created_at) VALUES (?,?,?,?,?,?)',
    tid, 'ব্রয়লার ব্যাচ ১ এর বিক্রি ১৫ তারিখে', 'ক্রেতা মেসার্স রহমান ট্রেডার্স। সবাই প্রস্তুত থাকবেন।', 'all', owner.id, now);
  run('INSERT INTO notices (tenant_id, title, body, audience, created_by, created_at) VALUES (?,?,?,?,?,?)',
    tid, 'কর্মীদের জন্য: দৈনিক এন্ট্রি মনে রাখবেন', 'খাবার, মৃত্যু ও ওজনের তথ্য প্রতিদিন এন্ট্রি করুন।', 'role:worker', owner.id, now);

  // ---------- Approval examples ----------
  run('INSERT INTO approvals (tenant_id, type, title, payload, status, requested_by, created_at) VALUES (?,?,?,?,?,?,?)',
    tid, 'expense', 'Expense above limit: সেচ ৳১২০০০', JSON.stringify({ batch_id: bRice.id, farm_id: f1.id, date: dhakaDate(), type: 'expense', category: 'irrigation', amount: 12000, account: 'cash', notes: 'গভীর নলকূপ ভাড়া' }), 'pending', worker.id, now);

  // ---------- Subscription payment example ----------
  run('INSERT INTO subscriptions (tenant_id, plan, months, amount, method, trx_id, status, created_at) VALUES (?,?,?,?,?,?,?,?)',
    tid, 'standard', 1, 1500, 'bkash', 'BKX7Y2Q91', 'pending', now);

  // ---------- Machinery ----------
  run('INSERT INTO machinery (tenant_id, farm_id, name, kind, purchase_price, purchase_date, running_hours, service_due, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    tid, f1.id, 'সেচ পাম্প', 'pump', 18500, day(-300), 120, day(15), 'মাসিক সার্ভিসিং', now);

  return { tid, owner: owner.id };
});

console.log('Seed complete. Tenant:', demo.tid);
console.log('Logins:');
console.log('  Owner        admin@autonovaq.com / admin123');
console.log('  Manager      manager@autonovaq.com / mgr123');
console.log('  Accountant   accountant@autonovaq.com / acc123');
console.log('  Worker       worker@autonovaq.com / worker123');
console.log('  Superadmin   superadmin@autonovaq.com / super123');
