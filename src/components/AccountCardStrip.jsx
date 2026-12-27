import BrandLogo from './BrandLogo';
import { CURRENCY_FLAGS, CurrencyFlagBadge, FlagIcon } from './BrandBadge';
import { formatCurrency, formatPHP, getPhpValue } from '../lib/format';

export default function AccountCardStrip({ accounts, activeTierFilter, onSelectAccount }) {
  if (!accounts.length) return null;

  return (
    <div className="no-scrollbar -mx-4 -mt-1.5 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pt-1.5 pb-2.5 md:mx-0 md:px-0.5">
      {accounts.map((account) => {
        const isLiability = account.tier === 'liability';
        const isVault = Array.isArray(account.vault_holdings);
        const holdings = isVault ? account.vault_holdings : [];
        const isForeign = !isVault && account.currency !== 'PHP';
        const phpVal = getPhpValue(account);
        const matchesFilter = !activeTierFilter || account.tier === activeTierFilter;
        const isHighlighted = Boolean(activeTierFilter && matchesFilter);

        return (
          <button
            key={account.id}
            type="button"
            onClick={() => onSelectAccount(account)}
            className={`w-[164px] shrink-0 snap-start rounded-[22px] border bg-porc-surface p-3 text-left outline-none transition-all hover:border-porc-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#38BDF8] ${
              isHighlighted
                ? 'border-[#38BDF8] ring-1 ring-inset ring-[#38BDF8]'
                : isLiability
                  ? 'border-rose-500/50'
                  : 'border-porc-line'
            } ${activeTierFilter && !matchesFilter ? 'opacity-45' : ''}`}
          >
            <div className="flex items-start justify-between gap-1.5">
              <BrandLogo
                name={account.institution}
                fallback={account.name}
                size="sm"
                surface="light"
              />
              {isVault && holdings.length > 0 && (
                <div className="flex flex-wrap items-center justify-end gap-1">
                  <span className="inline-flex items-center gap-1 rounded-md border border-porc-well-line bg-porc-inset px-1.5 py-0.5">
                    {holdings.slice(0, 2).map((h) => (
                      <FlagIcon key={h.id} currency={h.currency} surface="light" compact />
                    ))}
                    {holdings.length > 2 ? (
                      <span className="num text-[11px] font-medium leading-none text-porc-muted">
                        +{holdings.length - 2}
                      </span>
                    ) : (
                      holdings.length === 1 &&
                      Boolean(CURRENCY_FLAGS[holdings[0].currency]) && (
                        <span className="num text-[11px] font-medium leading-none text-porc-muted">
                          {holdings[0].currency}
                        </span>
                      )
                    )}
                  </span>
                </div>
              )}
              {isForeign && <CurrencyFlagBadge currency={account.currency} />}
            </div>

            <p className="mt-2.5 truncate text-[13px] font-semibold text-porc-ink">
              {account.name}
            </p>

            {isLiability ? (
              <p className="mt-0.5 truncate text-[11px] font-medium uppercase tracking-[0.06em] text-loss">
                Due Next Cycle
              </p>
            ) : isVault ? (
              <p className="mt-0.5 truncate text-[11px] font-medium text-porc-muted">
                {holdings.length} {holdings.length === 1 ? 'currency' : 'currencies'}
              </p>
            ) : (
              <p className="mt-0.5 truncate text-[11px] font-medium text-porc-muted">
                {account.institution}
              </p>
            )}

            <p
              className={`num mt-2 truncate text-[15px] font-semibold ${
                isLiability && phpVal > 0 ? 'text-loss' : 'text-porc-ink'
              }`}
            >
              {isLiability && phpVal > 0 ? `-${formatPHP(phpVal)}` : formatPHP(phpVal)}
            </p>

            {isForeign ? (
              <p className="num mt-0.5 truncate text-[11px] font-medium text-porc-muted">
                {formatCurrency(account.balance, account.currency)} · @₱{account.fx_rate}
              </p>
            ) : isVault && holdings.length > 0 ? (
              <p className="num mt-0.5 truncate text-[11px] font-medium text-porc-muted">
                {holdings.map((h) => h.currency).slice(0, 3).join(' · ')}
              </p>
            ) : (
              <p className="mt-0.5 text-[11px] font-medium text-transparent" aria-hidden="true">
                &nbsp;
              </p>
            )}
          </button>
        );
      })}
    </div>
  );
}
