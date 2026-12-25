# AGENTS.md — AutoNovaQ Agro

This file tells AI coding agents how to work in this repository.

## What this project is
AutoNovaQ Agro is a multi-tenant farm management SaaS for Bangladesh: farms → places → batches → daily entries → stock → money → reports. Bangla and English. Light theme default. Brand: AutoNovaQ (agro.autonovaq.com).

## Stack rules
- Web: Next.js 16 App Router (`apps/web`), React 19, plain CSS in `app/globals.css`. No UI library.
- API: Hono.js (`apps/api`), all routes under `/api/v1`. No extra dependencies unless really needed.
- DB: SQLite with Node `node:sqlite` (`apps/api/src/db.js`). Keep SQL D1-compatible. `db.js` is the only DB touch point.
- Files: store attachment URLs (R2-ready). Never commit secrets; `.env` is gitignored.

## Non-negotiable domain rules
1. Every tenant query filters by `tenant_id` from the JWT. Never let one tenant read another tenant's data.
2. Money entries are never deleted. Corrections are reversal lines (`POST /transactions/:id/reverse`).
3. Stock balances are never typed by hand. They are computed from `stock_movements`.
4. Loan principal and দাদন are not income or expense; only interest is expense. দাদন is a liability reduced by return or produce delivery.
5. A closed batch changes only through an approval correction.
6. Withdrawal period: a sale inside medicine/vaccine/pesticide waiting days is blocked (HTTP 423) unless an owner or authorised user overrides with a reason.
7. Thresholds (death %, milk/egg drop, expense limit, credit limit, death count) are tenant settings, never hardcoded as final values.
8. The app records health events. It never diagnoses or recommends a dose. No fertilizer advice (point to BARC খামারি). No snakes or wildlife.
9. Roles: owner, manager, accountant, worker, superadmin. Money data requires money permission (`canSeeMoney`). Approvals require `canApprove`.
10. Expired or suspended tenants are read-only on writes; GET and CSV export stay open.
11. Bangla mode: Bangla strings, Bangla digits, ৳. English mode: English strings, BDT. No mixed system strings. User-typed text stays as typed.
12. Use lakh/crore grouping for numbers (see `groupIndian` in `apps/web/lib/i18n.js`).
13. Reject negative money, quantity and rate values on the server (`firstNegative`/`firstNonNumeric`) and in the UI (`lib/validate.js`, `min="0"`). Never save a negative number.
14. Pending approvals never touch the ledger. Approve posts once (guarded by `ref_type='approval'` + `ref_id`); reject posts nothing.
15. Stock purchase is type `stock_purchase` (stock up, cash down, not an expense). Usage is the expense at qty × average purchase cost; average = total purchase cost ÷ total purchased quantity.
16. Party balance sign: positive = party owes us; negative = we owe (dadon and loans). Receivables come from `receivablesSummary()` only.
17. Every default date uses `dhakaToday()` (web) or `dhakaDate()` (API). Never use `new Date().toISOString().slice(0,10)` for form defaults.
18. Every enum needs both a Bangla and an English label in `lib/i18n.js`. Audit details render through `lib/audit.js`, never as raw JSON.
19. Every data page shows the `Loading` component until data arrives. Save toasts use `t('saved')`.

## Where to change things
- New table/column: `apps/api/src/schema.sql` (then re-run `npm run seed` on a fresh DB if needed).
- New endpoint: add a route file in `apps/api/src/routes/` and mount it in `apps/api/src/app.js` (tenant routes go under `tenant`, platform routes under `platform`).
- Batch P&L: `batchProfit` in `apps/api/src/util.js`.
- Alerts: `batchAlerts` in `apps/api/src/routes/batches.js` and `/alerts` in `routes/dashboard.js`.
- Stock balance: `stockBalances` in `apps/api/src/routes/inventory.js`.
- Party balance and ledger: `partyBalance` and `/parties/:id/ledger` in `apps/api/src/routes/org.js`.
- New page: `apps/web/app/app/<name>/page.js`, add nav entry in `apps/web/app/app/layout.js`, add bn/en keys in `apps/web/lib/i18n.js`.
- Reports: `apps/api/src/routes/reports.js` + `apps/web/app/app/reports/page.js`.

## Checks before you commit
```bash
npm run seed                       # only on a fresh local DB
npm run migrate -w apps/api        # recompute stock average cost / fix old rows (idempotent)
NEXT_PUBLIC_API_URL=http://127.0.0.1:4000 npm run build
```
Then start API and web and smoke-test the changed endpoint with curl.

## Demo logins (seed data)
- Owner: admin@autonovaq.com / admin123
- Manager: manager@autonovaq.com / mgr123
- Accountant: accountant@autonovaq.com / acc123
- Worker: worker@autonovaq.com / worker123
- Superadmin: superadmin@autonovaq.com / super123

## Next step (not done yet)
Cloudflare deploy: replace `db.js` with the D1 binding, add an R2 binding for uploads, deploy the Hono app as a Worker, set `agro.autonovaq.com`.
