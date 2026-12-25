# AutoNovaQ Agro — Architecture

## Stack
- **Web:** Next.js 16 App Router (`apps/web`), React 19, plain CSS with light/dark variables.
- **API:** Hono.js (`apps/api/src`), served by `@hono/node-server`, base path `/api/v1`.
- **DB:** SQLite through Node's built-in `node:sqlite`. `apps/api/src/db.js` is the only DB touch point. On Cloudflare, swap it for the D1 binding (same SQL dialect). Schema: `apps/api/src/schema.sql`.
- **Files:** attachments store URLs today (R2-ready). No external services or extra dependencies.

## Tenancy and roles
- `tenants` = one farm organisation. Every tenant table has `tenant_id`; all queries filter by the JWT `tenantId`.
- Roles: `superadmin` (platform), `owner`, `manager`, `accountant`, `worker`.
- `can_money` (explicit grant for manager) and `can_approve` (explicit grant) live on `users`.
- Workers see dashboard, Today, batches, stock view and notices. Money endpoints reject workers at the route level.
- Suspended or expired tenants are read-only on writes; GET and export stay open.

## Money model
- `transactions` is the money ledger. Types: `income`, `expense`, `stock_purchase`, `transfer`, `capital`, `loan_received`, `loan_repayment`, `dadon_received`, `dadon_return`.
- No delete for money rows. `POST /transactions/:id/reverse` creates a visible offsetting line. Sales can be soft-deleted; linked ledger lines are reversed visibly.
- Account balances are derived from `transactions` (`util.accountBalances`).
- A sale posts an income line for the paid portion only; the due stays on the party ledger until a payment arrives.
- Stock purchases post type `stock_purchase`: cash out and stock up, not an expense and not in batch P&L. Stock usage is the expense (qty × average purchase cost). Event cost entries post an expense. Transport and toll on a sale post separate expense lines.
- Loan principal and দাদন are balance-sheet items, not income or expense. Interest is an expense. Sign convention: party balance positive = party owes us (receivable); negative = we owe (payable). Dadon and loans make the balance negative.
- Receivables and payables: `receivablesSummary()` in `routes/org.js` is the single source for Dashboard, Accounts and Sales. Party balances use `partyBalance()`.
- All money, quantity and rate inputs reject negative values (`firstNegative`/`firstNonNumeric` in `util.js`).

## Stock model
- `stock_movements` is the source of truth. Types: `purchase`, `production`, `transfer_in` (+), `use`, `sale`, `wastage`, `home_use`, `gift`, `transfer_out` (−), `adjustment` (+ qty as given).
- Balance and value are computed per item (`inventory.stockBalances`). Nobody types a balance. Average cost = total purchase cost ÷ total purchased quantity (`itemPurchaseAvg`); value = qty × average cost. Low only when `reorder_level > 0 AND qty <= reorder_level`.
- Events with a stock item (`feed`, `fertilizer`, `medicine`, `pesticide`, `use`) write a `use` movement. `harvest` writes a `production` movement into the selected produce item.

## Batch P&L
`util.batchProfit`: sales total + other batch income (ref_type null) + event values (milk, egg, home_use, harvest, honey, cocoon) − batch expenses − opening value.

## Alerts
- Mortality % over `alert_deaths_percent`.
- Milk or egg output drop over 2 recent days versus the previous 7 days by `alert_milk_drop_percent` / `alert_egg_drop_percent`.
- Withdrawal period active (max medicine/vaccine/pesticide date + waiting days).
- Low stock (`reorder_level`), expiry within 30 days, overdue tasks.

## Approvals
`approvals` rows have `type`, `title`, `payload` JSON, `status`, `requested_by`, `decided_by`, `reason`.
Types: `expense`, `credit_sale`, `deaths`, `batch_close`, `correction`, `stock_adjustment`, `loan`, `role_change`. A pending approval is stored only in `approvals` — nothing is posted to the ledger. Approving applies the payload inside a transaction, guarded by `ref_type='approval'` + `ref_id` and a pending-status check, so it posts exactly once; a second decide returns 404. Rejecting posts nothing.

## Dates and language
- Times are stored in UTC (`nowIso`) and shown in Asia/Dhaka. `dhakaDate`/`dhakaDay` (API) and `dhakaToday`/`dhakaMonthNow`/`dhakaDateTime` (web) are the only date defaults.
- Every enum has a Bangla and an English label in `apps/web/lib/i18n.js`. Audit details are rendered by `apps/web/lib/audit.js`, never as raw JSON.

## Key files
```
apps/api/src/
  schema.sql      tables and indexes
  db.js           SQLite connection + helpers (swap for D1 on Cloudflare)
  auth.js         password hash (scrypt), JWT, requireAuth, canSeeMoney, canApprove
  util.js         dates (Asia/Dhaka), audit, batchProfit, accountBalances, setting
  app.js          route mounting, CORS, tenant middleware
  seed.js         demo tenant, farms, batches, stock, sales, loans, tasks
  routes/
    auth.js       register, login, me, users, password change, audit logs
    org.js        farms, locations, parties + ledger + partyBalance, settings, machinery, attachments, notices
    batches.js    batches, events, tasks, batchAlerts
    inventory.js  stock items, movements, transfers, stockBalances
    accounts.js   accounts summary, transactions + reversal, sales, payments, loans + instalments
    dashboard.js  dashboard, alerts, approvals inbox
    reports.js    PL, cashflow, due aging, stock, mortality/FCR, production, monthly, CSV, custom builder
    platform.js   superadmin overview, tenant status/plan, payment verification, tenant billing
apps/web/
  app/            landing, login, register, superadmin, app shell + pages
  lib/i18n.js     bn/en dictionary, Bangla digits, ৳ / BDT, lakh-crore grouping, Dhaka date helpers
  lib/api.js      fetch wrapper, token storage, CSV download
  lib/validate.js non-negative and BD phone checks for forms
  lib/audit.js    human-readable audit action/entity/detail sentences
  migrate.js      `npm run migrate -w apps/api` recomputes stock average cost and fixes old rows
  components/ui.js Modal, PageHead, Badge, Stat, Field, Table, Loading, toast
```
