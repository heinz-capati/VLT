import BrandLogo from './BrandLogo';
import { formatCurrency, getAccountModalBalance } from '../lib/format';

export default function AccountChipPicker({
  label,
  accounts,
  selectedId,
  disabledId = null,
  balanceContext = 'default',
  onSelect,
}) {
  return (
    <div>
      {label && <span className="micro mb-1.5 block text-obs-muted">{label}</span>}
      <div className="no-scrollbar -mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-16px),transparent)]">
        {accounts.map((account) => {
          const active = selectedId === account.id;
          const disabled = disabledId === account.id;
          const info = getAccountModalBalance(account, {
            currency: 'PHP',
            context: balanceContext,
          });
          const balanceText = `${formatCurrency(info.amount, info.currency)}${
            info.suffix ? ` ${info.suffix}` : ''
          }`;

          return (
            <button
              key={account.id}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onSelect(account)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                disabled
                  ? 'cursor-not-allowed border-obs-line bg-obs-bg text-obs-muted opacity-35'
                  : active
                    ? 'border-white/30 bg-white/12 font-semibold text-white'
                    : 'border-obs-line-strong bg-obs-bg font-medium text-obs-ink hover:border-white/25'
              }`}
            >
              <BrandLogo
                name={account.institution}
                fallback={account.name}
                size="chip"
                surface="dark"
                active={active}
              />
              <span className="whitespace-nowrap">{info.label}</span>
              <span
                aria-hidden="true"
                className={active ? 'text-white/40' : 'text-zinc-600'}
              >
                ·
              </span>
              <span
                className={`num whitespace-nowrap font-mono text-[11px] font-medium ${
                  active ? 'text-zinc-200' : 'text-zinc-400'
                }`}
              >
                {balanceText}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
