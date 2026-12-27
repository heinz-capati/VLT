import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { FlagIcon } from './BrandBadge';
import BrandLogo, { resolveBrandLogo } from './BrandLogo';
import VaultHoldingModal from './VaultHoldingModal';
import DeltaBadge from './DeltaBadge';
import Sparkline from './Sparkline';
import { useFinance } from '../context/FinanceContext';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { TIERS, TIER_MAP } from '../lib/seedData';
import { TIER_DISPLAY, buildAccountHistory, getAccountBrand } from '../lib/brandTheme';
import {
  addDaysLocal,
  formatCurrency,
  formatDateHeading,
  formatPHP,
  formatShortCategory,
  formatShortDate,
  formatTickerPHP,
  getLocalDateString,
  getPhpValue,
} from '../lib/format';

function ActivityIcon({ type, merchant }) {
  const matched = merchant ? resolveBrandLogo(merchant) : null;
  if (matched?.kind === 'img') {
    return <BrandLogo name={merchant} size="sm" surface="dark" />;
  }
  if (type === 'in') {
    return (
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-gain/15 text-gain">
        <ArrowUp className="h-4 w-4" strokeWidth={2.2} />
      </span>
    );
  }
  if (type === 'move') {
    return (
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] border border-obs-line bg-[#1A1A1E] text-obs-accent">
        <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.85} />
      </span>
    );
  }
  if (type === 'sync') {
    return (
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] border border-obs-line bg-[#1A1A1E] text-obs-muted">
        <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.85} />
      </span>
    );
  }
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] border border-obs-line bg-[#1A1A1E] text-obs-muted">
      <ArrowDown className="h-4 w-4" strokeWidth={1.85} />
    </span>
  );
}

