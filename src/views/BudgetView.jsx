import { useState } from 'react';
import { ChevronRight, ShieldCheck } from 'lucide-react';
import SplitLayout from '../components/SplitLayout';
import SectionHeader from '../components/SectionHeader';
import BudgetCapModal from '../components/BudgetCapModal';
import SPayLaterPreCheckModal from '../components/SPayLaterPreCheckModal';
import { useFinance } from '../context/FinanceContext';
import { formatPHP, formatTickerPHP } from '../lib/format';

const MONTH_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
});

export default function BudgetView() {
  const { budgets, monthlyBurn, safeToSpend, updateBudgetCap } = useFinance();
  const [editingBucket, setEditingBucket] = useState(null);
  const [preCheckOpen, setPreCheckOpen] = useState(false);

  const monthLabel = MONTH_FORMATTER.format(new Date()).toUpperCase();
  const dailyNegative = safeToSpend.daily < 0;
  const bufferStatus =
    safeToSpend.daily < 0
      ? { label: 'BUFFER DEFICIT', dot: 'bg-obs-loss', text: 'text-obs-loss' }
      : safeToSpend.daily < 300
        ? { label: 'BUFFER TIGHT', dot: 'bg-amber-400', text: 'text-amber-400' }
        : { label: 'BUFFER HEALTHY', dot: 'bg-emerald-400', text: 'text-emerald-400' };

  const top = (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="micro text-obs-muted">Safe to Spend Today</p>
        <span className="micro num text-obs-muted">{monthLabel}</span>
      </div>

      <div className="mt-2 flex flex-wrap items-baseline gap-2">
        <p
          className={`num whitespace-nowrap text-[clamp(1.85rem,7.5vw,2.4rem)] font-bold leading-none tracking-tighter ${
            dailyNegative ? 'text-obs-loss' : 'text-obs-ink'
          }`}
        >
          {dailyNegative
            ? `-${formatPHP(Math.abs(safeToSpend.daily))}`
            : formatPHP(safeToSpend.daily)}
        </p>
        <span className="num text-sm font-medium text-obs-muted">/ day</span>
        <span
          className={`num ml-auto inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium tracking-[0.08em] ${bufferStatus.text}`}
        >
          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${bufferStatus.dot}`} />
          <span>{bufferStatus.label}</span>
        </span>
      </div>

      <p className="mt-2 text-[11px] font-medium text-zinc-400">
        After{' '}
        <span className="num font-mono font-medium text-rose-400">
          {formatTickerPHP(safeToSpend.unpaidLiabilities)}
        </span>{' '}
        liabilities &amp;{' '}
        <span className="num font-mono font-medium text-amber-400">
          {formatTickerPHP(safeToSpend.upcomingFixed)}
        </span>{' '}
        upcoming
        {safeToSpend.runwayDays !== null && (
          <>
            {' '}
            ·{' '}
            <span className="num font-mono font-medium text-zinc-300">
              ~{safeToSpend.runwayDays}d runway
            </span>
          </>
        )}
      </p>

      <div className="mt-5 grid grid-cols-3 divide-x divide-obs-line border-t border-obs-line pt-4">
        <div className="min-w-0 pr-2">
          <p className="micro truncate text-obs-muted">Free Liquid</p>
          <p className="num mt-1 whitespace-nowrap text-[13px] font-semibold text-obs-ink sm:text-sm">
            {formatTickerPHP(safeToSpend.freeLiquid)}
          </p>
        </div>
        <div className="min-w-0 px-2">
          <p className="micro whitespace-nowrap text-obs-muted">Upcoming</p>
          <p
            className={`num mt-1 whitespace-nowrap text-[13px] font-semibold sm:text-sm ${
              safeToSpend.upcomingFixed > 0 ? 'text-amber-400' : 'text-obs-ink'
            }`}
          >
            {formatTickerPHP(safeToSpend.upcomingFixed)}
          </p>
        </div>
        <div className="min-w-0 pl-2">
          <p className="micro truncate text-obs-muted">Days Left</p>
          <p className="num mt-1 whitespace-nowrap text-[13px] font-semibold text-obs-ink sm:text-sm">
            {safeToSpend.daysLeft}d
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <SplitLayout top={top}>
      <div className="space-y-4 xl:grid xl:grid-cols-5 xl:gap-6 xl:space-y-0">
        <div className="space-y-4 xl:col-span-2">
          {/* Honest Burn Split */}
          <div>
            <SectionHeader title="Monthly Burn Split" />
            <div className="divide-y divide-porc-line overflow-hidden rounded-2xl border border-porc-line bg-porc-surface">
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 pr-2">
                  <p className="text-sm font-semibold text-porc-ink">Regular Burn</p>
                  <p className="num text-[11px] font-medium text-porc-muted">
                    {formatPHP(monthlyBurn.weeklyAvg)} / wk avg
                  </p>
                </div>
                <span className="num shrink-0 text-sm font-semibold text-loss">
                  {monthlyBurn.operatingBurn > 0
                    ? `-${formatPHP(monthlyBurn.operatingBurn)}`
                    : formatPHP(0)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 pr-2">
                  <p className="text-sm font-semibold text-porc-ink">One-Offs</p>
                  <p className="text-[11px] font-medium text-porc-muted">
                    {monthlyBurn.eventCount}{' '}
                    {monthlyBurn.eventCount === 1 ? 'item' : 'items'} · excluded
                  </p>
                </div>
                <span className="num shrink-0 text-sm font-semibold text-porc-ink">
                  {monthlyBurn.eventBurn > 0
                    ? `-${formatPHP(monthlyBurn.eventBurn)}`
                    : formatPHP(0)}
                </span>
              </div>
            </div>
          </div>

          {/* SPayLater Pre-Check Simulator Card */}
          <button
            type="button"
            onClick={() => setPreCheckOpen(true)}
            className="flex w-full items-center gap-3 rounded-2xl border border-porc-line bg-porc-surface px-4 py-3 text-left outline-none transition-colors hover:border-porc-accent/60 focus-visible:ring-2 focus-visible:ring-porc-accent"
          >
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-porc-well-line bg-porc-inset text-porc-accent">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.85} />
            </div>
            <div className="min-w-0 flex-1 pr-2">
              <p className="text-sm font-semibold text-porc-ink">SPayLater Pre-Check</p>
              <p className="text-[11px] font-medium text-porc-muted">
                Can I buy this? Simulate limit &amp; daily burn
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-porc-muted" strokeWidth={1.75} />
          </button>
        </div>

        {/* 4 Macro Buckets */}
        <div className="xl:col-span-3">
          <SectionHeader title="Macro Buckets" hint="Tap to edit" />
          <ul className="divide-y divide-porc-line overflow-hidden rounded-2xl border border-porc-line bg-porc-surface">
            {budgets.map((bucket) => {
              const spent = monthlyBurn.byCategory[bucket.category] ?? 0;
              const cap = bucket.monthly_cap ?? 0;
              const pct = cap > 0 ? Math.round((spent / cap) * 100) : 0;
              const barColor =
                pct >= 100 ? 'bg-loss' : pct >= 80 ? 'bg-amber-500' : 'bg-porc-accent';

              return (
                <li key={bucket.category}>
                  <button
                    type="button"
                    onClick={() => setEditingBucket({ category: bucket.category, cap, spent })}
                    className="w-full px-4 py-3.5 text-left outline-none transition-colors hover:bg-porc-inset/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-porc-accent"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-porc-ink">
                        {bucket.category}
                      </span>
                      <span className="num shrink-0 text-xs font-semibold text-porc-ink">
                        {formatTickerPHP(spent)}
                        <span className="font-medium text-porc-muted">
                          {' '}
                          / {formatTickerPHP(cap)}
                        </span>
                      </span>
                    </div>

                    <div
                      className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-porc-bg"
                      role="progressbar"
                      aria-valuenow={Math.min(100, pct)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${bucket.category} progress`}
                    >
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>

                    <div className="mt-1.5 flex items-center justify-end text-[11px] font-medium text-porc-muted">
                      <span
                        className={`num ${
                          pct >= 100 ? 'font-semibold text-loss' : ''
                        }`}
                      >
                        {cap > 0 ? `${pct}% used` : 'No cap'}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <BudgetCapModal
        open={Boolean(editingBucket)}
        category={editingBucket?.category}
        currentCap={editingBucket?.cap ?? 0}
        currentSpent={editingBucket?.spent ?? 0}
        onSave={updateBudgetCap}
        onClose={() => setEditingBucket(null)}
      />

      <SPayLaterPreCheckModal
        open={preCheckOpen}
        onClose={() => setPreCheckOpen(false)}
      />
    </SplitLayout>
  );
}
