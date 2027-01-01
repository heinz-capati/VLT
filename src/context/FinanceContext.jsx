import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  addDaysLocal,
  daysUntilLocalDate,
  getCurrentYearMonth,
  getLocalDateString,
  getNextDueInfo,
  getRemainingDaysInMonth,
  getVaultHoldingAmount,
  isMultiCurrencyVault,
} from '../lib/format';
import {
  OUT_CATEGORIES,
  computeMetrics,
  createSeedAccounts,
  createSeedBudgets,
  createSeedRecurringRules,
  createSeedSnapshots,
  createSeedTransactions,
} from '../lib/seedData';
import { computeQuickRepeatSuggestions } from '../lib/quickRepeat';

const ACCOUNTS_KEY = 'vlt-preview-accounts-v1';
const SNAPSHOTS_KEY = 'vlt-preview-snapshots-v1';
const TRANSACTIONS_KEY = 'vlt-preview-transactions-v1';
const RECURRING_KEY = 'vlt-preview-recurring-v1';
const BUDGETS_KEY = 'vlt-preview-budgets-v1';
const CREDIT_LIMIT_MIGRATION_KEY = 'vlt-migrated-credit-limit-v1';
const VAULT_MIGRATION_KEY = 'vlt-migrated-vault-v1';
const VAULT_PHP_DEDUP_KEY = 'vlt-migrated-vault-php-dedup-v1';
const RECURRING_META_KEY = 'vlt-recurring-meta-v1';
const MACRO_BASELINE_CATEGORIES = new Set([
  'Living & Daily Burn',
  'Mobility & Gear',
  'Fixed / Subs',
]);
const DEFAULT_MACRO_BASELINE_BURN = 10500;

