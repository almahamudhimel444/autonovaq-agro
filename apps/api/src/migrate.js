// One-time data correction for databases created before the money-rule fixes.
// Safe to run more than once: every step checks the current state first.
// Run: node src/migrate.js   (inside apps/api)
import { all, get, run, tx } from './db.js';
import { nowIso, num, round2, isBdPhone } from './util.js';

const log = [];
const note = (s) => { log.push(s); console.log(s); };
const stamp = '[migration: negative value corrected to 0]';
const appendNote = (existing, text = stamp) => (existing ? `${existing} ${text}` : text);

tx(() => {
  // 1) Stock purchases were booked as P&L expenses. They are asset purchases: type stock_purchase.
  const legacy = all("SELECT id FROM transactions WHERE type = 'expense' AND category = 'stock_purchase'");
  for (const t of legacy) {
    run("UPDATE transactions SET type = 'stock_purchase' WHERE id = ?", t.id);
  }
  if (legacy.length) note(`Converted ${legacy.length} stock purchase entries to type stock_purchase (asset swap, not expense).`);

  // 2) Every stock consumption movement for a batch needs exactly one usage expense (cost of goods used).
  const uses = all(
    `SELECT m.*, i.name AS item_name, i.category AS item_category, b.farm_id AS farm_id
       FROM stock_movements m JOIN stock_items i ON i.id = m.item_id LEFT JOIN batches b ON b.id = m.batch_id
      WHERE m.batch_id IS NOT NULL AND m.type IN ('use','home_use','wastage') AND m.qty > 0 AND m.amount > 0
      ORDER BY m.date, m.id`);
  for (const m of uses) {
    const linked = get("SELECT id FROM transactions WHERE tenant_id = ? AND ref_type = 'stock_movement' AND ref_id = ?", m.tenant_id, m.id);
    if (linked) continue;
    // A pre-existing manual usage expense for the same batch and amount is linked instead of duplicated.
    const match = get(
      `SELECT id, ref_type FROM transactions
        WHERE tenant_id = ? AND type = 'expense' AND batch_id = ? AND ABS(amount - ?) < 0.01
          AND NOT (ref_type = 'stock_movement' AND ref_id IS NOT NULL)
        ORDER BY id LIMIT 1`, m.tenant_id, m.batch_id, m.amount);
    if (match) {
      if (!match.ref_type) run("UPDATE transactions SET ref_type = 'stock_movement', ref_id = ? WHERE id = ?", m.id, match.id);
      continue;
    }
    run(`INSERT INTO transactions (tenant_id, farm_id, batch_id, date, type, category, head, account, amount, qty, unit, notes, ref_type, ref_id, created_by, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      m.tenant_id, m.farm_id || null, m.batch_id, m.date, 'expense', m.item_category, `${m.item_name} used`, m.account || 'cash',
      round2(num(m.amount)), num(m.qty), null, m.notes || 'Migration: stock usage cost', 'stock_movement', m.id, m.created_by || null, nowIso());
    note(`Added usage expense for stock movement #${m.id} (${m.item_name}, ${m.qty} x ${m.amount}).`);
  }

  // 3) Correct negative test values, keep a visible note on each record.
  const fixes = [];
  for (const b of all('SELECT * FROM batches')) {
    if (num(b.opening_count) < 0 || num(b.opening_weight_kg) < 0 || num(b.opening_value) < 0) {
      run('UPDATE batches SET opening_count = MAX(0, opening_count), opening_weight_kg = MAX(0, opening_weight_kg), opening_value = MAX(0, opening_value), notes = ? WHERE id = ?', appendNote(b.notes), b.id);
      fixes.push(`batch #${b.id}`);
    }
  }
  for (const m of all('SELECT * FROM machinery')) {
    if (num(m.purchase_price) < 0 || num(m.running_hours) < 0) {
      run('UPDATE machinery SET purchase_price = MAX(0, purchase_price), running_hours = MAX(0, running_hours), notes = ? WHERE id = ?', appendNote(m.notes), m.id);
      fixes.push(`machinery #${m.id}`);
    }
  }
  for (const l of all('SELECT * FROM machinery_logs')) {
    if (num(l.hours) < 0 || num(l.cost) < 0) {
      run('UPDATE machinery_logs SET hours = MAX(0, hours), cost = MAX(0, cost), notes = ? WHERE id = ?', appendNote(l.notes), l.id);
      fixes.push(`machinery log #${l.id}`);
    }
  }
  for (const it of all('SELECT * FROM stock_items')) {
    if (num(it.reorder_level) < 0 || num(it.avg_cost) < 0) {
      run('UPDATE stock_items SET reorder_level = MAX(0, reorder_level), avg_cost = MAX(0, avg_cost), notes = ? WHERE id = ?', appendNote(it.notes), it.id);
      fixes.push(`stock item #${it.id}`);
    }
  }
  for (const m of all('SELECT * FROM stock_movements')) {
    const badCost = num(m.unit_cost) < 0;
    const badAmount = num(m.amount) < 0;
    if (badCost || badAmount) {
      run('UPDATE stock_movements SET unit_cost = MAX(0, unit_cost), amount = MAX(0, amount), notes = ? WHERE id = ?', appendNote(m.notes), m.id);
      // A purchase entry that was posted with the negative amount must not stay negative in the ledger either.
      run('UPDATE transactions SET amount = MAX(0, amount) WHERE ref_type = ? AND ref_id = ?', 'stock_movement', m.id);
      fixes.push(`stock movement #${m.id}`);
    }
  }
  for (const l of all('SELECT * FROM loans')) {
    if (num(l.interest_rate) < 0 || num(l.principal) < 0) {
      run('UPDATE loans SET interest_rate = MAX(0, interest_rate), principal = MAX(0, principal), notes = ? WHERE id = ?', appendNote(l.notes), l.id);
      fixes.push(`loan #${l.id}`);
    }
  }
  for (const p of all('SELECT * FROM parties')) {
    const badPhone = p.phone && !isBdPhone(p.phone);
    const badLimit = num(p.credit_limit) < 0;
    const badOpening = num(p.opening_balance) < 0;
    if (badPhone || badLimit || badOpening) {
      run('UPDATE parties SET phone = ?, credit_limit = MAX(0, credit_limit), opening_balance = MAX(0, opening_balance), notes = ? WHERE id = ?',
        badPhone ? null : p.phone, badPhone ? appendNote(p.notes, '[migration: invalid phone number removed]') : appendNote(p.notes), p.id);
      fixes.push(`party #${p.id}`);
    }
  }
  for (const t of all('SELECT * FROM transactions')) {
    if (num(t.amount) < 0 || num(t.qty) < 0) {
      run('UPDATE transactions SET amount = MAX(0, amount), qty = CASE WHEN qty < 0 THEN 0 ELSE qty END WHERE id = ?', t.id);
      fixes.push(`transaction #${t.id}`);
    }
  }
  // Empty daily entries (no quantity, no value, no note) are not records.
  const emptyEvents = all('SELECT id FROM events WHERE COALESCE(qty,0) <= 0 AND COALESCE(value,0) <= 0 AND (notes IS NULL OR notes = ?)', '');
  for (const e of emptyEvents) {
    run('DELETE FROM events WHERE id = ?', e.id);
    fixes.push(`empty event #${e.id} removed`);
  }
  // Pending subscription rows with a 0 amount cannot exist.
  const zeroPending = all("SELECT id FROM subscriptions WHERE status = 'pending' AND amount <= 0");
  for (const s of zeroPending) {
    run("UPDATE subscriptions SET status = 'rejected' WHERE id = ?", s.id);
    fixes.push(`zero subscription #${s.id} rejected`);
  }
  if (fixes.length) note(`Corrected negative/invalid records: ${fixes.join(', ')}`);

  // 4) Recompute average purchase cost = total purchase cost / total purchased quantity.
  for (const it of all('SELECT * FROM stock_items')) {
    const r = get("SELECT COALESCE(SUM(amount),0) AS cost, COALESCE(SUM(qty),0) AS qty FROM stock_movements WHERE tenant_id = ? AND item_id = ? AND type = 'purchase' AND qty > 0", it.tenant_id, it.id);
    const avg = num(r.qty) > 0 ? round2(num(r.cost) / num(r.qty)) : Math.max(0, num(it.avg_cost));
    if (Math.abs(avg - num(it.avg_cost)) > 0.001) {
      run('UPDATE stock_items SET avg_cost = ? WHERE id = ?', avg, it.id);
      note(`Recomputed average cost of "${it.name}" to ${avg}.`);
    }
  }

  if (log.length) {
    run('INSERT INTO audit_logs (tenant_id, user_id, action, entity, entity_id, detail, created_at) VALUES (?,?,?,?,?,?,?)',
      null, null, 'migration', 'system', null, JSON.stringify({ summary: log }), nowIso());
  }
});

console.log(log.length ? `Migration done (${log.length} changes).` : 'Nothing to migrate.');
process.exit(0);