function ManageTab({
  account,
  onUpdate,
  onArchive,
  onClose,
  autoConfirmArchive,
}) {
  const [name, setName] = useState(account.name);
  const [balance, setBalance] = useState(String(account.balance ?? 0));
  const [tier, setTier] = useState(account.tier);
  const [currency, setCurrency] = useState(account.currency);
  const [editFx, setEditFx] = useState(String(account.fx_rate ?? 1));
  const [creditLimit, setCreditLimit] = useState(
    account.credit_limit !== null && account.credit_limit !== undefined
      ? String(account.credit_limit)
      : ''
  );
  const [statementType, setStatementType] = useState(account.statement_type ?? 'single');
  const [dueDate, setDueDate] = useState(account.due_date ?? '');
  const [confirmArchive, setConfirmArchive] = useState(autoConfirmArchive);
  const [savedMsg, setSavedMsg] = useState(false);

  useEffect(() => {
    if (autoConfirmArchive) {
      setConfirmArchive(true);
    }
  }, [autoConfirmArchive]);

  const resolvedCur = currency.trim().toUpperCase() || 'PHP';
  const isVault = Array.isArray(account.vault_holdings);
  const showCurrencyFields = !isVault && account.currency !== 'PHP';

  async function handleSave(event) {
    event.preventDefault();
    if (!name.trim()) return;
    await onUpdate(account.id, {
      name: name.trim(),
      balance: isVault ? account.balance : Number(balance) || 0,
      tier,
      currency: showCurrencyFields ? resolvedCur : account.currency,
      fx_rate:
        showCurrencyFields && resolvedCur !== 'PHP'
          ? Math.max(0.000001, Number(editFx) || 1)
          : 1,
      credit_limit:
        tier === 'liability' && creditLimit !== ''
          ? Math.max(0, Number(creditLimit) || 0)
          : null,
      statement_type: tier === 'liability' ? statementType : null,
      due_date: tier === 'liability' && dueDate ? dueDate : null,
    });
    setSavedMsg(true);
    window.setTimeout(() => setSavedMsg(false), 1800);
  }

  async function handleArchive() {
    await onArchive(account.id);
    onClose();
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl border border-obs-line bg-obs-surface/90 p-4"
      >
        <div className="flex items-center justify-between gap-3 rounded-xl border border-obs-line bg-obs-bg px-3.5 py-2.5">
          <span className="micro text-obs-muted">Institution</span>
          <span className="truncate text-xs font-semibold text-obs-ink">
            {account.institution}
          </span>
        </div>

        <div>
          <label htmlFor="prof-name" className="micro mb-1.5 block text-obs-muted">
            Account Name
          </label>
          <input
            id="prof-name"
            name="account_name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none focus:border-white/40"
          />
        </div>

        {isVault ? (
          <div className="rounded-xl border border-obs-line bg-obs-bg px-3.5 py-2.5 text-xs text-obs-muted">
            Vault total is calculated automatically from your currencies inside{' '}
            <span className="font-semibold text-obs-ink">Vault Holdings</span>.
          </div>
        ) : (
          <div>
            <label htmlFor="prof-balance" className="micro mb-1.5 block text-obs-muted">
              Current Balance ({showCurrencyFields ? resolvedCur : account.currency})
            </label>
            <input
              id="prof-balance"
              name="balance"
              type="number"
              step="any"
              inputMode="decimal"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              className="num h-12 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-xl font-bold tracking-tight text-obs-ink outline-none focus:border-white/40"
            />
          </div>
        )}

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
                    active
                      ? 'bg-white text-[#070709]'
                      : 'text-obs-muted hover:text-obs-ink'
                  }`}
                >
                  {t.label === 'Liabilities' ? 'Liability' : t.label}
                </button>
              );
            })}
          </div>
        </div>

        {showCurrencyFields && (
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="prof-cur" className="micro mb-1.5 block text-obs-muted">
                Currency
              </label>
              <input
                id="prof-cur"
                name="currency"
                type="text"
                maxLength={6}
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-[16px] uppercase text-obs-ink outline-none focus:border-white/40"
              />
            </div>
            <div>
              <label htmlFor="prof-fx" className="micro mb-1.5 block text-obs-muted">
                FX Rate (→ PHP)
              </label>
              <input
                id="prof-fx"
                name="fx_rate"
                type="number"
                step="any"
                min="0.000001"
                value={editFx}
                onChange={(e) => setEditFx(e.target.value)}
                className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-[16px] text-obs-ink outline-none focus:border-white/40"
              />
            </div>
          </div>
        )}

        {tier === 'liability' && (
          <div className="space-y-3 rounded-xl border border-obs-line bg-obs-bg p-3">
            <div>
              <label htmlFor="prof-limit" className="micro mb-1.5 block text-obs-muted">
                Credit Limit ({resolvedCur}, Optional)
              </label>
              <input
                id="prof-limit"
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
                          : 'border-obs-line-strong bg-obs-surface text-obs-muted hover:text-obs-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="prof-due" className="micro mb-1 block text-obs-muted">
                Due Date
              </label>
              <input
                id="prof-due"
                name="due_date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-surface px-3 text-[16px] text-obs-ink [color-scheme:dark] outline-none focus:border-white/40"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          className="h-12 w-full rounded-xl bg-obs-accent text-sm font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent"
        >
          {savedMsg ? 'Saved ✓' : 'Save Changes'}
        </button>
      </form>

      <div className="pt-1">
        {!confirmArchive ? (
          <button
            type="button"
            onClick={() => setConfirmArchive(true)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-obs-line bg-obs-surface/90 py-3 text-xs font-medium text-obs-muted outline-none transition-colors hover:border-obs-line-strong hover:text-obs-ink focus-visible:ring-2 focus-visible:ring-obs-accent"
          >
            <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Archive Account</span>
          </button>
        ) : (
          <div className="rounded-2xl border border-obs-line-strong bg-obs-surface/90 p-3">
            <p className="mb-2.5 text-center text-xs text-obs-muted">
              Archive <span className="font-semibold text-obs-ink">{account.name}</span> from your active accounts?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmArchive(false)}
                className="h-10 flex-1 rounded-xl border border-obs-line bg-obs-bg text-xs font-medium text-obs-muted outline-none hover:text-obs-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleArchive}
                className="h-10 flex-1 rounded-xl bg-obs-ink text-xs font-semibold text-obs-bg outline-none hover:opacity-90"
              >
                Confirm Archive
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AccountProfileView({
  account,
  disableEscape = false,
  onClose,
  onSelectAccount,
  onOpenQuickAdd,
  onSelectTransaction,
  onViewStatement,
}) {
  const { accounts, transactions, updateAccount, updateVaultHoldings, archiveAccount } = useFinance();
  const [activeTab, setActiveTab] = useState('activity');
  const [menuOpen, setMenuOpen] = useState(false);
  const [autoConfirmArchive, setAutoConfirmArchive] = useState(false);
  const [holdingModalOpen, setHoldingModalOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState(null);
  const menuRef = useRef(null);

  useEffect(() => {
    setActiveTab('activity');
    setMenuOpen(false);
    setAutoConfirmArchive(false);
    setHoldingModalOpen(false);
    setEditingHolding(null);
  }, [account?.id]);

  useBodyScrollLock(Boolean(account));

  useEffect(() => {
    if (!account) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !disableEscape && !holdingModalOpen) {
        if (menuOpen) setMenuOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [account, disableEscape, holdingModalOpen, menuOpen, onClose]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  const brand = useMemo(() => (account ? getAccountBrand(account) : null), [account]);
  const { curve, deltaPct } = useMemo(
    () => buildAccountHistory(account, transactions),
    [account, transactions]
  );

  const accountMetrics = useMemo(() => {
    if (!account) return { inflows: 0, outflows: 0, net: 0 };
    const cutoff = addDaysLocal(getLocalDateString(), -30);
    let inflows = 0;
    let outflows = 0;
    for (const tx of transactions) {
      if (tx.tx_date < cutoff) continue;
      if (tx.type === 'in' && tx.to_account_id === account.id) {
        inflows += tx.php_amount;
      } else if (tx.type === 'out' && tx.from_account_id === account.id) {
        outflows += tx.php_amount;
      } else if (tx.type === 'move') {
        if (tx.from_account_id === account.id) {
          outflows += tx.php_amount + (tx.fee || 0) * (tx.fx_rate || 1);
        }
        if (tx.to_account_id === account.id) {
          inflows += tx.php_amount;
        }
      } else if (tx.type === 'sync' && tx.from_account_id === account.id) {
        if (tx.php_amount > 0) inflows += tx.php_amount;
        else if (tx.php_amount < 0) outflows += Math.abs(tx.php_amount);
      }
    }
    return { inflows, outflows, net: inflows - outflows };
  }, [account, transactions]);

  const relatedAccounts = useMemo(() => {
    if (!account) return [];
    const key = account.institution.trim().toLowerCase();
    return accounts.filter((a) => a.institution.trim().toLowerCase() === key);
  }, [accounts, account]);

  const relatedSubtotal = useMemo(() => {
    return relatedAccounts.reduce((sum, a) => {
      const val = getPhpValue(a);
      return sum + (a.tier === 'liability' ? -val : val);
    }, 0);
  }, [relatedAccounts]);

  const accountTransactions = useMemo(() => {
    if (!account) return [];
    return transactions
      .filter((tx) => tx.from_account_id === account.id || tx.to_account_id === account.id)
      .slice(0, 12);
  }, [transactions, account]);

  if (!account || !brand) return null;

  const isLiability = account.tier === 'liability';
  const isVault = Array.isArray(account.vault_holdings);
  const vaultHoldings = isVault ? account.vault_holdings : [];
  const isForeign = !isVault && account.currency !== 'PHP';
  const phpVal = getPhpValue(account);
  const tierMeta = TIER_DISPLAY[account.tier] ?? {
    label: TIER_MAP[account.tier]?.label ?? account.tier,
    dotClass: 'bg-obs-muted',
  };

  async function handleSaveHolding(nextHolding) {
    const exists = vaultHoldings.some((h) => h.id === nextHolding.id);
    const nextList = exists
      ? vaultHoldings.map((h) => (h.id === nextHolding.id ? nextHolding : h))
      : [...vaultHoldings, nextHolding];
    await updateVaultHoldings(account.id, nextList);
  }

  async function handleRemoveHolding(holdingId) {
    const nextList = vaultHoldings.filter((h) => h.id !== holdingId);
    await updateVaultHoldings(account.id, nextList);
  }

  const hasCreditLimit = isLiability && account.credit_limit > 0;
  const used = Math.max(0, Number(account.balance || 0));
  const limit = Number(account.credit_limit || 0);
  const available = Math.max(0, limit - used);
  const utilPct = hasCreditLimit ? Math.round((used / limit) * 100) : 0;
  const highUtil = utilPct > 70;

  const headerSubtitle = isVault
    ? `${vaultHoldings.length} ${vaultHoldings.length === 1 ? 'currency' : 'currencies'}`
    : account.institution.toLowerCase() === brand.accountType.toLowerCase()
      ? account.institution
      : `${account.institution} · ${brand.accountType}`;

  return (
    <div
      className="animate-profile-in fixed inset-0 z-50 flex min-h-dvh flex-col overflow-hidden bg-obs-bg overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={`${account.name} account profile`}
    >
      {/* Subtle brand-tinted radial ambient glow tucked behind top-right hero */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 right-0 h-80 w-80"
        style={{
          background: `radial-gradient(circle at 82% 18%, ${brand.glowRgba} 0%, transparent 68%)`,
        }}
      />

      {/* Top Navigation Bar */}
      <header className="relative z-20 shrink-0 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 w-full max-w-[430px] items-center justify-between px-4 md:max-w-2xl md:px-6">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-obs-line bg-obs-surface/90 text-obs-ink outline-none transition-colors hover:border-obs-line-strong focus-visible:ring-2 focus-visible:ring-obs-accent"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2} />
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Account options"
              aria-expanded={menuOpen}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                menuOpen
                  ? 'border-obs-accent bg-obs-surface text-obs-ink'
                  : 'border-obs-line bg-obs-surface/90 text-obs-muted hover:border-obs-line-strong hover:text-obs-ink'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" strokeWidth={2} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-44 overflow-hidden rounded-xl border border-obs-line-strong bg-obs-surface p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setAutoConfirmArchive(false);
                    setActiveTab('manage');
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-obs-ink outline-none hover:bg-obs-bg"
                >
                  <Pencil className="h-3.5 w-3.5 text-obs-muted" strokeWidth={1.75} />
                  <span>Edit Account</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setAutoConfirmArchive(true);
                    setActiveTab('manage');
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-obs-muted outline-none hover:bg-obs-bg hover:text-obs-ink"
                >
                  <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Archive</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="no-scrollbar relative z-10 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[430px] space-y-4 px-4 pt-2 pb-[calc(7rem+env(safe-area-inset-bottom))] md:max-w-2xl md:px-6">
          {/* 2. Header & Live Hero Readout */}
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              <BrandLogo
                name={account.institution}
                fallback={account.name}
                size="lg"
                surface="dark"
                active
              />
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold leading-tight tracking-tight text-obs-ink">
                  {account.name}
                </h1>
                <p className="truncate text-xs font-medium text-obs-muted">{headerSubtitle}</p>
              </div>
            </div>

            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p
                  className={`num whitespace-nowrap text-[clamp(1.75rem,7vw,2.25rem)] font-bold leading-none tracking-tighter ${
                    isLiability && phpVal > 0 ? 'text-obs-loss' : 'text-obs-ink'
                  }`}
                >
                  {isVault
                    ? formatPHP(phpVal)
                    : isLiability && account.balance > 0
                      ? `-${formatCurrency(account.balance, account.currency)}`
                      : formatCurrency(account.balance, account.currency)}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <DeltaBadge value={deltaPct} />
                  <span className="micro text-obs-muted">
                    {isVault
                      ? 'Total Vault Value'
                      : isLiability
                        ? 'Current Balance Owed'
                        : 'Available Balance'}
                  </span>
                </div>

                {isForeign && (
                  <p className="num mt-1.5 text-xs font-medium text-obs-muted">
                    ≈ {formatPHP(phpVal)} · @₱{account.fx_rate} / {account.currency}
                  </p>
                )}
              </div>

              <Sparkline
                data={curve}
                tone={deltaPct < 0 ? 'loss' : 'accent'}
                showBaseline
                showEndDot
                className="h-[52px] w-[132px] shrink-0"
              />
            </div>
          </div>

          {/* 3. Compact 2-Column Metadata Card */}
          <div className="grid grid-cols-2 divide-x divide-obs-line overflow-hidden rounded-2xl border border-obs-line bg-obs-surface/90">
            <div className="min-w-0 px-4 py-3">
              <p className="micro text-obs-muted">Account Type</p>
              <p className="mt-1 truncate text-sm font-semibold text-obs-ink">
                {brand.accountType}
              </p>
            </div>
            <div className="min-w-0 px-4 py-3">
              <p className="micro text-obs-muted">Tier</p>
              <div className="mt-1 flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${tierMeta.dotClass}`}
                />
                <span className="truncate text-sm font-semibold text-obs-ink">
                  {tierMeta.label}
                </span>
              </div>
            </div>
          </div>

          {/* Credit Line Meter (Liabilities with credit_limit only) */}
          {hasCreditLimit && (
            <div className="rounded-2xl border border-obs-line bg-obs-surface/90 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="micro text-obs-muted">Credit Line</span>
                <span
                  className={`num text-[11px] font-semibold ${
                    highUtil ? 'text-obs-loss' : 'text-obs-muted'
                  }`}
                >
                  {utilPct}% used
                </span>
              </div>
              <div
                className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-obs-bg"
                role="progressbar"
                aria-valuenow={Math.min(100, utilPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Credit utilization"
              >
                <div
                  className={`h-full rounded-full transition-all ${
                    highUtil ? 'bg-obs-loss' : 'bg-obs-accent'
                  }`}
                  style={{ width: `${Math.min(100, utilPct)}%` }}
                />
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="text-[11px] font-medium text-obs-muted">Used / Owed</p>
                  <p className={`num font-semibold ${highUtil ? 'text-obs-loss' : 'text-obs-ink'}`}>
                    {formatCurrency(used, account.currency)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-medium text-obs-muted">Available Limit</p>
                  <p className="num font-semibold text-obs-ink">
                    {formatCurrency(available, account.currency)}
                  </p>
                </div>
              </div>
              {account.due_date && (
                <p className="num mt-2.5 border-t border-obs-line pt-2 text-[11px] font-medium text-obs-muted">
                  Due {formatShortDate(account.due_date)} ·{' '}
                  {account.statement_type === 'installment' ? 'Installment' : 'Single Cycle'}
                </p>
              )}
            </div>
          )}

          {/* Vault Holdings Ledger (Physical Vault only) */}
          {isVault && (
            <div className="overflow-hidden rounded-2xl border border-obs-line bg-obs-surface/90">
              <div className="flex items-center justify-between gap-2 border-b border-obs-line px-4 py-3">
                <span className="micro text-obs-muted">Vault Holdings</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingHolding(null);
                    setHoldingModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white outline-none transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-obs-accent"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                  <span>Add Currency</span>
                </button>
              </div>

              {vaultHoldings.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-obs-muted">
                  No currencies added yet. Tap Add Currency to record physical cash.
                </div>
              ) : (
                <ul className="divide-y divide-obs-line">
                  {vaultHoldings.map((h) => {
                    const phpEq = Number(h.amount || 0) * Number(h.fx_rate || 1);
                    return (
                      <li key={h.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingHolding(h);
                            setHoldingModalOpen(true);
                          }}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-obs-bg/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-obs-accent"
                        >
                          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-obs-line bg-[#1A1A1E]">
                            <FlagIcon currency={h.currency} surface="dark" />
                          </div>
                          <div className="min-w-0 flex-1 pr-2">
                            <p className="num text-sm font-semibold text-obs-ink">{h.currency}</p>
                            <p className="num truncate text-[11px] font-medium text-obs-muted">
                              {formatCurrency(h.amount, h.currency)}
                              {h.currency !== 'PHP' ? ` · @₱${h.fx_rate}` : ''}
                            </p>
                          </div>
                          <span className="num shrink-0 text-sm font-semibold text-obs-ink">
                            {formatPHP(phpEq)}
                          </span>
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-obs-muted"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Linked [Institution] Accounts Strip */}
          {relatedAccounts.length > 1 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="micro truncate text-obs-muted">
                  Linked {account.institution} Accounts
                </span>
                <span
                  className={`num shrink-0 text-xs font-semibold ${
                    relatedSubtotal < 0 ? 'text-obs-loss' : 'text-obs-ink'
                  }`}
                >
                  {relatedSubtotal < 0
                    ? `-${formatPHP(Math.abs(relatedSubtotal))}`
                    : formatPHP(relatedSubtotal)}
                </span>
              </div>
              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 md:mx-0 md:px-0">
                {relatedAccounts.map((sibling) => {
                  const active = sibling.id === account.id;
                  const sibPhp = getPhpValue(sibling);
                  const sibLiab = sibling.tier === 'liability';
                  return (
                    <button
                      key={sibling.id}
                      type="button"
                      onClick={() => onSelectAccount(sibling)}
                      className={`shrink-0 rounded-xl border px-3 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                        active
                          ? 'border-white/30 bg-white/12 text-white'
                          : 'border-obs-line bg-obs-surface/60 text-obs-muted hover:border-obs-line-strong hover:text-obs-ink'
                      }`}
                    >
                      <p
                        className={`whitespace-nowrap text-xs font-semibold ${
                          active ? 'text-white' : 'text-obs-ink'
                        }`}
                      >
                        {sibling.name}
                      </p>
                      <p
                        className={`num mt-0.5 whitespace-nowrap text-[11px] font-medium ${
                          sibLiab && sibPhp > 0 ? 'text-obs-loss' : 'text-obs-muted'
                        }`}
                      >
                        {sibLiab && sibPhp > 0
                          ? `-${formatTickerPHP(sibPhp)}`
                          : formatTickerPHP(sibPhp)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Segmented 3-Tab Switcher */}
          <div
            role="tablist"
            aria-label="Account profile tabs"
            className="grid grid-cols-3 gap-1 rounded-2xl border border-obs-line bg-obs-surface p-1"
          >
            {[
              { id: 'activity', label: 'Activity' },
              { id: 'details', label: 'Details' },
              { id: 'manage', label: 'Manage' },
            ].map((tabItem) => {
              const active = activeTab === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setAutoConfirmArchive(false);
                    setActiveTab(tabItem.id);
                  }}
                  className={`h-9 rounded-xl text-xs font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                    active
                      ? 'bg-white text-[#070709]'
                      : 'text-obs-muted hover:text-obs-ink'
                  }`}
                >
                  {tabItem.label}
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          {activeTab === 'activity' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenQuickAdd?.({ mode: 'out', accountId: account.id })}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-obs-accent text-xs font-bold tracking-wide text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.5} />
                  <span>Log</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenQuickAdd?.({ mode: 'sync', accountId: account.id })}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-obs-line-strong bg-obs-surface text-xs font-semibold tracking-wide text-obs-ink outline-none transition-colors hover:border-obs-accent focus-visible:ring-2 focus-visible:ring-obs-accent"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>SYNC</span>
                </button>
              </div>

              <div>
                <p className="micro mb-2 px-0.5 text-obs-muted">Recent Activity</p>
                {accountTransactions.length === 0 ? (
                  <div className="rounded-2xl border border-obs-line bg-obs-surface/90 px-4 py-8 text-center">
                    <p className="text-sm font-semibold text-obs-ink">No activity yet</p>
                    <p className="mt-1 text-xs text-obs-muted">
                      Log an entry or sync your balance to populate this timeline.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-obs-line overflow-hidden rounded-2xl border border-obs-line bg-obs-surface/90">
                    {accountTransactions.map((tx) => {
                      let amtText = formatPHP(tx.php_amount);
                      let amtClass = 'text-obs-ink';
                      if (tx.type === 'in' || (tx.type === 'move' && tx.to_account_id === account.id)) {
                        amtText = `+${formatPHP(tx.php_amount)}`;
                        amtClass = 'text-gain';
                      } else if (
                        tx.type === 'out' ||
                        (tx.type === 'move' && tx.from_account_id === account.id)
                      ) {
                        amtText = `-${formatPHP(tx.php_amount)}`;
                        amtClass = tx.type === 'out' ? 'text-obs-ink' : 'text-obs-loss';
                      } else if (tx.type === 'sync') {
                        amtText =
                          tx.php_amount > 0
                            ? `+${formatPHP(tx.php_amount)}`
                            : tx.php_amount < 0
                              ? `-${formatPHP(Math.abs(tx.php_amount))}`
                              : formatPHP(0);
                        amtClass = tx.php_amount === 0 ? 'text-obs-muted' : 'text-obs-accent';
                      }

                      return (
                        <li key={tx.id}>
                          <button
                            type="button"
                            onClick={() => onSelectTransaction?.(tx)}
                            className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-obs-bg/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-obs-accent"
                          >
                            <ActivityIcon type={tx.type} merchant={tx.merchant} />
                            <div className="min-w-0 flex-1 pr-2">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-sm font-semibold text-obs-ink">
                                  {tx.merchant || tx.category || tx.type}
                                </p>
                                {tx.is_event && (
                                  <span className="shrink-0 rounded-md border border-obs-line bg-obs-bg px-1.5 py-0.5 text-[11px] font-medium leading-none text-obs-muted">
                                    Event
                                  </span>
                                )}
                              </div>
                              <p className="num truncate text-[11px] font-medium text-obs-muted">
                                {formatDateHeading(tx.tx_date)}
                                {tx.category ? ` · ${formatShortCategory(tx.category)}` : ''}
                              </p>
                            </div>
                            <span className={`num shrink-0 text-sm font-semibold ${amtClass}`}>
                              {amtText}
                            </span>
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-obs-muted"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {accountTransactions.length > 0 && (
                <button
                  type="button"
                  onClick={() => onViewStatement?.(account)}
                  className="flex h-11 w-full items-center justify-center rounded-2xl border border-obs-line bg-obs-surface/60 text-xs font-semibold text-obs-ink outline-none transition-colors hover:border-obs-accent/60 hover:text-obs-accent focus-visible:ring-2 focus-visible:ring-obs-accent"
                >
                  View Full Statement
                </button>
              )}
            </div>
          )}

          {activeTab === 'details' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 divide-x divide-obs-line overflow-hidden rounded-2xl border border-obs-line bg-obs-surface/90 py-3.5">
                <div className="min-w-0 px-3">
                  <p className="micro truncate text-obs-muted">Inflows</p>
                  <p
                    className={`num mt-1 whitespace-nowrap text-[13px] font-semibold ${
                      accountMetrics.inflows > 0 ? 'text-gain' : 'text-obs-ink'
                    }`}
                  >
                    {accountMetrics.inflows > 0
                      ? `+${formatTickerPHP(accountMetrics.inflows)}`
                      : formatTickerPHP(0)}
                  </p>
                </div>
                <div className="min-w-0 px-3">
                  <p className="micro truncate text-obs-muted">Outflows</p>
                  <p
                    className={`num mt-1 whitespace-nowrap text-[13px] font-semibold ${
                      accountMetrics.outflows > 0 ? 'text-obs-loss' : 'text-obs-ink'
                    }`}
                  >
                    {accountMetrics.outflows > 0
                      ? `-${formatTickerPHP(accountMetrics.outflows)}`
                      : formatTickerPHP(0)}
                  </p>
                </div>
                <div className="min-w-0 px-3">
                  <p className="micro truncate text-obs-muted">Net 30D</p>
                  <p
                    className={`num mt-1 whitespace-nowrap text-[13px] font-semibold ${
                      accountMetrics.net > 0
                        ? 'text-gain'
                        : accountMetrics.net < 0
                          ? 'text-obs-loss'
                          : 'text-obs-ink'
                    }`}
                  >
                    {accountMetrics.net > 0
                      ? `+${formatTickerPHP(accountMetrics.net)}`
                      : accountMetrics.net < 0
                        ? `-${formatTickerPHP(Math.abs(accountMetrics.net))}`
                        : formatTickerPHP(0)}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-obs-line overflow-hidden rounded-2xl border border-obs-line bg-obs-surface/90 text-sm">
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-obs-muted">Institution</span>
                  <span className="font-semibold text-obs-ink">{account.institution}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-obs-muted">Account Name</span>
                  <span className="font-semibold text-obs-ink">{account.name}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-obs-muted">Type</span>
                  <span className="font-semibold text-obs-ink">{brand.accountType}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-obs-muted">Tier</span>
                  <span className="font-semibold text-obs-ink">{tierMeta.label}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-obs-muted">Currency</span>
                  <span className="num font-semibold text-obs-ink">{account.currency}</span>
                </div>
                {isForeign && (
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-obs-muted">FX Rate</span>
                    <span className="num font-semibold text-obs-ink">
                      1 {account.currency} = ₱{account.fx_rate}
                    </span>
                  </div>
                )}
                {isLiability && account.credit_limit > 0 && (
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-obs-muted">Credit Limit</span>
                    <span className="num font-semibold text-obs-ink">
                      {formatCurrency(account.credit_limit, account.currency)}
                    </span>
                  </div>
                )}
                {isLiability && account.statement_type && (
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-obs-muted">Statement Type</span>
                    <span className="font-semibold text-obs-ink">
                      {account.statement_type === 'installment' ? 'Installment' : 'Single Cycle'}
                    </span>
                  </div>
                )}
                {isLiability && account.due_date && (
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-obs-muted">Due Date</span>
                    <span className="num font-semibold text-obs-ink">
                      {formatShortDate(account.due_date)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'manage' && (
            <ManageTab
              key={`manage-${account.id}-${autoConfirmArchive}`}
              account={account}
              onUpdate={updateAccount}
              onArchive={archiveAccount}
              onClose={onClose}
              autoConfirmArchive={autoConfirmArchive}
            />
          )}
        </div>
      </div>
      <VaultHoldingModal
        open={holdingModalOpen}
        holding={editingHolding}
        onSave={handleSaveHolding}
        onRemove={handleRemoveHolding}
        onClose={() => setHoldingModalOpen(false)}
      />
    </div>
  );
}
