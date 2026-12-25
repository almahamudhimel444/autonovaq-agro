# Bug-fix log (two-pass bug hunt)

All items below were fixed in the API and the related UI together.

## Money and correctness (critical)

- **Timezone:** every default form date, the Today page, reports month default and audit timestamps now use Asia/Dhaka. Web helpers: `dhakaToday`, `dhakaMonthNow`, `dhakaDateTime` in `apps/web/lib/i18n.js`; API helpers `dhakaDate`, `dhakaDay` in `apps/api/src/util.js`. Audit logs render in Dhaka time (`dateTime`).
- **Receivables one source of truth:** `receivablesSummary()` (`routes/org.js`) is used by Dashboard, Accounts and Sales. Parties list uses the same `partyBalance` sign convention (positive = party owes us, negative = we owe). Dashboard, Accounts, Parties and Sales agree.
- **Stock average cost:** average = total purchase cost ÷ total purchased quantity (`itemPurchaseAvg`), not divided by remaining quantity. Stock value = remaining qty × average cost. Existing data can be recomputed with `npm run migrate -w apps/api`.
- **Negative values rejected** on the server (`firstNegative`/`firstNonNumeric`) and in the UI (`lib/validate.js`, `min="0"` inputs): place size/capacity/rent, batch opening count/weight/value, stock reorder level, stock purchase unit cost, machinery price/hours and log cost/hours, loan principal and interest rate, instalment principal/interest, party opening balance and credit limit, sale fields, transaction amount, settings numbers. Party opening balance can no longer silently become "Settled".
- **Pending approvals are not in the books:** an expense above the limit is stored in `approvals` only. Approving posts the ledger entry once, inside a transaction, guarded by `ref_type='approval'` + `ref_id` and a status check. A second decide returns 404 and never double counts. Rejecting creates no entry.
- **Feed is not expensed twice:** stock purchase posts type `stock_purchase` (stock up, cash down; not P&L, not batch expense). Usage is the batch expense and is valued at `qty × average purchase cost`. Same rule for fertilizer, medicine and other consumables. `GET /accounts` shows `stockPurchase` separately. Migration converts old purchase expenses and adds missing usage expenses for existing data.
- **Settings save never flips language:** the language dropdown shows the current UI language and language is sent only when the dropdown is changed. Organisation name and phone load their saved values (fallback to the tenant record). Blank organisation name is rejected server-side and in the UI.
- **Dadon sign:** dadon and loans are liabilities (we owe the giver) → negative party balance → Payables. Loans, Parties and Accounts now agree. Instalments and dadon returns increase the balance toward zero.

## Major

- **Language purity:** `app/lib/i18n.js` has a label for every enum (batch kind, ownership, category, movement type, event type, transaction type, role, status, unit, plan, task type, machinery log type), and digits/currency follow the selected language. Audit details are rendered as readable sentences (`lib/audit.js`), never raw JSON.
- **Loading states:** every data page shows a spinner (`Loading` component) until data arrives; no false "No data yet" or zero totals.
- **Dashboard cash position:** labelled "Cash position (cash + bKash + bank + others)" with a per-account breakdown. A red warning appears on Dashboard and Accounts whenever any account balance is negative.
- **Low-stock rule:** low only when `reorder_level > 0 AND qty <= reorder_level`. Threshold 0 with qty 0 is not low.
- **Empty daily entry rejected:** an event needs a positive quantity or a positive value; all numeric fields are validated.
- **Party phone validation:** Bangladeshi mobile format (`01[3-9]XXXXXXXX` or `+8801[3-9]XXXXXXXX`) on party, user, register and settings forms.
- **Reports totals:** P&L shows a Shared/General row and Grand total; totals include shared costs. Due aging buckets always sum to the party balance, age is counted from each unpaid sale date in Asia/Dhaka, and payable balances are flagged.
- **Sale note and overpayment:** sale note is saved and shown in Sales and Accounts. Payments above the sale due are clamped with a visible warning; the "Paid (empty = fully paid)" field is labelled on the form. Stock purchases post exactly one ledger entry per movement.
- **Search and filters:** text search on Farms, Batches, Stock, Sales, Parties, Accounts; filters on Sales (party, due only), Stock (item, movement type), Parties (type, balance), Accounts (date range, type, account, search).
- **Today tabs:** Today = due today only, Overdue = before today, Planned = after today, Done = completed. Counts do not overlap and match the Dashboard.
- **Layout:** tables scroll horizontally with a visible scrollbar, action buttons stay on one line, the sidebar is compact so all items including Billing are reachable, and avatar initials no longer overflow.

## Minor

- Success toast says "Saved" / "সংরক্ষিত হয়েছে". After saving a record hidden by the active filter, the toast adds a "hidden by the current filter" hint.
- Machinery has repair, fuel, service and usage logs (a cost log posts one expense; usage adds running hours) and delete (soft). Notices are editable and deletable. Sales have edit, delete (visible reversing entries) and an invoice view. Parties and stock items have delete (blocked when the party has a balance or the item has stock).
- Accounts notes no underline trailing separator; batch species falls back to the kind label; loan list always shows interest %; instalment headings name the loan; password fields are password inputs; plan names are proper labels; zero pending invoices are not listed; skin/dead/test data from the bug hunt is handled by the same rules (negatives are rejected for new records, old negatives converted or reversed by migration).

## Known limits

- The TEST-* records from the bug hunt were lost when the local database was restored from a pre-WAL backup, so the migration was verified on a fresh copy and by logic rather than on those exact rows.
- Cloudflare deploy (D1/R2 bindings) is not done yet.
