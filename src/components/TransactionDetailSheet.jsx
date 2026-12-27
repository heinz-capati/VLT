import { useEffect, useState } from 'react';
import { ChevronDown, Trash2, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { OUT_CATEGORIES } from '../lib/seedData';
import { formatCurrency, formatDateHeading, formatPHP } from '../lib/format';

const TYPE_LABELS = {
  out: 'Outflow',
  in: 'Inflow',
  move: 'Transfer',
  sync: 'Reconcile',
};

function DetailBody({ tx, accounts, onUpdate, onDelete, onClose }) {
  const [showEdit, setShowEdit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [amount, setAmount] = useState(String(tx.amount ?? 0));
  const [merchant, setMerchant] = useState(tx.merchant ?? '');
  const [category, setCategory] = useState(tx.category ?? OUT_CATEGORIES[0]);
  const [isEvent, setIsEvent] = useState(Boolean(tx.is_event));
  const [txDate, setTxDate] = useState(tx.tx_date);

  const fromAcc = accounts.find((a) => a.id === tx.from_account_id);
  const toAcc = accounts.find((a) => a.id === tx.to_account_id);

  let headline = formatPHP(tx.php_amount);
  let headlineClass = 'text-obs-ink';
  if (tx.type === 'in') {
    headline = `+${formatPHP(tx.php_amount)}`;
    headlineClass = 'text-gain';
  } else if (tx.type === 'out') {
    headline = `-${formatPHP(tx.php_amount)}`;
    headlineClass = 'text-obs-loss';
  } else if (tx.type === 'move') {
    headline = formatPHP(tx.php_amount);
    headlineClass = 'text-obs-accent';
  } else if (tx.type === 'sync') {
    const adj = Number(tx.php_amount ?? tx.adjustment) || 0;
    headline =
      adj > 0 ? `+${formatPHP(adj)}` : adj < 0 ? `-${formatPHP(Math.abs(adj))}` : formatPHP(0);
    headlineClass = adj > 0 ? 'text-gain' : adj < 0 ? 'text-obs-loss' : 'text-obs-muted';
  }

  async function handleSave(event) {
    event.preventDefault();
    const patch = {
      merchant: merchant.trim(),
      category: category || tx.category,
      tx_date: txDate,
    };
    if (tx.type !== 'sync') {
      patch.amount = Math.abs(Number(amount) || 0);
    }
    if (tx.type === 'out') {
      patch.is_event = isEvent;
    }
    await onUpdate(tx.id, patch);
    onClose();
  }

  async function handleDelete() {
    await onDelete(tx.id);
    onClose();
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-obs-line bg-obs-bg p-4 text-center">
        <p className="micro text-obs-muted">{TYPE_LABELS[tx.type] ?? tx.type}</p>
        <p className={`num mt-1 text-3xl font-bold tracking-tight ${headlineClass}`}>
          {headline}
        </p>
        {tx.currency !== 'PHP' && tx.type !== 'sync' && (
          <p className="num mt-1 text-xs text-obs-muted">
            {formatCurrency(tx.amount, tx.currency)} @₱{tx.fx_rate}
          </p>
        )}
      </div>

      <div className="divide-y divide-obs-line rounded-xl border border-obs-line bg-obs-bg text-xs">
        <div className="flex items-center justify-between px-3.5 py-2.5">
          <span className="text-obs-muted">Date</span>
          <span className="num font-medium text-obs-ink">
            {formatDateHeading(tx.tx_date)} · {tx.tx_date}
          </span>
        </div>

        {tx.type === 'move' ? (
          <>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-obs-muted">From</span>
              <span className="font-medium text-obs-ink">{fromAcc?.name ?? 'Deleted account'}</span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-obs-muted">To</span>
              <span className="font-medium text-obs-ink">{toAcc?.name ?? 'Deleted account'}</span>
            </div>
            {tx.fee > 0 && (
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-obs-muted">Transfer Fee</span>
                <span className="num font-medium text-obs-ink">
                  {formatCurrency(tx.fee, tx.currency)}
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-obs-muted">{tx.type === 'in' ? 'To Account' : 'Account'}</span>
            <span className="font-medium text-obs-ink">
              {(tx.type === 'in' ? toAcc : fromAcc)?.name ?? 'Deleted account'}
            </span>
          </div>
        )}

        {tx.category && (
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-obs-muted">{tx.type === 'in' ? 'Source' : 'Category'}</span>
            <span className="font-medium text-obs-ink">{tx.category}</span>
          </div>
        )}

        {tx.type === 'out' && (
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-obs-muted">Classification</span>
            <span className="font-medium text-obs-ink">{tx.is_event ? 'Event' : 'Regular'}</span>
          </div>
        )}
      </div>

      {tx.type !== 'sync' && (
        <div className="border-t border-obs-line pt-3">
          <button
            type="button"
            aria-expanded={showEdit}
            onClick={() => setShowEdit((v) => !v)}
            className="flex w-full items-center justify-between py-1.5 text-xs font-semibold text-obs-ink outline-none hover:text-obs-accent focus-visible:underline"
          >
            <span>Edit Entry</span>
            <ChevronDown
              className={`h-4 w-4 text-obs-muted transition-transform ${showEdit ? 'rotate-180' : ''}`}
              strokeWidth={1.75}
            />
          </button>

          {showEdit && (
            <form onSubmit={handleSave} className="mt-3 space-y-3">
              <div>
                <label htmlFor="tx-edit-amt" className="micro mb-1 block text-obs-muted">
                  Amount ({tx.currency})
                </label>
                <input
                  id="tx-edit-amt"
                  name="amount"
                  type="number"
                  step="any"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base font-semibold text-obs-ink outline-none focus:border-white/40"
                />
              </div>

              <div>
                <label htmlFor="tx-edit-merchant" className="micro mb-1 block text-obs-muted">
                  Description / Merchant
                </label>
                <input
                  id="tx-edit-merchant"
                  name="merchant"
                  type="text"
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  className="h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none focus:border-white/40"
                />
              </div>

              {tx.type === 'out' && (
                <>
                  <div>
                    <span className="micro mb-1 block text-obs-muted">Category</span>
                    <div className="flex flex-wrap gap-1.5">
                      {OUT_CATEGORIES.map((cat) => {
                        const active = category === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setCategory(cat)}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                              active
                                ? 'border-white/30 bg-white/12 text-white'
                                : 'border-obs-line-strong bg-obs-bg text-obs-muted hover:text-obs-ink'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-obs-line-strong bg-obs-bg p-1">
                    {[
                      { id: false, label: 'Regular' },
                      { id: true, label: 'Event' },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={isEvent === opt.id}
                        onClick={() => setIsEvent(opt.id)}
                        className={`h-9 rounded-lg text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                          isEvent === opt.id
                            ? 'bg-white text-[#070709]'
                            : 'text-obs-muted hover:text-obs-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <div>
                <label htmlFor="tx-edit-date" className="micro mb-1 block text-obs-muted">
                  Date
                </label>
                <input
                  id="tx-edit-date"
                  name="tx_date"
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink [color-scheme:dark] outline-none focus:border-white/40"
                />
              </div>

              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-obs-accent text-xs font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent"
              >
                Save Changes
              </button>
            </form>
          )}
        </div>
      )}

      <div className="border-t border-obs-line pt-3">
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-obs-line bg-obs-bg py-2.5 text-xs font-semibold text-obs-loss outline-none transition-colors hover:border-obs-loss/60 focus-visible:ring-2 focus-visible:ring-obs-accent"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Delete Entry &amp; Reverse Balance</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="h-10 flex-1 rounded-xl border border-obs-line bg-obs-bg text-xs font-medium text-obs-muted outline-none hover:text-obs-ink focus-visible:ring-2 focus-visible:ring-obs-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="h-10 flex-1 rounded-xl bg-obs-loss text-xs font-bold text-white outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent"
            >
              Confirm Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TransactionDetailSheet({ transaction, onClose }) {
  const { accounts, updateTransaction, deleteTransaction } = useFinance();

  useBodyScrollLock(Boolean(transaction));

  useEffect(() => {
    if (!transaction) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [transaction, onClose]);

  if (!transaction) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-detail-title"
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
            <div className="min-w-0">
              <p className="micro text-obs-muted">Transaction</p>
              <h2
                id="tx-detail-title"
                className="mt-0.5 truncate text-base font-semibold tracking-tight text-obs-ink"
              >
                {transaction.merchant || TYPE_LABELS[transaction.type] || 'Entry'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-obs-line bg-obs-bg text-obs-muted outline-none transition-colors hover:text-obs-ink focus-visible:ring-2 focus-visible:ring-obs-accent"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="no-scrollbar flex-1 overflow-y-auto px-4 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:pb-5">
          <DetailBody
            key={transaction.id}
            tx={transaction}
            accounts={accounts}
            onUpdate={updateTransaction}
            onDelete={deleteTransaction}
            onClose={onClose}
          />
        </div>
      </div>
    </div>
  );
}
