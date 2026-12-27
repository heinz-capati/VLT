import { Banknote, Wallet } from 'lucide-react';

export const CURRENCY_FLAGS = {
  USD: '🇺🇸',
  VND: '🇻🇳',
  PHP: '🇵🇭',
  KRW: '🇰🇷',
  JPY: '🇯🇵',
  SGD: '🇸🇬',
  EUR: '🇪🇺',
  GBP: '🇬🇧',
  AUD: '🇦🇺',
  HKD: '🇭🇰',
  TWD: '🇹🇼',
  THB: '🇹🇭',
  CNY: '🇨🇳',
  CAD: '🇨🇦',
};

function resolveBrand(institution = '', name = '') {
  const hay = `${institution} ${name}`.toLowerCase();
  if (hay.includes('bpi')) {
    return { kind: 'mono', text: 'BPI', color: 'text-[#991B1B]', dot: 'bg-[#991B1B]' };
  }
  if (hay.includes('gotyme') || hay.includes('gosave')) {
    return { kind: 'mono', text: 'GT', color: 'text-[#0E7490]', dot: 'bg-[#0891B2]' };
  }
  if (hay.includes('gcash')) {
    return { kind: 'mono', text: 'GC', color: 'text-[#0369A1]', dot: 'bg-[#0284C7]' };
  }
  if (hay.includes('maya')) {
    return { kind: 'mono', text: 'MY', color: 'text-[#047857]', dot: 'bg-[#059669]' };
  }
  if (hay.includes('shopee') || hay.includes('spay')) {
    return { kind: 'mono', text: 'SP', color: 'text-[#BE123C]', dot: 'bg-[#E11D48]' };
  }
  if (
    hay.includes('physical vault') ||
    hay.includes('vault') ||
    hay.includes('room stash') ||
    hay.includes('stash')
  ) {
    return { kind: 'icon', Icon: Banknote, color: 'text-[#3F3F46]' };
  }
  if (hay.includes('cash') || hay.includes('wallet')) {
    return { kind: 'icon', Icon: Wallet, color: 'text-[#3F3F46]' };
  }

  const label = (institution || name || 'AC').trim();
  const words = label.split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : label.slice(0, 2).toUpperCase();
  return { kind: 'mono', text: initials, color: 'text-porc-ink', dot: null };
}

export default function BrandBadge({ institution, name, size = 'md' }) {
  const brand = resolveBrand(institution, name);
  const sizeClass = size === 'sm' ? 'h-8 w-8 rounded-[10px]' : 'h-9 w-9 rounded-xl';

  return (
    <div
      className={`relative grid shrink-0 place-items-center border border-porc-well-line bg-porc-inset ${sizeClass}`}
    >
      {brand.kind === 'icon' ? (
        <brand.Icon className={`h-4 w-4 ${brand.color}`} strokeWidth={1.75} />
      ) : (
        <>
          {brand.dot && (
            <span
              aria-hidden="true"
              className={`absolute top-1 right-1 h-1 w-1 rounded-full ${brand.dot}`}
            />
          )}
          <span className={`font-mono text-[11px] font-semibold tracking-tight ${brand.color}`}>
            {brand.text}
          </span>
        </>
      )}
    </div>
  );
}

export function FlagIcon({ currency, surface = 'light', compact = false }) {
  const code = String(currency || '').trim().toUpperCase();
  const emoji = CURRENCY_FLAGS[code];

  if (emoji) {
    return (
      <span
        aria-hidden="true"
        className={`shrink-0 leading-none ${compact ? 'text-[13px]' : 'text-[18px]'}`}
      >
        {emoji}
      </span>
    );
  }

  const textTone = surface === 'dark' ? 'text-zinc-200' : 'text-porc-ink';
  return (
    <span
      className={`num shrink-0 font-mono text-[11px] font-semibold leading-none tracking-tight ${textTone}`}
    >
      {(code || 'FX').slice(0, 3)}
    </span>
  );
}

export function CurrencyFlagBadge({ currency }) {
  const code = String(currency || 'PHP').trim().toUpperCase();
  const hasEmoji = Boolean(CURRENCY_FLAGS[code]);

  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-porc-well-line bg-porc-inset px-1.5 py-0.5">
      <FlagIcon currency={code} surface="light" compact />
      {hasEmoji && (
        <span className="num text-[11px] font-medium leading-none text-porc-muted">
          {code}
        </span>
      )}
    </span>
  );
}
