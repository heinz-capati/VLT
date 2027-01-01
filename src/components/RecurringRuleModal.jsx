import { useEffect, useState } from 'react';
import { CheckCircle2, Trash2, X } from 'lucide-react';
import AccountChipPicker from './AccountChipPicker';
import BrandLogo from './BrandLogo';
import { useFinance } from '../context/FinanceContext';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import {
  getCurrentYearMonth,
  getLocalDateString,
  getNextDueInfo,
} from '../lib/format';
import { OUT_CATEGORIES } from '../lib/seedData';

const FREQUENCY_OPTIONS = [
  { id: 'monthly', label: 'Monthly' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'custom', label: 'Custom' },
];

function formatFrequencyLabel(rule) {
  if (rule?.frequency === 'weekly') return 'Weekly';
  if (rule?.frequency === 'custom') {
    const days = Math.max(1, Number(rule.interval_days) || 30);
    return `Every ${days}d`;
  }
  return 'Monthly';
}

function RecurringForm({
  rule,
  accounts,
  onAdd,
  onUpdate,
  onMarkAlreadyPaid,
  onDelete,
  onClose,
}) {
  const isEdit = Boolean(rule);
  const dueInfo = isEdit ? getNextDueInfo(rule) : null;

  const [name, setName] = useState(rule?.name ?? '');
  const [amount, setAmount] = useState(rule ? String(rule.amount) : '');
  const [accountId, setAccountId] = useState(
    rule?.account_id ?? accounts.find((a) => a.tier !== 'liability')?.id ?? accounts[0]?.id ?? ''
  );
  const [category, setCategory] = useState(rule?.category ?? 'Fixed / Subs');
  const [frequency, setFrequency] = useState(
    rule?.frequency === 'weekly' || rule?.frequency === 'custom'
      ? rule.frequency
      : 'monthly'
  );
  const [intervalDays, setIntervalDays] = useState(String(rule?.interval_days ?? 14));
  const [nextDueDate, setNextDueDate] = useState(
    dueInfo?.isoDate ?? getLocalDateString()
  );
  const [active, setActive] = useState(rule ? rule.active !== false : true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!name.trim() || !accountId) return;

    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(nextDueDate)
      ? nextDueDate
      : getLocalDateString();
    const parsedDay = Math.min(31, Math.max(1, Number(cleanDate.slice(8, 10)) || 1));
    const currentYM = getCurrentYearMonth();
    const selectedYM = cleanDate.slice(0, 7);

    const payload = {
      name: name.trim(),
      amount: Math.max(0, Number(amount) || 0),
      account_id: accountId,
      category,
      due_day: parsedDay,
      frequency,
      interval_days:
        frequency === 'weekly'
          ? 7
          : frequency === 'custom'
            ? Math.max(1, Number(intervalDays) || 30)
            : 30,
      next_due_date: frequency === 'monthly' ? null : cleanDate,
      active,
    };

    if (frequency === 'monthly') {
      // Align last_paid_month so Next Due Date reflects the picked month immediately
      payload.last_paid_month = selectedYM > currentYM ? currentYM : null;
    }

    if (isEdit) {
      await onUpdate(rule.id, payload);
    } else {
      await onAdd(payload);
    }
    onClose();
  }

  async function handleDelete() {
    await onDelete(rule.id);
    onClose();
  }

  const assignedAccount = accounts.find((a) => a.id === rule?.account_id) ?? null;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {isEdit && dueInfo && (
        <div className="divide-y divide-obs-line rounded-xl border border-obs-line bg-obs-bg text-xs">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
            <span className="text-obs-muted">Assigned Account</span>
            <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-obs-ink">
              {assignedAccount && (
                <BrandLogo
                  name={assignedAccount.institution}
                  fallback={assignedAccount.name}
                  size="chip"
                  surface="dark"
                  active
                />
              )}
              <span className="truncate">{assignedAccount?.name ?? 'Unassigned'}</span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
            <span className="text-obs-muted">Cadence</span>
            <span className="font-semibold text-obs-ink">
              {formatFrequencyLabel(rule)} · {rule.active ? 'Active' : 'Paused'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
            <span className="text-obs-muted">Next Due</span>
            <span className="num font-semibold text-obs-ink">
              {rule.active ? dueInfo.subtitleDate : 'Paused'}
            </span>
          </div>
        </div>
      )}

      <div>
        <label htmlFor="rec-name" className="micro mb-1.5 block text-obs-muted">
          Name / Description
        </label>
        <input
          id="rec-name"
          name="rule_name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Gemini AI, Netflix"
          className="h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="rec-amount" className="micro mb-1.5 block text-obs-muted">
            Amount (PHP)
          </label>
          <input
            id="rec-amount"
            name="rule_amount"
            type="number"
            step="any"
            min="0"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base font-semibold text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
          />
        </div>
        <div>
          <label htmlFor="rec-next-date" className="micro mb-1.5 block text-obs-muted">
            Next Due Date
          </label>
          <input
            id="rec-next-date"
            name="next_due_date"
            type="date"
            required
            value={nextDueDate}
            onChange={(e) => setNextDueDate(e.target.value)}
            className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3 text-base text-obs-ink [color-scheme:dark] outline-none focus:border-white/40"
          />
        </div>
      </div>

      <AccountChipPicker
        label="Assigned Account"
        accounts={accounts}
        selectedId={accountId}
        onSelect={(acc) => setAccountId(acc.id)}
      />

      <div>
        <span className="micro mb-1.5 block text-obs-muted">Frequency</span>
        <div
          role="radiogroup"
          aria-label="Recurrence frequency"
          className="grid grid-cols-3 gap-1 rounded-xl border border-obs-line-strong bg-obs-bg p-1"
        >
          {FREQUENCY_OPTIONS.map((opt) => {
            const isSelected = frequency === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setFrequency(opt.id)}
                className={`h-9 rounded-lg text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                  isSelected
                    ? 'bg-white text-[#070709]'
                    : 'text-obs-muted hover:text-obs-ink'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {frequency === 'custom' && (
          <div className="mt-2">
            <label htmlFor="rec-interval" className="micro mb-1 block text-obs-muted">
              Every (Days)
            </label>
            <input
              id="rec-interval"
              name="interval_days"
              type="number"
              min="1"
              max="365"
              required
              value={intervalDays}
              onChange={(e) => setIntervalDays(e.target.value)}
              className="num h-11 w-full rounded-xl border border-obs-line-strong bg-obs-bg px-3.5 text-base text-obs-ink outline-none focus:border-white/40"
            />
          </div>
        )}
      </div>

      <div>
        <span className="micro mb-1.5 block text-obs-muted">Category</span>
        <div className="flex flex-wrap gap-1.5">
          {OUT_CATEGORIES.map((cat) => {
            const isSelected = category === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setCategory(cat)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                  isSelected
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

      <div>
        <span className="micro mb-1.5 block text-obs-muted">Status</span>
        <div
          role="radiogroup"
          aria-label="Rule status"
          className="grid grid-cols-2 gap-1 rounded-xl border border-obs-line-strong bg-obs-bg p-1"
        >
          {[
            { id: true, label: 'Active' },
            { id: false, label: 'Paused' },
          ].map((opt) => {
            const isSelected = active === opt.id;
            return (
              <button
                key={opt.label}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setActive(opt.id)}
                className={`h-9 rounded-lg text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                  isSelected
                    ? 'bg-white text-[#070709]'
                    : 'text-obs-muted hover:text-obs-ink'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {!active && (
          <p className="mt-1.5 text-[11px] font-medium text-obs-muted">
            Excluded from upcoming totals &amp; alerts while paused
          </p>
        )}
      </div>

      <button
        type="submit"
        className="h-12 w-full rounded-xl bg-obs-accent text-sm font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent"
      >
        {isEdit ? 'Save Rule' : 'Add Recurring Rule'}
      </button>

      {isEdit && dueInfo && rule.active && (
        dueInfo.isPaidThisMonth ? (
          <p className="text-center text-[11px] font-medium text-obs-muted">
            Already marked paid for this month · advances next cycle
          </p>
        ) : (
          <button
            type="button"
            onClick={async () => {
              await onMarkAlreadyPaid?.(rule);
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-obs-line-strong bg-obs-bg py-2.5 text-xs font-semibold text-obs-ink outline-none transition-colors hover:border-white/30 focus-visible:ring-2 focus-visible:ring-obs-accent"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-obs-muted" strokeWidth={1.85} />
            <span>Mark Already Paid (No Deduction)</span>
          </button>
        )
      )}

      {isEdit && (
        <div className="border-t border-obs-line pt-3">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-obs-line bg-obs-bg py-2.5 text-xs font-semibold text-obs-loss outline-none transition-colors hover:border-obs-loss/60 focus-visible:ring-2 focus-visible:ring-obs-accent"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Delete Rule</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-10 flex-1 rounded-xl border border-obs-line bg-obs-bg text-xs font-medium text-obs-muted outline-none hover:text-obs-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="h-10 flex-1 rounded-xl bg-obs-loss text-xs font-bold text-white outline-none hover:opacity-90"
              >
                Confirm Delete
              </button>
            </div>
          )}
        </div>
      )}
    </form>
  );
}

export default function RecurringRuleModal({ open, rule, onClose }) {
  const {
    accounts,
    addRecurringRule,
    updateRecurringRule,
    markRecurringAlreadyPaid,
    deleteRecurringRule,
  } = useFinance();

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rec-modal-title"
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
            <div>
              <p className="micro text-obs-muted">Recurring Rule</p>
              <h2
                id="rec-modal-title"
                className="mt-0.5 text-base font-semibold tracking-tight text-obs-ink"
              >
                {rule ? rule.name : 'New Rule'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-obs-line bg-obs-bg text-obs-muted outline-none transition-colors hover:text-obs-ink focus-visible:ring-2 focus-visible:ring-obs-accent"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="no-scrollbar flex-1 overflow-y-auto px-4 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:pb-5">
          <RecurringForm
            key={rule?.id ?? 'new'}
            rule={rule}
            accounts={accounts}
            onAdd={addRecurringRule}
            onUpdate={updateRecurringRule}
            onMarkAlreadyPaid={markRecurringAlreadyPaid}
            onDelete={deleteRecurringRule}
            onClose={onClose}
          />
        </div>
      </div>
    </div>
  );
}
