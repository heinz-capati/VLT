import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { TIERS } from '../lib/seedData';
import { formatPHP } from '../lib/format';

const CURRENCY_OPTIONS = ['PHP', 'USD', 'VND', 'CUSTOM'];
const OTHER_BRAND = '__other__';

const ACCOUNT_TYPES = [
  {
    id: 'bank',
    label: 'Bank',
    defaultTier: 'spendable',
    brands: ['BPI', 'GoTyme', 'UnionBank', 'BDO', 'SeaBank'],
  },
  {
    id: 'ewallet',
    label: 'E-Wallet',
    defaultTier: 'spendable',
    brands: ['GCash', 'Maya', 'GoTyme', 'GrabPay'],
  },
  {
    id: 'credit',
    label: 'Credit / Loan',
    defaultTier: 'liability',
    brands: ['SPayLater', 'BPI', 'UnionBank', 'BDO', 'Atome'],
  },
  {
    id: 'cash',
    label: 'Physical Cash',
    defaultTier: 'spendable',
    brands: ['Cash', 'Physical Vault'],
  },
  {
    id: 'crypto',
    label: 'Crypto',
    defaultTier: 'at_work',
    brands: ['GoTyme', 'Coins.ph', 'Binance', 'Hardware Wallet'],
  },
];

