const phpFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const shortDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
});

const phpWholeFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatPHP(amount) {
  return phpFormatter.format(Number(amount || 0));
}

export function formatTickerPHP(amount) {
  const num = Number(amount || 0);
  if (Math.abs(num - Math.round(num)) < 0.005) {
    return phpWholeFormatter.format(Math.round(num));
  }
  return phpFormatter.format(num);
}

export function isMultiCurrencyVault(account) {
  return Array.isArray(account?.vault_holdings);
}

export function getVaultHoldingAmount(account, currency = 'PHP') {
  if (!isMultiCurrencyVault(account)) return 0;
  const code = String(currency || 'PHP').trim().toUpperCase();
  const holding = account.vault_holdings.find(
    (h) => String(h?.currency || '').trim().toUpperCase() === code
  );
  return holding ? Number(holding.amount || 0) : 0;
}

export function getVaultTotalPhp(account) {
  if (!isMultiCurrencyVault(account)) {
    return Math.round(Number(account?.balance || 0) * Number(account?.fx_rate || 1) * 100) / 100;
  }
  const total = account.vault_holdings.reduce(
    (sum, h) => sum + Number(h?.amount || 0) * Number(h?.fx_rate || 1),
    0
  );
  return Math.round(total * 100) / 100;
}

export function getAccountModalBalance(account, { currency = 'PHP', context = 'default' } = {}) {
  if (!account) {
    return { label: '', amount: 0, currency: 'PHP', isVaultSubHolding: false, suffix: '' };
  }
  if (isMultiCurrencyVault(account)) {
    const code = String(currency || 'PHP').trim().toUpperCase();
    return {
      label: `${account.name} (${code})`,
      amount: getVaultHoldingAmount(account, code),
      currency: code,
      isVaultSubHolding: true,
      suffix: '',
    };
  }
  const accCur = String(account.currency || 'PHP').trim().toUpperCase();
  if (account.tier === 'liability') {
    if (context === 'spend' && Number(account.credit_limit || 0) > 0) {
      return {
        label: account.name,
        amount: Math.max(0, Number(account.credit_limit) - Number(account.balance || 0)),
        currency: accCur,
        isVaultSubHolding: false,
        suffix: 'avail',
      };
    }
    if (context === 'repay') {
      return {
        label: account.name,
        amount: Number(account.balance || 0),
        currency: accCur,
        isVaultSubHolding: false,
        suffix: 'owed',
      };
    }
  }
  return {
    label: account.name,
    amount: Number(account.balance || 0),
    currency: accCur,
    isVaultSubHolding: false,
    suffix: '',
  };
}

export function getPhpValue(account) {
  if (isMultiCurrencyVault(account)) {
    return getVaultTotalPhp(account);
  }
  return Number(account?.balance || 0) * Number(account?.fx_rate || 1);
}

export function formatCurrency(amount, currency = 'PHP') {
  const num = Number(amount || 0);
  const code = String(currency || 'PHP').trim().toUpperCase();
  if (code === 'PHP') {
    return phpFormatter.format(num);
  }
  const decimals = code === 'VND' || code === 'JPY' ? 0 : 2;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(num);
  } catch {
    return `${num.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${code}`;
  }
}

export function formatPct(value) {
  const num = Number(value || 0);
  const fixed = Math.abs(num).toFixed(1);
  if (num < 0) return `-${fixed}%`;
  return `+${fixed}%`;
}

export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysLocal(baseDate, deltaDays) {
  const d =
    typeof baseDate === 'string'
      ? new Date(`${baseDate}T00:00:00`)
      : new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() + deltaDays);
  return getLocalDateString(d);
}

export function getNextMonth15th(fromDate = new Date()) {
  const year = fromDate.getFullYear();
  const month = fromDate.getMonth();
  const next = new Date(year, month + 1, 15);
  return getLocalDateString(next);
}

const fullDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export function formatShortDate(isoDate) {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return shortDateFormatter.format(date);
}

export function getCurrentYearMonth(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

const SHORT_CATEGORIES = {
  'Living & Daily Burn': 'Daily',
  'Mobility & Gear': 'Mobility',
  'Fixed / Subs': 'Fixed',
  'Trips & One-Offs': 'One-Offs',
};

export function formatShortCategory(category) {
  if (!category) return '';
  return SHORT_CATEGORIES[category] ?? category;
}

export function formatDateHeading(isoDate) {
  if (!isoDate) return '';
  const clean = String(isoDate).slice(0, 10);
  const today = getLocalDateString();
  if (clean === today) return 'Today';
  const yesterday = addDaysLocal(today, -1);
  if (clean === yesterday) return 'Yesterday';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return clean;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return fullDateFormatter.format(date);
}

export function getRemainingDaysInMonth(date = new Date()) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  return Math.max(1, daysInMonth - date.getDate() + 1);
}

