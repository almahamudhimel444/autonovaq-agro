# AutoNovaQ Agro — Developer Brief

Prepared for Himel · 25 December 2026

*“AutoNovaQ Agro” is a working name. Replace `[github-username]` before handing this over, and settle the items under Open decisions.*

## 1. Project

Build a complete, enterprise-grade, production-ready **AutoNovaQ Agro** farm management SaaS platform under AutoNovaQ.

- Domain: agro.autonovaq.com
- Main website: autonovaq.com
- Frontend: Next.js. Backend: Hono.js. Database: Cloudflare D1. Images and files: Cloudflare R2.
- Use Cloudflare services wherever possible. No external infrastructure or unnecessary dependencies.

### Design and language

Use autonovaq.com and hrm.autonovaq.com as design references. Follow their font, design language, color palette, layout, components and branding on every page. Use the official AutoNovaQ logo as favicon and application logo. Light theme is the default.

The interface supports Bangla and English. In Bangla mode every system string, digit and currency symbol (৳) is Bangla; in English mode everything is English (currency shown as BDT). No mixed-language system strings. Technical terms such as GPS, QR, KPI and PDF stay as they are. Text typed by users (names, notes) stays as typed.

### Reference product

[Khamar by TEAMZ LAB](https://play.google.com/store/apps/details?id=com.teamzlab.khamar). Study its public behaviour and match that standard in our own way: one platform where farm setup, crops, animals, poultry, fish, stock, sales, accounts, tasks and reports work together with **no double data entry**.

Reach at least this level: per-animal, batch, pond and crop profit; milk, egg, feed, weight and death records; breeding and vaccine reminders; dues, loans and partner shares; a “Today” work list; early warnings; PDF and Excel export.

Learn from the reference only. Do not copy its code, brand, name, copy, images or design assets.

### Bangladesh rules

- Land units: শতক, কাঠা, বিঘা. Conversion is a farm setting (default 1 বিঘা = 33 শতক).
- Sale units: কেজি, মণ (default 40 kg, configurable), পিস, হালি, ডজন, বান্ডিল, আঁটি, লিটার.
- Payment methods: cash, bank, cheque, bKash, Nagad, Rocket.
- দাদন (buyer or wholesaler advance), বর্গা (share cropping), ভাগে পশু পালন, আড়তদার ledger.
- Seasons: রবি, খরিফ-১, খরিফ-২. Financial year defaults to July–June.
- Lakh/crore number grouping. Simple words and large touch targets for farmers.

## 2. Platform (SaaS)

- A **superadmin** manages and monitors all registered farms, subscriptions, plans, activity and platform operations.
- Each **farm organisation is a separate tenant**. No tenant, branch or user may ever see another’s data.
- A tenant can have several farms (branches).
- Build the web first: a Web Admin panel for the farm owner and manager, and a self-service web portal for workers and family members. Both must work well on a cheap Android phone.
- Version the API (`/api/v1`) so Android and iOS apps can be added later without breaking changes.

## 3. Modules

### 3.1 Farm, location and batch

- Farms, plots, ponds, sheds, apiaries: size, location, owned / leased / বর্গা, capacity.
- **Batch** is the core record: one crop season, one poultry flock, one fish stocking, one animal or one herd group. Every cost, output and event links to a batch or is marked as shared farm cost.
- Batch status: planned, active, closed. A closed batch is changed only through a correction entry.

### 3.2 Crop

- Categories: cereals, pulses, oilseeds, vegetables, fruit, flowers, fibre, spices, cash crops, fodder, medicinal, forest, mushroom, nursery. Tenants can add their own.
- Sowing to harvest schedule, plot history, seed (bought or saved), fertilizer, pesticide, irrigation (water, power, diesel), day labour and contract cost.
- Harvest quantity, storage, grading and wastage.
- Fertilizer advice is not built. Point users to the government BARC খামারি app.

### 3.3 Livestock, poultry, fish, bee and silk

- **Livestock:** dairy and fattening. Tag, breed, age, weight, purchase price, milk per day, heat, insemination, expected calving, offspring.
- **Poultry:** broiler, layer, duck and others. Daily eggs, feed, deaths, sample weight, FCR.
- **Hatchery:** eggs set, hatch date, hatched count, transfer of chicks to a new batch.
- **Fish:** fry hatchery and grow-out kept separate; shrimp, crab and snail included. Stocking density, feed, water test (pH, oxygen, ammonia), sampling weight, partial and final harvest.
- **Bee and silk:** hive or tray records, honey and cocoon output.
- **All:** feed, medicine, vaccine schedule, disease and death records with photos.
- **Out of scope:** snakes and other wildlife. The Wildlife (Conservation and Security) Act 2026 [requires a licence or permit](https://tezzfeed.com/bangladeshi-news/bangladeshs-hidden-business-of-selling-exotic-pets-1791509000817) to keep or trade wild animals.
- The app records health events. It never diagnoses or recommends a dose; it directs users to a vet.

### 3.4 Accounts, sales, dues and loans

Money rules: every addition and deduction is its own visible line; rates are configurable in Settings and never hardcoded as final; a feature with no configured rate stays off.

- Parties: buyers, suppliers, আড়তদার, lenders, partners, workers. One ledger per party.
- Sales with invoice or receipt, partial payment, due collection, discount, commission, transport, market toll as separate lines.
- Purchases and shop credit.
- Loans and instalments: principal is not income or expense; interest and fees are expense.
- দাদন: recorded as a liability, reduced when produce is delivered or money returned.
- বর্গা, ভাগ and partner shares with a statement per party.
- Government subsidy and incentive as separate income lines.
- Cash, bank and mobile wallet balances with transfers between them.

### 3.5 Inventory and purchase

- Seed, fertilizer, feed, medicine, fuel, packaging and farm produce.
- Stock is calculated only from stock movements: purchase, production, use, sale, wastage, adjustment. Nobody types a balance directly.
- Internal transfer: cow dung to a crop plot, own maize to poultry feed, hatched chicks to grow-out. Home use and gifts are recorded too.
- Low-stock and expiry alerts.

### 3.6 Approval Management

One central Approval Inbox for: expenses above a configured limit, credit sales above a party’s limit, correction entries, stock adjustments and write-offs, deaths above a configured number, loan and দাদন entries, batch closing, and role or permission changes. The superadmin has a separate inbox for subscription payments.

### 3.7 Notice and Communication

Notices and announcements by farm, role or person; task and payment reminders; read status. In-app and email. SMS only through a configurable gateway. Delivery status shows only what the provider reports.

### 3.8 Tasks, health and alerts

- “Today” screen: vaccine, medicine, irrigation, harvest, calving, instalment, due collection.
- Recurring schedules from templates.
- Alerts: unusual rise in deaths, fall in milk or eggs, low stock, overdue task. Thresholds are set by the tenant.
- **Withdrawal period:** after a medicine or pesticide, the tenant enters the waiting days from the label or vet; a sale inside that period is blocked unless an authorised user overrides with a reason.

### 3.9 Machinery, workers, documents and photos

- Machinery purchase, repair, fuel, running hours, service reminders, rental income.
- Day labour and contract workers: attendance, work done, wage, advance, payment. No employee HR or payroll.
- Dated photos and documents in R2, linked to a batch, animal, expense or party.

### 3.10 Reports and Analytics

- Daily and monthly; farm-wise and batch-wise profit and loss; cash flow; due aging; stock; production; mortality; loan schedule.
- Custom report builder: pick data, columns, filters and sorting; save; re-run; download Excel or CSV.
- Money reports require explicit permission.

### 3.11 Users, roles and permissions

Super Admin (platform), Farm Owner, Manager, Accountant, Worker or family member, and custom roles. Module-wise view, create, edit, delete and approve permissions, plus farm-wise data access.

| Role | Farm data | Money | Approve | Users |
| --- | --- | --- | --- | --- |
| Farm Owner | All farms | Full | Yes | Manage |
| Manager | Assigned farms | If granted | If granted | No |
| Accountant | Assigned farms | Full | If granted | No |
| Worker / family | Own tasks and entries | None | No | No |

### 3.12 System settings and security

Organisation profile, multiple farms, units, categories, species and breeds, expense heads, vaccine templates, alert thresholds, approval limits, financial year, language, light/dark theme, audit log, login history, password management, data backup.

## 4. SaaS essentials

- Registration with phone or email and password; guided onboarding (farm type → locations → first batch). The owner can reset a worker’s password. OTP only when an SMS gateway is configured.
- Plans with limits (farms, users, storage), trial, billing, invoices, expiry handling. Subscription payment by bKash, Nagad or bank: the tenant submits a transaction ID and it stays “pending verification” until the superadmin confirms.
- An expired tenant can still read and export its data.
- CSV import and export with a preview and row-level errors.
- Public landing page for the product under the AutoNovaQ brand.
