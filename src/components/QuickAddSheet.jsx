import { useEffect, useState } from 'react';
import { Plus, RotateCcw, X } from 'lucide-react';
import AccountChipPicker from './AccountChipPicker';
import BrandLogo from './BrandLogo';
import { useFinance } from '../context/FinanceContext';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { IN_SOURCES, OUT_CATEGORIES } from '../lib/seedData';
import {
  formatCurrency,
  formatPHP,
  formatShortCategory,
  getAccountModalBalance,
  getLocalDateString,
  getVaultHoldingAmount,
  isMultiCurrencyVault,
} from '../lib/format';

function BalanceProjection({ account, delta, note = '' }) {
  if (!account || !Number.isFinite(delta) || delta === 0) return null;

  const isVault = isMultiCurrencyVault(account);
  const currency = isVault ? 'PHP' : String(account.currency || 'PHP').trim().toUpperCase();
  const current = isVault ? getVaultHoldingAmount(account, 'PHP') : Number(account.balance || 0);
  const isLiability = account.tier === 'liability';
  const creditLimit = Number(account.credit_limit || 0);

  if (isLiability) {
    const nextOwed = Math.round((current + delta) * 100) / 100;
    const exceedsLimit = creditLimit > 0 && delta > 0 && nextOwed > creditLimit;
    const overpaid = delta < 0 && nextOwed < 0;
    return (
      <p
        className={`num mt-1.5 font-mono text-[11px] font-medium ${
          exceedsLimit
            ? 'text-obs-loss'
            : overpaid
              ? 'text-amber-400'
              : 'text-zinc-400'
        }`}
      >
        Owed: {formatCurrency(current, currency)} → {formatCurrency(nextOwed, currency)}
        {note ? ` · ${note}` : ''}
        {exceedsLimit ? ' · Exceeds limit' : overpaid ? ' · Overpayment' : ''}
      </p>
    );
  }

  const projected = Math.round((current + delta) * 100) / 100;
  const exceeds = delta < 0 && projected < 0;

  return (
    <p
      className={`num mt-1.5 font-mono text-[11px] font-medium ${
        exceeds ? 'text-obs-loss' : 'text-zinc-400'
      }`}
    >
      {formatCurrency(current, currency)} → {formatCurrency(projected, currency)}
      {note ? ` · ${note}` : ''}
      {exceeds ? ' · Exceeds available' : ''}
    </p>
  );
}

const MODES = [
  { id: 'out', label: 'OUT', cta: 'Record Outflow' },
  { id: 'in', label: 'IN', cta: 'Record Inflow' },
  { id: 'move', label: 'MOVE', cta: 'Record Transfer' },
  { id: 'sync', label: 'SYNC', cta: 'Confirm Reconciliation' },
];

