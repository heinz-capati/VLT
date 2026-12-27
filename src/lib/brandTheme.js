export const TIER_DISPLAY = {
  spendable: { label: 'Tier 1 Spendable', dotClass: 'bg-obs-accent' },
  reserve: { label: 'Tier 2 Reserve', dotClass: 'bg-gain' },
  at_work: { label: 'Tier 3 At Work', dotClass: 'bg-amber-400' },
  liability: { label: 'Tier 4 Liability', dotClass: 'bg-obs-loss' },
};

function deriveAccountType(account) {
  const hay = `${account.institution} ${account.name}`.toLowerCase();
  if (account.tier === 'liability') return 'Credit Line';
  if (account.tier === 'at_work') return 'Investment';
  if (hay.includes('gcash') || hay.includes('maya')) return 'E-Wallet';
  if (hay.includes('vault') || hay.includes('stash') || hay.includes('cash') || hay.includes('wallet')) {
    return 'Physical Cash';
  }
  if (account.tier === 'reserve' || hay.includes('save') || hay.includes('savings')) return 'Savings';
  return 'Debit Card';
}

export function getAccountBrand(account) {
  const inst = String(account?.institution || '').trim();
  const name = String(account?.name || '').trim();
  const hay = `${inst} ${name}`.toLowerCase();
  const accountType = deriveAccountType(account);

  let theme = {
    glowRgba: 'rgba(100, 116, 139, 0.22)',
    tintBg: 'rgba(148, 163, 184, 0.12)',
    tintBorder: 'rgba(148, 163, 184, 0.26)',
    tintText: '#E2E8F0',
    badgeKind: 'mono',
    badgeText: inst ? inst.slice(0, 2).toUpperCase() : name.slice(0, 2).toUpperCase() || 'AC',
    badgeIconName: null,
    headline: inst || name || 'Account',
  };

  if (hay.includes('bpi')) {
    theme = {
      glowRgba: 'rgba(177, 17, 22, 0.24)',
      tintBg: 'rgba(177, 17, 22, 0.18)',
      tintBorder: 'rgba(248, 113, 113, 0.28)',
      tintText: '#FCA5A5',
      badgeKind: 'mono',
      badgeText: 'BPI',
      badgeIconName: null,
      headline: 'BPI',
    };
  } else if (hay.includes('gotyme') || hay.includes('gosave')) {
    theme = {
      glowRgba: 'rgba(0, 180, 216, 0.22)',
      tintBg: 'rgba(0, 180, 216, 0.16)',
      tintBorder: 'rgba(56, 189, 248, 0.30)',
      tintText: '#7DD3FC',
      badgeKind: 'mono',
      badgeText: 'GT',
      badgeIconName: null,
      headline: 'GoTyme',
    };
  } else if (hay.includes('gcash')) {
    theme = {
      glowRgba: 'rgba(0, 125, 254, 0.22)',
      tintBg: 'rgba(0, 125, 254, 0.16)',
      tintBorder: 'rgba(96, 165, 250, 0.30)',
      tintText: '#93C5FD',
      badgeKind: 'mono',
      badgeText: 'GC',
      badgeIconName: null,
      headline: 'GCash',
    };
  } else if (hay.includes('maya')) {
    theme = {
      glowRgba: 'rgba(0, 177, 79, 0.20)',
      tintBg: 'rgba(0, 177, 79, 0.16)',
      tintBorder: 'rgba(52, 211, 153, 0.28)',
      tintText: '#6EE7B7',
      badgeKind: 'mono',
      badgeText: 'MY',
      badgeIconName: null,
      headline: 'Maya',
    };
  } else if (hay.includes('shopee') || hay.includes('spay')) {
    theme = {
      glowRgba: 'rgba(238, 77, 45, 0.22)',
      tintBg: 'rgba(238, 77, 45, 0.18)',
      tintBorder: 'rgba(251, 146, 60, 0.30)',
      tintText: '#FDBA74',
      badgeKind: 'mono',
      badgeText: 'SP',
      badgeIconName: null,
      headline: hay.includes('spay') ? 'SPayLater' : 'Shopee',
    };
  } else if (hay.includes('vault') || hay.includes('stash')) {
    theme = {
      glowRgba: 'rgba(100, 116, 139, 0.20)',
      tintBg: 'rgba(148, 163, 184, 0.12)',
      tintBorder: 'rgba(148, 163, 184, 0.24)',
      tintText: '#E2E8F0',
      badgeKind: 'icon',
      badgeText: null,
      badgeIconName: 'banknote',
      headline: 'Physical Vault',
    };
  } else if (hay.includes('cash') || hay.includes('wallet')) {
    theme = {
      glowRgba: 'rgba(100, 116, 139, 0.20)',
      tintBg: 'rgba(148, 163, 184, 0.12)',
      tintBorder: 'rgba(148, 163, 184, 0.24)',
      tintText: '#E2E8F0',
      badgeKind: 'icon',
      badgeText: null,
      badgeIconName: 'wallet',
      headline: inst || 'Cash',
    };
  }

  const sublabel = name && name.toLowerCase() !== theme.headline.toLowerCase() ? name : accountType;

  return {
    ...theme,
    sublabel,
    accountType,
  };
}

export function buildAccountHistory(account, transactions) {
  if (!account) return { curve: [0, 0], deltaPct: 0 };

  const current = Number(account.balance || 0);
  const isLiab = account.tier === 'liability';
  const relevant = transactions
    .filter((tx) => tx.from_account_id === account.id || tx.to_account_id === account.id)
    .slice(0, 16);

  if (relevant.length === 0) {
    return { curve: [current, current], deltaPct: 0 };
  }

  const points = [current];
  let running = current;

  for (const tx of relevant) {
    let delta = 0;
    if (tx.type === 'out' && tx.from_account_id === account.id) {
      delta = isLiab ? tx.amount : -tx.amount;
    } else if (tx.type === 'in' && tx.to_account_id === account.id) {
      delta = isLiab ? -tx.amount : tx.amount;
    } else if (tx.type === 'move') {
      if (tx.from_account_id === account.id) {
        const totalOut = tx.amount + (tx.fee || 0);
        delta += isLiab ? totalOut : -totalOut;
      }
      if (tx.to_account_id === account.id) {
        const toAmount = (tx.php_amount || tx.amount) / (account.fx_rate || 1);
        delta += isLiab ? -toAmount : toAmount;
      }
    } else if (tx.type === 'sync' && tx.from_account_id === account.id) {
      delta = tx.adjustment || 0;
    }
    running = Math.round((running - delta) * 100) / 100;
    points.push(running);
  }

  const curve = points.reverse();
  const first = curve[0];
  const last = curve[curve.length - 1];
  const deltaPct = first === 0 ? 0 : ((last - first) / Math.abs(first)) * 100;

  return { curve, deltaPct };
}
