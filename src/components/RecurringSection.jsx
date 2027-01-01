import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Pencil, Plus } from 'lucide-react';
import RecurringRuleModal from './RecurringRuleModal';
import BrandLogo from './BrandLogo';
import { useFinance } from '../context/FinanceContext';
import { formatTickerPHP, getNextDueInfo } from '../lib/format';

export default function RecurringSection() {
  const { recurringRules, confirmRecurringPaid } = useFinance();

  const { enrichedRules, dueSoonCount, dueSoonTotal, pendingCount, pendingTotal } = useMemo(() => {
    const items = recurringRules
      .map((rule) => ({ rule, due: getNextDueInfo(rule) }))
      .sort((a, b) => {
        if (Boolean(a.rule.active) !== Boolean(b.rule.active)) {
          return a.rule.active ? -1 : 1;
        }
        return a.due.nextDate.getTime() - b.due.nextDate.getTime();
      });

    let soonCount = 0;
    let soonTotal = 0;
    let pendCount = 0;
    let pendTotal = 0;

    for (const { rule, due } of items) {
      if (!rule.active || due.isPaidThisMonth) continue;
      const amt = Number(rule.amount || 0);
      pendCount += 1;
      pendTotal += amt;
      if (due.status === 'overdue' || due.status === 'due_today' || due.status === 'due_soon') {
        soonCount += 1;
        soonTotal += amt;
      }
    }

    return {
      enrichedRules: items,
      dueSoonCount: soonCount,
      dueSoonTotal: soonTotal,
      pendingCount: pendCount,
      pendingTotal: pendTotal,
    };
  }, [recurringRules]);

  const [expanded, setExpanded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const prevPendingRef = useRef(pendingCount);

  useEffect(() => {
    if (prevPendingRef.current > 0 && pendingCount === 0) {
      setExpanded(false);
    }
    prevPendingRef.current = pendingCount;
  }, [pendingCount]);

  function openNew() {
    setEditingRule(null);
    setModalOpen(true);
  }

  function openEdit(rule) {
    setEditingRule(rule);
    setModalOpen(true);
  }

  return (
    <div>
      <div className="overflow-hidden rounded-2xl border border-porc-line bg-porc-surface">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none focus-visible:underline"
          >
            <span className="text-sm font-semibold tracking-tight text-porc-ink">
              Recurring
            </span>
            {dueSoonCount > 0 ? (
              <span className="num whitespace-nowrap rounded-full border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0284C7]">
                {dueSoonCount} Due Soon · {formatTickerPHP(dueSoonTotal)}
              </span>
            ) : pendingCount > 0 ? (
              <span className="num whitespace-nowrap rounded-full border border-porc-line bg-porc-inset px-2 py-0.5 text-[11px] font-semibold text-porc-muted">
                {pendingCount} Upcoming · {formatTickerPHP(pendingTotal)}
              </span>
            ) : (
              <span className="rounded-full bg-gain/12 px-2 py-0.5 text-[11px] font-semibold text-gain">
                All Paid
              </span>
            )}
            <ChevronDown
              className={`ml-auto h-4 w-4 shrink-0 text-porc-muted transition-transform ${
                expanded ? 'rotate-180' : ''
              }`}
              strokeWidth={1.75}
            />
          </button>

          <button
            type="button"
            onClick={openNew}
            aria-label="Add recurring rule"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-porc-line bg-porc-inset px-2 text-[11px] font-semibold text-porc-ink outline-none transition-colors hover:border-porc-accent/60 focus-visible:ring-2 focus-visible:ring-porc-accent"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Add</span>
          </button>
        </div>

        {expanded && (
          <ul className="divide-y divide-porc-line border-t border-porc-line">
            {enrichedRules.length === 0 ? (
              <li className="px-4 py-4 text-center text-xs text-porc-muted">
                No recurring bills yet.
              </li>
            ) : (
              enrichedRules.map(({ rule, due }) => {
                const isPaused = !rule.active;
                const dateTone = isPaused || due.isPaidThisMonth
                  ? 'text-porc-muted'
                  : due.status === 'overdue'
                    ? 'text-loss'
                    : due.daysUntil <= 3
                      ? 'text-amber-600'
                      : 'text-porc-muted';

                return (
                  <li
                    key={rule.id}
                    className={`flex items-center gap-2 px-4 py-3 ${
                      isPaused ? 'opacity-65' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openEdit(rule)}
                      className="flex min-w-0 flex-1 items-center gap-3 pr-1 text-left outline-none focus-visible:underline"
                    >
                      <BrandLogo
                        name={rule.name}
                        size="sm"
                        surface="light"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-porc-ink">
                          {rule.name}
                        </span>
                        <span className="num block truncate text-[11px] font-medium text-porc-muted">
                          <span className="font-semibold text-porc-ink">
                            {formatTickerPHP(rule.amount)}
                          </span>{' '}
                          <span className={dateTone}>
                            · {isPaused ? 'Paused' : due.subtitleDate}
                          </span>
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEdit(rule)}
                      aria-label={`Edit ${rule.name}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-porc-line bg-porc-inset text-porc-muted outline-none transition-colors hover:border-porc-accent/50 hover:text-porc-ink focus-visible:ring-2 focus-visible:ring-porc-accent"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.85} />
                    </button>

                    {isPaused ? (
                      <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-lg border border-porc-line bg-porc-inset px-2.5 py-1.5 text-[11px] font-semibold text-porc-muted">
                        Paused
                      </span>
                    ) : due.isPaidThisMonth ? (
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-gain/12 px-3 py-1.5 text-[12px] font-semibold text-gain">
                        <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
                        <span>Paid</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => confirmRecurringPaid(rule)}
                        className="shrink-0 whitespace-nowrap rounded-lg border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-3 py-1.5 text-[12px] font-semibold text-[#0284C7] outline-none transition-colors hover:bg-[#38BDF8]/20 focus-visible:ring-2 focus-visible:ring-porc-accent focus-visible:ring-offset-1"
                      >
                        Confirm Paid
                      </button>
                    )}
                  </li>
                );
              })
            )}
          </ul>
        )}
      </div>

      <RecurringRuleModal
        open={modalOpen}
        rule={editingRule}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
