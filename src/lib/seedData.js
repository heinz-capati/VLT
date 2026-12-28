import {
  addDaysLocal,
  getCurrentYearMonth,
  getLocalDateString,
  getNextMonth15th,
  getPhpValue,
} from './format';

export const TIERS = [
  { id: 'spendable', label: 'Spendable', tickerLabel: 'Liquidity' },
  { id: 'reserve', label: 'Reserve', tickerLabel: 'Reserve' },
  { id: 'at_work', label: 'At Work', tickerLabel: 'At Work' },
  { id: 'liability', label: 'Liabilities', tickerLabel: 'Liabilities' },
];

export const TIER_MAP = Object.fromEntries(TIERS.map((t) => [t.id, t]));

export const OUT_CATEGORIES = [
  'Living & Daily Burn',
  'Mobility & Gear',
  'Fixed / Subs',
  'Trips & One-Offs',
];

export const IN_SOURCES = ['Salary / Work', 'Allowance', 'Extra'];

export const DEFAULT_BUDGET_CAPS = {
  'Living & Daily Burn': 6000,
  'Mobility & Gear': 2500,
  'Fixed / Subs': 2000,
  'Trips & One-Offs': 3000,
};

export function createSeedBudgets(month = getCurrentYearMonth()) {
  return OUT_CATEGORIES.map((category) => ({
    month,
    category,
    monthly_cap: DEFAULT_BUDGET_CAPS[category] ?? 0,
  }));
}

export function createSeedRecurringRules(today = new Date()) {
  const currentDay = today.getDate();
  const currentYM = getCurrentYearMonth(today);
  const initialPaid = (dueDay) => (dueDay < currentDay ? currentYM : null);

  return [
    {
      id: 'seed-rec-youtube',
      name: 'YouTube Premium',
      amount: 115,
      account_id: 'seed-gcash',
      category: 'Fixed / Subs',
      due_day: 1,
      last_paid_month: initialPaid(1),
      active: true,
    },
    {
      id: 'seed-rec-canva',
      name: 'Canva Pro',
      amount: 300,
      account_id: 'seed-gcash',
      category: 'Fixed / Subs',
      due_day: 6,
      last_paid_month: initialPaid(6),
      active: true,
    },
    {
      id: 'seed-rec-icloud',
      name: 'Apple iCloud',
      amount: 59,
      account_id: 'seed-gcash',
      category: 'Fixed / Subs',
      due_day: 11,
      last_paid_month: initialPaid(11),
      active: true,
    },
    {
      id: 'seed-rec-gemini',
      name: 'Gemini AI Pro',
      amount: 275,
      account_id: 'seed-gcash',
      category: 'Fixed / Subs',
      due_day: 30,
      last_paid_month: initialPaid(30),
      active: true,
    },
  ];
}

export function createSeedTransactions() {
  return [];
}

export function computeMetrics(accounts) {
  let liquidity = 0;
  let reserve = 0;
  let atWork = 0;
  let liabilities = 0;

  for (const acc of accounts) {
    if (acc.archived) continue;
    const php = getPhpValue(acc);
    if (acc.tier === 'spendable') liquidity += php;
    else if (acc.tier === 'reserve') reserve += php;
    else if (acc.tier === 'at_work') atWork += php;
    else if (acc.tier === 'liability') liabilities += php;
  }

  return {
    liquidity,
    grossLiquidity: liquidity,
    netLiquidity: liquidity - liabilities,
    reserve,
    atWork,
    liabilities,
    netWorth: liquidity + reserve + atWork - liabilities,
  };
}

