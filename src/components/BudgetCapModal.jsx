import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatPHP } from '../lib/format';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';

const PRESET_CAPS = [1500, 3000, 5000, 8000, 12000];

function CapForm({ category, currentCap, currentSpent, onSave, onClose }) {
  const [cap, setCap] = useState(String(currentCap ?? 0));

  async function handleSubmit(event) {
    event.preventDefault();
    await onSave(category, Math.max(0, Number(cap) || 0));
    onClose();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-obs-line bg-obs-bg px-3.5 py-2.5">
        <span className="micro text-obs-muted">Spent This Month</span>
        <span className="num text-sm font-semibold text-obs-ink">
          {formatPHP(currentSpent)}
        </span>
      </div>

      <div>
        <label htmlFor="budget-cap-input" className="micro mb-1.5 block text-obs-muted">
          Monthly Cap (PHP)
        </label>
        <div className="relative">
          <span
            aria-hidden="true"
            className="num pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-lg text-obs-muted"
          >
            ₱
          </span>
          <input
            id="budget-cap-input"
            type="number"
            step="any"
            min="0"
            inputMode="decimal"
            value={cap}
            onChange={(e) => setCap(e.target.value)}
            className="num h-14 w-full rounded-xl border border-obs-line-strong bg-obs-bg pr-3.5 pl-9 text-2xl font-bold tracking-tight text-obs-ink outline-none focus:border-obs-accent"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PRESET_CAPS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setCap(String(preset))}
            className="num rounded-lg border border-obs-line-strong bg-obs-bg px-2.5 py-1.5 text-xs font-medium text-obs-muted outline-none transition-colors hover:border-obs-accent hover:text-obs-ink focus-visible:ring-2 focus-visible:ring-obs-accent"
          >
            ₱{preset.toLocaleString('en-US')}
          </button>
        ))}
      </div>

      <button
        type="submit"
        className="h-12 w-full rounded-xl bg-obs-accent text-sm font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent"
      >
        Save Monthly Cap
      </button>
    </form>
  );
}

export default function BudgetCapModal({
  open,
  category,
  currentCap,
  currentSpent,
  onSave,
  onClose,
}) {
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !category) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="budget-cap-title"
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
              <p className="micro text-obs-muted">Monthly Cap</p>
              <h2
                id="budget-cap-title"
                className="mt-0.5 truncate text-base font-semibold tracking-tight text-obs-ink"
              >
                {category}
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
          <CapForm
            key={category}
            category={category}
            currentCap={currentCap}
            currentSpent={currentSpent}
            onSave={onSave}
            onClose={onClose}
          />
        </div>
      </div>
    </div>
  );
}