export function daysUntilLocalDate(isoDate, fromDate = new Date()) {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return null;
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const today = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function getDaysUntilMonthlyDay(dueDay, fromDate = new Date()) {
  const year = fromDate.getFullYear();
  const month = fromDate.getMonth();
  const today = new Date(year, month, fromDate.getDate());
  const daysThisMonth = new Date(year, month + 1, 0).getDate();
  const clampedThis = Math.min(daysThisMonth, Math.max(1, Number(dueDay) || 1));
  const thisDate = new Date(year, month, clampedThis);
  const diffThis = Math.round((thisDate.getTime() - today.getTime()) / 86400000);

  if (diffThis <= 3) return diffThis;

  // Check next month wrap (rarely needed when diffThis > 3, kept safe)
  const daysNextMonth = new Date(year, month + 2, 0).getDate();
  const clampedNext = Math.min(daysNextMonth, Math.max(1, Number(dueDay) || 1));
  const nextDate = new Date(year, month + 1, clampedNext);
  const diffNext = Math.round((nextDate.getTime() - today.getTime()) / 86400000);
  return diffNext <= 3 ? diffNext : diffThis;
}

export function formatDueUrgency(daysUntil, fallbackLabel = '') {
  if (daysUntil === null || daysUntil === undefined) return fallbackLabel;
  if (daysUntil < 0) return 'Overdue';
  if (daysUntil === 0) return 'Due Today';
  if (daysUntil === 1) return 'Due Tomorrow';
  if (daysUntil <= 3) return `Due in ${daysUntil}d`;
  return fallbackLabel;
}

export function getTimeGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'GOOD MORNING, HEINZ';
  if (hour < 18) return 'GOOD AFTERNOON, HEINZ';
  return 'GOOD EVENING, HEINZ';
}

function buildClampedDate(year, month, dueDay) {
  const normalized = new Date(year, month, 1);
  const daysInMonth = new Date(normalized.getFullYear(), normalized.getMonth() + 1, 0).getDate();
  const clampedDay = Math.min(daysInMonth, Math.max(1, Number(dueDay) || 1));
  return new Date(normalized.getFullYear(), normalized.getMonth(), clampedDay);
}

export function getNextDueInfo(rule, today = new Date()) {
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const currentYM = getCurrentYearMonth(todayStart);
  const frequency =
    rule?.frequency === 'weekly' || rule?.frequency === 'custom'
      ? rule.frequency
      : 'monthly';

  let nextDate;
  let isPaidThisMonth = false;

  const customMatch =
    (frequency === 'weekly' || frequency === 'custom') && rule?.next_due_date
      ? /^(\d{4})-(\d{2})-(\d{2})/.exec(String(rule.next_due_date))
      : null;

  if (customMatch) {
    nextDate = new Date(
      Number(customMatch[1]),
      Number(customMatch[2]) - 1,
      Number(customMatch[3])
    );
    isPaidThisMonth = false;
  } else {
    const dueDay = Math.min(31, Math.max(1, Number(rule?.due_day) || 1));
    isPaidThisMonth = Boolean(rule?.last_paid_month && rule.last_paid_month >= currentYM);

    nextDate = isPaidThisMonth
      ? buildClampedDate(todayStart.getFullYear(), todayStart.getMonth() + 1, dueDay)
      : buildClampedDate(todayStart.getFullYear(), todayStart.getMonth(), dueDay);
  }

  const daysUntil = Math.round((nextDate.getTime() - todayStart.getTime()) / 86400000);

  let status = 'upcoming';
  if (daysUntil < 0) status = 'overdue';
  else if (daysUntil === 0) status = 'due_today';
  else if (daysUntil <= 5) status = 'due_soon';

  const dateLabel = shortDateFormatter.format(nextDate);
  let relativeLabel = `in ${daysUntil} days`;
  if (daysUntil < 0) {
    const abs = Math.abs(daysUntil);
    relativeLabel = abs === 1 ? '1 day overdue' : `${abs} days overdue`;
  } else if (daysUntil === 0) {
    relativeLabel = 'today';
  } else if (daysUntil === 1) {
    relativeLabel = 'tomorrow';
  }

  return {
    nextDate,
    isoDate: getLocalDateString(nextDate),
    daysUntil,
    status,
    frequency,
    isPaidThisMonth,
    dateLabel,
    relativeLabel,
    subtitleDate: `${dateLabel} · ${relativeLabel}`,
  };
}
