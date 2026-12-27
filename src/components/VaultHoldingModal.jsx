import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { formatPHP } from '../lib/format';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';

const PRESET_CURRENCIES = [
  { code: 'PHP', defaultFx: '1' },
  { code: 'USD', defaultFx: '62' },
  { code: 'VND', defaultFx: '0.0023' },
  { code: 'JPY', defaultFx: '0.39' },
  { code: 'SGD', defaultFx: '44' },
  { code: 'EUR', defaultFx: '64' },
];

function HoldingForm({ holding, onSave, onRemove, onClose }) {
  const isEdit = Boolean(holding);
  const presetMatch = PRESET_CURRENCIES.find((p) => p.code === holding?.currency);

  const [currencyChoice, setCurrencyChoice] = useState(
    holding ? (presetMatch ? holding.currency : 'CUSTOM') : 'PHP'
  );
  const [customCurrency, setCustomCurrency] = useState(
    holding && !presetMatch ? holding.currency : ''
  );
  const [amount, setAmount] = useState(holding ? String(holding.amount) : '');
  const [fxRate, setFxRate] = useState(holding ? String(holding.fx_rate) : '1');
  const [confirmRemove, setConfirmRemove] = useState(false);

  const resolvedCur =
    currencyChoice === 'CUSTOM'
      ? customCurrency.trim().toUpperCase() || 'PHP'
      : currencyChoice;
  const isForeign = resolvedCur !== 'PHP';
  const numericAmount = Math.max(0, Number(amount) || 0);
  const numericFx = isForeign ? Math.max(0.000001, Number(fxRate) || 1) : 1;
  const phpEquiv = numericAmount * numericFx;

  function handleSelectPreset(opt) {
    setCurrencyChoice(opt.code);
    if (!isEdit || opt.code !== holding?.currency) {
      setFxRate(opt.defaultFx);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!resolvedCur) return;
    onSave({
      id: holding?.id || `vh-${resolvedCur.toLowerCase()}-${Date.now()}`,
      currency: resolvedCur,
      amount: numericAmount,
      fx_rate: numericFx,
    });
    onClose();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <span className="micro mb-1.5 block text-obs-muted">Currency</span>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_CURRENCIES.map((opt) => {
            const active = currencyChoice === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectPreset(opt)}
                className={`num rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                  active
                    ? 'border-white/30 bg-white/12 text-white'
                    : 'border-obs-line-strong bg-obs-bg text-obs-muted hover:text-obs-ink'
                }`}
              >
                {opt.code}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={currencyChoice === 'CUSTOM'}
            onClick={() => setCurrencyChoice('CUSTOM')}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
              currencyChoice === 'CUSTOM'
                ? 'border-white/30 bg-white/12 text-white'
                : 'border-dashed border-obs-line-strong bg-obs-bg text-obs-muted hover:text-obs-ink'
            }`}
          >
            Other
          </button>
        </div>

        {currencyChoice === 'CUSTOM' && (
          <input
            id="vh-custom-currency"
            name="custom-currency"
            type="text"
            maxLength={6}
            required
            aria-label="Custom currency code"
            value={customCurrency}
            onChange={(e) => setCustomCurrency(e.target.value.toUpperCase())}
            placeholder="e.g., KRW, GBP, HKD"
            className="num mt-2 h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base uppercase text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
          />
        )}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor="vh-amount" className="micro text-obs-muted">
            Physical Amount ({resolvedCur})
          </label>
          {isForeign && numericAmount > 0 && (
            <span className="num text-[11px] font-medium text-obs-accent">
              ≈ {formatPHP(phpEquiv)}
            </span>
          )}
        </div>
        <input
          id="vh-amount"
          name="amount"
          type="number"
          step="any"
          min="0"
          inputMode="decimal"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.00"
          className="num h-14 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-2xl font-bold tracking-tight text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
        />
      </div>

      {isForeign && (
        <div>
          <label htmlFor="vh-fx" className="micro mb-1.5 block text-obs-muted">
            FX Rate (1 {resolvedCur} → PHP)
          </label>
          <input
            id="vh-fx"
            name="fx_rate"
            type="number"
            step="any"
            min="0.000001"
            required
            value={fxRate}
            onChange={(e) => setFxRate(e.target.value)}
            className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none focus:border-white/40"
          />
        </div>
      )}

      <button
        type="submit"
        className="h-12 w-full rounded-xl bg-obs-accent text-sm font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent"
      >
        {isEdit ? 'Save Holding' : 'Add Currency'}
      </button>

      {isEdit && onRemove && (
        <div className="border-t border-obs-line pt-3">
          {!confirmRemove ? (
            <button
              type="button"
              onClick={() => setConfirmRemove(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-obs-line bg-obs-bg py-2.5 text-xs font-medium text-obs-muted outline-none hover:text-obs-ink focus-visible:ring-2 focus-visible:ring-obs-accent"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Remove {holding.currency}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmRemove(false)}
                className="h-10 flex-1 rounded-xl border border-obs-line bg-obs-bg text-xs font-medium text-obs-muted outline-none hover:text-obs-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onRemove(holding.id);
                  onClose();
                }}
                className="h-10 flex-1 rounded-xl bg-obs-loss text-xs font-bold text-white outline-none hover:opacity-90"
              >
                Confirm Remove
              </button>
            </div>
          )}
        </div>
      )}
    </form>
  );
}

export default function VaultHoldingModal({ open, holding, onSave, onRemove, onClose }) {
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
      aria-labelledby="vault-holding-title"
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
              <p className="micro text-obs-muted">Physical Vault</p>
              <h2
                id="vault-holding-title"
                className="mt-0.5 text-base font-semibold tracking-tight text-obs-ink"
              >
                {holding ? `Edit ${holding.currency}` : 'Add Currency'}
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
          <HoldingForm
            key={holding?.id ?? 'new-holding'}
            holding={holding}
            onSave={onSave}
            onRemove={onRemove}
            onClose={onClose}
          />
        </div>
      </div>
    </div>
  );
}