function QuickAddBody({ mode, initialAccountId, onClose }) {
  const { accounts, quickRepeatSuggestions, addTransaction } = useFinance();

  // Eligibility filtering per mode:
  // OUT: exclude reserve / savings-only accounts (GoSave, Physical Vault)
  // IN: exclude liability accounts (pay debt via MOVE)
  // MOVE & SYNC: all accounts visible
  const outEligible = accounts.filter((a) => a.tier !== 'reserve');
  const outAccounts = outEligible.length > 0 ? outEligible : accounts;
  const inEligible = accounts.filter((a) => a.tier !== 'liability');
  const inAccounts = inEligible.length > 0 ? inEligible : accounts;

  const fromPool = mode === 'out' ? outAccounts : accounts;
  const toPool = mode === 'in' ? inAccounts : accounts;

  const initialFrom =
    (initialAccountId && fromPool.find((a) => a.id === initialAccountId)) ||
    fromPool.find((a) => a.tier !== 'liability') ||
    fromPool[0] ||
    null;
  const initialTo =
    (initialAccountId && toPool.find((a) => a.id === initialAccountId)) ||
    toPool.find((a) => a.tier !== 'liability') ||
    toPool[0] ||
    null;
  const defaultMoveDest =
    toPool.find((a) => a.id !== initialFrom?.id) ?? toPool[0] ?? null;

  const getEffectiveBalance = (acc) => {
    if (!acc) return 0;
    return isMultiCurrencyVault(acc)
      ? getVaultHoldingAmount(acc, 'PHP')
      : Number(acc.balance ?? 0);
  };

  const [amount, setAmount] = useState(() =>
    mode === 'sync' && initialFrom ? String(getEffectiveBalance(initialFrom)) : ''
  );
  const [fromId, setFromId] = useState(initialFrom?.id ?? '');
  const [toId, setToId] = useState(
    mode === 'in' ? initialTo?.id ?? '' : defaultMoveDest?.id ?? ''
  );
  const [category, setCategory] = useState(OUT_CATEGORIES[0]);
  const [sourceTag, setSourceTag] = useState(IN_SOURCES[0]);
  const [showCustomSource, setShowCustomSource] = useState(false);
  const [customSource, setCustomSource] = useState('');
  const [isEvent, setIsEvent] = useState(false);
  const [showFee, setShowFee] = useState(false);
  const [fee, setFee] = useState('');
  const [merchant, setMerchant] = useState('');
  const [date, setDate] = useState(() => getLocalDateString());
  const [submitting, setSubmitting] = useState(false);

  const fromAcc = fromPool.find((a) => a.id === fromId) ?? initialFrom;
  const toAcc = toPool.find((a) => a.id === toId) ?? (mode === 'in' ? initialTo : defaultMoveDest);
  const activeCurrency =
    mode === 'in' ? toAcc?.currency ?? 'PHP' : fromAcc?.currency ?? 'PHP';

  const numericAmount = Math.abs(Number(amount) || 0);
  const numericFee = mode === 'move' && showFee ? Math.max(0, Number(fee) || 0) : 0;

  // For SYNC mode: amount input holds the actual balance
  const syncBaseline = fromAcc ? getEffectiveBalance(fromAcc) : 0;
  const actualBalance = amount === '' ? NaN : Number(amount);
  const syncDelta =
    mode === 'sync' && fromAcc && Number.isFinite(actualBalance)
      ? Math.round((actualBalance - syncBaseline) * 10000) / 10000
      : 0;
  const syncDeltaPhp = syncDelta * (isMultiCurrencyVault(fromAcc) ? 1 : fromAcc?.fx_rate || 1);

  const activeMode = MODES.find((m) => m.id === mode) ?? MODES[0];
  const repeatList =
    mode === 'out'
      ? quickRepeatSuggestions.out
      : mode === 'in'
        ? quickRepeatSuggestions.in
        : [];

  function applyQuickRepeat(template) {
    setAmount(String(template.amount));
    setMerchant(template.merchant);
    if (mode === 'out') {
      setCategory(
        template.category && OUT_CATEGORIES.includes(template.category)
          ? template.category
          : OUT_CATEGORIES[0]
      );
      setIsEvent(false);
      if (template.account_id && outAccounts.some((a) => a.id === template.account_id)) {
        setFromId(template.account_id);
      }
    } else if (mode === 'in') {
      if (template.category && IN_SOURCES.includes(template.category)) {
        setShowCustomSource(false);
        setSourceTag(template.category);
      } else if (template.category) {
        setShowCustomSource(true);
        setCustomSource(template.category);
      }
      if (template.account_id && inAccounts.some((a) => a.id === template.account_id)) {
        setToId(template.account_id);
      }
    }
  }

  function handleSelectFrom(acc) {
    setFromId(acc.id);
    if (mode === 'sync') {
      setAmount(String(getEffectiveBalance(acc)));
    }
    if (mode === 'move' && acc.id === toId) {
      const alt = accounts.find((a) => a.id !== acc.id);
      setToId(alt?.id ?? '');
    }
  }

  const moveSameAccount = mode === 'move' && fromAcc && toAcc && fromAcc.id === toAcc.id;
  const canSubmit =
    mode === 'sync'
      ? Boolean(fromAcc) && amount !== '' && Number.isFinite(actualBalance)
      : mode === 'move'
        ? numericAmount > 0 && Boolean(fromAcc) && Boolean(toAcc) && !moveSameAccount
        : mode === 'in'
          ? numericAmount > 0 && Boolean(toAcc)
          : numericAmount > 0 && Boolean(fromAcc);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      if (mode === 'out') {
        await addTransaction({
          type: 'out',
          amount: numericAmount,
          from_account_id: fromAcc.id,
          category,
          is_event: isEvent,
          merchant: merchant.trim() || category,
          tx_date: date,
        });
      } else if (mode === 'in') {
        const resolvedSource =
          showCustomSource && customSource.trim() ? customSource.trim() : sourceTag;
        await addTransaction({
          type: 'in',
          amount: numericAmount,
          to_account_id: toAcc.id,
          category: resolvedSource,
          merchant: merchant.trim() || resolvedSource,
          tx_date: date,
        });
      } else if (mode === 'move') {
        await addTransaction({
          type: 'move',
          amount: numericAmount,
          fee: numericFee,
          from_account_id: fromAcc.id,
          to_account_id: toAcc.id,
          category: 'Transfer',
          merchant: merchant.trim() || `${fromAcc.name} → ${toAcc.name}`,
          tx_date: date,
        });
      } else if (mode === 'sync') {
        await addTransaction({
          type: 'sync',
          actual_balance: actualBalance,
          from_account_id: fromAcc.id,
          category: 'Reconcile',
          merchant: merchant.trim() || `Sync · ${fromAcc.name}`,
          tx_date: date,
        });
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
      <div className="no-scrollbar flex-1 space-y-3.5 overflow-y-auto px-4 pt-3.5 pb-4">
        {(mode === 'out' || mode === 'in') && repeatList.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5">
              <RotateCcw className="h-3.5 w-3.5 text-obs-muted" strokeWidth={1.75} />
              <span className="micro text-obs-muted">Quick Repeat</span>
            </div>
            <div className="no-scrollbar -mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-16px),transparent)]">
              {repeatList.map((item) => (
                <button
                  key={`${mode}-${item.key}`}
                  type="button"
                  onClick={() => applyQuickRepeat(item)}
                  className="num inline-flex shrink-0 items-center gap-1.5 rounded-full border border-obs-line-strong bg-obs-bg px-3 py-1.5 text-xs font-medium text-obs-ink outline-none transition-colors hover:border-white/25 focus-visible:ring-2 focus-visible:ring-obs-accent"
                >
                  <BrandLogo
                    name={item.merchant}
                    size="chip"
                    surface="dark"
                  />
                  <span>{item.merchant}</span>
                  <span className="text-obs-muted">·</span>
                  <span className="text-obs-muted">
                    {formatCurrency(item.amount, item.currency)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {mode === 'sync' && (
          <AccountChipPicker
            label="Account to Reconcile"
            accounts={accounts}
            selectedId={fromAcc?.id}
            onSelect={handleSelectFrom}
          />
        )}

        {mode === 'sync' && fromAcc && (
          <div className="flex items-center justify-between rounded-xl border border-obs-line bg-obs-bg px-3.5 py-2.5">
            <span className="micro text-obs-muted">
              {isMultiCurrencyVault(fromAcc)
                ? 'Current VLT Balance (PHP)'
                : 'Current VLT Balance'}
            </span>
            <span className="num text-sm font-semibold text-obs-ink">
              {formatCurrency(
                getEffectiveBalance(fromAcc),
                isMultiCurrencyVault(fromAcc) ? 'PHP' : fromAcc.currency
              )}
            </span>
          </div>
        )}

        <div>
          <label htmlFor="qa-amount" className="micro mb-1.5 block text-obs-muted">
            {mode === 'sync' ? `Actual Balance (${activeCurrency})` : `Amount (${activeCurrency})`}
          </label>
          <div className="relative">
            {activeCurrency === 'PHP' && (
              <span
                aria-hidden="true"
                className="num pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-lg text-obs-muted"
              >
                ₱
              </span>
            )}
            <input
              id="qa-amount"
              name="amount"
              type="number"
              step="any"
              inputMode="decimal"
              autoComplete="off"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              className={`num h-14 w-full rounded-xl border border-obs-line-strong bg-obs-bg pr-3.5 text-2xl font-bold tracking-tight text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40 ${
                activeCurrency === 'PHP' ? 'pl-9' : 'pl-3.5'
              }`}
            />
          </div>

          {mode === 'sync' && fromAcc && amount !== '' && Number.isFinite(actualBalance) && (
            <div className="mt-2 flex items-center justify-between rounded-xl border border-obs-line bg-obs-bg px-3.5 py-2">
              <span className="micro text-obs-muted">Adjustment</span>
              <span
                className={`num text-sm font-semibold ${
                  syncDelta > 0
                    ? 'text-gain'
                    : syncDelta < 0
                      ? 'text-obs-loss'
                      : 'text-obs-muted'
                }`}
              >
                {syncDelta > 0
                  ? `+${formatCurrency(syncDelta, fromAcc.currency)}`
                  : syncDelta < 0
                    ? `-${formatCurrency(Math.abs(syncDelta), fromAcc.currency)}`
                    : 'Matched'}
                {fromAcc.currency !== 'PHP' && syncDelta !== 0
                  ? ` (${syncDeltaPhp > 0 ? '+' : '-'}${formatPHP(Math.abs(syncDeltaPhp))})`
                  : ''}
              </span>
            </div>
          )}
        </div>

        {mode === 'out' && (
          <>
            <div>
              <AccountChipPicker
                label="From Account"
                accounts={outAccounts}
                selectedId={fromAcc?.id}
                balanceContext="spend"
                onSelect={handleSelectFrom}
              />
              {numericAmount > 0 && fromAcc && (
                <BalanceProjection
                  account={fromAcc}
                  delta={fromAcc.tier === 'liability' ? numericAmount : -numericAmount}
                />
              )}
            </div>

            <div>
              <span className="micro mb-1.5 block text-obs-muted">Bucket / Category</span>
              <div className="grid grid-cols-4 gap-1.5">
                {OUT_CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategory(cat)}
                      className={`whitespace-nowrap rounded-lg border px-1 py-2 text-center text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                        active
                          ? 'border-white/30 bg-white/12 text-white'
                          : 'border-obs-line-strong bg-obs-bg text-obs-muted hover:text-obs-ink'
                      }`}
                    >
                      {formatShortCategory(cat)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="micro mb-1.5 block text-obs-muted">Type</span>
                  <div
                    role="radiogroup"
                    aria-label="Expense classification"
                    className="grid h-11 grid-cols-2 gap-1 rounded-xl border border-obs-line-strong bg-obs-bg p-1"
                  >
                    {[
                      { id: false, label: 'Regular' },
                      { id: true, label: 'Event' },
                    ].map((opt) => {
                      const active = isEvent === opt.id;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setIsEvent(opt.id)}
                          className={`rounded-lg text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                            active
                              ? 'bg-white text-[#070709]'
                              : 'text-obs-muted hover:text-obs-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="qa-date" className="micro mb-1.5 block text-obs-muted">
                    Date
                  </label>
                  <input
                    id="qa-date"
                    name="tx_date"
                    type="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3 text-base text-obs-ink [color-scheme:dark] outline-none focus:border-white/40"
                  />
                </div>
              </div>
              {isEvent && (
                <p className="mt-1.5 text-[11px] font-medium text-obs-muted">
                  Excluded from operating burn
                </p>
              )}
            </div>
          </>
        )}

        {mode === 'in' && (
          <>
            <div>
              <AccountChipPicker
                label="To Account"
                accounts={inAccounts}
                selectedId={toAcc?.id}
                onSelect={(acc) => setToId(acc.id)}
              />
              {numericAmount > 0 && toAcc && (
                <BalanceProjection account={toAcc} delta={numericAmount} />
              )}
            </div>

            <div>
              <span className="micro mb-1.5 block text-obs-muted">Source Tag</span>
              <div className="flex flex-wrap gap-1.5">
                {IN_SOURCES.map((src) => {
                  const active = !showCustomSource && sourceTag === src;
                  return (
                    <button
                      key={src}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setShowCustomSource(false);
                        setSourceTag(src);
                      }}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                        active
                          ? 'border-white/30 bg-white/12 text-white'
                          : 'border-obs-line-strong bg-obs-bg text-obs-muted hover:text-obs-ink'
                      }`}
                    >
                      {src}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={showCustomSource}
                  onClick={() => setShowCustomSource(true)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                    showCustomSource
                      ? 'border-white/30 bg-white/12 text-white'
                      : 'border-dashed border-obs-line-strong bg-obs-bg text-obs-muted hover:text-obs-ink'
                  }`}
                >
                  <Plus className="h-3 w-3" strokeWidth={2} />
                  <span>Custom</span>
                </button>
              </div>
              {showCustomSource && (
                <input
                  id="qa-custom-source"
                  name="custom-source"
                  type="text"
                  aria-label="Custom source tag"
                  value={customSource}
                  onChange={(e) => setCustomSource(e.target.value)}
                  placeholder="e.g., Refund, Freelance"
                  className="mt-2 h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
                />
              )}
            </div>
          </>
        )}

        {mode === 'move' && (
          <>
            <div>
              <AccountChipPicker
                label="From Account"
                accounts={accounts}
                selectedId={fromAcc?.id}
                onSelect={handleSelectFrom}
              />
              {numericAmount > 0 && fromAcc && (
                <BalanceProjection
                  account={fromAcc}
                  delta={
                    fromAcc.tier === 'liability'
                      ? numericAmount + numericFee
                      : -(numericAmount + numericFee)
                  }
                  note={
                    numericFee > 0
                      ? `incl. ${formatCurrency(numericFee, activeCurrency)} fee`
                      : ''
                  }
                />
              )}
            </div>
            <div>
              <AccountChipPicker
                label="To Account"
                accounts={accounts}
                selectedId={toAcc?.id}
                disabledId={fromAcc?.id}
                balanceContext="repay"
                onSelect={(acc) => setToId(acc.id)}
              />
              {numericAmount > 0 && toAcc && fromAcc && !moveSameAccount && (
                <BalanceProjection
                  account={toAcc}
                  delta={
                    ((numericAmount * (isMultiCurrencyVault(fromAcc) ? 1 : fromAcc.fx_rate || 1)) /
                      (isMultiCurrencyVault(toAcc) ? 1 : toAcc.fx_rate || 1)) *
                    (toAcc.tier === 'liability' ? -1 : 1)
                  }
                />
              )}
            </div>

            <div>
              <button
                type="button"
                aria-pressed={showFee}
                onClick={() => setShowFee((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                  showFee
                    ? 'border-white/30 bg-white/12 text-white'
                    : 'border-dashed border-obs-line-strong bg-obs-bg text-obs-muted hover:text-obs-ink'
                }`}
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>{showFee ? 'Transfer Fee Included' : 'Add Fee (e.g. InstaPay)'}</span>
              </button>

              {showFee && (
                <div className="mt-2">
                  <label htmlFor="qa-fee" className="micro mb-1 block text-obs-muted">
                    Fee ({activeCurrency})
                  </label>
                  <input
                    id="qa-fee"
                    name="fee"
                    type="number"
                    step="any"
                    min="0"
                    inputMode="decimal"
                    value={fee}
                    onChange={(e) => setFee(e.target.value)}
                    placeholder="15.00"
                    className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
                  />
                </div>
              )}
            </div>
          </>
        )}

        <div>
          <label htmlFor="qa-note" className="micro mb-1.5 block text-obs-muted">
            {mode === 'out' ? 'Merchant / Description' : 'Description / Note'}
          </label>
          <input
            id="qa-note"
            name="merchant"
            type="text"
            autoComplete="off"
            value={merchant}
            onChange={(event) => setMerchant(event.target.value)}
            placeholder={
              mode === 'out'
                ? 'e.g., Coffee, Grab, Supermarket'
                : mode === 'in'
                  ? 'e.g., Client payout'
                  : mode === 'move'
                    ? 'e.g., Top-up GCash'
                    : 'Optional reconcile note'
            }
            className="h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
          />
        </div>

        {mode !== 'out' && (
          <div>
            <label htmlFor="qa-date" className="micro mb-1.5 block text-obs-muted">
              Date
            </label>
            <input
              id="qa-date"
              name="tx_date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink [color-scheme:dark] outline-none focus:border-white/40"
            />
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-white/10 bg-[#111113] px-4 pt-3 pb-[max(20px,env(safe-area-inset-bottom))]">
        <button
          type="submit"
          disabled={!canSubmit || submitting}
          className="h-12 w-full rounded-xl bg-obs-accent text-sm font-bold tracking-wide text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent focus-visible:ring-offset-2 focus-visible:ring-offset-[#111113] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {submitting ? 'Saving…' : activeMode.cta}
        </button>
      </div>
    </form>
  );
}

export default function QuickAddSheet({
  open,
  initialMode = 'out',
  initialAccountId = null,
  onClose,
}) {
  const [mode, setMode] = useState(initialMode);

  useEffect(() => {
    if (open) {
      setMode(initialMode || 'out');
    }
  }, [open, initialMode, initialAccountId]);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-title"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[88dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl border-t border-obs-line-strong bg-obs-surface md:rounded-2xl md:border">
        <div className="shrink-0 border-b border-obs-line px-4 pt-2 pb-3">
          <div
            aria-hidden="true"
            className="mx-auto mb-3 h-1 w-9 rounded-full bg-obs-line-strong md:hidden"
          />

          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="micro text-obs-muted">New Entry</p>
              <h2
                id="quick-add-title"
                className="mt-0.5 text-base font-semibold tracking-tight text-obs-ink"
              >
                Quick Add
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-obs-line bg-obs-bg text-obs-muted outline-none transition-colors hover:text-obs-ink focus-visible:ring-2 focus-visible:ring-obs-accent"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          <div
            role="radiogroup"
            aria-label="Entry mode"
            className="grid grid-cols-4 gap-1 rounded-xl border border-obs-line-strong bg-obs-bg p-1"
          >
            {MODES.map(({ id, label }) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setMode(id)}
                  className={`num h-9 rounded-lg text-xs font-bold tracking-[0.12em] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                    active ? 'bg-white text-[#070709]' : 'text-obs-muted hover:text-obs-ink'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <QuickAddBody
          key={`${mode}-${initialAccountId ?? 'default'}`}
          mode={mode}
          initialAccountId={initialAccountId}
          onClose={onClose}
        />
      </div>
    </div>
  );
}
