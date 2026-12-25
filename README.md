# AutoNovaQ Agro

Farm management SaaS for Bangladesh — crops, poultry, fish, livestock, bee and silk batches, stock, sales, dues, দাদন, loans, tasks, alerts and reports. Bangla and English. Light theme by default.

- Developer brief: [`docs/Developer-Brief.md`](./docs/Developer-Brief.md)
- Product report: [`docs/Agro-Software-Report.md`](./docs/Agro-Software-Report.md)
- Architecture: [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- API: Hono.js (`apps/api`, `/api/v1`)
- Web: Next.js 16 App Router (`apps/web`)
- DB: SQLite via Node built-in `node:sqlite` (same SQL dialect as Cloudflare D1); `db.js` is the only DB touch point

## Run locally

```bash
npm install
npm run seed      # creates demo data + logins
npm run dev       # API on http://127.0.0.1:4000, Web on http://127.0.0.1:3000
```

Open http://127.0.0.1:3000

If port 3000 or 4000 is already used by another app, pick other ports:

```bash
API_PORT=4100 npm run start -w apps/api
NEXT_PUBLIC_API_URL=http://127.0.0.1:4100 npx next start -p 3100 -H 127.0.0.1 --dir apps/web
```

(For `next dev` use `npm run build` first when you change `NEXT_PUBLIC_API_URL`, because it is baked into the client.)

### Demo logins

| Role | Email | Password |
|---|---|---|
| Farm Owner | admin@autonovaq.com | admin123 |
| Manager | manager@autonovaq.com | mgr123 |
| Accountant | accountant@autonovaq.com | acc123 |
| Worker / family | worker@autonovaq.com | worker123 |
| Super Admin (platform) | superadmin@autonovaq.com | super123 |

## Environment
Copy `.env.example` values as needed. Defaults work for localhost without a `.env` file. Never commit real secrets. The database file lives in `apps/api/data/agro.db` (gitignored).

## What works now

- **Platform (SaaS):** registration with farm organisation + owner, 30-day trial, plans with farm and user limits, superadmin overview, tenant suspend/activate, plan change, owner password reset, subscription payment by bKash/Nagad/bank that stays pending until superadmin verifies. An expired or suspended tenant can still read and export its data.
- **Farms and places:** multiple farms, plots, ponds, sheds, apiaries; owned / leased / বর্গা; size in শতক, কাঠা, বিঘা; capacity.
- **Batches:** crop, poultry, fish, hatchery, livestock, bee, silk. Planned / active / closed. A closed batch changes only through an approval correction. Batch P&L = sales + other income + home-use value − expenses − opening value.
- **Daily entries:** feed, mortality, vaccine, medicine, weight (FCR), eggs, milk, harvest, honey, cocoon, irrigation, fertilizer, sowing, water test, sampling, insemination, calving. Feed, fertilizer, medicine and harvest entries move stock automatically. Cost entries post an expense. Deaths above the tenant limit go to the approval inbox.
- **Withdrawal period:** medicine, vaccine and pesticide entries carry waiting days; a sale inside the period is blocked unless an owner or authorised user overrides with a reason.
- **Stock:** stock is always derived from movements (purchase, production, use, sale, wastage, adjustment, transfer). A purchase adds stock and reduces cash (`stock_purchase`, not a profit & loss expense); usage is the batch expense and is valued at qty × average purchase cost, where average = total purchase cost ÷ total purchased quantity. Home use and gifts are recorded. Internal transfer (own produce to feed, dung to a plot, chicks to grow-out). Low stock only when `reorder_level > 0` and qty ≤ threshold; expiry alerts.
- **Accounts:** cash, bank, bKash, Nagad, Rocket balances; income, expense, transfer, capital, loan, instalment, দাদন and reversal lines. Money entries are never deleted — a reversal is a visible corrective line.
- **Sales:** invoice, partial payment, due collection, discount, commission, transport and toll as separate lines. Credit above a party limit goes to approvals.
- **Parties:** buyers, suppliers, আড়তদার, lenders, partners, workers. One ledger per party with running balance.
- **Loans and দাদন:** principal is not income or expense; interest is expense. দাদন is a liability, reduced by money return or produce delivery.
- **Tasks / Today:** vaccine, medicine, irrigation, harvest, calving, instalment and due collection tasks; recurring daily / weekly / monthly; overdue alerts.
- **Approvals:** one inbox for expenses above the limit, credit sales above a party limit, deaths above the count limit, batch closing, corrections. Pending approvals are NOT in the books; approving posts the entry exactly once, rejecting posts nothing. Superadmin has a separate subscription payment inbox.
- **Notices:** by audience; read status.
- **Machinery:** purchase, repair, fuel, service and usage logs (a cost log posts one expense; usage adds running hours), service reminders, delete.
- **Notices:** editable and deletable, by audience, read status.
- **Photos/documents, audit log (readable sentences, Dhaka time), login history, settings** (alert thresholds, approval limits, units, financial year, language; saving never flips language).
- **Reports:** batch and farm P&L, monthly summary, cash flow, due aging, stock, mortality & FCR, production, custom report builder with CSV export, plus CSV export for main reports.
- **Roles:** owner, manager, accountant, worker. Money data is hidden from roles without money permission. Worker portal: dashboard, Today, batches (read + entries), stock view, notices.

## Fix log
See [`docs/FIXES.md`](./docs/FIXES.md) for the two-pass bug hunt fixes (timezone, receivables, stock average cost, negative validation, approvals, feed double-counting, language purity, loading states, reports, search/filter, layout).

## Out of scope (as per brief)
- Snakes and other wildlife (licence needed under the Wildlife Act 2026).
- Diagnosis, dose advice, weather, market price and fertilizer advice. The app records health events; it never diagnoses. Fertilizer advice points users to the government BARC খামারি app.
- Employee HR / payroll for farm workers.

## Cloudflare deploy (next step)
`db.js` is the only DB touch point. On deploy, replace it with the D1 binding (same SQL), add an R2 binding for file uploads (attachments store URLs today), and deploy the Hono app as a Worker. Cloudflare credentials are supplied separately and never committed. The public landing page is under the AutoNovaQ brand for `agro.autonovaq.com`.
