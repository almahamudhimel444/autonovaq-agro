'use client';

import { createContext, useContext, useEffect, useState } from 'react';

const en = {
  appName: 'AutoNovaQ Agro',
  brandSub: 'Farm Platform',
  // nav
  navMain: 'Main', navManage: 'Management', navMoney: 'Money', navSystem: 'System',
  dashboard: 'Dashboard', today: 'Today', farms: 'Farms & Places', batches: 'Batches', inventory: 'Stock',
  sales: 'Sales', parties: 'Parties & Ledger', accounts: 'Accounts', loans: 'Loans & Dadon', machinery: 'Machinery',
  tasks: 'Tasks', approvals: 'Approvals', reports: 'Reports', notices: 'Notices', settings: 'Settings', billing: 'Billing',
  users: 'Users & Roles', superadmin: 'Platform Admin', workerPortal: 'Worker Portal',
  // common
  login: 'Sign in', logout: 'Log out', register: 'Create farm account', email: 'Email', password: 'Password',
  name: 'Name', phone: 'Phone', submit: 'Submit', cancel: 'Cancel', save: 'Save', saved: 'Saved', savedFiltered: 'Saved, but hidden by the current filter', instalmentsOf: 'Instalments of', stockPurchase: 'Stock purchase', pump: 'Pump', tractor: 'Tractor', sprayer: 'Sprayer', grandTotal: 'Grand total', currentPlan: 'Current plan', requiredField: 'This field is required', currentPassword: 'Current password', newPassword: 'New password', changePassword: 'Change password', revenue: 'Revenue', rejection: 'Reject', min6: 'At least 6 characters', payable: 'We owe', ok: 'OK', logs: 'Logs', logType: 'Log type', addLog: 'Add log', usage: 'Usage', repair: 'Repair', purchasePrice: 'Purchase price', runningHours: 'Running hours', nextService: 'Next service', purchaseDate: 'Purchase date', hours: 'Hours', cost: 'Cost', apv_expense: 'Expense above limit', apv_deaths: 'Deaths above limit', apv_batch_close: 'Batch closing', apv_credit_sale: 'Credit sale above limit', apv_correction: 'Correction entry', apv_stock_adjustment: 'Stock adjustment', apv_loan: 'Loan / dadon', apv_role_change: 'Role change', apv_expense_event: 'Event expense', fld_date: 'Date', fld_account: 'Account', fld_unit: 'Unit', fld_decision: 'Decision', fld_entry_id: 'Entry', fld_batch_id: 'Batch', fld_farm_id: 'Farm', fld_party_id: 'Party', add: 'Add', edit: 'Edit', delete: 'Delete',
  close: 'Close', search: 'Search', filter: 'Filter', all: 'All', actions: 'Actions', status: 'Status', date: 'Date',
  amount: 'Amount', reason: 'Reason', note: 'Note', notes: 'Notes', view: 'View', export: 'Export', month: 'Month',
  total: 'Total', active: 'Active', pending: 'Pending', approved: 'Approved', rejected: 'Rejected', closed: 'Closed',
  planned: 'Planned', noData: 'No data yet', language: 'Language', theme: 'Theme', lightMode: 'Light mode', darkMode: 'Dark mode',
  loading: 'Loading...', back: 'Back', details: 'Details', print: 'Print', select: 'Select', optional: 'optional',
  savedFiltered: 'Saved, but the current filter hides this row',
  searchPlaceholder: 'Search...', allTypes: 'All types',
  // landing
  landTag: 'One platform for crops, poultry, fish, livestock, stock, accounts and reports',
  landTitle: 'Simple farm accounting for every farm in Bangladesh',
  landLead: 'Track every cost, sale, due, dadon and batch — in Bangla and English. Know the real profit of each crop, flock, pond and cow. Get alerts before loss.',
  landStart: 'Create your farm account', landLogin: 'Sign in to your farm',
  landF1: 'Batch profit and loss', landF1d: 'A crop season, a poultry flock, a pond or a cow — see the real profit of each one.',
  landF2: 'Money the village way', landF2d: 'Due, dadon, borga, partner share, loans and instalments in one clean ledger.',
  landF3: 'Batch-based stock', landF3d: 'Feed, medicine, seed and fertilizer stock is built from movements, never typed by hand.',
  landF4: 'Today list and alerts', landF4d: 'Vaccine, irrigation, calving, instalment and due collection reminders, plus early warnings.',
  landF5: 'Safe sales', landF5d: 'Withdrawal period after medicine or pesticide blocks a sale until the waiting days pass.',
  landF6: 'Roles and separate farms', landF6d: 'Owner, manager, accountant and worker each see only what they should.',
  // auth
  authLoginTitle: 'Sign in', authLoginSub: 'Use your farm account to continue.',
  authRegisterTitle: 'Create your farm', authRegisterSub: 'Start with your farm organisation and an owner account.',
  haveAccount: 'Already have an account?', noAccount: 'New farm?', signIn: 'Sign in', createAccount: 'Create account',
  orgName: 'Farm organisation name', ownerName: 'Owner name', confirmPassword: 'Confirm password', demoAccounts: 'Demo accounts',
  // dashboard
  kpiBatches: 'Active batches', kpiTasks: 'Tasks for today', kpiAlerts: 'Alerts', kpiApprovals: 'Pending approvals',
  kpiMonthSales: 'Sales this month', kpiMonthExpense: 'Expense this month', kpiAnimals: 'Animals in batches', kpiFarms: 'Farms',
  todayList: 'Today list', alertsTitle: 'Alerts', activeBatches: 'Active batches', cashPosition: 'Cash position',
  cashPositionParts: 'Cash + bKash + Bank + Nagad + Rocket',
  negativeAccountsWarn: 'One or more accounts have a negative balance. Check the money ledger.',
  quickActions: 'Quick actions', addEvent: 'Add daily entry', addSale: 'New sale', addExpense: 'New expense', addTask: 'New task',
  noTasks: 'No tasks for today', noAlerts: 'No alerts', markDone: 'Mark done',
  // batches
  batchName: 'Batch name', kind: 'Kind', commodity: 'Commodity / species', category: 'Category', season: 'Season',
  startDate: 'Start date', expectedEnd: 'Expected end', openingCount: 'Opening count', openingWeight: 'Opening weight (kg)',
  openingValue: 'Opening value (Tk)', farm: 'Farm', location: 'Place', closeBatch: 'Close batch', closedBatch: 'Closed',
  profit: 'Profit / Loss', income: 'Income', expense: 'Expense', events: 'Entries', deaths: 'Deaths', addBatch: 'Add batch',
  crop: 'Crop', poultry: 'Poultry', fish: 'Fish', hatchery: 'Hatchery', livestock: 'Livestock', bee: 'Bee', silk: 'Silk',
  milk: 'Milk', egg: 'Eggs', harvest: 'Harvest', honey: 'Honey', cocoon: 'Cocoon', mortality: 'Death', vaccine: 'Vaccine',
  medicine: 'Medicine', weight: 'Weight', feed: 'Feed', irrigation: 'Irrigation', fertilizer: 'Fertilizer',
  waterTest: 'Water test', sampling: 'Sampling', insemination: 'Insemination', calving: 'Calving', sowing: 'Sowing',
  other: 'Other', due_collection: 'Due collection', service: 'Service', qty: 'Quantity', unit: 'Unit', value: 'Value', withdrawalDays: 'Withdrawal days (waiting days)',
  eventType: 'Entry type', stockItem: 'Stock item (auto stock use)', addEventBtn: 'Add entry', cost: 'Cost',
  // stock
  addItem: 'Add stock item', itemName: 'Item name', reorder: 'Low stock level', stockQty: 'In stock', avgCost: 'Average cost',
  stockValue: 'Stock value', low: 'Low', purchase: 'Purchase', use: 'Use', wastage: 'Wastage', adjustment: 'Adjustment',
  production: 'Production', homeUse: 'Home use', gift: 'Gift', transfer: 'Internal transfer', addMovement: 'Add stock entry',
  movementType: 'Movement type', fromItem: 'From item', toItem: 'To item', expiryDate: 'Expiry date', supplier: 'Supplier',
  movements: 'Stock movements', unitCost: 'Unit cost',
  // parties
  partyName: 'Party name', partyType: 'Party type', buyer: 'Buyer', supplierType: 'Supplier', arotdar: 'Arotdar',
  lender: 'Lender', partner: 'Partner', workerType: 'Worker', worker: 'Worker', address: 'Address', creditLimit: 'Credit limit',
  balance: 'Balance', ledger: 'Ledger', addParty: 'Add party', owesYou: 'owes you', youOwe: 'you owe', settled: 'Settled',
  openingBalance: 'Opening balance (Tk)',
  // accounts / sales / loans
  addExpenseTitle: 'New expense / income', type: 'Type', capital: 'Capital', account: 'Account',
  cash: 'Cash', bank: 'Bank', bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket', toAccount: 'To account',
  categoryLabel: 'Category', party: 'Party', newSale: 'New sale', unitPrice: 'Unit price', discount: 'Discount',
  commission: 'Commission', transport: 'Transport', toll: 'Market toll', paid: 'Paid', due: 'Due', invoice: 'Invoice',
  receive: 'Received', pay: 'Paid out', addPayment: 'Add payment', direction: 'Direction', againstSale: 'Against sale (optional)',
  transactionLedger: 'Money ledger', reverse: 'Reverse', reversal: 'Reversal', newLoan: 'New loan / dadon', principal: 'Principal',
  interestRate: 'Interest rate %', interest: 'Interest', instalment: 'Instalment', addInstalment: 'Add instalment',
  outstanding: 'Outstanding', loan: 'Loan', dadon: 'Dadon', viaProduce: 'Adjusted with produce delivery (no cash)',
  accountBalances: 'Account balances', receivables: 'Receivables', payables: 'Payables', transferTitle: 'Transfer between accounts',
  // tasks/notices/approvals/reports/settings
  taskTitle: 'Task title', dueDate: 'Due date', repeat: 'Repeat', none: 'None', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly',
  addTaskTitle: 'Add task', complete: 'Complete', overdue: 'Overdue', newNotice: 'New notice', title: 'Title', body: 'Message',
  audience: 'Audience', markRead: 'Mark read', read: 'Read', unread: 'Unread', approve: 'Approve', reject: 'Reject',
  reportPL: 'Profit & Loss', reportCashflow: 'Cash flow', reportAging: 'Due aging', reportStock: 'Stock report',
  reportMortality: 'Mortality & FCR', reportProduction: 'Production', reportMonthly: 'Monthly summary', reportBuilder: 'Custom report builder',
  farmWise: 'Farm-wise', batchWise: 'Batch-wise', sharedCosts: 'Shared farm costs', production: 'Production',
  dataSource: 'Data source', columns: 'Columns', sortBy: 'Sort by', runReport: 'Run report', current: 'Current', d30: '31–60 days', d60: '61–90 days', d90: '90+ days',
  mortalityPct: 'Mortality %', feedKg: 'Feed (kg)', gainKg: 'Weight (kg)', fcr: 'FCR', alive: 'Alive',
  orgProfile: 'Organisation profile', alertSettings: 'Alert thresholds', approvalSettings: 'Approval limits',
  unitSettings: 'Units & financial year', saveSettings: 'Save settings', deathsPct: 'Death alert %', milkDrop: 'Milk drop alert %',
  eggDrop: 'Egg drop alert %', expenseLimit: 'Expense approval limit (Tk)', creditLimit2: 'Credit sale limit (Tk)', deathCount: 'Death approval count',
  bighaEq: 'Shotok per Bigha', monKg: 'Kg per Mon', fyStart: 'Financial year start month', addUser: 'Add user', role: 'Role',
  owner: 'Owner', manager: 'Manager', accountant: 'Accountant', canMoney: 'Can see money', canApprove: 'Can approve', resetPassword: 'Reset password',
  passwordReset: 'New password', loginHistory: 'Login history', auditLog: 'Audit log', plan: 'Plan', statusLabel: 'Status',
  trialEnds: 'Trial / plan ends', payNow: 'Submit payment', trxId: 'Transaction ID', months: 'Months', method: 'Payment method',
  planTrial: 'Trial', planBasic: 'Basic', planStandard: 'Standard', planPro: 'Pro', perMonth: '/month', pendingPayments: 'Payment history',
  submitPayment: 'Submit payment for verification', superStats: 'Platform overview', tenants: 'Farm organisations',
  suspend: 'Suspend', activate: 'Activate', verify: 'Verify payment', rejectPayment: 'Reject', changePlan: 'Change plan',
  farmsLimit: 'Farms', usersLimit: 'Users', registerTitle: 'Create your farm', workerNote: 'Worker portal: add daily entries and view your tasks.',
  moneyHidden: 'Money data is hidden for your role.', batchDetail: 'Batch details', costEntries: 'Cost & money entries', stockUsed: 'Stock used in this batch',
  // units
  kg: 'kg', mon: 'mon', pcs: 'pcs', litre: 'litre', shotok: 'shotok', katha: 'katha', bigha: 'bigha', decimal: 'decimal',
  // ---- added enum labels (no raw database values on screen) ----
  plot: 'Land', pond: 'Pond', shed: 'Shed', apiary: 'Apiary', shed_silk: 'Silk house', house: 'House',
  ownership: 'Ownership', owned: 'Owned', leased: 'Leased', borga: 'Borga (share)',
  capacity: 'Capacity', size: 'Size', rentAmount: 'Rent (Tk)', totalArea: 'Total area',
  sqft: 'sqft', birds: 'birds', dose: 'dose', bag: 'bag', bundle: 'bundle', dozen: 'dozen', hali: 'hali', aati: 'aati', time: 'time', ml: 'ml',
  rabi: 'Rabi', 'kharif-1': 'Kharif-1', 'kharif-2': 'Kharif-2',
  verified: 'Verified', suspended: 'Suspended', expired: 'Expired', trial: 'Trial', done: 'Done',
  stock_purchase: 'Stock purchase', loan_received: 'Loan received', loan_repayment: 'Loan repaid',
  dadon_received: 'Dadon received', dadon_return: 'Dadon returned', sale: 'Sale', supplier_payment: 'Supplier payment',
  other_income: 'Other income', subsidy: 'Subsidy', rental: 'Rental income', interest_income: 'Interest income',
  labour: 'Labour', rent: 'Rent', equipment: 'Equipment', breed: 'Breed stock', breeding: 'Breeding', pesticide: 'Pesticide',
  seed: 'Seed', fuel: 'Fuel', packaging: 'Packaging', produce: 'Produce', machinery_repair: 'Machinery repair',
  machinery_service: 'Machinery service', payment: 'Payment', opening: 'Opening balance', sale_correction: 'Sale correction',
  water_test: 'Water test', home_use: 'Home use', feeding: 'Feeding', recipe: 'Recipe',
  transfer_in: 'Transfer in', transfer_out: 'Transfer out',
  repair: 'Repair', usage: 'Usage (hours)', machineryLogs: 'Logs', addLog: 'Add log', hours: 'Hours',
  ap_expense: 'Expense above limit', ap_deaths: 'Deaths above limit', ap_batch_close: 'Batch closing',
  ap_credit_sale: 'Credit sale above limit', ap_correction: 'Correction entry',
  audienceAll: 'Everyone', audienceWorkers: 'Workers', audienceManagers: 'Managers', audienceAccountants: 'Accountants',
  invoiceView: 'Invoice', printInvoice: 'Print invoice', download: 'Download', editSale: 'Edit sale', viewInvoice: 'View invoice',
  dueOnly: 'Due only', allParties: 'All parties', allCategories: 'All categories', allMovements: 'All movements',
  paidInFull: 'Paid in full', cashBuyer: 'Cash buyer', dueToday: 'Due today', todayOnly: 'Today', plannedTab: 'Planned', doneTab: 'Done',
  totalIncome: 'Total income', totalExpense: 'Total expense', totalProfit: 'Total profit', sharedRow: 'Shared / general',
  includingShared: 'including shared / general', payableRow: 'Payable (we owe)',
  saveErrors: 'Please check the highlighted values',
  negField: 'cannot be negative', invalidPhone: 'Enter a valid Bangladeshi mobile number (e.g. 01712345678)',
  enterQtyOrValue: 'Enter a quantity or a value', enterQty: 'Enter a quantity more than 0',
  saleNote: 'Sale note', interestCol: 'Interest %',
  // custom report sources & columns
  src_batches: 'Batches', src_events: 'Daily entries', src_sales: 'Sales', src_transactions: 'Money ledger',
  src_parties: 'Parties', src_stock_movements: 'Stock movements', src_tasks: 'Tasks', src_loans: 'Loans',
  col_id: 'ID', col_name: 'Name', col_kind: 'Kind', col_commodity: 'Commodity', col_season: 'Season',
  col_start_date: 'Start date', col_expected_end: 'Expected end', col_status: 'Status', col_opening_count: 'Opening count',
  col_batch_id: 'Batch', col_date: 'Date', col_type: 'Type', col_qty: 'Quantity', col_unit: 'Unit', col_value: 'Value',
  col_notes: 'Notes', col_party_id: 'Party', col_invoice_no: 'Invoice', col_unit_price: 'Unit price', col_total: 'Total',
  col_paid: 'Paid', col_account: 'Account', col_category: 'Category', col_head: 'Head', col_amount: 'Amount', col_phone: 'Phone',
  col_address: 'Address', col_credit_limit: 'Credit limit', col_item_id: 'Item', col_unit_cost: 'Unit cost',
  col_title: 'Title', col_due_date: 'Due date', col_repeat: 'Repeat', col_principal: 'Principal', col_interest_rate: 'Interest %',
  rowsLabel: 'rows', from: 'From', to: 'To',
  // audit human labels
  act_create: 'Created', act_update: 'Updated', act_delete: 'Deleted', act_reverse: 'Reversed', act_close: 'Closed',
  act_instalment: 'Instalment', act_transfer: 'Transfer', act_register: 'Registered', act_login: 'Signed in',
  act_change_password: 'Password changed', act_create_user: 'User created', act_update_user: 'User updated',
  act_update_settings: 'Settings updated', act_withdrawal_override: 'Withdrawal override',
  act_approved: 'Approved', act_rejected: 'Rejected', act_migration: 'Data migration',
  ent_batch: 'batch', ent_sale: 'sale', ent_transaction: 'money entry', ent_payment: 'payment', ent_loan: 'loan',
  ent_instalment: 'instalment', ent_event: 'daily entry', ent_party: 'party', ent_farm: 'farm', ent_location: 'place',
  ent_stock_item: 'stock item', ent_stock_movement: 'stock movement', ent_machinery: 'machine', ent_machinery_log: 'machine log',
  ent_notice: 'notice', ent_user: 'user', ent_settings: 'settings', ent_tenant: 'organisation', ent_approval: 'approval',
  ent_subscription: 'payment', ent_stock: 'stock', ent_system: 'system',
  fld_name: 'Name', fld_kind: 'Kind', fld_total: 'Total', fld_paid: 'Paid', fld_due: 'Due', fld_amount: 'Amount',
  fld_type: 'Type', fld_category: 'Category', fld_direction: 'Direction', fld_principal: 'Principal', fld_interest: 'Interest',
  fld_reason: 'Reason', fld_status: 'Status', fld_plan: 'Plan', fld_months: 'Months', fld_keys: 'Sections changed',
  fld_email: 'Email', fld_role: 'Role', fld_qty: 'Quantity', fld_item: 'Item', fld_value: 'Value', fld_notes: 'Notes',
  fld_title: 'Title', fld_hours: 'Hours', fld_cost: 'Cost', fld_machinery: 'Machine', fld_from: 'From', fld_to: 'To',
  fld_reversal_id: 'Correction entry', fld_day: 'Day', fld_phone: 'Phone', fld_opening: 'Opening balance',
};

