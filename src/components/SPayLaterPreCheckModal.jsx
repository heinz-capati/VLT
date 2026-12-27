import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { formatPHP, formatTickerPHP } from '../lib/format';

const QUICK_AMOUNTS = [500, 1500, 3000, 5000];

function SimulatorBody() {
  const { accounts, safeToSpend } = useFinance();
  const [amountInput, setAmountInput] = useState('1500');

  const spayLater =
    accounts.find((a) => a.name.toLowerCase().includes('spay')) ??
    accounts.find((a) => a.tier === 'liability') ??
    null;

  const purchase = Math.max(0, Number(amountInput) || 0);
  const currentDebt = spayLater ? spayLater.balance * (spayLater.fx_rate || 1) : 0;
  const creditLimit = spayLater?.credit_limit ?? 0;
  const newDebt = currentDebt + purchase;
  const hasLimit = creditLimit > 0;
  const currentUtil = hasLimit ? Math.round((currentDebt / creditLimit) * 100) : 0;
  const newUtil = hasLimit ? Math.round((newDebt / creditLimit) * 100) : 0;
  const overLimit = hasLimit && newDebt > creditLimit;

  const newCushion = safeToSpend.cushion - purchase;
  const newDaily = newCushion / safeToSpend.daysLeft;

  let verdict = {
    label: 'Within safe buffer',
    sub: 'Leaves healthy daily headroom after this purchase.',
    className: 'border-gain/30 bg-gain/12 text-gain',
    Icon: CheckCircle2,
  };

  if (overLimit || newCushion < 0) {
    verdict = {
      label: overLimit ? 'Exceeds credit limit' : 'Exceeds safe cash buffer',
      sub: overLimit
        ? `Over your ${formatPHP(creditLimit)} limit by ${formatPHP(newDebt - creditLimit)}.`
        : `Shortfall of ${formatPHP(Math.abs(newCushion))} against upcoming fixed bills.`,
      className: 'border-obs-loss/35 bg-obs-loss/15 text-obs-loss',
      Icon: AlertTriangle,
    };
  } else if (newUtil > 70 || newDaily < 200) {
    verdict = {
      label: 'Tightens daily limit',
      sub:
        newUtil > 70
          ? `Credit utilization rises to ${newUtil}% (above 70% comfort zone).`
          : `Daily allowance drops to ${formatPHP(newDaily)} / day.`,
      className: 'border-amber-400/35 bg-amber-400/12 text-amber-300',
      Icon: AlertTriangle,
    };
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="precheck-amount" className="micro mb-1.5 block text-obs-muted">
          Potential Checkout Amount (PHP)
        </label>
        <div className="relative">
          <span
            aria-hidden="true"
            className="num pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-lg text-obs-muted"
          >
            ₱
          </span>
          <input
            id="precheck-amount"
            name="precheck_amount"
            type="number"
            step="any"
            min="0"
            inputMode="decimal"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="0.00"
            className="num h-14 w-full rounded-xl border border-obs-line-strong bg-obs-bg pr-3.5 pl-9 text-2xl font-bold tracking-tight text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
          />
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK_AMOUNTS.map((val) => {
            const active = Number(amountInput) === val;
            return (
              <button
                key={val}
                type="button"
                aria-pressed={active}
                onClick={() => setAmountInput(String(val))}
                className={`num rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                  active
                    ? 'border-white/30 bg-white/12 text-white'
                    : 'border-obs-line-strong bg-obs-bg text-obs-muted hover:text-obs-ink'
                }`}
              >
                ₱{val.toLocaleString('en-US')}
              </button>
            );
          })}
        </div>
      </div>

      {/* Verdict */}
      <div className={`flex items-start gap-2.5 rounded-xl border p-3.5 ${verdict.className}`}>
        <verdict.Icon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
        <div className="min-w-0">
          <p className="text-xs font-bold">{verdict.label}</p>
          <p className="mt-0.5 text-[11px] font-medium opacity-90">{verdict.sub}</p>
        </div>
      </div>

      {/* Credit Utilization Simulation */}
      {spayLater && (
        <div className="rounded-xl border border-obs-line bg-obs-bg p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="micro truncate text-obs-muted">
              {spayLater.name} After Purchase
            </span>
            {hasLimit && (
              <span
                className={`num text-[11px] font-semibold ${
                  newUtil > 70 ? 'text-obs-loss' : 'text-obs-accent'
                }`}
              >
                {currentUtil}% → {newUtil}% used
              </span>
            )}
          </div>
          <p
            className={`num mt-1.5 text-xl font-bold tracking-tight ${
              overLimit ? 'text-obs-loss' : 'text-obs-ink'
            }`}
          >
            {formatPHP(newDebt)}
            {hasLimit && (
              <span className="ml-1.5 text-xs font-medium text-obs-muted">
                / {formatPHP(creditLimit)}
              </span>
            )}
          </p>

          {hasLimit && (
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-obs-surface">
              <div
                className={`h-full rounded-full transition-all ${
                  newUtil > 70 ? 'bg-obs-loss' : 'bg-obs-accent'
                }`}
                style={{ width: `${Math.min(100, newUtil)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Daily Safe-to-Spend Impact */}
      <div className="grid grid-cols-2 divide-x divide-obs-line overflow-hidden rounded-xl border border-obs-line bg-obs-bg py-3">
        <div className="min-w-0 px-3">
          <p className="micro truncate text-obs-muted">Current / Day</p>
          <p
            className={`num mt-1 whitespace-nowrap text-sm font-semibold ${
              safeToSpend.daily < 0 ? 'text-obs-loss' : 'text-obs-ink'
            }`}
          >
            {formatTickerPHP(safeToSpend.daily)}
          </p>
        </div>
        <div className="min-w-0 px-3">
          <p className="micro truncate text-obs-muted">New / Day</p>
          <p
            className={`num mt-1 whitespace-nowrap text-sm font-semibold ${
              newDaily < 0
                ? 'text-obs-loss'
                : newDaily < safeToSpend.daily * 0.6
                  ? 'text-amber-300'
                  : 'text-gain'
            }`}
          >
            {formatTickerPHP(newDaily)}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between px-1 text-[11px] font-medium text-obs-muted">
        <span>Free cash buffer after purchase</span>
        <span
          className={`num font-semibold ${
            newCushion < 0 ? 'text-obs-loss' : 'text-obs-ink'
          }`}
        >
          {formatPHP(newCushion)}
        </span>
      </div>
    </div>
  );
}

export default function SPayLaterPreCheckModal({ open, onClose }) {
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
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
      aria-labelledby="precheck-title"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[85dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl border-t border-obs-line-strong bg-obs-surface md:rounded-2xl md:border">
        <div className="shrink-0 border-b border-obs-line px-4 pt-2 pb-3">
          <div
            aria-hidden="true"
            className="mx-auto mb-3 h-1 w-9 rounded-full bg-obs-line-strong md:hidden"
          />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="micro text-obs-muted">SPayLater Pre-Check</p>
              <h2
                id="precheck-title"
                className="mt-0.5 text-base font-semibold tracking-tight text-obs-ink"
              >
                Can I Buy This?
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
        </div>

        <div className="no-scrollbar flex-1 overflow-y-auto px-4 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:pb-5">
          <SimulatorBody />
        </div>
      </div>
    </div>
  );
}
