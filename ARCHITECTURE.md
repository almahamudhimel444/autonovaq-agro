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
- `transactions` is the money ledger. Types: `income`, `expense`, `transfer`, `capital`, `loan_received`, `loan_repayment`, `dadon_received`, `dadon_return`.
- No delete for money rows. `POST /transactions/:id/reverse` creates a visible offsetting line.
- Account balances are derived from `transactions` (`util.accountBalances`).
- A sale posts an income line for the paid portion only; the due stays on the party ledger until a payment arrives.
- Purchase stock movements post an expense. Event cost entries post an expense. Transport and toll on a sale post separate expense lines.
- Loan principal and দাদন are balance-sheet items, not income or expense. Interest is an expense.

## Stock model
- `stock_movements` is the source of truth. Types: `purchase`, `production`, `transfer_in` (+), `use`, `sale`, `wastage`, `home_use`, `gift`, `transfer_out` (−), `adjustment` (+ qty as given).
- Balance and value are computed per item (`inventory.stockBalances`). Nobody types a balance.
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
Types: `expense`, `credit_sale`, `deaths`, `batch_close`, `correction`, `stock_adjustment`. Approving applies the payload (e.g. creates the expense transaction or the credit sale, closes the batch).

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
  lib/i18n.js     bn/en dictionary, Bangla digits, ৳ / BDT, lakh-crore grouping
  lib/api.js      fetch wrapper, token storage, CSV download
  components/ui.js Modal, PageHead, Badge, Stat, Field, Table, toast
```
