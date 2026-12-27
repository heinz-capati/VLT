import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import BrandMark from './BrandMark';
import { useFinance } from '../context/FinanceContext';
import { formatDueUrgency, formatPHP, formatShortDate } from '../lib/format';

const TAB_TITLES = {
  home: 'Overview',
  ledger: 'Ledger',
  budget: 'Budget',
  settings: 'Settings',
};

export default function Header({ tab, onNavigate, onOpenAccount }) {
  const { dueSoonItems, confirmRecurringPaid } = useFinance();
  const [alertsOpen, setAlertsOpen] = useState(false);
  const alertsRef = useRef(null);

  useEffect(() => {
    if (!alertsOpen) return undefined;

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setAlertsOpen(false);
      }
    };
    const onPointerDown = (event) => {
      if (alertsRef.current && !alertsRef.current.contains(event.target)) {
        setAlertsOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [alertsOpen]);

  return (
    <header className="sticky top-0 z-30 bg-obs-bg pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 w-full items-center justify-between px-4 md:max-w-6xl md:px-8">
        <div className="min-w-0">
          <BrandMark className="text-[22px] md:hidden" />
          <h1 className="hidden truncate text-base font-semibold tracking-tight text-obs-ink md:block">
            {TAB_TITLES[tab] ?? 'Overview'}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div ref={alertsRef} className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((open) => !open)}
              aria-label="Alerts"
              aria-expanded={alertsOpen}
              className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
                alertsOpen
                  ? 'border-obs-accent bg-obs-surface text-obs-ink'
                  : 'border-obs-line bg-obs-surface text-obs-muted hover:border-obs-line-strong hover:text-obs-ink'
              }`}
            >
              <Bell className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              {dueSoonItems.length > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-obs-loss"
                />
              )}
            </button>

            {alertsOpen && (
              <div
                role="status"
                className="absolute right-0 mt-2 w-72 rounded-2xl border border-obs-line-strong bg-obs-surface p-3"
              >
                <div className="flex items-center justify-between">
                  <p className="micro text-obs-muted">Due Soon</p>
                  {dueSoonItems.length > 0 && (
                    <span className="num text-[11px] font-semibold text-obs-loss">
                      {dueSoonItems.length}
                    </span>
                  )}
                </div>

                {dueSoonItems.length === 0 ? (
                  <p className="mt-2 text-xs text-obs-ink">
                    All systems nominal. Nothing due in the next 3 days.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-obs-line">
                    {dueSoonItems.map((item) => {
                      const urgency = formatDueUrgency(
                        item.daysUntil,
                        item.kind === 'liability'
                          ? formatShortDate(item.dateLabel)
                          : item.dateLabel
                      );
                      return (
                        <li key={item.id} className="space-y-2 py-2.5 first:pt-1 last:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-obs-ink">
                                {item.title}
                              </p>
                              <p
                                className={`num text-[11px] font-medium ${
                                  item.daysUntil <= 0 ? 'text-obs-loss' : 'text-obs-muted'
                                }`}
                              >
                                {urgency}
                              </p>
                            </div>
                            <span className="num shrink-0 text-xs font-semibold text-obs-loss">
                              -{formatPHP(item.amount)}
                            </span>
                          </div>

                          {item.kind === 'recurring' ? (
                            <button
                              type="button"
                              onClick={() => confirmRecurringPaid(item.rule)}
                              className="h-8 w-full rounded-lg bg-obs-accent text-[11px] font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent"
                            >
                              Mark Paid
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setAlertsOpen(false);
                                onOpenAccount?.(item.account);
                              }}
                              className="h-8 w-full rounded-lg border border-obs-line-strong bg-obs-bg text-[11px] font-semibold text-obs-ink outline-none transition-colors hover:border-obs-accent focus-visible:ring-2 focus-visible:ring-obs-accent"
                            >
                              Go to Account
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label="Profile and settings"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full bg-obs-surface font-mono text-[11px] font-semibold tracking-tight text-obs-ink ring-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent ${
              tab === 'settings'
                ? 'ring-[#38BDF8]'
                : 'ring-[#38BDF8]/40 hover:ring-[#38BDF8]/70'
            }`}
          >
            HC
          </button>
        </div>
      </div>
    </header>
  );
}
