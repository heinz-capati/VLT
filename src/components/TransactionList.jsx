import { useMemo } from 'react';
import BrandLogo from './BrandLogo';
import { formatCurrency, formatDateHeading, formatPHP, formatShortCategory } from '../lib/format';

function getAmountMeta(tx) {
  if (tx.type === 'in') {
    return {
      text: `+${formatPHP(tx.php_amount)}`,
      className: 'text-gain',
      sub: tx.currency !== 'PHP' ? `+${formatCurrency(tx.amount, tx.currency)}` : null,
    };
  }
  if (tx.type === 'out') {
    return {
      text: `-${formatPHP(tx.php_amount)}`,
      className: 'text-loss',
      sub: tx.currency !== 'PHP' ? `-${formatCurrency(tx.amount, tx.currency)}` : null,
    };
  }
  if (tx.type === 'move') {
    return {
      text: formatPHP(tx.php_amount),
      className: 'text-porc-accent',
      sub: tx.fee > 0 ? `+${formatCurrency(tx.fee, tx.currency)} fee` : null,
    };
  }
  // sync
  const adj = Number(tx.php_amount ?? tx.adjustment) || 0;
  return {
    text: adj > 0 ? `+${formatPHP(adj)}` : adj < 0 ? `-${formatPHP(Math.abs(adj))}` : formatPHP(0),
    className: adj === 0 ? 'text-porc-muted' : 'text-amber-700',
    sub: 'Reconcile',
  };
}

export default function TransactionList({
  transactions,
  accounts,
  limit = null,
  onSelectTransaction,
  emptyAction,
}) {
  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const groups = useMemo(() => {
    const sliced = limit ? transactions.slice(0, limit) : transactions;
    const map = new Map();
    for (const tx of sliced) {
      if (!map.has(tx.tx_date)) {
        map.set(tx.tx_date, []);
      }
      map.get(tx.tx_date).push(tx);
    }
    return Array.from(map.entries()).map(([date, items]) => ({ date, items }));
  }, [transactions, limit]);

  if (!groups.length) {
    return (
      <div className="rounded-2xl border border-porc-line bg-porc-surface px-4 py-8 text-center">
        <p className="text-sm font-semibold text-porc-ink">No entries recorded</p>
        <p className="mt-1 text-xs text-porc-muted">
          Log your first entry to start the ledger.
        </p>
        {emptyAction && (
          <button
            type="button"
            onClick={emptyAction}
            className="mt-3 text-xs font-semibold text-porc-accent outline-none transition-opacity hover:opacity-80 focus-visible:underline"
          >
            + New Entry
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <div
          key={group.date}
          className="overflow-hidden rounded-2xl border border-porc-line bg-porc-surface"
        >
          <div className="flex items-center justify-between border-b border-porc-line bg-porc-inset px-4 py-2">
            <span className="micro text-porc-muted">{formatDateHeading(group.date)}</span>
            <span className="micro num text-porc-muted">{group.date}</span>
          </div>

          <ul className="divide-y divide-porc-line">
            {group.items.map((tx) => {
              const fromAcc = accountsById.get(tx.from_account_id);
              const toAcc = accountsById.get(tx.to_account_id);
              const primaryAcc = tx.type === 'in' ? toAcc : fromAcc;
              const amt = getAmountMeta(tx);

              let accountLabel = '';
              if (tx.type === 'move') {
                accountLabel = `${fromAcc?.name ?? 'Account'} → ${toAcc?.name ?? 'Account'}`;
              } else {
                accountLabel = primaryAcc?.name ?? 'Account';
              }

              const title =
                tx.merchant ||
                (tx.type === 'move'
                  ? 'Transfer'
                  : tx.type === 'sync'
                    ? 'Balance Sync'
                    : tx.category || 'Entry');

              const subtitleParts = [accountLabel];
              if (tx.category && tx.type !== 'move' && tx.type !== 'sync' && tx.category !== title) {
                subtitleParts.push(formatShortCategory(tx.category));
              }

              return (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => onSelectTransaction?.(tx)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-porc-inset/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-porc-accent"
                  >
                    <BrandLogo
                      name={
                        tx.type === 'out' || tx.type === 'in'
                          ? tx.merchant || primaryAcc?.institution || ''
                          : primaryAcc?.institution || tx.merchant || ''
                      }
                      fallback={
                        tx.type === 'move' || tx.type === 'sync' || !tx.merchant
                          ? primaryAcc?.name ?? ''
                          : ''
                      }
                      size="sm"
                      surface="light"
                    />

                    <div className="min-w-0 flex-1 pr-2">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-porc-ink">{title}</p>
                        {tx.is_event && (
                          <span className="shrink-0 rounded-md border border-porc-line bg-porc-inset px-1.5 py-0.5 text-[11px] font-medium leading-none text-porc-muted">
                            Event
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] font-medium text-porc-muted">
                        {subtitleParts.join(' · ')}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className={`num text-sm font-semibold ${amt.className}`}>{amt.text}</p>
                      {amt.sub && (
                        <p className="num text-[11px] font-medium text-porc-muted">{amt.sub}</p>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
