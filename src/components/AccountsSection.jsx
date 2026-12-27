import { useMemo } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { TIERS, TIER_MAP } from '../lib/seedData';
import {
  formatCurrency,
  formatPHP,
  formatShortDate,
  formatTickerPHP,
  getPhpValue,
} from '../lib/format';

function formatSignedPHP(amount, isLiability) {
  if (isLiability && amount > 0) return `-${formatPHP(amount)}`;
  return formatPHP(amount);
}

function getRowSubtitle(account) {
  if (Array.isArray(account.vault_holdings)) {
    const count = account.vault_holdings.length;
    if (count === 0) return 'Empty cash vault';
    const codes = account.vault_holdings.map((h) => h.currency).slice(0, 3).join(' · ');
    return `${count} ${count === 1 ? 'currency' : 'currencies'} · ${codes}`;
  }
  const parts = [account.institution];
  if (account.currency !== 'PHP') {
    parts.push(`${formatCurrency(account.balance, account.currency)} @₱${account.fx_rate}`);
  } else if (account.tier === 'liability' && account.credit_limit > 0) {
    const pct = Math.round((account.balance / account.credit_limit) * 100);
    parts.push(`${pct}% of ${formatTickerPHP(account.credit_limit)}`);
  } else if (account.tier === 'liability' && account.due_date) {
    parts.push(`Due ${formatShortDate(account.due_date)}`);
  }
  return parts.join(' · ');
}

export default function AccountsSection({
  accounts,
  activeTierFilter = null,
  onClearTierFilter,
  onSelectAccount,
  onAddAccount,
  viewAllAction,
}) {
  const tierGroups = useMemo(() => {
    return TIERS.filter((tier) => !activeTierFilter || tier.id === activeTierFilter)
      .map((tier) => {
        const items = accounts.filter((acc) => acc.tier === tier.id);
        const subtotal = items.reduce((sum, acc) => sum + getPhpValue(acc), 0);
        return { ...tier, items, subtotal };
      })
      .filter((group) => group.items.length > 0);
  }, [accounts, activeTierFilter]);

  const totalVisible = tierGroups.reduce((sum, g) => sum + g.items.length, 0);

  return (
    <div>
      <div className="flex items-center justify-between gap-2 px-1 pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-sm font-semibold tracking-tight text-porc-ink">
            Accounts &amp; Balances
          </h2>
          {activeTierFilter && onClearTierFilter && (
            <button
              type="button"
              onClick={onClearTierFilter}
              className="shrink-0 rounded-full border border-porc-line bg-porc-surface px-2.5 py-0.5 text-[11px] font-semibold text-porc-accent outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-porc-accent"
            >
              {TIER_MAP[activeTierFilter]?.label ?? activeTierFilter} ×
            </button>
          )}
        </div>

        {viewAllAction && (
          <button
            type="button"
            onClick={viewAllAction}
            className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-porc-accent outline-none transition-opacity hover:opacity-80 focus-visible:underline"
          >
            <span>View All</span>
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        )}
      </div>

      {totalVisible === 0 ? (
        <div className="rounded-2xl border border-porc-line bg-porc-surface px-4 py-8 text-center">
          <p className="text-sm font-semibold text-porc-ink">No accounts in this view</p>
          <p className="mt-1 text-xs text-porc-muted">
            Add an account to start tracking balances here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {tierGroups.map((group) => {
            const isLiability = group.id === 'liability';
            return (
              <div key={group.id}>
                <div className="flex items-center justify-between px-1 pb-1.5">
                  <span className="micro text-porc-muted">{group.label}</span>
                  <span
                    className={`num text-xs font-semibold ${
                      isLiability && group.subtotal > 0 ? 'text-loss' : 'text-porc-ink'
                    }`}
                  >
                    {formatSignedPHP(group.subtotal, isLiability)}
                  </span>
                </div>

                <ul className="divide-y divide-porc-line overflow-hidden rounded-2xl border border-porc-line bg-porc-surface">
                  {group.items.map((account) => {
                    const phpVal = getPhpValue(account);
                    const rowLiability = account.tier === 'liability';
                    return (
                      <li key={account.id}>
                        <button
                          type="button"
                          onClick={() => onSelectAccount(account)}
                          className="flex w-full items-center gap-3 px-4 py-3.5 text-left outline-none transition-colors hover:bg-porc-inset/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-porc-accent"
                        >
                          <BrandLogo
                            name={account.institution}
                            fallback={account.name}
                            size="md"
                            surface="light"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-porc-ink">
                              {account.name}
                            </p>
                            <p className="num truncate text-[11px] font-medium text-porc-muted">
                              {getRowSubtitle(account)}
                            </p>
                          </div>
                          <span
                            className={`num shrink-0 text-sm font-semibold ${
                              rowLiability && phpVal > 0 ? 'text-loss' : 'text-porc-ink'
                            }`}
                          >
                            {formatSignedPHP(phpVal, rowLiability)}
                          </span>
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-porc-muted"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={onAddAccount}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-porc-line bg-porc-surface py-3 text-xs font-semibold text-porc-accent outline-none transition-colors hover:border-porc-accent/60 focus-visible:ring-2 focus-visible:ring-porc-accent"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
        <span>Add Account</span>
      </button>
    </div>
  );
}