const bn = {
  appName: 'অটোনোভাক এগ্রো',
  brandSub: 'খামার প্ল্যাটফর্ম',
  navMain: 'প্রধান', navManage: 'ব্যবস্থাপনা', navMoney: 'টাকা-পয়সা', navSystem: 'সিস্টেম',
  dashboard: 'ড্যাশবোর্ড', today: 'আজকের কাজ', farms: 'খামার ও জায়গা', batches: 'ব্যাচ', inventory: 'স্টক',
  sales: 'বিক্রি', parties: 'ব্যক্তি ও খতিয়ান', accounts: 'হিসাব', loans: 'ঋণ ও দাদন', machinery: 'যন্ত্রপাতি',
  tasks: 'কাজ', approvals: 'অনুমোদন', reports: 'রিপোর্ট', notices: 'নোটিশ', settings: 'সেটিংস', billing: 'বিলিং',
  users: 'ব্যবহারকারী ও ভূমিকা', superadmin: 'প্ল্যাটফর্ম অ্যাডমিন', workerPortal: 'কর্মী পোর্টাল',
  login: 'লগইন', logout: 'লগআউট', register: 'খামারের হিসাব খুলুন', email: 'ইমেইল', password: 'পাসওয়ার্ড',
  name: 'নাম', phone: 'ফোন', submit: 'জমা দিন', cancel: 'বাতিল', save: 'সংরক্ষণ', saved: 'সংরক্ষিত হয়েছে', savedFiltered: 'সংরক্ষিত হয়েছে, তবে বর্তমান ফিল্টারে দেখানো হচ্ছে না', instalmentsOf: 'কিস্তির তালিকা', stockPurchase: 'স্টক কেনা', pump: 'পাম্প', tractor: 'ট্রাক্টর', sprayer: 'স্প্রেয়ার', grandTotal: 'সর্বমোট', currentPlan: 'বর্তমান প্ল্যান', requiredField: 'এই ঘরটি পূরণ করুন', currentPassword: 'পুরনো পাসওয়ার্ড', newPassword: 'নতুন পাসওয়ার্ড', changePassword: 'পাসওয়ার্ড বদলান', revenue: 'আয়', rejection: 'বাতিল', min6: 'কমপক্ষে ৬ অক্ষর', payable: 'আমরা দেব', ok: 'ঠিক আছে', logs: 'লগ', logType: 'লগের ধরন', addLog: 'লগ যোগ করুন', usage: 'ব্যবহার', repair: 'মেরামত', purchasePrice: 'কেনার দাম', runningHours: 'চলার ঘণ্টা', nextService: 'পরের সার্ভিস', purchaseDate: 'কেনার তারিখ', hours: 'ঘণ্টা', cost: 'খরচ', apv_expense: 'সীমার বেশি খরচ', apv_deaths: 'সীমার বেশি মৃত্যু', apv_batch_close: 'ব্যাচ বন্ধ', apv_credit_sale: 'সীমার বেশি বাকি বিক্রি', apv_correction: 'সংশোধন এন্ট্রি', apv_stock_adjustment: 'স্টক সমন্বয়', apv_loan: 'ঋণ / দাদন', apv_role_change: 'ভূমিকা পরিবর্তন', apv_expense_event: 'ইভেন্ট খরচ', fld_date: 'তারিখ', fld_account: 'হিসাব', fld_unit: 'একক', fld_decision: 'সিদ্ধান্ত', fld_entry_id: 'এন্ট্রি', fld_batch_id: 'ব্যাচ', fld_farm_id: 'খামার', fld_party_id: 'পক্ষ', add: 'যোগ করুন', edit: 'সম্পাদনা', delete: 'মুছুন',
  close: 'বন্ধ', search: 'খুঁজুন', filter: 'ফিল্টার', all: 'সব', actions: 'কাজ', status: 'অবস্থা', date: 'তারিখ',
  amount: 'টাকা', reason: 'কারণ', note: 'নোট', notes: 'নোট', view: 'দেখুন', export: 'এক্সপোর্ট', month: 'মাস',
  total: 'মোট', active: 'চলমান', pending: 'অপেক্ষমাণ', approved: 'অনুমোদিত', rejected: 'বাতিল', closed: 'বন্ধ',
  planned: 'পরিকল্পিত', noData: 'এখনো কোনো তথ্য নেই', language: 'ভাষা', theme: 'থিম', lightMode: 'হালকা মোড', darkMode: 'গাঢ় মোড',
  loading: 'লোড হচ্ছে...', back: 'ফিরে যান', details: 'বিবরণ', print: 'প্রিন্ট', select: 'নির্বাচন করুন', optional: 'ঐচ্ছিক',
  savedFiltered: 'সংরক্ষিত হয়েছে, কিন্তু বর্তমান ফিল্টারে এই সারি দেখা যাচ্ছে না',
  searchPlaceholder: 'খুঁজুন...', allTypes: 'সব ধরন',
  landTag: 'ফসল, পোল্ট্রি, মাছ, পশু, স্টক, হিসাব আর রিপোর্ট একসাথে',
  landTitle: 'বাংলাদেশের প্রতিটা খামারের জন্য সহজ হিসাব',
  landLead: 'প্রতিটা খরচ, বিক্রি, বাকি, দাদন আর ব্যাচের হিসাব রাখুন — বাংলা ও ইংরেজিতে। জানুন কোন ফসল, মুরগি, পুকুর বা গরুতে আসল লাভ কত। ক্ষতির আগেই সতর্কবার্তা পান।',
  landStart: 'খামারের হিসাব খুলুন', landLogin: 'খামারে লগইন করুন',
  landF1: 'ব্যাচ ধরে লাভ-লস', landF1d: 'ধানের একটা মৌসুম, মুরগির ব্যাচ, একটা পুকুর বা একটা গরু — প্রতিটার আসল লাভ দেখুন।',
  landF2: 'গ্রামের টাকার নিয়ম', landF2d: 'বাকি, দাদন, বর্গা, অংশীদারি ভাগ, ঋণ আর কিস্তি — সব এক পরিষ্কার খতিয়ানে।',
  landF3: 'লেনদেন থেকে স্টক', landF3d: 'খাবার, ওষুধ, বীজ আর সারের স্টক লেনদেন থেকে হিসাব হয়, হাতে লেখা যায় না।',
  landF4: 'আজকের কাজ ও সতর্কতা', landF4d: 'টিকা, সেচ, প্রসব, কিস্তি আর বাকি আদায়ের রিমাইন্ডার, সাথে আগাম সতর্কবার্তা।',
  landF5: 'নিরাপদ বিক্রি', landF5d: 'ওষুধ বা কীটনাশকের পর অপেক্ষাকাল শেষ না হলে বিক্রি বন্ধ থাকে।',
  landF6: 'ভূমিকা ও আলাদা খামার', landF6d: 'মালিক, ম্যানেজার, হিসাবরক্ষক আর কর্মী — প্রত্যেকে শুধু নিজের কাজ দেখে।',
  authLoginTitle: 'লগইন', authLoginSub: 'চালিয়ে যেতে খামারের অ্যাকাউন্ট ব্যবহার করুন।',
  authRegisterTitle: 'আপনার খামার খুলুন', authRegisterSub: 'খামারের সংস্থা আর মালিক অ্যাকাউন্ট দিয়ে শুরু করুন।',
  haveAccount: 'আগে থেকে অ্যাকাউন্ট আছে?', noAccount: 'নতুন খামার?', signIn: 'লগইন', createAccount: 'অ্যাকাউন্ট খুলুন',
  orgName: 'খামারের নাম', ownerName: 'মালিকের নাম', confirmPassword: 'পাসওয়ার্ড নিশ্চিত করুন', demoAccounts: 'ডেমো অ্যাকাউন্ট',
  kpiBatches: 'চলমান ব্যাচ', kpiTasks: 'আজকের কাজ', kpiAlerts: 'সতর্কতা', kpiApprovals: 'অপেক্ষমাণ অনুমোদন',
  kpiMonthSales: 'এ মাসের বিক্রি', kpiMonthExpense: 'এ মাসের খরচ', kpiAnimals: 'ব্যাচের প্রাণী', kpiFarms: 'খামার',
  todayList: 'আজকের তালিকা', alertsTitle: 'সতর্কতা', activeBatches: 'চলমান ব্যাচ', cashPosition: 'হাতে টাকা',
  cashPositionParts: 'নগদ + বিকাশ + ব্যাংক + নগদ (মোবাইল) + রকেট',
  negativeAccountsWarn: 'একটি বা একাধিক অ্যাকাউন্টের জের ঋণাত্মক। টাকার খতিয়ান দেখুন।',
  quickActions: 'দ্রুত কাজ', addEvent: 'দৈনিক এন্ট্রি', addSale: 'নতুন বিক্রি', addExpense: 'নতুন খরচ', addTask: 'নতুন কাজ',
  noTasks: 'আজকের জন্য কোনো কাজ নেই', noAlerts: 'কোনো সতর্কতা নেই', markDone: 'সম্পন্ন করুন',
  batchName: 'ব্যাচের নাম', kind: 'ধরন', commodity: 'পণ্য / প্রজাতি', category: 'শ্রেণি', season: 'মৌসুম',
  startDate: 'শুরুর তারিখ', expectedEnd: 'সম্ভাব্য শেষ', openingCount: 'শুরুর সংখ্যা', openingWeight: 'শুরুর ওজন (কেজি)',
  openingValue: 'শুরুর মূল্য (টাকা)', farm: 'খামার', location: 'জায়গা', closeBatch: 'ব্যাচ বন্ধ করুন', closedBatch: 'বন্ধ',
  profit: 'লাভ / ক্ষতি', income: 'আয়', expense: 'খরচ', events: 'এন্ট্রি', deaths: 'মৃত্যু', addBatch: 'ব্যাচ যোগ করুন',
  crop: 'ফসল', poultry: 'পোল্ট্রি', fish: 'মাছ', hatchery: 'হ্যাচারি', livestock: 'পশু', bee: 'মৌমাছি', silk: 'রেশম',
  milk: 'দুধ', egg: 'ডিম', harvest: 'ফসল তোলা', honey: 'মধু', cocoon: 'গুটি', mortality: 'মৃত্যু', vaccine: 'টিকা',
  medicine: 'ওষুধ', weight: 'ওজন', feed: 'খাবার', irrigation: 'সেচ', fertilizer: 'সার',
  waterTest: 'পানির পরীক্ষা', sampling: 'স্যাম্পলিং', insemination: 'প্রজনন', calving: 'প্রসব', sowing: 'রোপণ',
  other: 'অন্যান্য', due_collection: 'বাকি আদায়', service: 'সার্ভিস', qty: 'পরিমাণ', unit: 'একক', value: 'মূল্য', withdrawalDays: 'অপেক্ষাকাল (দিন)',
  eventType: 'এন্ট্রির ধরন', stockItem: 'স্টক আইটেম (স্টক কমবে)', addEventBtn: 'এন্ট্রি যোগ করুন', cost: 'খরচ',
  addItem: 'স্টক আইটেম যোগ করুন', itemName: 'আইটেমের নাম', reorder: 'কম স্টকের সীমা', stockQty: 'মজুদ', avgCost: 'গড় দাম',
  stockValue: 'স্টকের মূল্য', low: 'কম', purchase: 'কেনা', use: 'ব্যবহার', wastage: 'নষ্ট', adjustment: 'সমন্বয়',
  production: 'উৎপাদন', homeUse: 'ঘরে ব্যবহার', gift: 'উপহার', transfer: 'আন্তঃস্থানান্তর', addMovement: 'স্টক এন্ট্রি',
  movementType: 'লেনদেনের ধরন', fromItem: 'যে আইটেম থেকে', toItem: 'যে আইটেমে', expiryDate: 'মেয়াদ শেষের তারিখ', supplier: 'সরবরাহকারী',
  movements: 'স্টক লেনদেন', unitCost: 'একক দাম',
  partyName: 'ব্যক্তির নাম', partyType: 'ধরন', buyer: 'ক্রেতা', supplierType: 'সরবরাহকারী', arotdar: 'আড়তদার',
  lender: 'ঋণদাতা', partner: 'অংশীদার', workerType: 'কর্মী', worker: 'কর্মী', address: 'ঠিকানা', creditLimit: 'বাকির সীমা',
  balance: 'জের', ledger: 'খতিয়ান', addParty: 'ব্যক্তি যোগ করুন', owesYou: 'আপনাকে দেবে', youOwe: 'আপনি দেবেন', settled: 'পরিশোধিত',
  openingBalance: 'শুরুর জের (টাকা)',
  addExpenseTitle: 'নতুন খরচ / আয়', type: 'ধরন', capital: 'মূলধন', account: 'অ্যাকাউন্ট',
  cash: 'নগদ', bank: 'ব্যাংক', bkash: 'বিকাশ', nagad: 'নগদ (মোবাইল)', rocket: 'রকেট', toAccount: 'কোন অ্যাকাউন্টে',
  categoryLabel: 'শ্রেণি', party: 'ব্যক্তি', newSale: 'নতুন বিক্রি', unitPrice: 'একক দাম', discount: 'ছাড়',
  commission: 'কমিশন', transport: 'পরিবহন', toll: 'টোল / বাজার খরচ', paid: 'পাওয়া', due: 'বাকি', invoice: 'চালান',
  receive: 'পেয়েছি', pay: 'দিয়েছি', addPayment: 'পেমেন্ট যোগ করুন', direction: 'দিক', againstSale: 'কোন বিক্রির বিপরীতে (ঐচ্ছিক)',
  transactionLedger: 'টাকার খতিয়ান', reverse: 'বাতিল করুন', reversal: 'বিপরীত এন্ট্রি', newLoan: 'নতুন ঋণ / দাদন', principal: 'আসল',
  interestRate: 'সুদের হার %', interest: 'সুদ', instalment: 'কিস্তি', addInstalment: 'কিস্তি যোগ করুন',
  outstanding: 'বাকি', loan: 'ঋণ', dadon: 'দাদন', viaProduce: 'ফসল/মাছ দিয়ে সমন্বয় (নগদ নয়)',
  accountBalances: 'অ্যাকাউন্টের জের', receivables: 'আদায়যোগ্য', payables: 'পরিশোধযোগ্য', transferTitle: 'অ্যাকাউন্টে তহবিল স্থানান্তর',
  taskTitle: 'কাজের নাম', dueDate: 'তারিখ', repeat: 'পুনরাবৃত্তি', none: 'নেই', daily: 'প্রতিদিন', weekly: 'সাপ্তাহিক', monthly: 'মাসিক',
  addTaskTitle: 'কাজ যোগ করুন', complete: 'সম্পন্ন', overdue: 'দেরি', newNotice: 'নতুন নোটিশ', title: 'শিরোনাম', body: 'বার্তা',
  audience: 'কাদের জন্য', markRead: 'পড়া হয়েছে', read: 'পড়া', unread: 'অপঠিত', approve: 'অনুমোদন', reject: 'বাতিল',
  reportPL: 'লাভ-লস', reportCashflow: 'নগদ প্রবাহ', reportAging: 'বাকির বয়স', reportStock: 'স্টক রিপোর্ট',
  reportMortality: 'মৃত্যুহার ও FCR', reportProduction: 'উৎপাদন', reportMonthly: 'মাসিক সারসংক্ষেপ', reportBuilder: 'কাস্টম রিপোর্ট',
  farmWise: 'খামার অনুযায়ী', batchWise: 'ব্যাচ অনুযায়ী', sharedCosts: 'খামারের সাধারণ খরচ', production: 'উৎপাদন',
  dataSource: 'তথ্যের উৎস', columns: 'কলাম', sortBy: 'সাজান', runReport: 'রিপোর্ট চালান', current: 'চলতি', d30: '৩১–৬০ দিন', d60: '৬১–৯০ দিন', d90: '৯০+ দিন',
  mortalityPct: 'মৃত্যুহার %', feedKg: 'খাবার (কেজি)', gainKg: 'ওজন (কেজি)', fcr: 'FCR', alive: 'জীবিত',
  orgProfile: 'সংস্থার তথ্য', alertSettings: 'সতর্কতার সীমা', approvalSettings: 'অনুমোদনের সীমা',
  unitSettings: 'একক ও অর্থবছর', saveSettings: 'সেটিংস সংরক্ষণ', deathsPct: 'মৃত্যু সতর্কতা %', milkDrop: 'দুধ কমার সতর্কতা %',
  eggDrop: 'ডিম কমার সতর্কতা %', expenseLimit: 'খরচ অনুমোদনের সীমা (টাকা)', creditLimit2: 'বাকি বিক্রির সীমা (টাকা)', deathCount: 'মৃত্যু অনুমোদনের সংখ্যা',
  bighaEq: 'প্রতি বিঘা শতক', monKg: 'প্রতি মন কেজি', fyStart: 'অর্থবছর শুরুর মাস', addUser: 'ব্যবহারকারী যোগ করুন', role: 'ভূমিকা',
  owner: 'মালিক', manager: 'ম্যানেজার', accountant: 'হিসাবরক্ষক', canMoney: 'টাকা দেখতে পারবে', canApprove: 'অনুমোদন করতে পারবে', resetPassword: 'পাসওয়ার্ড বদল',
  passwordReset: 'নতুন পাসওয়ার্ড', loginHistory: 'লগইনের ইতিহাস', auditLog: 'অডিট লগ', plan: 'প্ল্যান', statusLabel: 'অবস্থা',
  trialEnds: 'ট্রায়াল / প্ল্যান শেষ', payNow: 'পেমেন্ট জমা দিন', trxId: 'ট্রানজেকশন আইডি', months: 'মাস', method: 'পেমেন্ট পদ্ধতি',
  planTrial: 'ট্রায়াল', planBasic: 'বেসিক', planStandard: 'স্ট্যান্ডার্ড', planPro: 'প্রো', perMonth: '/মাস', pendingPayments: 'পেমেন্টের ইতিহাস',
  submitPayment: 'যাচাইয়ের জন্য পেমেন্ট জমা দিন', superStats: 'প্ল্যাটফর্ম সারসংক্ষেপ', tenants: 'খামার সংস্থা',
  suspend: 'স্থগিত', activate: 'চালু', verify: 'পেমেন্ট যাচাই', rejectPayment: 'বাতিল', changePlan: 'প্ল্যান বদল',
  farmsLimit: 'খামার', usersLimit: 'ব্যবহারকারী', registerTitle: 'আপনার খামার খুলুন', workerNote: 'কর্মী পোর্টাল: দৈনিক এন্ট্রি দিন আর নিজের কাজ দেখুন।',
  moneyHidden: 'আপনার ভূমিকায় টাকার তথ্য দেখা যায় না।', batchDetail: 'ব্যাচের বিবরণ', costEntries: 'খরচ ও টাকার এন্ট্রি', stockUsed: 'এই ব্যাচে ব্যবহৃত স্টক',
  kg: 'কেজি', mon: 'মন', pcs: 'পিস', litre: 'লিটার', shotok: 'শতক', katha: 'কাঠা', bigha: 'বিঘা', decimal: 'শতাংশ',
  // ---- added enum labels ----
  plot: 'জমি', pond: 'পুকুর', shed: 'শেড', apiary: 'মৌবক্স', shed_silk: 'রেশম ঘর', house: 'ঘর',
  ownership: 'মালিকানা', owned: 'নিজের', leased: 'লিজ', borga: 'বর্গা',
  capacity: 'ধারণক্ষমতা', size: 'আয়তন', rentAmount: 'ভাড়া (টাকা)', totalArea: 'মোট আয়তন',
  sqft: 'বর্গফুট', birds: 'পাখি', dose: 'ডোজ', bag: 'বস্তা', bundle: 'বান্ডিল', dozen: 'ডজন', hali: 'হালি', aati: 'আটি', time: 'বার', ml: 'মি.লি.',
  rabi: 'রবি', 'kharif-1': 'খরিফ-১', 'kharif-2': 'খরিফ-২',
  verified: 'যাচাইকৃত', suspended: 'স্থগিত', expired: 'মেয়াদোত্তীর্ণ', trial: 'ট্রায়াল', done: 'সম্পন্ন',
  stock_purchase: 'স্টক কেনা', loan_received: 'ঋণ গ্রহণ', loan_repayment: 'ঋণ পরিশোধ',
  dadon_received: 'দাদন গ্রহণ', dadon_return: 'দাদন ফেরত', sale: 'বিক্রি', supplier_payment: 'সরবরাহকারীকে পেমেন্ট',
  other_income: 'অন্যান্য আয়', subsidy: 'ভর্তুকি', rental: 'ভাড়া আয়', interest_income: 'সুদ আয়',
  labour: 'শ্রমিক মজুরি', rent: 'ভাড়া', equipment: 'যন্ত্রপাতি', breed: 'জাত / বীজ প্রাণী', breeding: 'প্রজনন', pesticide: 'কীটনাশক',
  seed: 'বীজ', fuel: 'জ্বালানি', packaging: 'প্যাকেজিং', produce: 'উৎপাদিত পণ্য', machinery_repair: 'যন্ত্র মেরামত',
  machinery_service: 'যন্ত্র সার্ভিস', payment: 'পেমেন্ট', opening: 'শুরুর জের', sale_correction: 'বিক্রি সংশোধন',
  water_test: 'পানির পরীক্ষা', home_use: 'ঘরে ব্যবহার', feeding: 'খাওয়ানো', recipe: 'রেসিপি',
  transfer_in: 'স্থানান্তরে ঢোকা', transfer_out: 'স্থানান্তরে বের হওয়া',
  repair: 'মেরামত', usage: 'ব্যবহার (ঘণ্টা)', machineryLogs: 'লগ', addLog: 'লগ যোগ করুন', hours: 'ঘণ্টা',
  ap_expense: 'সীমার বেশি খরচ', ap_deaths: 'সীমার বেশি মৃত্যু', ap_batch_close: 'ব্যাচ বন্ধ',
  ap_credit_sale: 'সীমার বেশি বাকি বিক্রি', ap_correction: 'সংশোধনী এন্ট্রি',
  audienceAll: 'সবাই', audienceWorkers: 'কর্মীরা', audienceManagers: 'ম্যানেজাররা', audienceAccountants: 'হিসাবরক্ষকরা',
  invoiceView: 'চালান', printInvoice: 'চালান প্রিন্ট', download: 'ডাউনলোড', editSale: 'বিক্রি সম্পাদনা', viewInvoice: 'চালান দেখুন',
  dueOnly: 'শুধু বাকি', allParties: 'সব ব্যক্তি', allCategories: 'সব শ্রেণি', allMovements: 'সব লেনদেন',
  paidInFull: 'পুরো পরিশোধিত', cashBuyer: 'নগদ ক্রেতা', dueToday: 'আজকের কাজ', todayOnly: 'আজ', plannedTab: 'পরিকল্পিত', doneTab: 'সম্পন্ন',
  totalIncome: 'মোট আয়', totalExpense: 'মোট খরচ', totalProfit: 'মোট লাভ', sharedRow: 'সাধারণ / যৌথ খরচ',
  includingShared: 'সাধারণ খরচসহ', payableRow: 'পরিশোধযোগ্য (আমরা দেব)',
  saveErrors: 'মানগুলো আবার দেখুন',
  negField: 'ঋণাত্মক হতে পারে না', invalidPhone: 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন ০১৭১২৩৪৫৬৭৮)',
  enterQtyOrValue: 'পরিমাণ বা মূল্য দিন', enterQty: '০ এর বেশি পরিমাণ দিন',
  saleNote: 'বিক্রির নোট', interestCol: 'সুদ %',
  src_batches: 'ব্যাচ', src_events: 'দৈনিক এন্ট্রি', src_sales: 'বিক্রি', src_transactions: 'টাকার খতিয়ান',
  src_parties: 'ব্যক্তি', src_stock_movements: 'স্টক লেনদেন', src_tasks: 'কাজ', src_loans: 'ঋণ',
  col_id: 'আইডি', col_name: 'নাম', col_kind: 'ধরন', col_commodity: 'পণ্য', col_season: 'মৌসুম',
  col_start_date: 'শুরুর তারিখ', col_expected_end: 'সম্ভাব্য শেষ', col_status: 'অবস্থা', col_opening_count: 'শুরুর সংখ্যা',
  col_batch_id: 'ব্যাচ', col_date: 'তারিখ', col_type: 'ধরন', col_qty: 'পরিমাণ', col_unit: 'একক', col_value: 'মূল্য',
  col_notes: 'নোট', col_party_id: 'ব্যক্তি', col_invoice_no: 'চালান', col_unit_price: 'একক দাম', col_total: 'মোট',
  col_paid: 'পাওয়া', col_account: 'অ্যাকাউন্ট', col_category: 'শ্রেণি', col_head: 'শিরোনাম', col_amount: 'টাকা', col_phone: 'ফোন',
  col_address: 'ঠিকানা', col_credit_limit: 'বাকির সীমা', col_item_id: 'আইটেম', col_unit_cost: 'একক দাম',
  col_title: 'শিরোনাম', col_due_date: 'তারিখ', col_repeat: 'পুনরাবৃত্তি', col_principal: 'আসল', col_interest_rate: 'সুদ %',
  rowsLabel: 'সারি', from: 'থেকে', to: 'পর্যন্ত',
  act_create: 'তৈরি', act_update: 'সম্পাদনা', act_delete: 'মুছে ফেলা', act_reverse: 'বিপরীত', act_close: 'বন্ধ',
  act_instalment: 'কিস্তি', act_transfer: 'স্থানান্তর', act_register: 'নিবন্ধন', act_login: 'লগইন',
  act_change_password: 'পাসওয়ার্ড বদল', act_create_user: 'ব্যবহারকারী তৈরি', act_update_user: 'ব্যবহারকারী সম্পাদনা',
  act_update_settings: 'সেটিংস পরিবর্তন', act_withdrawal_override: 'অপেক্ষাকাল ওভাররাইড',
  act_approved: 'অনুমোদিত', act_rejected: 'বাতিল', act_migration: 'তথ্য সংশোধন',
  ent_batch: 'ব্যাচ', ent_sale: 'বিক্রি', ent_transaction: 'টাকার এন্ট্রি', ent_payment: 'পেমেন্ট', ent_loan: 'ঋণ',
  ent_instalment: 'কিস্তি', ent_event: 'দৈনিক এন্ট্রি', ent_party: 'ব্যক্তি', ent_farm: 'খামার', ent_location: 'জায়গা',
  ent_stock_item: 'স্টক আইটেম', ent_stock_movement: 'স্টক লেনদেন', ent_machinery: 'যন্ত্র', ent_machinery_log: 'যন্ত্রের লগ',
  ent_notice: 'নোটিশ', ent_user: 'ব্যবহারকারী', ent_settings: 'সেটিংস', ent_tenant: 'সংস্থা', ent_approval: 'অনুমোদন',
  ent_subscription: 'পেমেন্ট', ent_stock: 'স্টক', ent_system: 'সিস্টেম',
  fld_name: 'নাম', fld_kind: 'ধরন', fld_total: 'মোট', fld_paid: 'পাওয়া', fld_due: 'বাকি', fld_amount: 'টাকা',
  fld_type: 'ধরন', fld_category: 'শ্রেণি', fld_direction: 'দিক', fld_principal: 'আসল', fld_interest: 'সুদ',
  fld_reason: 'কারণ', fld_status: 'অবস্থা', fld_plan: 'প্ল্যান', fld_months: 'মাস', fld_keys: 'পরিবর্তিত অংশ',
  fld_email: 'ইমেইল', fld_role: 'ভূমিকা', fld_qty: 'পরিমাণ', fld_item: 'আইটেম', fld_value: 'মূল্য', fld_notes: 'নোট',
  fld_title: 'শিরোনাম', fld_hours: 'ঘণ্টা', fld_cost: 'খরচ', fld_machinery: 'যন্ত্র', fld_from: 'থেকে', fld_to: 'পর্যন্ত',
  fld_reversal_id: 'সংশোধনী এন্ট্রি', fld_day: 'দিন', fld_phone: 'ফোন', fld_opening: 'শুরুর জের',
};