export function createSeedAccounts() {
  const due = getNextMonth15th();
  return [
    {
      id: 'seed-wallet',
      name: 'Wallet',
      institution: 'Cash',
      tier: 'spendable',
      currency: 'PHP',
      fx_rate: 1,
      balance: 1500,
      statement_type: null,
      due_date: null,
      archived: false,
      sort_order: 0,
    },
    {
      id: 'seed-bpi-debit',
      name: 'BPI Debit',
      institution: 'BPI',
      tier: 'spendable',
      currency: 'PHP',
      fx_rate: 1,
      balance: 6235,
      statement_type: null,
      due_date: null,
      archived: false,
      sort_order: 1,
    },
    {
      id: 'seed-gotyme-debit',
      name: 'GoTyme Debit',
      institution: 'GoTyme',
      tier: 'spendable',
      currency: 'PHP',
      fx_rate: 1,
      balance: 10027,
      statement_type: null,
      due_date: null,
      archived: false,
      sort_order: 2,
    },
    {
      id: 'seed-gcash',
      name: 'GCash',
      institution: 'GCash',
      tier: 'spendable',
      currency: 'PHP',
      fx_rate: 1,
      balance: 690,
      statement_type: null,
      due_date: null,
      archived: false,
      sort_order: 3,
    },
    {
      id: 'seed-maya',
      name: 'Maya',
      institution: 'Maya',
      tier: 'spendable',
      currency: 'PHP',
      fx_rate: 1,
      balance: 500,
      statement_type: null,
      due_date: null,
      archived: false,
      sort_order: 4,
    },
    {
      id: 'seed-gosave',
      name: 'GoSave',
      institution: 'GoTyme',
      tier: 'reserve',
      currency: 'PHP',
      fx_rate: 1,
      balance: 8500,
      statement_type: null,
      due_date: null,
      archived: false,
      sort_order: 5,
    },
    {
      id: 'seed-room-usd',
      name: 'Physical Vault',
      institution: 'Physical Vault',
      tier: 'reserve',
      currency: 'PHP',
      fx_rate: 1,
      balance: 14741,
      vault_holdings: [
        { id: 'vh-php', currency: 'PHP', amount: 800, fx_rate: 1 },
        { id: 'vh-usd', currency: 'USD', amount: 200, fx_rate: 62 },
        { id: 'vh-vnd', currency: 'VND', amount: 670000, fx_rate: 0.0023 },
      ],
      statement_type: null,
      due_date: null,
      archived: false,
      sort_order: 6,
    },
    {
      id: 'seed-gotyme-crypto',
      name: 'GoTyme Crypto & Gold',
      institution: 'GoTyme',
      tier: 'at_work',
      currency: 'USD',
      fx_rate: 62,
      balance: 30.91,
      statement_type: null,
      due_date: null,
      archived: false,
      sort_order: 7,
    },
    {
      id: 'seed-spaylater',
      name: 'SPayLater',
      institution: 'Shopee',
      tier: 'liability',
      currency: 'PHP',
      fx_rate: 1,
      balance: 9237,
      credit_limit: 15000,
      statement_type: 'single',
      due_date: due,
      archived: false,
      sort_order: 8,
    },
  ];
}

// Deterministic net-worth offsets leading cleanly to today's live metrics
const HISTORICAL_ANCHORS = [
  { offset: -365, delta: -11200 },
  { offset: -270, delta: -8650 },
  { offset: -180, delta: -6100 },
  { offset: -90, delta: -3950 },
  { offset: -60, delta: -2900 },
];

const DAILY_30D_DELTAS = [
  -2150, -2080, -2210, -1960, -1840, -1920, -1750, -1620, -1480, -1550,
  -1320, -1180, -1240, -1090, -980, -1050, -910, -760, -820, -680,
  -590, -640, -510, -420, -470, -340, -260, -190, -120, 0,
];

export function createSeedSnapshots(currentMetrics) {
  const today = getLocalDateString();
  const baseNetWorth = currentMetrics.netWorth;

  const anchorPoints = HISTORICAL_ANCHORS.map(({ offset, delta }) => ({
    snapshot_date: addDaysLocal(today, offset),
    net_worth: Math.round((baseNetWorth + delta) * 100) / 100,
    liquidity: Math.max(0, Math.round((currentMetrics.liquidity + delta * 0.55) * 100) / 100),
    reserve: Math.max(0, Math.round((currentMetrics.reserve + delta * 0.45) * 100) / 100),
    at_work: currentMetrics.atWork,
    liabilities: currentMetrics.liabilities,
  }));

  const dailyPoints = DAILY_30D_DELTAS.map((delta, idx) => {
    const offset = idx - (DAILY_30D_DELTAS.length - 1);
    const isToday = offset === 0;
    return {
      snapshot_date: addDaysLocal(today, offset),
      net_worth: isToday ? baseNetWorth : Math.round((baseNetWorth + delta) * 100) / 100,
      liquidity: isToday
        ? currentMetrics.liquidity
        : Math.max(0, Math.round((currentMetrics.liquidity + delta * 0.7) * 100) / 100),
      reserve: isToday
        ? currentMetrics.reserve
        : Math.max(0, Math.round((currentMetrics.reserve + delta * 0.3) * 100) / 100),
      at_work: currentMetrics.atWork,
      liabilities: currentMetrics.liabilities,
    };
  });

  return [...anchorPoints, ...dailyPoints].sort((a, b) =>
    a.snapshot_date.localeCompare(b.snapshot_date)
  );
}
