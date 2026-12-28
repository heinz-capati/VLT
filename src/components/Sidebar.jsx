import { House, PieChart, Plus, ScrollText, Settings } from 'lucide-react';
import BrandMark from './BrandMark';

const NAV_ITEMS = [
  { id: 'home', label: 'Home', Icon: House },
  { id: 'ledger', label: 'Ledger', Icon: ScrollText },
  { id: 'budget', label: 'Budget', Icon: PieChart },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export default function Sidebar({ tab, onNavigate, onAdd, menuOpen = false }) {
  return (
    <aside
      aria-label="Sidebar"
      className="fixed inset-y-0 left-0 z-30 hidden h-dvh w-[72px] flex-col border-r border-obs-line bg-obs-bg md:flex lg:w-56"
    >
      <div className="flex h-14 items-center justify-center px-4 lg:justify-start">
        <BrandMark className="text-lg lg:text-[22px]" />
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <button
          type="button"
          onClick={onAdd}
          aria-label="New Entry"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="mb-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-obs-accent px-3 text-sm font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent focus-visible:ring-offset-2 focus-visible:ring-offset-obs-bg lg:justify-start"
        >
          <Plus
            className={`h-4 w-4 shrink-0 transition-transform duration-200 ${menuOpen ? 'rotate-45' : ''}`}
            strokeWidth={2.5}
          />
          <span className="hidden truncate lg:inline">New Entry</span>
        </button>

        <nav aria-label="Primary" className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={label}
                className={`flex h-10 w-full flex-col items-center justify-center gap-1 rounded-xl px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent lg:flex-row lg:justify-between ${
                  isActive
                    ? 'text-obs-accent'
                    : 'text-obs-muted hover:bg-obs-surface hover:text-obs-ink'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={isActive ? 2.2 : 1.75} />
                  <span className="hidden truncate lg:inline">{label}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`h-1 w-1 shrink-0 rounded-full ${
                    isActive ? 'bg-obs-accent' : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-obs-line px-4 py-3 text-center lg:text-left">
        <span className="num text-[11px] text-obs-muted">v1.0.0</span>
      </div>
    </aside>
  );
}
