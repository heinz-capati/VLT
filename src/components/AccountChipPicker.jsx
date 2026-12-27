import BrandLogo from './BrandLogo';

export default function AccountChipPicker({
  label,
  accounts,
  selectedId,
  disabledId = null,
  onSelect,
}) {
  return (
    <div>
      {label && <span className="micro mb-1.5 block text-obs-muted">{label}</span>}
      <div className="no-scrollbar -mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-16px),transparent)]">
        {accounts.map((account) => {
          const active = selectedId === account.id;
          const disabled = disabledId === account.id;

          return (
            <button
              key={account.id}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onSelect(account)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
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
              <span className="whitespace-nowrap">{account.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
