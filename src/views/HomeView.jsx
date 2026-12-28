import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Bell, X } from 'lucide-react';
import SplitLayout from '../components/SplitLayout';
import SectionHeader from '../components/SectionHeader';
import AccountsSection from '../components/AccountsSection';
import AddAccountModal from '../components/AddAccountModal';
import TransactionList from '../components/TransactionList';
import DeltaBadge from '../components/DeltaBadge';
import Sparkline from '../components/Sparkline';
import { useFinance } from '../context/FinanceContext';
import {
  addDaysLocal,
  formatDueUrgency,
  formatPHP,
  formatTickerPHP,
  getLocalDateString,
  getTimeGreeting,
} from '../lib/format';

const RANGES = ['1D', '1W', '1M', '3M', '1Y', 'ALL'];

const RANGE_LABELS = {
  '1D': '1 day',
  '1W': '7 days',
  '1M': '30 days',
  '3M': '90 days',
  '1Y': '1 year',
  ALL: 'all time',
};

function sliceSnapshots(snapshots, range) {
  if (!snapshots.length) return [];
  if (range === 'ALL') return snapshots;
  if (range === '1D') {
    return snapshots.length >= 2 ? snapshots.slice(-2) : snapshots;
  }

  const daysMap = { '1W': 7, '1M': 30, '3M': 90, '1Y': 365 };
  const days = daysMap[range] ?? 30;
  const latestDate = snapshots[snapshots.length - 1].snapshot_date || getLocalDateString();
  const cutoff = addDaysLocal(latestDate, -days);
  const filtered = snapshots.filter((s) => s.snapshot_date >= cutoff);

  if (filtered.length >= 2) return filtered;
  return snapshots.length >= 2 ? snapshots.slice(-2) : snapshots;
}

