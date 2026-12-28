import { House, PieChart, Plus, ScrollText, Settings } from 'lucide-react';

const LEFT_ITEMS = [
  { id: 'home', label: 'Home', Icon: House },
  { id: 'ledger', label: 'Ledger', Icon: ScrollText },
];

const RIGHT_ITEMS = [
  { id: 'budget', label: 'Budget', Icon: PieChart },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

function NavButton({ item, isActive, onNavigate }) {
  const { id, label, Icon } = item;
  return (
    <button
      type="button"
      onClick={() => onNavigate(id)}
      aria-current={isActive ? 'page' : undefined}
      className={`relative flex flex-col items-center justify-center gap-1 pt-2 pb-1.5 text-[11px] font-medium tracking-wide outline-none transition-colors focus-visible:text-porc-ink ${
        isActive ? 'text-porc-accent' : 'text-porc-muted hover:text-porc-ink'
      }`}
    >
      <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.75} />
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`h-1 w-1 rounded-full ${isActive ? 'bg-porc-accent' : 'bg-transparent'}`}
      />
    </button>
  );
}

export default function BottomNav({ tab, onNavigate, onAdd, menuOpen = false }) {
  return (
    <nav
      aria-label="Primary"
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2 border-t border-porc-chrome-line bg-porc-chrome pb-[calc(env(safe-area-inset-bottom)+10px)] backdrop-blur-xl md:hidden"
    >
      <div className="grid h-16 grid-cols-5 items-center">
        {LEFT_ITEMS.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            isActive={tab === item.id}
            onNavigate={onNavigate}
          />
        ))}

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onAdd}
            aria-label="Open actions"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="-mt-7 flex h-14 w-14 items-center justify-center rounded-full border-2 border-obs-accent/70 bg-fab-bg text-white ring-4 ring-porc-bg outline-none transition-transform active:scale-95 focus-visible:ring-obs-accent"
          >
            <Plus
              className={`h-6 w-6 transition-transform duration-200 ${menuOpen ? 'rotate-45' : ''}`}
              strokeWidth={2.5}
            />
          </button>
        </div>

        {RIGHT_ITEMS.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            isActive={tab === item.id}
            onNavigate={onNavigate}
          />
        ))}
      </div>
    </nav>
  );
}
