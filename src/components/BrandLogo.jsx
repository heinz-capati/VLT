import { Landmark, Wallet } from 'lucide-react';

// Order matters: check gcash/maya before cash so "gcash" never matches "cash".
const BRAND_MAP = [
  { keys: ['gemini'], kind: 'img', src: '/logos/gemini.png' },
  { keys: ['youtube', 'yt premium'], kind: 'img', src: '/logos/youtube.png' },
  { keys: ['canva'], kind: 'img', src: '/logos/canva.png' },
  { keys: ['icloud', 'apple'], kind: 'img', src: '/logos/icloud.png' },
  { keys: ['bpi'], kind: 'img', src: '/logos/bpi.png' },
  { keys: ['gotyme', 'gosave'], kind: 'img', src: '/logos/gotyme.png' },
  { keys: ['gcash'], kind: 'img', src: '/logos/gcash.png' },
  { keys: ['maya'], kind: 'img', src: '/logos/maya.png' },
  { keys: ['spay', 'shopee'], kind: 'img', src: '/logos/spaylater.png' },
  { keys: ['physical vault', 'vault', 'stash'], kind: 'icon', Icon: Landmark },
  { keys: ['wallet', 'cash'], kind: 'icon', Icon: Wallet },
];

const SIZE_CLASSES = {
  chip: 'h-4 w-4 rounded-[4px]',
  sm: 'h-8 w-8 rounded-[10px]',
  md: 'h-9 w-9 rounded-[10px]',
  lg: 'h-11 w-11 rounded-[14px]',
};

const ICON_SIZES = {
  chip: 'h-3.5 w-3.5',
  sm: 'h-4 w-4',
  md: 'h-4 w-4',
  lg: 'h-5 w-5',
};

function matchText(text) {
  const hay = String(text || '').toLowerCase();
  if (!hay) return null;
  for (const entry of BRAND_MAP) {
    if (entry.keys.some((k) => hay.includes(k))) {
      return entry;
    }
  }
  return null;
}

export function getMonogram(label = '') {
  const cleaned = String(label || '').trim();
  if (!cleaned) return 'AC';

  const firstWord = cleaned.split(/\s+/)[0] || cleaned;
  // Detect CamelCase brands like "UnionBank" -> "UB" or "SeaBank" -> "SB"
  const camelMatch = /^[A-Z][a-z]+([A-Z])/.exec(firstWord);
  if (camelMatch) {
    return `${firstWord[0]}${camelMatch[1]}`.toUpperCase();
  }

  const alphaNum = firstWord.replace(/[^a-zA-Z0-9]/g, '');
  if (alphaNum.length >= 2) {
    return alphaNum.slice(0, 2).toUpperCase();
  }
  const allAlpha = cleaned.replace(/[^a-zA-Z0-9]/g, '');
  return (allAlpha.slice(0, 2) || 'AC').toUpperCase();
}

export function resolveBrandLogo(name = '', fallback = '') {
  return matchText(name) || matchText(fallback);
}

export default function BrandLogo({
  name = '',
  fallback = '',
  size = 'md',
  surface = 'light',
  active = false,
}) {
  const brand = resolveBrandLogo(name, fallback);
  const isDark = surface === 'dark';
  const boxClass = SIZE_CLASSES[size] ?? SIZE_CLASSES.md;
  const iconSizeClass = ICON_SIZES[size] ?? ICON_SIZES.md;

  if (brand?.kind === 'img') {
    const borderClass =
      size === 'chip'
        ? ''
        : isDark
          ? 'border border-white/10'
          : 'border border-black/5';
    const opacityClass = active || size === 'lg' ? 'opacity-100' : 'opacity-90';

    return (
      <span className={`block shrink-0 overflow-hidden p-0 ${boxClass} ${borderClass}`}>
        <img
          src={brand.src}
          alt=""
          aria-hidden="true"
          className={`h-full w-full object-cover ${opacityClass}`}
        />
      </span>
    );
  }

  const monogram = getMonogram(name || fallback);

  if (size === 'chip') {
    if (brand?.kind === 'icon') {
      const Icon = brand.Icon;
      return (
        <Icon
          className={`shrink-0 ${iconSizeClass} ${active ? 'opacity-100' : 'opacity-85'}`}
          strokeWidth={1.85}
          aria-hidden="true"
        />
      );
    }
    return (
      <span className="font-mono text-[11px] font-semibold leading-none opacity-85">
        {monogram}
      </span>
    );
  }

  const wellClass = isDark
    ? 'border border-white/10 bg-[#1A1A1E] text-zinc-200'
    : 'border border-black/5 bg-[#ECECF0] text-porc-ink';

  return (
    <span className={`grid shrink-0 place-items-center ${boxClass} ${wellClass}`}>
      {brand?.kind === 'icon' ? (
        <brand.Icon className={iconSizeClass} strokeWidth={1.8} aria-hidden="true" />
      ) : (
        <span className="font-mono text-[11px] font-semibold leading-none tracking-tight">
          {monogram}
        </span>
      )}
    </span>
  );
}