export default function HomeView({
  onNavigate,
  onAdd,
  onOpenAccount,
  onSelectTransaction,
}) {
  const {
    accounts,
    snapshots,
    transactions,
    metrics,
    cashFlow30d,
    dueSoonItems,
    confirmRecurringPaid,
    error,
  } = useFinance();
  const [range, setRange] = useState('1M');
  const [activeTierFilter, setActiveTierFilter] = useState(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [dismissedDueBanner, setDismissedDueBanner] = useState(false);

  const { sparkData, deltaPct } = useMemo(() => {
    const sliced = sliceSnapshots(snapshots, range);
    if (!sliced.length) {
      return { sparkData: [metrics.netWorth, metrics.netWorth], deltaPct: 0 };
    }
    const series = sliced.map((s) => s.net_worth);
    if (series.length === 1) {
      return { sparkData: [series[0], series[0]], deltaPct: 0 };
    }
    const first = series[0];
    const last = series[series.length - 1];
    const pct = first === 0 ? 0 : ((last - first) / Math.abs(first)) * 100;
    return { sparkData: series, deltaPct: pct };
  }, [snapshots, range, metrics.netWorth]);

  function toggleTierFilter(tierId) {
    setActiveTierFilter((curr) => (curr === tierId ? null : tierId));
  }

  const netLiquidityValue =
    metrics.netLiquidity < 0
      ? `-${formatTickerPHP(Math.abs(metrics.netLiquidity))}`
      : formatTickerPHP(metrics.netLiquidity);

  const tickers = [
    {
      id: 'spendable',
      label: 'Net Liquidity',
      value: netLiquidityValue,
      sublabel: `${formatTickerPHP(metrics.grossLiquidity)} gross`,
      isLoss: metrics.netLiquidity < 0,
    },
    {
      id: 'liability',
      label: 'Liabilities',
      value:
        metrics.liabilities > 0
          ? `-${formatTickerPHP(metrics.liabilities)}`
          : formatTickerPHP(0),
      sublabel: null,
      isLoss: metrics.liabilities > 0,
    },
    {
      id: 'reserve',
      label: 'Reserve',
      value: formatTickerPHP(metrics.reserve),
      sublabel: null,
      isLoss: false,
    },
  ];

  const nextDue = dueSoonItems[0] ?? null;
  const showDueBanner = Boolean(nextDue && !dismissedDueBanner);

  const hero = (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="num truncate text-[11px] font-medium uppercase tracking-[0.12em] text-obs-muted">
          {getTimeGreeting()}
        </p>
        {dueSoonItems.length === 0 ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-medium tracking-[0.08em]">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span className="text-obs-muted">ALL SYSTEMS NOMINAL</span>
          </span>
        ) : !showDueBanner ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-medium tracking-[0.08em]">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-obs-loss" />
            <span className="text-obs-loss">DUE SOON</span>
          </span>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="micro text-obs-muted">Total Net Worth</p>
        <button
          type="button"
          aria-pressed={activeTierFilter === 'at_work'}
          onClick={() => toggleTierFilter('at_work')}
          className={`num rounded-md px-1.5 py-0.5 text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
            activeTierFilter === 'at_work'
              ? 'bg-obs-surface text-obs-accent ring-1 ring-obs-accent/60'
              : 'text-obs-muted hover:text-obs-ink'
          }`}
        >
          AT WORK {formatTickerPHP(metrics.atWork)}
        </button>
      </div>

      <div className="mt-1.5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="num whitespace-nowrap text-[clamp(1.75rem,7vw,2.25rem)] font-bold leading-none tracking-tighter text-obs-ink">
            {formatPHP(metrics.netWorth)}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <DeltaBadge value={deltaPct} />
            <span className="micro text-obs-muted">vs {RANGE_LABELS[range]}</span>
          </div>
        </div>
        <Sparkline data={sparkData} className="h-14 w-24 shrink-0 sm:w-40" />
      </div>

      <div className="mt-5 grid grid-cols-6 gap-1 rounded-xl border border-obs-line bg-obs-inset p-1">
        {RANGES.map((item) => {
          const active = range === item;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={active}
              onClick={() => setRange(item)}
              className={`num h-7 rounded-lg text-[11px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                active
                  ? 'bg-white text-[#070709]'
                  : 'text-obs-muted hover:text-obs-ink'
              }`}
            >
              {item}
            </button>
          );
        })}
      </div>

      <div className="mt-5 grid grid-cols-3 items-start divide-x divide-obs-line border-t border-obs-line pt-4">
        {tickers.map((ticker, idx) => {
          const active = activeTierFilter === ticker.id;
          return (
            <button
              key={ticker.id}
              type="button"
              aria-pressed={active}
              onClick={() => toggleTierFilter(ticker.id)}
              className={`min-w-0 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                idx === 0 ? 'pr-1.5' : idx === 2 ? 'pl-1.5' : 'px-1.5'
              }`}
            >
              <span
                className={`block rounded-xl px-1.5 py-1.5 transition-colors ${
                  active ? 'bg-obs-surface ring-1 ring-obs-accent/60' : 'hover:bg-obs-surface/60'
                }`}
              >
                <span className="micro block truncate text-obs-muted">{ticker.label}</span>
                <span
                  className={`num mt-1 block whitespace-nowrap text-[13px] font-semibold ${
                    ticker.isLoss ? 'text-obs-loss' : 'text-obs-ink'
                  }`}
                >
                  {ticker.value}
                </span>
                {ticker.sublabel && (
                  <span className="num mt-0.5 block truncate font-mono text-[11px] font-medium text-zinc-500">
                    {ticker.sublabel}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <p className="mt-3 rounded-xl border border-obs-line-strong bg-obs-inset px-3 py-2 text-xs text-obs-ink">
          {error}
        </p>
      )}
    </div>
  );

  return (
    <SplitLayout top={hero}>
      <div className="space-y-5">
        {showDueBanner && (
          <div className="flex items-center gap-3 rounded-2xl border border-rose-500/35 bg-porc-surface px-3.5 py-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-rose-500/10 text-loss">
              <Bell className="h-4 w-4" strokeWidth={1.9} />
            </span>
            <div className="min-w-0 flex-1 pr-1">
              <p className="truncate text-xs font-semibold text-porc-ink">
                {dueSoonItems.length === 1
                  ? nextDue.title
                  : `${nextDue.title} +${dueSoonItems.length - 1} more`}
              </p>
              <p className="num truncate text-[11px] font-medium text-loss">
                {formatDueUrgency(nextDue.daysUntil, nextDue.dateLabel)} · -
                {formatTickerPHP(nextDue.amount)}
              </p>
            </div>
            {nextDue.kind === 'recurring' ? (
              <button
                type="button"
                onClick={() => confirmRecurringPaid(nextDue.rule)}
                className="shrink-0 rounded-lg bg-porc-accent px-2.5 py-1.5 text-[11px] font-semibold text-white outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-porc-accent"
              >
                Mark Paid
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAccount?.(nextDue.account)}
                className="shrink-0 rounded-lg border border-porc-line bg-porc-inset px-2.5 py-1.5 text-[11px] font-semibold text-porc-ink outline-none hover:border-porc-accent focus-visible:ring-2 focus-visible:ring-porc-accent"
              >
                View
              </button>
            )}
            <button
              type="button"
              onClick={() => setDismissedDueBanner(true)}
              aria-label="Dismiss due soon banner"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-porc-muted outline-none hover:bg-porc-inset hover:text-porc-ink focus-visible:ring-2 focus-visible:ring-porc-accent"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </div>
        )}

        <div className="space-y-6 xl:grid xl:grid-cols-3 xl:gap-6 xl:space-y-0">
          <div className="xl:col-span-2">
            <AccountsSection
              accounts={accounts}
              activeTierFilter={activeTierFilter}
              onClearTierFilter={() => setActiveTierFilter(null)}
              onSelectAccount={onOpenAccount}
              onAddAccount={() => setAddModalOpen(true)}
              viewAllAction={() => onNavigate?.('ledger')}
            />
          </div>

          <div className="space-y-6 xl:col-span-1">
            <div>
              <SectionHeader title="Cash Flow (30D)" />
              <div className="grid grid-cols-2 divide-x divide-porc-line overflow-hidden rounded-2xl border border-porc-line bg-porc-surface">
                <div className="min-w-0 px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <ArrowDownLeft className="h-3.5 w-3.5 shrink-0 text-porc-muted" strokeWidth={1.75} />
                    <span className="micro truncate text-porc-muted">Inflows</span>
                  </div>
                  <p
                    className={`num mt-1.5 truncate text-base font-semibold ${
                      cashFlow30d.inflows > 0 ? 'text-gain' : 'text-porc-ink'
                    }`}
                  >
                    {cashFlow30d.inflows > 0
                      ? `+${formatPHP(cashFlow30d.inflows)}`
                      : formatPHP(0)}
                  </p>
                </div>
                <div className="min-w-0 px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-porc-muted" strokeWidth={1.75} />
                    <span className="micro truncate text-porc-muted">Outflows</span>
                  </div>
                  <p
                    className={`num mt-1.5 truncate text-base font-semibold ${
                      cashFlow30d.outflows > 0 ? 'text-loss' : 'text-porc-ink'
                    }`}
                  >
                    {cashFlow30d.outflows > 0
                      ? `-${formatPHP(cashFlow30d.outflows)}`
                      : formatPHP(0)}
                  </p>
                </div>
              </div>
            </div>

            <div>
              <SectionHeader
                title="Recent Activity"
                actionLabel="View All"
                onAction={() => onNavigate?.('ledger')}
              />
              <TransactionList
                transactions={transactions}
                accounts={accounts}
                limit={5}
                onSelectTransaction={onSelectTransaction}
                emptyAction={onAdd}
              />
            </div>
          </div>
        </div>
      </div>

      <AddAccountModal open={addModalOpen} onClose={() => setAddModalOpen(false)} />
    </SplitLayout>
  );
}