function readRecurringMeta() {
  try {
    const raw = localStorage.getItem(RECURRING_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeRecurringMetaEntry(id, rule) {
  if (!id) return;
  const meta = readRecurringMeta();
  meta[id] = {
    frequency:
      rule.frequency === 'weekly' || rule.frequency === 'custom'
        ? rule.frequency
        : 'monthly',
    interval_days: Math.max(1, Number(rule.interval_days ?? 30) || 30),
    next_due_date: rule.next_due_date || null,
  };
  persistKey(RECURRING_META_KEY, meta);
}

function deleteRecurringMetaEntry(id) {
  if (!id) return;
  const meta = readRecurringMeta();
  if (!(id in meta)) return;
  delete meta[id];
  persistKey(RECURRING_META_KEY, meta);
}

function applyRecurringMeta(rule, metaMap) {
  const m = metaMap?.[rule.id];
  if (!m) return rule;
  return normalizeRecurring({
    ...rule,
    frequency: m.frequency ?? rule.frequency,
    interval_days: m.interval_days ?? rule.interval_days,
    next_due_date: m.next_due_date ?? rule.next_due_date,
  });
}

const FinanceContext = createContext(null);

function normalizeHolding(raw, idx = 0) {
  const currency = String(raw?.currency || 'PHP').trim().toUpperCase();
  return {
    id: raw?.id || `vh-${currency.toLowerCase()}-${idx}`,
    currency,
    amount: Math.max(0, Number(raw?.amount ?? 0) || 0),
    fx_rate: currency === 'PHP' ? 1 : Math.max(0.000001, Number(raw?.fx_rate ?? 1) || 1),
  };
}

function sumVaultHoldings(holdings) {
  return holdings.reduce((sum, h) => sum + Number(h.amount || 0) * Number(h.fx_rate || 1), 0);
}

function normalizeAccount(raw) {
  const hasHoldings = Array.isArray(raw.vault_holdings);
  const vaultHoldings = hasHoldings
    ? raw.vault_holdings.map((h, i) => normalizeHolding(h, i))
    : null;

  return {
    id: raw.id,
    name: raw.name,
    institution: raw.institution,
    tier: raw.tier,
    currency: hasHoldings ? 'PHP' : String(raw.currency || 'PHP').trim().toUpperCase(),
    fx_rate: hasHoldings ? 1 : Number(raw.fx_rate ?? 1) || 1,
    balance: hasHoldings ? Math.round(sumVaultHoldings(vaultHoldings) * 100) / 100 : Number(raw.balance ?? 0) || 0,
    vault_holdings: vaultHoldings,
    credit_limit:
      raw.tier === 'liability' &&
      raw.credit_limit !== null &&
      raw.credit_limit !== undefined &&
      raw.credit_limit !== ''
        ? Math.max(0, Number(raw.credit_limit) || 0)
        : null,
    statement_type: raw.tier === 'liability' ? raw.statement_type || 'single' : null,
    due_date: raw.tier === 'liability' && raw.due_date ? raw.due_date : null,
    archived: Boolean(raw.archived),
    sort_order: Number(raw.sort_order ?? 0) || 0,
  };
}

function normalizeSnapshot(raw) {
  return {
    snapshot_date: String(raw.snapshot_date).slice(0, 10),
    net_worth: Number(raw.net_worth ?? 0) || 0,
    liquidity: Number(raw.liquidity ?? 0) || 0,
    reserve: Number(raw.reserve ?? 0) || 0,
    at_work: Number(raw.at_work ?? 0) || 0,
    liabilities: Number(raw.liabilities ?? 0) || 0,
  };
}

function normalizeTransaction(raw) {
  return {
    id: raw.id,
    type: raw.type || 'out',
    amount: Number(raw.amount ?? 0) || 0,
    fee: Number(raw.fee ?? 0) || 0,
    adjustment: Number(raw.adjustment ?? 0) || 0,
    currency: String(raw.currency || 'PHP').trim().toUpperCase(),
    fx_rate: Number(raw.fx_rate ?? 1) || 1,
    php_amount: Number(raw.php_amount ?? 0) || 0,
    from_account_id: raw.from_account_id || null,
    to_account_id: raw.to_account_id || null,
    category: raw.category || null,
    is_event: Boolean(raw.is_event),
    merchant: raw.merchant || '',
    tx_date: String(raw.tx_date || getLocalDateString()).slice(0, 10),
    recurring_rule_id: raw.recurring_rule_id || null,
    created_at: raw.created_at || new Date().toISOString(),
  };
}

function normalizeRecurring(raw) {
  const frequency =
    raw.frequency === 'weekly' || raw.frequency === 'custom'
      ? raw.frequency
      : 'monthly';
  return {
    id: raw.id,
    name: raw.name || '',
    amount: Number(raw.amount ?? 0) || 0,
    account_id: raw.account_id || null,
    category: raw.category || 'Fixed / Subs',
    due_day: Math.min(31, Math.max(1, Number(raw.due_day ?? 1) || 1)),
    frequency,
    interval_days:
      frequency === 'weekly'
        ? 7
        : Math.max(1, Number(raw.interval_days ?? 30) || 30),
    next_due_date:
      frequency === 'monthly'
        ? null
        : raw.next_due_date
          ? String(raw.next_due_date).slice(0, 10)
          : null,
    last_paid_month: raw.last_paid_month || null,
    active: raw.active !== false,
    created_at: raw.created_at || new Date().toISOString(),
  };
}

function normalizeBudget(raw, fallbackMonth) {
  return {
    month: raw.month || fallbackMonth,
    category: raw.category,
    monthly_cap: Math.max(0, Number(raw.monthly_cap ?? 0) || 0),
  };
}

function ensureBucketRows(rows, month) {
  const map = new Map(rows.map((r) => [r.category, r]));
  const defaults = createSeedBudgets(month);
  return OUT_CATEGORIES.map((cat) => {
    const found = map.get(cat);
    if (found) return normalizeBudget({ ...found, month }, month);
    return defaults.find((d) => d.category === cat) ?? { month, category: cat, monthly_cap: 0 };
  });
}

function sortTransactions(list) {
  return [...list].sort((a, b) => {
    const dateDiff = b.tx_date.localeCompare(a.tx_date);
    if (dateDiff !== 0) return dateDiff;
    return String(b.created_at).localeCompare(String(a.created_at));
  });
}

function computeBalanceDeltas(tx, accountsById) {
  const deltas = {};
  const addDelta = (accId, d, currency = 'PHP') => {
    if (!accId || !d) return;
    const code = String(currency || 'PHP').trim().toUpperCase();
    const prev = deltas[accId];
    if (prev) {
      prev.delta += d;
    } else {
      deltas[accId] = { delta: d, currency: code };
    }
  };

  if (tx.type === 'out') {
    const fromAcc = accountsById.get(tx.from_account_id);
    if (fromAcc) {
      const cur = isMultiCurrencyVault(fromAcc) ? tx.currency || 'PHP' : fromAcc.currency;
      addDelta(fromAcc.id, fromAcc.tier === 'liability' ? tx.amount : -tx.amount, cur);
    }
  } else if (tx.type === 'in') {
    const toAcc = accountsById.get(tx.to_account_id);
    if (toAcc) {
      const cur = isMultiCurrencyVault(toAcc) ? tx.currency || 'PHP' : toAcc.currency;
      addDelta(toAcc.id, toAcc.tier === 'liability' ? -tx.amount : tx.amount, cur);
    }
  } else if (tx.type === 'move') {
    const fromAcc = accountsById.get(tx.from_account_id);
    const toAcc = accountsById.get(tx.to_account_id);
    const fromCur = fromAcc
      ? isMultiCurrencyVault(fromAcc)
        ? tx.currency || 'PHP'
        : fromAcc.currency
      : tx.currency || 'PHP';
    const fromFx = fromAcc
      ? isMultiCurrencyVault(fromAcc)
        ? 1
        : fromAcc.fx_rate ?? tx.fx_rate ?? 1
      : tx.fx_rate ?? 1;
    if (fromAcc) {
      const totalFrom = tx.amount + (tx.fee || 0);
      addDelta(fromAcc.id, fromAcc.tier === 'liability' ? totalFrom : -totalFrom, fromCur);
    }
    if (toAcc) {
      const toCur = isMultiCurrencyVault(toAcc) ? 'PHP' : toAcc.currency;
      const toFx = isMultiCurrencyVault(toAcc) ? 1 : toAcc.fx_rate || 1;
      const toAmount = (tx.amount * fromFx) / toFx;
      addDelta(toAcc.id, toAcc.tier === 'liability' ? -toAmount : toAmount, toCur);
    }
  } else if (tx.type === 'sync') {
    const targetAcc = accountsById.get(tx.from_account_id);
    if (targetAcc) {
      const cur = isMultiCurrencyVault(targetAcc) ? tx.currency || 'PHP' : targetAcc.currency;
      addDelta(targetAcc.id, tx.adjustment, cur);
    }
  }

  return deltas;
}

function applyDeltas(accounts, deltas, sign = 1) {
  return accounts.map((acc) => {
    const entry = deltas[acc.id];
    if (!entry) return acc;
    const rawDelta = typeof entry === 'number' ? entry : entry.delta;
    if (!rawDelta) return acc;
    const applied = rawDelta * sign;

    if (isMultiCurrencyVault(acc)) {
      const targetCur = String(
        (typeof entry === 'object' && entry.currency) || 'PHP'
      )
        .trim()
        .toUpperCase();
      const hasHolding = acc.vault_holdings.some(
        (h) => String(h.currency || '').trim().toUpperCase() === targetCur
      );
      let nextHoldings;
      if (hasHolding) {
        nextHoldings = acc.vault_holdings.map((h) => {
          if (String(h.currency || '').trim().toUpperCase() !== targetCur) return h;
          return {
            ...h,
            amount: Math.max(0, Math.round((Number(h.amount || 0) + applied) * 10000) / 10000),
          };
        });
      } else if (applied > 0) {
        nextHoldings = [
          ...acc.vault_holdings,
          normalizeHolding(
            {
              id: makeLocalId('vh'),
              currency: targetCur,
              amount: Math.round(applied * 10000) / 10000,
              fx_rate: 1,
            },
            acc.vault_holdings.length
          ),
        ];
      } else {
        nextHoldings = acc.vault_holdings;
      }
      const nextBalance = Math.round(sumVaultHoldings(nextHoldings) * 100) / 100;
      return { ...acc, vault_holdings: nextHoldings, balance: nextBalance };
    }

    const nextBalance = Math.round((acc.balance + applied) * 10000) / 10000;
    return { ...acc, balance: nextBalance };
  });
}

function clearDuplicatedVaultPhpHolding(accountList) {
  const modifiedVaults = [];
  const nextAccounts = accountList.map((acc) => {
    if (!isMultiCurrencyVault(acc)) return acc;
    const hasDupPhp = acc.vault_holdings.some(
      (h) =>
        String(h.currency || '').trim().toUpperCase() === 'PHP' &&
        Math.abs(Number(h.amount || 0) - 800) < 0.01
    );
    if (!hasDupPhp) return acc;
    const nextHoldings = acc.vault_holdings.map((h) =>
      String(h.currency || '').trim().toUpperCase() === 'PHP' ? { ...h, amount: 0 } : h
    );
    const nextBalance = Math.round(sumVaultHoldings(nextHoldings) * 100) / 100;
    const updated = { ...acc, vault_holdings: nextHoldings, balance: nextBalance };
    modifiedVaults.push(updated);
    return updated;
  });
  return { nextAccounts, modifiedVaults };
}

function persistKey(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

function loadPreviewData() {
  const currentMonth = getCurrentYearMonth();
  let accounts;
  let snapshots;
  let transactions;
  let recurringRules;
  let budgets;

  try {
    const rawAccounts = localStorage.getItem(ACCOUNTS_KEY);
    if (rawAccounts) {
      let migrated = false;
      accounts = JSON.parse(rawAccounts).map((item) => {
        const acc = normalizeAccount(item);
        if (
          acc.id === 'seed-room-usd' &&
          (acc.name === 'Room Stash USD' || acc.institution === 'Room Stash')
        ) {
          migrated = true;
          return {
            ...acc,
            name: acc.name === 'Room Stash USD' ? 'Vault · USD' : acc.name,
            institution:
              acc.institution === 'Room Stash' ? 'Physical Vault' : acc.institution,
          };
        }
        return acc;
      });

      if (!localStorage.getItem(CREDIT_LIMIT_MIGRATION_KEY)) {
        accounts = accounts.map((acc) => {
          if (acc.id === 'seed-spaylater' && acc.credit_limit === null) {
            migrated = true;
            return { ...acc, credit_limit: 15000 };
          }
          return acc;
        });
        localStorage.setItem(CREDIT_LIMIT_MIGRATION_KEY, '1');
      }

      if (!localStorage.getItem(VAULT_MIGRATION_KEY)) {
        accounts = accounts.map((acc) => {
          if (acc.id === 'seed-room-usd' && !Array.isArray(acc.vault_holdings)) {
            migrated = true;
            const holding = normalizeHolding({
              id: 'vh-usd',
              currency: acc.currency || 'USD',
              amount: acc.balance ?? 200,
              fx_rate: acc.fx_rate ?? 62,
            });
            return normalizeAccount({
              ...acc,
              name: 'Physical Vault',
              institution: 'Physical Vault',
              vault_holdings: [holding],
            });
          }
          return acc;
        });
        localStorage.setItem(VAULT_MIGRATION_KEY, '1');
      }

      if (!localStorage.getItem(VAULT_PHP_DEDUP_KEY)) {
        const { nextAccounts, modifiedVaults } = clearDuplicatedVaultPhpHolding(accounts);
        if (modifiedVaults.length > 0) {
          accounts = nextAccounts;
          migrated = true;
        }
        localStorage.setItem(VAULT_PHP_DEDUP_KEY, '1');
      }

      if (migrated) {
        persistKey(ACCOUNTS_KEY, accounts);
      }
    }
  } catch {
    accounts = null;
  }

  if (!accounts) {
    accounts = createSeedAccounts();
    snapshots = createSeedSnapshots(computeMetrics(accounts));
    persistKey(ACCOUNTS_KEY, accounts);
    persistKey(SNAPSHOTS_KEY, snapshots);
    try {
      localStorage.setItem(CREDIT_LIMIT_MIGRATION_KEY, '1');
      localStorage.setItem(VAULT_MIGRATION_KEY, '1');
      localStorage.setItem(VAULT_PHP_DEDUP_KEY, '1');
    } catch {
      // ignore storage errors
    }
  } else {
    try {
      const rawSnapshots = localStorage.getItem(SNAPSHOTS_KEY);
      snapshots = rawSnapshots
        ? JSON.parse(rawSnapshots).map(normalizeSnapshot)
        : createSeedSnapshots(computeMetrics(accounts));
    } catch {
      snapshots = createSeedSnapshots(computeMetrics(accounts));
    }
  }

  try {
    const rawTx = localStorage.getItem(TRANSACTIONS_KEY);
    if (rawTx) {
      transactions = sortTransactions(JSON.parse(rawTx).map(normalizeTransaction));
    } else {
      transactions = sortTransactions(createSeedTransactions());
      persistKey(TRANSACTIONS_KEY, transactions);
    }
  } catch {
    transactions = sortTransactions(createSeedTransactions());
  }

  try {
    const rawRec = localStorage.getItem(RECURRING_KEY);
    if (rawRec) {
      recurringRules = JSON.parse(rawRec).map(normalizeRecurring);
    } else {
      recurringRules = createSeedRecurringRules();
      persistKey(RECURRING_KEY, recurringRules);
    }
  } catch {
    recurringRules = createSeedRecurringRules();
  }

  try {
    const rawBudgets = localStorage.getItem(BUDGETS_KEY);
    if (rawBudgets) {
      const parsed = JSON.parse(rawBudgets);
      const thisMonthRows = parsed.filter((b) => b.month === currentMonth);
      budgets =
        thisMonthRows.length > 0
          ? ensureBucketRows(thisMonthRows, currentMonth)
          : ensureBucketRows(parsed, currentMonth);
    } else {
      budgets = createSeedBudgets(currentMonth);
    }
    persistKey(BUDGETS_KEY, budgets);
  } catch {
    budgets = createSeedBudgets(currentMonth);
  }

  return { accounts, snapshots, transactions, recurringRules, budgets };
}

function upsertTodaySnapshot(nextAccounts, prevSnapshots) {
  const today = getLocalDateString();
  const m = computeMetrics(nextAccounts);
  const entry = {
    snapshot_date: today,
    net_worth: m.netWorth,
    liquidity: m.liquidity,
    reserve: m.reserve,
    at_work: m.atWork,
    liabilities: m.liabilities,
  };

  const exists = prevSnapshots.some((s) => s.snapshot_date === today);
  const next = exists
    ? prevSnapshots.map((s) => (s.snapshot_date === today ? entry : s))
    : [...prevSnapshots, entry];

  next.sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
  return { nextSnapshots: next, todayEntry: entry };
}

function makeLocalId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---------- Live Supabase schema mappers ----------

function extractDueDay(dueDate) {
  if (!dueDate) return null;
  const match = /^\d{4}-\d{2}-(\d{2})/.exec(String(dueDate));
  if (!match) return null;
  const day = Number(match[1]);
  return Number.isFinite(day) ? Math.min(31, Math.max(1, day)) : null;
}

function dueDayToNextIsoDate(dueDay) {
  if (dueDay === null || dueDay === undefined || dueDay === '') return null;
  const day = Number(dueDay);
  if (!Number.isFinite(day) || day < 1 || day > 31) return null;
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  if (day < now.getDate()) {
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const clamped = Math.min(daysInMonth, day);
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

function deriveDbAccountType(acc) {
  if (
    Array.isArray(acc.vault_holdings) ||
    String(acc.name || '').toLowerCase().includes('vault')
  ) {
    return 'vault';
  }
  if (acc.tier === 'liability') return 'credit';
  if (acc.tier === 'at_work') return 'crypto';
  const hay = `${acc.institution || ''} ${acc.name || ''}`.toLowerCase();
  if (hay.includes('gcash') || hay.includes('maya')) return 'ewallet';
  if (hay.includes('cash') || hay.includes('wallet')) return 'cash';
  return 'bank';
}

function fromDbAccount(row, holdingsList = []) {
  const isVault =
    row.type === 'vault' ||
    String(row.name || '').toLowerCase().includes('vault') ||
    holdingsList.length > 0;
  return normalizeAccount({
    id: row.id,
    name: row.name,
    institution: row.institution,
    tier: row.tier,
    currency: isVault ? 'PHP' : row.currency,
    fx_rate: isVault ? 1 : row.fx_rate,
    balance: row.balance,
    vault_holdings: isVault ? holdingsList.map((h, i) => normalizeHolding(h, i)) : null,
    credit_limit: row.credit_limit,
    statement_type: row.tier === 'liability' ? 'single' : null,
    due_date: dueDayToNextIsoDate(row.due_day),
    archived: Boolean(row.is_archived),
    sort_order: 0,
  });
}

function toDbAccount(acc, userId) {
  return {
    user_id: userId,
    name: acc.name,
    institution: acc.institution,
    tier: acc.tier,
    type: deriveDbAccountType(acc),
    currency: acc.currency,
    fx_rate: acc.fx_rate,
    balance: acc.balance,
    credit_limit: acc.credit_limit ?? null,
    due_day: extractDueDay(acc.due_date),
    is_archived: Boolean(acc.archived),
  };
}

function fromDbTransaction(row, accountsById) {
  const type = row.type || 'out';
  const fromAccountId = type === 'in' ? null : row.account_id || null;
  const toAccountId =
    type === 'in'
      ? row.to_account_id || row.account_id || null
      : type === 'move'
        ? row.to_account_id || null
        : null;
  const primaryAcc = accountsById.get(type === 'in' ? toAccountId : fromAccountId);
  const currency = primaryAcc?.currency || 'PHP';
  const fxRate = Number(primaryAcc?.fx_rate ?? 1) || 1;

  let adjustment = 0;
  if (type === 'sync') {
    const notesStr = typeof row.notes === 'string' ? row.notes : '';
    if (notesStr.startsWith('sync:')) {
      const parsed = Number(notesStr.slice(5));
      adjustment = Number.isFinite(parsed) ? parsed : Number(row.amount || 0);
    } else {
      adjustment = Number(row.amount || 0);
    }
  }

  const amount =
    type === 'sync' ? Math.abs(adjustment) : Math.abs(Number(row.amount || 0));
  const phpAmount =
    type === 'sync'
      ? Math.round(adjustment * fxRate * 100) / 100
      : Math.round(amount * fxRate * 100) / 100;

  return normalizeTransaction({
    id: row.id,
    type,
    amount,
    fee: Number(row.fee || 0),
    adjustment,
    currency,
    fx_rate: fxRate,
    php_amount: phpAmount,
    from_account_id: fromAccountId,
    to_account_id: toAccountId,
    category: row.category || null,
    is_event: row.expense_kind === 'event',
    merchant: row.merchant || '',
    tx_date: String(row.date || getLocalDateString()).slice(0, 10),
    recurring_rule_id: null,
    created_at: row.created_at || new Date().toISOString(),
  });
}

function toDbTransaction(draft, userId) {
  return {
    user_id: userId,
    type: draft.type,
    amount: draft.type === 'sync' ? Math.abs(draft.adjustment) : draft.amount,
    fee: draft.fee || 0,
    account_id: draft.type === 'in' ? draft.to_account_id : draft.from_account_id,
    to_account_id: draft.type === 'move' ? draft.to_account_id : null,
    category: draft.category || null,
    expense_kind:
      draft.type === 'out' ? (draft.is_event ? 'event' : 'regular') : 'regular',
    merchant: draft.merchant || '',
    notes: draft.type === 'sync' ? `sync:${draft.adjustment}` : null,
    date: draft.tx_date,
  };
}

function fromDbRecurring(row) {
  return normalizeRecurring({
    id: row.id,
    name: row.name,
    amount: row.amount,
    account_id: row.account_id,
    category: row.category,
    due_day: row.due_day,
    last_paid_month: row.last_paid_month,
    active: row.is_active !== false,
    created_at: row.created_at,
  });
}

// Module-level guard so React StrictMode double-mounts never seed a user twice
const inFlightRemoteSeeds = new Map();

function seedRemoteStarterData(userId, currentMonth) {
  if (inFlightRemoteSeeds.has(userId)) {
    return inFlightRemoteSeeds.get(userId);
  }

  const promise = (async () => {
    // Count ALL accounts for user (including archived) to prevent re-seeding
    const { count, error: countErr } = await supabase
      .from('accounts')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId);

    if (countErr) {
      return { seeded: false, error: countErr };
    }
    if ((count ?? 0) > 0) {
      return { seeded: false, error: null };
    }

    const seedAccounts = createSeedAccounts();
    const accountRows = seedAccounts.map((acc) => toDbAccount(acc, userId));

    const { data: insertedAccData, error: accInsertErr } = await supabase
      .from('accounts')
      .insert(accountRows)
      .select('*');

    if (accInsertErr) {
      return { seeded: false, error: accInsertErr };
    }

    const insertedRows = insertedAccData ?? [];
    const nameToRow = new Map(insertedRows.map((r) => [r.name, r]));
    const seedIdToUuid = new Map();
    for (const seedAcc of seedAccounts) {
      const matched = nameToRow.get(seedAcc.name);
      if (matched) seedIdToUuid.set(seedAcc.id, matched.id);
    }

    const vaultRow = nameToRow.get('Physical Vault');
    const vaultSeed = seedAccounts.find((a) => a.name === 'Physical Vault');
    const holdingRows =
      vaultRow && Array.isArray(vaultSeed?.vault_holdings)
        ? vaultSeed.vault_holdings.map((h) => ({
            user_id: userId,
            account_id: vaultRow.id,
            currency: String(h.currency || 'USD').toUpperCase(),
            amount: Number(h.amount || 0),
            fx_rate: Number(h.fx_rate || 1),
          }))
        : [];

    const seedBudgets = createSeedBudgets(currentMonth);
    const budgetRows = seedBudgets.map((b) => ({
      user_id: userId,
      category: b.category,
      monthly_cap: b.monthly_cap,
    }));

    const seedRecurring = createSeedRecurringRules();
    const recurringRows = seedRecurring.map((r) => ({
      user_id: userId,
      name: r.name,
      amount: r.amount,
      account_id: seedIdToUuid.get(r.account_id) ?? null,
      category: r.category,
      due_day: r.due_day,
      last_paid_month: r.last_paid_month ?? null,
      is_active: true,
    }));

    const [vhRes, budRes, recRes] = await Promise.all([
      holdingRows.length > 0
        ? supabase.from('vault_holdings').insert(holdingRows).select('*')
        : Promise.resolve({ data: [], error: null }),
      supabase.from('budgets').insert(budgetRows).select('*'),
      supabase.from('recurring_rules').insert(recurringRows).select('*'),
    ]);

    const firstErr = vhRes.error || budRes.error || recRes.error || null;
    const holdingsByAcc = new Map();
    for (const h of vhRes.data ?? []) {
      const list = holdingsByAcc.get(h.account_id) ?? [];
      list.push(h);
      holdingsByAcc.set(h.account_id, list);
    }

    // Preserve intended display order matching seedAccounts
    const orderByName = new Map(seedAccounts.map((a) => [a.name, a.sort_order]));
    const hydratedAccounts = insertedRows
      .map((row) => fromDbAccount(row, holdingsByAcc.get(row.id) ?? []))
      .sort((a, b) => (orderByName.get(a.name) ?? 99) - (orderByName.get(b.name) ?? 99));

    const hydratedRecurring = (recRes.data ?? [])
      .map(fromDbRecurring)
      .sort((a, b) => a.due_day - b.due_day);

    return {
      seeded: true,
      accounts: hydratedAccounts,
      snapshots: createSeedSnapshots(computeMetrics(hydratedAccounts)),
      budgets: ensureBucketRows(budRes.data ?? seedBudgets, currentMonth),
      recurringRules: hydratedRecurring,
      error: firstErr,
    };
  })();

  inFlightRemoteSeeds.set(userId, promise);
  promise.finally(() => {
    inFlightRemoteSeeds.delete(userId);
  });
  return promise;
}

export function FinanceProvider({ children }) {
  const { user, previewMode } = useAuth();
  const isRemote = Boolean(user && isSupabaseConfigured && supabase);

  const [accounts, setAccounts] = useState([]);
  const [snapshots, setSnapshots] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [recurringRules, setRecurringRules] = useState([]);
  const [budgets, setBudgets] = useState(() => createSeedBudgets());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const currentMonth = getCurrentYearMonth();

  useEffect(() => {
    let active = true;

    async function load() {
      setError(null);
      if (isRemote) {
        setLoading(true);
        const [accRes, vhRes, txRes, recRes, budRes] = await Promise.all([
          supabase
            .from('accounts')
            .select('*')
            .eq('is_archived', false)
            .order('created_at', { ascending: true }),
          supabase.from('vault_holdings').select('*'),
          supabase
            .from('transactions')
            .select('*')
            .order('date', { ascending: false })
            .order('created_at', { ascending: false }),
          supabase
            .from('recurring_rules')
            .select('*')
            .order('due_day', { ascending: true }),
          supabase.from('budgets').select('*'),
        ]);

        if (!active) return;

        const firstErr =
          accRes.error || vhRes.error || txRes.error || recRes.error || budRes.error;
        if (firstErr) {
          setError(firstErr.message || 'Failed to load finance data.');
        }

        const rawAccounts = accRes.data ?? [];

        if (!accRes.error && rawAccounts.length === 0 && user) {
          const seedResult = await seedRemoteStarterData(user.id, currentMonth);
          if (!active) return;
          if (seedResult.error) {
            setError(seedResult.error.message || 'Failed to seed starter data.');
          }
          if (seedResult.seeded) {
            setAccounts(seedResult.accounts);
            setSnapshots(seedResult.snapshots);
            setTransactions([]);
            setRecurringRules(seedResult.recurringRules);
            setBudgets(seedResult.budgets);
            setLoading(false);
            return;
          }
        }

        const holdingsByAcc = new Map();
        for (const h of vhRes.data ?? []) {
          const list = holdingsByAcc.get(h.account_id) ?? [];
          list.push(h);
          holdingsByAcc.set(h.account_id, list);
        }

        let remoteAccounts = rawAccounts.map((row) =>
          fromDbAccount(row, holdingsByAcc.get(row.id) ?? [])
        );

        if (user) {
          const remoteDedupKey = `${VAULT_PHP_DEDUP_KEY}:${user.id}`;
          let alreadyDeduped = false;
          try {
            alreadyDeduped = localStorage.getItem(remoteDedupKey) === '1';
          } catch {
            alreadyDeduped = false;
          }
          if (!alreadyDeduped) {
            const { nextAccounts, modifiedVaults } =
              clearDuplicatedVaultPhpHolding(remoteAccounts);
            if (modifiedVaults.length > 0) {
              remoteAccounts = nextAccounts;
              const nowIso = new Date().toISOString();
              for (const vaultAcc of modifiedVaults) {
                const { error: vhUpdErr } = await supabase
                  .from('vault_holdings')
                  .update({ amount: 0, updated_at: nowIso })
                  .eq('user_id', user.id)
                  .eq('account_id', vaultAcc.id)
                  .eq('currency', 'PHP');
                if (vhUpdErr) setError(vhUpdErr.message);

                const { error: accUpdErr } = await supabase
                  .from('accounts')
                  .update({ balance: vaultAcc.balance })
                  .eq('id', vaultAcc.id)
                  .eq('user_id', user.id);
                if (accUpdErr) setError(accUpdErr.message);
              }
            }
            try {
              localStorage.setItem(remoteDedupKey, '1');
            } catch {
              // ignore storage errors
            }
          }
        }

        const accountsById = new Map(remoteAccounts.map((a) => [a.id, a]));
        const remoteTransactions = sortTransactions(
          (txRes.data ?? []).map((row) => fromDbTransaction(row, accountsById))
        );

        const metaMap = readRecurringMeta();
        setAccounts(remoteAccounts);
        setSnapshots(createSeedSnapshots(computeMetrics(remoteAccounts)));
        setTransactions(remoteTransactions);
        setRecurringRules(
          (recRes.data ?? []).map((row) => applyRecurringMeta(fromDbRecurring(row), metaMap))
        );
        setBudgets(ensureBucketRows(budRes.data ?? [], currentMonth));
        setLoading(false);
        return;
      }

      if (previewMode) {
        const preview = loadPreviewData();
        if (!active) return;
        const metaMap = readRecurringMeta();
        setAccounts(preview.accounts.filter((a) => !a.archived));
        setSnapshots(preview.snapshots);
        setTransactions(preview.transactions);
        setRecurringRules(preview.recurringRules.map((r) => applyRecurringMeta(r, metaMap)));
        setBudgets(preview.budgets);
        setLoading(false);
        return;
      }

      setAccounts([]);
      setSnapshots([]);
      setTransactions([]);
      setRecurringRules([]);
      setBudgets(createSeedBudgets(currentMonth));
      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [isRemote, previewMode, user?.id, currentMonth]);

  const metrics = useMemo(() => computeMetrics(accounts), [accounts]);

  const institutions = useMemo(() => {
    const seen = new Map();
    for (const acc of accounts) {
      if (acc.archived) continue;
      const key = acc.institution.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, acc.institution.trim());
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  }, [accounts]);

  const dueSoonAlerts = useMemo(() => {
    return accounts
      .filter((a) => !a.archived && a.tier === 'liability' && a.due_date && a.balance > 0)
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
  }, [accounts]);

  // Phase 4: Combined DUE SOON alerts (≤ 3 days or overdue)
  const dueSoonItems = useMemo(() => {
    const items = [];

    for (const rule of recurringRules) {
      if (!rule.active || rule.last_paid_month === currentMonth) continue;
      const info = getNextDueInfo(rule);
      if (info.daysUntil <= 3) {
        items.push({
          id: `due-rec-${rule.id}`,
          kind: 'recurring',
          title: rule.name,
          amount: rule.amount,
          daysUntil: info.daysUntil,
          dateLabel: info.dateLabel,
          rule,
        });
      }
    }

    for (const acc of accounts) {
      if (acc.archived || acc.tier !== 'liability' || !acc.due_date || acc.balance <= 0) continue;
      const daysUntil = daysUntilLocalDate(acc.due_date);
      if (daysUntil !== null && daysUntil <= 3) {
        items.push({
          id: `due-liab-${acc.id}`,
          kind: 'liability',
          title: acc.name,
          amount: acc.balance * (acc.fx_rate || 1),
          daysUntil,
          dateLabel: acc.due_date,
          account: acc,
        });
      }
    }

    return items.sort((a, b) => a.daysUntil - b.daysUntil);
  }, [recurringRules, accounts, currentMonth]);

  const cashFlow30d = useMemo(() => {
    const cutoff = addDaysLocal(getLocalDateString(), -30);
    let inflows = 0;
    let outflows = 0;
    for (const tx of transactions) {
      if (tx.tx_date < cutoff) continue;
      if (tx.type === 'in') {
        inflows += tx.php_amount;
      } else if (tx.type === 'out') {
        outflows += tx.php_amount;
      } else if (tx.type === 'move' && tx.fee > 0) {
        outflows += tx.fee * (tx.fx_rate || 1);
      }
    }
    return { inflows, outflows };
  }, [transactions]);

  // Phase 4: Monthly Burn Split (Operating Burn vs One-Off Events)
  const monthlyBurn = useMemo(() => {
    let operatingBurn = 0;
    let eventBurn = 0;
    let eventCount = 0;
    const byCategory = Object.fromEntries(OUT_CATEGORIES.map((c) => [c, 0]));

    for (const tx of transactions) {
      if (!String(tx.tx_date).startsWith(currentMonth)) continue;

      if (tx.type === 'out') {
        if (tx.is_event) {
          eventBurn += tx.php_amount;
          eventCount += 1;
        } else {
          operatingBurn += tx.php_amount;
        }
        const bucket = tx.category && tx.category in byCategory ? tx.category : null;
        if (bucket) {
          byCategory[bucket] += tx.php_amount;
        }
      } else if (tx.type === 'sync' && tx.php_amount < 0) {
        const lossAmt = Math.abs(tx.php_amount);
        operatingBurn += lossAmt;
        byCategory['Living & Daily Burn'] += lossAmt;
      } else if (tx.type === 'move' && tx.fee > 0) {
        const feePhp = tx.fee * (tx.fx_rate || 1);
        operatingBurn += feePhp;
        byCategory['Living & Daily Burn'] += feePhp;
      }
    }

    const dayOfMonth = Math.max(1, new Date().getDate());
    const weeksElapsed = Math.max(1, dayOfMonth / 7);
    const weeklyAvg = operatingBurn / weeksElapsed;

    return {
      operatingBurn,
      eventBurn,
      eventCount,
      weeklyAvg,
      byCategory,
    };
  }, [transactions, currentMonth]);

  // Phase 4 (hardened): Rolling 30-day Safe to Spend + Runway anchor
  const safeToSpend = useMemo(() => {
    const freeLiquid = metrics.liquidity;
    const upcomingFixed = recurringRules
      .filter((r) => {
        if (!r.active) return false;
        const info = getNextDueInfo(r);
        if (info.isPaidThisMonth) return false;
        if (r.frequency === 'weekly' || r.frequency === 'custom') {
          return info.daysUntil <= 30;
        }
        return true;
      })
      .reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const unpaidLiabilities = metrics.liabilities;
    const daysLeft = getRemainingDaysInMonth();
    const cushion = freeLiquid - upcomingFixed - unpaidLiabilities;

    const macroBucketsBaseline = budgets.reduce((sum, b) => {
      if (!MACRO_BASELINE_CATEGORIES.has(b.category)) return sum;
      return sum + Math.max(0, Number(b.monthly_cap || 0));
    }, 0);
    const effectiveMonthlyBurn =
      monthlyBurn.operatingBurn >= 1000
        ? monthlyBurn.operatingBurn
        : macroBucketsBaseline > 0
          ? macroBucketsBaseline
          : DEFAULT_MACRO_BASELINE_BURN;

    const rollingDailyAllowance = cushion / 30;
    const runwayDays =
      effectiveMonthlyBurn > 0
        ? Math.max(0, Math.floor(cushion / (effectiveMonthlyBurn / 30)))
        : null;

    return {
      freeLiquid,
      upcomingFixed,
      unpaidLiabilities,
      daysLeft,
      cushion,
      daily: rollingDailyAllowance,
      rollingDailyAllowance,
      effectiveMonthlyBurn,
      runwayDays,
    };
  }, [
    metrics.liquidity,
    metrics.liabilities,
    recurringRules,
    budgets,
    monthlyBurn.operatingBurn,
  ]);

  const quickRepeatSuggestions = useMemo(
    () => ({
      out: computeQuickRepeatSuggestions(transactions, 'out'),
      in: computeQuickRepeatSuggestions(transactions, 'in'),
    }),
    [transactions]
  );

  const persistAccountBalancesRemote = useCallback(
    async (nextAccounts, affectedIds) => {
      if (!isRemote || !user) return;
      const uniqueIds = Array.from(new Set(affectedIds.filter(Boolean)));
      for (const accId of uniqueIds) {
        const acc = nextAccounts.find((a) => a.id === accId);
        if (!acc) continue;
        let nextBalance = acc.balance;
        if (isMultiCurrencyVault(acc)) {
          const nowIso = new Date().toISOString();
          for (const h of acc.vault_holdings) {
            const cur = String(h.currency || 'PHP').trim().toUpperCase();
            const { data: updatedRows, error: vhUpdErr } = await supabase
              .from('vault_holdings')
              .update({
                amount: Number(h.amount || 0),
                fx_rate: Number(h.fx_rate || 1),
                updated_at: nowIso,
              })
              .eq('user_id', user.id)
              .eq('account_id', acc.id)
              .eq('currency', cur)
              .select('id');
            if (vhUpdErr) {
              setError(vhUpdErr.message);
            } else if (!updatedRows || updatedRows.length === 0) {
              const { error: vhInsErr } = await supabase.from('vault_holdings').insert({
                user_id: user.id,
                account_id: acc.id,
                currency: cur,
                amount: Number(h.amount || 0),
                fx_rate: Number(h.fx_rate || 1),
                updated_at: nowIso,
              });
              if (vhInsErr) setError(vhInsErr.message);
            }
          }
          nextBalance = Math.round(sumVaultHoldings(acc.vault_holdings) * 100) / 100;
        }
        const { error: updErr } = await supabase
          .from('accounts')
          .update({ balance: nextBalance })
          .eq('id', acc.id)
          .eq('user_id', user.id);
        if (updErr) setError(updErr.message);
      }
    },
    [isRemote, user]
  );

  const upsertBudgetRemote = useCallback(
    async (category, monthlyCap) => {
      if (!isRemote || !user) return null;
      const { data: updatedRows, error: updErr } = await supabase
        .from('budgets')
        .update({ monthly_cap: monthlyCap })
        .eq('user_id', user.id)
        .eq('category', category)
        .select('id');
      if (updErr) return updErr;
      if (!updatedRows || updatedRows.length === 0) {
        const { error: insErr } = await supabase
          .from('budgets')
          .insert({ user_id: user.id, category, monthly_cap: monthlyCap });
        if (insErr) return insErr;
      }
      return null;
    },
    [isRemote, user]
  );

  const addAccount = useCallback(
    async (input) => {
      setError(null);
      const currency = String(input.currency || 'PHP').trim().toUpperCase();
      const fxRate = currency === 'PHP' ? 1 : Math.max(0.000001, Number(input.fx_rate) || 1);
      const tier = input.tier || 'spendable';
      const draft = normalizeAccount({
        id: makeLocalId('acc'),
        name: String(input.name || '').trim(),
        institution: String(input.institution || '').trim(),
        tier,
        currency,
        fx_rate: fxRate,
        balance: Number(input.balance) || 0,
        vault_holdings: input.vault_holdings ?? null,
        credit_limit:
          tier === 'liability' &&
          input.credit_limit !== null &&
          input.credit_limit !== undefined &&
          input.credit_limit !== ''
            ? Math.max(0, Number(input.credit_limit) || 0)
            : null,
        statement_type: tier === 'liability' ? input.statement_type || 'single' : null,
        due_date: tier === 'liability' && input.due_date ? input.due_date : null,
        archived: false,
        sort_order: accounts.length,
      });

      const nextAccounts = [...accounts, draft];
      const { nextSnapshots } = upsertTodaySnapshot(nextAccounts, snapshots);
      setAccounts(nextAccounts);
      setSnapshots(nextSnapshots);

      if (isRemote && user) {
        const { data, error: insertError } = await supabase
          .from('accounts')
          .insert(toDbAccount(draft, user.id))
          .select('*')
          .single();

        if (insertError) {
          setError(insertError.message);
          return null;
        }
        let savedHoldings = [];
        if (Array.isArray(draft.vault_holdings) && draft.vault_holdings.length > 0) {
          const { data: vhData, error: vhErr } = await supabase
            .from('vault_holdings')
            .insert(
              draft.vault_holdings.map((h) => ({
                user_id: user.id,
                account_id: data.id,
                currency: String(h.currency || 'PHP').toUpperCase(),
                amount: Number(h.amount || 0),
                fx_rate: Number(h.fx_rate || 1),
              }))
            )
            .select('*');
          if (vhErr) setError(vhErr.message);
          savedHoldings = vhData ?? [];
        }
        const saved = fromDbAccount(data, savedHoldings);
        setAccounts((curr) => curr.map((a) => (a.id === draft.id ? saved : a)));
        return saved;
      }

      persistKey(ACCOUNTS_KEY, nextAccounts);
      persistKey(SNAPSHOTS_KEY, nextSnapshots);
      return draft;
    },
    [accounts, snapshots, isRemote, user]
  );

  const updateAccount = useCallback(
    async (id, patch) => {
      setError(null);
      const nextAccounts = accounts.map((acc) => {
        if (acc.id !== id) return acc;
        const nextTier = patch.tier ?? acc.tier;
        const nextCurrency = String(patch.currency ?? acc.currency).trim().toUpperCase();
        const nextFx =
          nextCurrency === 'PHP'
            ? 1
            : Math.max(0.000001, Number(patch.fx_rate ?? acc.fx_rate) || 1);
        return normalizeAccount({
          ...acc,
          ...patch,
          tier: nextTier,
          currency: nextCurrency,
          fx_rate: nextFx,
          statement_type:
            nextTier === 'liability' ? patch.statement_type ?? acc.statement_type ?? 'single' : null,
          credit_limit:
            nextTier === 'liability'
              ? patch.credit_limit !== undefined
                ? patch.credit_limit
                : acc.credit_limit
              : null,
          due_date: nextTier === 'liability' ? patch.due_date ?? acc.due_date ?? null : null,
        });
      });

      const updated = nextAccounts.find((a) => a.id === id);
      if (!updated) return;

      const { nextSnapshots } = upsertTodaySnapshot(nextAccounts, snapshots);
      setAccounts(nextAccounts);
      setSnapshots(nextSnapshots);

      if (isRemote && user) {
        const dbPayload = toDbAccount(updated, user.id);
        delete dbPayload.user_id;
        delete dbPayload.is_archived;
        const { error: updateError } = await supabase
          .from('accounts')
          .update(dbPayload)
          .eq('id', id)
          .eq('user_id', user.id);

        if (updateError) {
          setError(updateError.message);
          return;
        }
        return;
      }

      persistKey(ACCOUNTS_KEY, nextAccounts);
      persistKey(SNAPSHOTS_KEY, nextSnapshots);
    },
    [accounts, snapshots, isRemote, user]
  );

  const updateVaultHoldings = useCallback(
    async (accountId, rawHoldings) => {
      const normalized = rawHoldings.map((h, i) => normalizeHolding(h, i));
      if (!isRemote || !user) {
        return updateAccount(accountId, { vault_holdings: normalized });
      }

      setError(null);
      const nextBalance = Math.round(sumVaultHoldings(normalized) * 100) / 100;
      const nextAccounts = accounts.map((acc) =>
        acc.id === accountId
          ? normalizeAccount({ ...acc, vault_holdings: normalized, balance: nextBalance })
          : acc
      );
      const { nextSnapshots } = upsertTodaySnapshot(nextAccounts, snapshots);
      setAccounts(nextAccounts);
      setSnapshots(nextSnapshots);

      const { error: delErr } = await supabase
        .from('vault_holdings')
        .delete()
        .eq('user_id', user.id)
        .eq('account_id', accountId);
      if (delErr) {
        setError(delErr.message);
        return;
      }

      if (normalized.length > 0) {
        const { data: savedHoldings, error: insErr } = await supabase
          .from('vault_holdings')
          .insert(
            normalized.map((h) => ({
              user_id: user.id,
              account_id: accountId,
              currency: h.currency,
              amount: h.amount,
              fx_rate: h.fx_rate,
              updated_at: new Date().toISOString(),
            }))
          )
          .select('*');
        if (insErr) {
          setError(insErr.message);
          return;
        }
        const hydrated = (savedHoldings ?? []).map((h, i) => normalizeHolding(h, i));
        setAccounts((curr) =>
          curr.map((acc) =>
            acc.id === accountId
              ? normalizeAccount({ ...acc, vault_holdings: hydrated, balance: nextBalance })
              : acc
          )
        );
      }

      const { error: accErr } = await supabase
        .from('accounts')
        .update({ balance: nextBalance })
        .eq('id', accountId)
        .eq('user_id', user.id);
      if (accErr) setError(accErr.message);
    },
    [accounts, snapshots, isRemote, user, updateAccount]
  );

  const syncAccountBalance = useCallback(
    async (id, newBalance, newFxRate) => {
      const patch = { balance: Number(newBalance) || 0 };
      if (newFxRate !== undefined && newFxRate !== null && newFxRate !== '') {
        patch.fx_rate = Number(newFxRate) || 1;
      }
      return updateAccount(id, patch);
    },
    [updateAccount]
  );

  const archiveAccount = useCallback(
    async (id) => {
      setError(null);
      const nextAccounts = accounts.filter((a) => a.id !== id);
      const { nextSnapshots } = upsertTodaySnapshot(nextAccounts, snapshots);
      setAccounts(nextAccounts);
      setSnapshots(nextSnapshots);

      if (isRemote && user) {
        const { error: archiveError } = await supabase
          .from('accounts')
          .update({ is_archived: true })
          .eq('id', id)
          .eq('user_id', user.id);

        if (archiveError) {
          setError(archiveError.message);
          return;
        }
        return;
      }

      persistKey(ACCOUNTS_KEY, nextAccounts);
      persistKey(SNAPSHOTS_KEY, nextSnapshots);
    },
    [accounts, snapshots, isRemote, user]
  );

  const addTransaction = useCallback(
    async (input) => {
      setError(null);
      const accountsById = new Map(accounts.map((a) => [a.id, a]));
      const type = input.type || 'out';
      const primaryAcc =
        type === 'in'
          ? accountsById.get(input.to_account_id)
          : accountsById.get(input.from_account_id);
      const currency = String(input.currency ?? primaryAcc?.currency ?? 'PHP').toUpperCase();
      const fxRate = Number(input.fx_rate ?? primaryAcc?.fx_rate ?? 1) || 1;

      let amount = Math.abs(Number(input.amount) || 0);
      let fee = type === 'move' ? Math.max(0, Number(input.fee) || 0) : 0;
      let adjustment = 0;

      if (type === 'sync' && primaryAcc) {
        const actual = Number(input.actual_balance ?? input.amount) || 0;
        const baseline = isMultiCurrencyVault(primaryAcc)
          ? getVaultHoldingAmount(primaryAcc, currency)
          : primaryAcc.balance;
        adjustment = Math.round((actual - baseline) * 10000) / 10000;
        amount = Math.abs(adjustment);
      }

      const phpAmount =
        type === 'sync'
          ? Math.round(adjustment * fxRate * 100) / 100
          : Math.round(amount * fxRate * 100) / 100;

      const draft = normalizeTransaction({
        id: makeLocalId('tx'),
        type,
        amount,
        fee,
        adjustment,
        currency,
        fx_rate: fxRate,
        php_amount: phpAmount,
        from_account_id: type === 'in' ? null : input.from_account_id || null,
        to_account_id: type === 'out' || type === 'sync' ? null : input.to_account_id || null,
        category: input.category || null,
        is_event: type === 'out' ? Boolean(input.is_event) : false,
        merchant: String(input.merchant || '').trim(),
        tx_date: input.tx_date || getLocalDateString(),
        recurring_rule_id: input.recurring_rule_id || null,
        created_at: new Date().toISOString(),
      });

      const deltas = computeBalanceDeltas(draft, accountsById);
      const nextAccounts = applyDeltas(accounts, deltas, 1);
      const nextTransactions = sortTransactions([draft, ...transactions]);
      const { nextSnapshots } = upsertTodaySnapshot(nextAccounts, snapshots);

      setAccounts(nextAccounts);
      setTransactions(nextTransactions);
      setSnapshots(nextSnapshots);

      if (isRemote && user) {
        const { data, error: txErr } = await supabase
          .from('transactions')
          .insert(toDbTransaction(draft, user.id))
          .select('*')
          .single();

        if (txErr) {
          setError(txErr.message);
          return null;
        }
        const saved = fromDbTransaction(data, new Map(nextAccounts.map((a) => [a.id, a])));
        setTransactions((curr) => sortTransactions(curr.map((t) => (t.id === draft.id ? saved : t))));
        await persistAccountBalancesRemote(nextAccounts, Object.keys(deltas));
        return saved;
      }

      persistKey(ACCOUNTS_KEY, nextAccounts);
      persistKey(TRANSACTIONS_KEY, nextTransactions);
      persistKey(SNAPSHOTS_KEY, nextSnapshots);
      return draft;
    },
    [accounts, transactions, snapshots, isRemote, user, persistAccountBalancesRemote]
  );

  const updateTransaction = useCallback(
    async (id, patch) => {
      setError(null);
      const existing = transactions.find((t) => t.id === id);
      if (!existing) return;

      const accountsById = new Map(accounts.map((a) => [a.id, a]));
      const oldDeltas = computeBalanceDeltas(existing, accountsById);
      const restoredAccounts = applyDeltas(accounts, oldDeltas, -1);
      const restoredById = new Map(restoredAccounts.map((a) => [a.id, a]));

      const updatedTx = normalizeTransaction({
        ...existing,
        ...patch,
        amount:
          patch.amount !== undefined
            ? Math.abs(Number(patch.amount) || 0)
            : existing.amount,
        fee:
          existing.type === 'move'
            ? Math.max(0, Number(patch.fee ?? existing.fee) || 0)
            : 0,
        adjustment:
          existing.type === 'sync'
            ? Number(patch.adjustment ?? existing.adjustment) || 0
            : 0,
        php_amount:
          existing.type === 'sync'
            ? Math.round(
                (Number(patch.adjustment ?? existing.adjustment) || 0) *
                  (existing.fx_rate || 1) *
                  100
              ) / 100
            : Math.round(
                Math.abs(Number(patch.amount ?? existing.amount) || 0) *
                  (existing.fx_rate || 1) *
                  100
              ) / 100,
      });

      const newDeltas = computeBalanceDeltas(updatedTx, restoredById);
      const nextAccounts = applyDeltas(restoredAccounts, newDeltas, 1);
      const nextTransactions = sortTransactions(
        transactions.map((t) => (t.id === id ? updatedTx : t))
      );
      const { nextSnapshots } = upsertTodaySnapshot(nextAccounts, snapshots);

      setAccounts(nextAccounts);
      setTransactions(nextTransactions);
      setSnapshots(nextSnapshots);

      if (isRemote && user) {
        const { error: txErr } = await supabase
          .from('transactions')
          .update({
            amount: updatedTx.type === 'sync' ? Math.abs(updatedTx.adjustment) : updatedTx.amount,
            fee: updatedTx.fee,
            category: updatedTx.category,
            expense_kind:
              updatedTx.type === 'out'
                ? updatedTx.is_event
                  ? 'event'
                  : 'regular'
                : 'regular',
            merchant: updatedTx.merchant,
            notes: updatedTx.type === 'sync' ? `sync:${updatedTx.adjustment}` : null,
            date: updatedTx.tx_date,
          })
          .eq('id', id)
          .eq('user_id', user.id);

        if (txErr) {
          setError(txErr.message);
          return;
        }
        await persistAccountBalancesRemote(nextAccounts, [
          ...Object.keys(oldDeltas),
          ...Object.keys(newDeltas),
        ]);
        return;
      }

      persistKey(ACCOUNTS_KEY, nextAccounts);
      persistKey(TRANSACTIONS_KEY, nextTransactions);
      persistKey(SNAPSHOTS_KEY, nextSnapshots);
    },
    [accounts, transactions, snapshots, isRemote, user, persistAccountBalancesRemote]
  );

  const deleteTransaction = useCallback(
    async (id) => {
      setError(null);
      const existing = transactions.find((t) => t.id === id);
      if (!existing) return;

      const accountsById = new Map(accounts.map((a) => [a.id, a]));
      const deltas = computeBalanceDeltas(existing, accountsById);
      const nextAccounts = applyDeltas(accounts, deltas, -1);
      const nextTransactions = transactions.filter((t) => t.id !== id);
      const { nextSnapshots } = upsertTodaySnapshot(nextAccounts, snapshots);

      setAccounts(nextAccounts);
      setTransactions(nextTransactions);
      setSnapshots(nextSnapshots);

      if (isRemote && user) {
        const { error: delErr } = await supabase
          .from('transactions')
          .delete()
          .eq('id', id)
          .eq('user_id', user.id);

        if (delErr) {
          setError(delErr.message);
          return;
        }
        await persistAccountBalancesRemote(nextAccounts, Object.keys(deltas));
        return;
      }

      persistKey(ACCOUNTS_KEY, nextAccounts);
      persistKey(TRANSACTIONS_KEY, nextTransactions);
      persistKey(SNAPSHOTS_KEY, nextSnapshots);
    },
    [accounts, transactions, snapshots, isRemote, user, persistAccountBalancesRemote]
  );

  const addRecurringRule = useCallback(
    async (input) => {
      setError(null);
      const draft = normalizeRecurring({
        id: makeLocalId('rec'),
        name: String(input.name || '').trim(),
        amount: Math.max(0, Number(input.amount) || 0),
        account_id: input.account_id || accounts[0]?.id || null,
        category: input.category || 'Fixed / Subs',
        due_day: input.due_day || 1,
        frequency: input.frequency || 'monthly',
        interval_days: input.interval_days ?? 30,
        next_due_date: input.next_due_date || null,
        last_paid_month: input.last_paid_month || null,
        active: input.active !== false,
        created_at: new Date().toISOString(),
      });

      const nextRules = [...recurringRules, draft].sort((a, b) => a.due_day - b.due_day);
      setRecurringRules(nextRules);

      if (isRemote && user) {
        const { data, error: recErr } = await supabase
          .from('recurring_rules')
          .insert({
            user_id: user.id,
            name: draft.name,
            amount: draft.amount,
            account_id: draft.account_id,
            category: draft.category,
            due_day: draft.due_day,
            last_paid_month: draft.last_paid_month,
            is_active: draft.active,
          })
          .select('*')
          .single();

        if (recErr) {
          setError(recErr.message);
          return null;
        }
        const saved = normalizeRecurring({
          ...fromDbRecurring(data),
          frequency: draft.frequency,
          interval_days: draft.interval_days,
          next_due_date: draft.next_due_date,
        });
        writeRecurringMetaEntry(saved.id, saved);
        setRecurringRules((curr) =>
          curr.map((r) => (r.id === draft.id ? saved : r)).sort((a, b) => a.due_day - b.due_day)
        );
        return saved;
      }

      writeRecurringMetaEntry(draft.id, draft);
      persistKey(RECURRING_KEY, nextRules);
      return draft;
    },
    [accounts, recurringRules, isRemote, user]
  );

  const updateRecurringRule = useCallback(
    async (id, patch) => {
      setError(null);
      const nextRules = recurringRules
        .map((r) => (r.id === id ? normalizeRecurring({ ...r, ...patch }) : r))
        .sort((a, b) => a.due_day - b.due_day);
      const updated = nextRules.find((r) => r.id === id);
      if (!updated) return;

      setRecurringRules(nextRules);
      writeRecurringMetaEntry(id, updated);

      if (isRemote && user) {
        const { error: recErr } = await supabase
          .from('recurring_rules')
          .update({
            name: updated.name,
            amount: updated.amount,
            account_id: updated.account_id,
            category: updated.category,
            due_day: updated.due_day,
            last_paid_month: updated.last_paid_month,
            is_active: updated.active,
          })
          .eq('id', id)
          .eq('user_id', user.id);

        if (recErr) setError(recErr.message);
        return;
      }

      persistKey(RECURRING_KEY, nextRules);
    },
    [recurringRules, isRemote, user]
  );

  const deleteRecurringRule = useCallback(
    async (id) => {
      setError(null);
      const nextRules = recurringRules.filter((r) => r.id !== id);
      setRecurringRules(nextRules);
      deleteRecurringMetaEntry(id);

      if (isRemote && user) {
        const { error: recErr } = await supabase
          .from('recurring_rules')
          .delete()
          .eq('id', id)
          .eq('user_id', user.id);

        if (recErr) setError(recErr.message);
        return;
      }

      persistKey(RECURRING_KEY, nextRules);
    },
    [recurringRules, isRemote, user]
  );

  const confirmRecurringPaid = useCallback(
    async (rule) => {
      const targetAccount =
        accounts.find((a) => a.id === rule.account_id) ??
        accounts.find((a) => a.tier !== 'liability') ??
        accounts[0];
      if (!targetAccount) return;

      await addTransaction({
        type: 'out',
        amount: rule.amount,
        from_account_id: targetAccount.id,
        category: rule.category || 'Fixed / Subs',
        is_event: false,
        merchant: rule.name,
        tx_date: getLocalDateString(),
        recurring_rule_id: rule.id,
      });

      if (rule.frequency === 'weekly' || rule.frequency === 'custom') {
        const stepDays = rule.frequency === 'weekly' ? 7 : Math.max(1, Number(rule.interval_days) || 30);
        const currentDue = getNextDueInfo(rule).isoDate;
        const nextDue = addDaysLocal(currentDue, stepDays);
        await updateRecurringRule(rule.id, {
          next_due_date: nextDue,
          due_day: Math.min(31, Math.max(1, Number(nextDue.slice(8, 10)) || 1)),
        });
        return;
      }

      await updateRecurringRule(rule.id, {
        last_paid_month: currentMonth,
        next_due_date: null,
      });
    },
    [accounts, addTransaction, updateRecurringRule, currentMonth]
  );

  const markRecurringAlreadyPaid = useCallback(
    async (rule) => {
      if (!rule?.id) return;
      if (rule.frequency === 'weekly' || rule.frequency === 'custom') {
        const stepDays = rule.frequency === 'weekly' ? 7 : Math.max(1, Number(rule.interval_days) || 30);
        const currentDue = getNextDueInfo(rule).isoDate;
        const nextDue = addDaysLocal(currentDue, stepDays);
        await updateRecurringRule(rule.id, {
          next_due_date: nextDue,
          due_day: Math.min(31, Math.max(1, Number(nextDue.slice(8, 10)) || 1)),
        });
        return;
      }
      await updateRecurringRule(rule.id, {
        last_paid_month: currentMonth,
        next_due_date: null,
      });
    },
    [updateRecurringRule, currentMonth]
  );

  const updateBudgetCap = useCallback(
    async (category, monthlyCap) => {
      setError(null);
      const cap = Math.max(0, Number(monthlyCap) || 0);
      const nextBudgets = ensureBucketRows(
        budgets.map((b) => (b.category === category ? { ...b, monthly_cap: cap } : b)),
        currentMonth
      );
      setBudgets(nextBudgets);

      if (isRemote && user) {
        const budErr = await upsertBudgetRemote(category, cap);
        if (budErr) setError(budErr.message);
        return;
      }

      persistKey(BUDGETS_KEY, nextBudgets);
    },
    [budgets, currentMonth, isRemote, user, upsertBudgetRemote]
  );

  const addTransactionsBatch = useCallback(
    async (inputs) => {
      if (!Array.isArray(inputs) || inputs.length === 0) return 0;
      setError(null);

      let workingAccounts = accounts;
      const createdTransactions = [];
      const allAffectedIds = new Set();

      for (const input of inputs) {
        const accountsById = new Map(workingAccounts.map((a) => [a.id, a]));
        const type = input.type || 'out';
        const primaryAcc =
          type === 'in'
            ? accountsById.get(input.to_account_id ?? input.account_id)
            : accountsById.get(input.from_account_id ?? input.account_id);
        const currency = String(input.currency ?? primaryAcc?.currency ?? 'PHP').toUpperCase();
        const fxRate = Number(input.fx_rate ?? primaryAcc?.fx_rate ?? 1) || 1;
        const amount = Math.abs(Number(input.amount) || 0);
        if (amount <= 0 || !primaryAcc) continue;

        const phpAmount = Math.round(amount * fxRate * 100) / 100;
        const draft = normalizeTransaction({
          id: makeLocalId('tx'),
          type,
          amount,
          fee: 0,
          adjustment: 0,
          currency,
          fx_rate: fxRate,
          php_amount: phpAmount,
          from_account_id: type === 'in' ? null : primaryAcc.id,
          to_account_id: type === 'in' ? primaryAcc.id : null,
          category: input.category || (type === 'in' ? 'Extra' : 'Living & Daily Burn'),
          is_event: type === 'out' ? Boolean(input.is_event) : false,
          merchant: String(input.merchant || '').trim(),
          tx_date: input.tx_date || getLocalDateString(),
          recurring_rule_id: null,
          created_at: new Date().toISOString(),
        });

        const deltas = computeBalanceDeltas(draft, accountsById);
        Object.keys(deltas).forEach((id) => allAffectedIds.add(id));
        workingAccounts = applyDeltas(workingAccounts, deltas, 1);
        createdTransactions.push(draft);
      }

      if (createdTransactions.length === 0) return 0;

      const nextTransactions = sortTransactions([...createdTransactions, ...transactions]);
      const { nextSnapshots } = upsertTodaySnapshot(workingAccounts, snapshots);

      setAccounts(workingAccounts);
      setTransactions(nextTransactions);
      setSnapshots(nextSnapshots);

      if (isRemote && user) {
        const rows = createdTransactions.map((draft) => toDbTransaction(draft, user.id));
        const { data: savedRows, error: batchErr } = await supabase
          .from('transactions')
          .insert(rows)
          .select('*');
        if (batchErr) {
          setError(batchErr.message);
          return 0;
        }
        if (Array.isArray(savedRows) && savedRows.length > 0) {
          const draftIds = new Set(createdTransactions.map((t) => t.id));
          const accMap = new Map(workingAccounts.map((a) => [a.id, a]));
          const normalizedSaved = savedRows.map((row) => fromDbTransaction(row, accMap));
          setTransactions((curr) =>
            sortTransactions([
              ...normalizedSaved,
              ...curr.filter((t) => !draftIds.has(t.id)),
            ])
          );
        }
        await persistAccountBalancesRemote(workingAccounts, Array.from(allAffectedIds));
        return createdTransactions.length;
      }

      persistKey(ACCOUNTS_KEY, workingAccounts);
      persistKey(TRANSACTIONS_KEY, nextTransactions);
      persistKey(SNAPSHOTS_KEY, nextSnapshots);
      return createdTransactions.length;
    },
    [accounts, transactions, snapshots, isRemote, user, persistAccountBalancesRemote]
  );

  const importBackupData = useCallback(
    async (backup) => {
      setError(null);
      const nextAccounts = (backup.accounts ?? []).map(normalizeAccount).filter((a) => !a.archived);
      const nextTransactions = sortTransactions((backup.transactions ?? []).map(normalizeTransaction));
      const nextRecurring = (backup.recurring_rules ?? []).map(normalizeRecurring);
      const nextBudgets = ensureBucketRows(backup.budgets ?? [], currentMonth);
      const nextSnapshots =
        Array.isArray(backup.net_worth_snapshots) && backup.net_worth_snapshots.length > 0
          ? backup.net_worth_snapshots.map(normalizeSnapshot)
          : createSeedSnapshots(computeMetrics(nextAccounts));

      setAccounts(nextAccounts);
      setTransactions(nextTransactions);
      setRecurringRules(nextRecurring);
      setBudgets(nextBudgets);
      setSnapshots(nextSnapshots);

      if (isRemote && user) {
        for (const b of nextBudgets) {
          const err = await upsertBudgetRemote(b.category, b.monthly_cap);
          if (err) {
            setError(err.message);
            break;
          }
        }
        return;
      }

      persistKey(ACCOUNTS_KEY, nextAccounts);
      persistKey(TRANSACTIONS_KEY, nextTransactions);
      persistKey(RECURRING_KEY, nextRecurring);
      persistKey(BUDGETS_KEY, nextBudgets);
      persistKey(SNAPSHOTS_KEY, nextSnapshots);
      try {
        localStorage.setItem(CREDIT_LIMIT_MIGRATION_KEY, '1');
        localStorage.setItem(VAULT_MIGRATION_KEY, '1');
      } catch {
        // ignore storage errors
      }
    },
    [currentMonth, isRemote, user, upsertBudgetRemote]
  );

  const resetPreviewData = useCallback(() => {
    try {
      localStorage.removeItem(ACCOUNTS_KEY);
      localStorage.removeItem(SNAPSHOTS_KEY);
      localStorage.removeItem(TRANSACTIONS_KEY);
      localStorage.removeItem(RECURRING_KEY);
      localStorage.removeItem(RECURRING_META_KEY);
      localStorage.removeItem(BUDGETS_KEY);
      localStorage.removeItem(CREDIT_LIMIT_MIGRATION_KEY);
      localStorage.removeItem(VAULT_MIGRATION_KEY);
    } catch {
      // ignore storage errors
    }

    const seededAccounts = createSeedAccounts();
    const seededSnapshots = createSeedSnapshots(computeMetrics(seededAccounts));
    const seededTransactions = sortTransactions(createSeedTransactions());
    const seededRecurring = createSeedRecurringRules();
    const seededBudgets = createSeedBudgets(currentMonth);

    persistKey(ACCOUNTS_KEY, seededAccounts);
    persistKey(SNAPSHOTS_KEY, seededSnapshots);
    persistKey(TRANSACTIONS_KEY, seededTransactions);
    persistKey(RECURRING_KEY, seededRecurring);
    persistKey(BUDGETS_KEY, seededBudgets);
    try {
      localStorage.setItem(CREDIT_LIMIT_MIGRATION_KEY, '1');
      localStorage.setItem(VAULT_MIGRATION_KEY, '1');
      localStorage.setItem(VAULT_PHP_DEDUP_KEY, '1');
    } catch {
      // ignore storage errors
    }

    setError(null);
    setAccounts(seededAccounts);
    setSnapshots(seededSnapshots);
    setTransactions(seededTransactions);
    setRecurringRules(seededRecurring);
    setBudgets(seededBudgets);
  }, [currentMonth]);

  const value = useMemo(
    () => ({
      accounts,
      snapshots,
      transactions,
      recurringRules,
      budgets,
      metrics,
      cashFlow30d,
      monthlyBurn,
      safeToSpend,
      quickRepeatSuggestions,
      institutions,
      dueSoonAlerts,
      dueSoonItems,
      loading,
      error,
      addAccount,
      updateAccount,
      updateVaultHoldings,
      syncAccountBalance,
      archiveAccount,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addRecurringRule,
      updateRecurringRule,
      deleteRecurringRule,
      confirmRecurringPaid,
      markRecurringAlreadyPaid,
      updateBudgetCap,
      addTransactionsBatch,
      importBackupData,
      resetPreviewData,
    }),
    [
      accounts,
      snapshots,
      transactions,
      recurringRules,
      budgets,
      metrics,
      cashFlow30d,
      monthlyBurn,
      safeToSpend,
      quickRepeatSuggestions,
      institutions,
      dueSoonAlerts,
      dueSoonItems,
      loading,
      error,
      addAccount,
      updateAccount,
      updateVaultHoldings,
      syncAccountBalance,
      archiveAccount,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addRecurringRule,
      updateRecurringRule,
      deleteRecurringRule,
      confirmRecurringPaid,
      markRecurringAlreadyPaid,
      updateBudgetCap,
      addTransactionsBatch,
      importBackupData,
      resetPreviewData,
    ]
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error('useFinance must be used within FinanceProvider');
  }
  return ctx;
}