function AddAccountForm({ onAdd, onClose }) {
  const [name, setName] = useState('');
  const [typeId, setTypeId] = useState('bank');
  const [brandChoice, setBrandChoice] = useState(ACCOUNT_TYPES[0].brands[0]);
  const [customBrand, setCustomBrand] = useState('');
  const [tier, setTier] = useState(ACCOUNT_TYPES[0].defaultTier);
  const [currencyChoice, setCurrencyChoice] = useState('PHP');
  const [customCurrency, setCustomCurrency] = useState('');
  const [fxRate, setFxRate] = useState('62');
  const [balance, setBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [statementType, setStatementType] = useState('single');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedType = ACCOUNT_TYPES.find((t) => t.id === typeId) ?? ACCOUNT_TYPES[0];
  const resolvedCurrency =
    currencyChoice === 'CUSTOM'
      ? customCurrency.trim().toUpperCase() || 'PHP'
      : currencyChoice;
  const isForeign = resolvedCurrency !== 'PHP';
  const resolvedInstitution =
    brandChoice === OTHER_BRAND ? customBrand.trim() : brandChoice;
  const numericBalance = Number(balance) || 0;
  const numericFx = isForeign ? Number(fxRate) || 0 : 1;
  const previewPhp = numericBalance * numericFx;

  function handleTypeSelect(nextType) {
    setTypeId(nextType.id);
    setBrandChoice(nextType.brands[0]);
    setCustomBrand('');
    setTier(nextType.defaultTier);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!name.trim() || !resolvedInstitution) return;
    setSubmitting(true);
    try {
      await onAdd({
        name: name.trim(),
        institution: resolvedInstitution,
        tier,
        currency: resolvedCurrency,
        fx_rate: isForeign ? Math.max(0.000001, numericFx || 1) : 1,
        balance: numericBalance,
        credit_limit:
          tier === 'liability' && creditLimit !== ''
            ? Math.max(0, Number(creditLimit) || 0)
            : null,
        statement_type: tier === 'liability' ? statementType : null,
        due_date: tier === 'liability' && dueDate ? dueDate : null,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="acc-name" className="micro mb-1.5 block text-obs-muted">
          Name
        </label>
        <input
          id="acc-name"
          name="account_name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="BPI SaveUp, UnionBank CC"
          className="h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
        />
      </div>

      {/* Step 1: Type */}
      <div>
        <span className="micro mb-1.5 block text-obs-muted">Type</span>
        <div className="flex flex-wrap gap-1.5">
          {ACCOUNT_TYPES.map((t) => {
            const active = typeId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleTypeSelect(t)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                  active
                    ? 'border-white/30 bg-white/12 text-white'
                    : 'border-obs-line-strong bg-obs-bg text-obs-muted hover:text-obs-ink'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Institution / Brand filtered by Type */}
      <div>
        <span className="micro mb-1.5 block text-obs-muted">Institution / Brand</span>
        <div className="flex flex-wrap gap-1.5">
          {selectedType.brands.map((brand) => {
            const active = brandChoice === brand;
            return (
              <button
                key={brand}
                type="button"
                aria-pressed={active}
                onClick={() => setBrandChoice(brand)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                  active
                    ? 'border-white/30 bg-white/12 text-white'
                    : 'border-obs-line-strong bg-obs-bg text-obs-muted hover:text-obs-ink'
                }`}
              >
                {brand}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={brandChoice === OTHER_BRAND}
            onClick={() => setBrandChoice(OTHER_BRAND)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
              brandChoice === OTHER_BRAND
                ? 'border-white/30 bg-white/12 text-white'
                : 'border-dashed border-obs-line-strong bg-obs-bg text-obs-muted hover:text-obs-ink'
            }`}
          >
            + Other
          </button>
        </div>

        {brandChoice === OTHER_BRAND && (
          <input
            id="acc-custom-brand"
            name="custom-brand"
            type="text"
            required
            aria-label="Other institution name"
            value={customBrand}
            onChange={(e) => setCustomBrand(e.target.value)}
            placeholder={`Enter ${selectedType.label.toLowerCase()} name`}
            className="mt-2 h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
          />
        )}
      </div>

      <div>
        <span className="micro mb-1.5 block text-obs-muted">Tier</span>
        <div
          role="radiogroup"
          aria-label="Account tier"
          className="grid grid-cols-2 gap-1 rounded-xl border border-obs-line-strong bg-obs-bg p-1 sm:grid-cols-4"
        >
          {TIERS.map((t) => {
            const active = tier === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTier(t.id)}
                className={`h-9 rounded-lg px-2 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                  active ? 'bg-white text-[#070709]' : 'text-obs-muted hover:text-obs-ink'
                }`}
              >
                {t.label === 'Liabilities' ? 'Liability' : t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span className="micro mb-1.5 block text-obs-muted">Currency</span>
        <div
          role="radiogroup"
          aria-label="Currency"
          className="grid grid-cols-4 gap-1 rounded-xl border border-obs-line-strong bg-obs-bg p-1"
        >
          {CURRENCY_OPTIONS.map((code) => {
            const active = currencyChoice === code;
            return (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setCurrencyChoice(code);
                  if (code === 'USD') setFxRate('62');
                  if (code === 'VND') setFxRate('0.0023');
                }}
                className={`num h-9 rounded-lg text-[11px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                  active ? 'bg-white text-[#070709]' : 'text-obs-muted hover:text-obs-ink'
                }`}
              >
                {code === 'CUSTOM' ? 'Other' : code}
              </button>
            );
          })}
        </div>

        {currencyChoice === 'CUSTOM' && (
          <input
            id="acc-custom-currency"
            name="custom-currency"
            type="text"
            aria-label="Custom currency code"
            maxLength={6}
            value={customCurrency}
            onChange={(e) => setCustomCurrency(e.target.value.toUpperCase())}
            placeholder="e.g., EUR, SGD, JPY"
            className="num mt-2 h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base uppercase text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
          />
        )}

        {isForeign && (
          <div className="mt-2">
            <label htmlFor="acc-fx" className="micro mb-1 block text-obs-muted">
              FX Rate (1 {resolvedCurrency} → PHP)
            </label>
            <input
              id="acc-fx"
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
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor="acc-balance" className="micro text-obs-muted">
            Current Balance ({resolvedCurrency})
          </label>
          {isForeign && numericBalance > 0 && (
            <span className="num text-[11px] font-medium text-obs-accent">
              ≈ {formatPHP(previewPhp)}
            </span>
          )}
        </div>
        <input
          id="acc-balance"
          name="balance"
          type="number"
          step="any"
          inputMode="decimal"
          value={balance}
          onChange={(e) => setBalance(e.target.value)}
          placeholder="0.00"
          className="num h-12 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-xl font-bold tracking-tight text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
        />
      </div>

      {tier === 'liability' && (
        <div className="space-y-3 rounded-xl border border-obs-line bg-obs-bg p-3">
          <div>
            <span className="micro mb-1.5 block text-obs-muted">Statement Type</span>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'single', label: 'Single Cycle' },
                { id: 'installment', label: 'Installment' },
              ].map((opt) => {
                const active = statementType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatementType(opt.id)}
                    className={`h-9 rounded-lg border text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                      active
                        ? 'border-white/30 bg-white/12 text-white'
                        : 'border-obs-line bg-obs-surface text-obs-muted hover:text-obs-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="acc-credit-limit" className="micro mb-1 block text-obs-muted">
              Credit Limit ({resolvedCurrency}, Optional)
            </label>
            <input
              id="acc-credit-limit"
              name="credit_limit"
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              placeholder="e.g., 15000"
              className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-surface px-3.5 text-base text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
            />
          </div>

          <div>
            <label htmlFor="acc-due" className="micro mb-1 block text-obs-muted">
              Due Date (Optional)
            </label>
            <input
              id="acc-due"
              name="due_date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-surface px-3.5 text-base text-obs-ink [color-scheme:dark] outline-none focus:border-white/40"
            />
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting || !name.trim() || !resolvedInstitution}
        className="h-12 w-full rounded-xl bg-obs-accent text-sm font-bold tracking-wide text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent focus-visible:ring-offset-2 focus-visible:ring-offset-obs-surface disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? 'Adding…' : 'Create Account'}
      </button>
    </form>
  );
}

export default function AddAccountModal({ open, onClose }) {
  const { addAccount } = useFinance();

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
      className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-account-title"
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
              <p className="micro text-obs-muted">Account Builder</p>
              <h2
                id="add-account-title"
                className="mt-0.5 text-base font-semibold tracking-tight text-obs-ink"
              >
                Add Account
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
          <AddAccountForm
            key="add-account-form"
            onAdd={addAccount}
            onClose={onClose}
          />
        </div>
      </div>
    </div>
  );
}