const DICT = { en, bn };

// Convert Latin digits to Bangla digits (for Bangla mode).
export function toBnDigits(s) {
  return String(s).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
}

// South Asian grouping: 12,34,567 (lakh / crore).
export function groupIndian(value, decimals = 0) {
  const n = Number(value || 0);
  const neg = n < 0;
  const fixed = Math.abs(n).toFixed(decimals);
  const [whole, frac] = fixed.split('.');
  let out;
  if (whole.length <= 3) out = whole;
  else {
    const last3 = whole.slice(-3);
    const rest = whole.slice(0, -3);
    out = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
  }
  return (neg ? '-' : '') + out + (frac ? '.' + frac : '');
}

// Today's date in Asia/Dhaka as YYYY-MM-DD.
export function dhakaToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

// This month in Asia/Dhaka as YYYY-MM.
export function dhakaMonthNow() {
  return dhakaToday().slice(0, 7);
}

// UTC ISO timestamp -> 'YYYY-MM-DD HH:mm' in Asia/Dhaka (digits stay Latin; use date() for display).
export function dhakaDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

const Ctx = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLangState] = useState('bn');

  useEffect(() => {
    const saved = localStorage.getItem('agro_lang') === 'en' ? 'en' : 'bn';
    setLangState(saved);
  }, []);

  const setLang = (v) => {
    setLangState(v);
    try { localStorage.setItem('agro_lang', v); } catch { /* ignore */ }
  };

  const t = (key) => (DICT[lang] && DICT[lang][key] !== undefined ? DICT[lang][key] : en[key] !== undefined ? en[key] : key);

  // Number format: Bangla digits in bn mode, lakh/crore grouping in both.
  const fmt = (value, decimals = 0) => {
    const s = groupIndian(value, decimals);
    return lang === 'bn' ? toBnDigits(s) : s;
  };

  // Currency format: ৳ in bn mode, BDT in en mode.
  const money = (value) => {
    const n = Number(value || 0);
    const s = fmt(Math.abs(n), Math.abs(n) % 1 === 0 ? 0 : 2);
    const sign = n < 0 ? '-' : '';
    return lang === 'bn' ? `${sign}৳${s}` : `${sign}BDT ${s}`;
  };

  const date = (iso) => {
    if (!iso) return '—';
    return lang === 'bn' ? toBnDigits(iso) : String(iso);
  };

  // UTC timestamp -> Dhaka date and time, digits follow the language.
  const dateTime = (iso) => date(dhakaDateTime(iso));

  return <Ctx.Provider value={{ t, lang, setLang, fmt, money, date, dateTime }}>{children}</Ctx.Provider>;
}

export function useT() {
  return useContext(Ctx) || {
    t: (k) => en[k] || k, lang: 'bn', setLang: () => {}, fmt: (v) => String(v || 0),
    money: (v) => `৳${v || 0}`, date: (v) => v || '—', dateTime: (v) => v || '—',
  };
}
