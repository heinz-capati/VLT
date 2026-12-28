import { useEffect } from 'react';
import { ReceiptText, Terminal } from 'lucide-react';

export default function ActionMenuPopover({
  open,
  onClose,
  onQuickEntry,
  onAskVlt,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50" role="presentation">
      {/* Subtle dimmed backdrop to dismiss on outside click */}
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Compact two-option floating menu */}
      <div
        role="menu"
        aria-label="Action menu"
        className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-1/2 w-[240px] -translate-x-1/2 overflow-hidden rounded-2xl border border-white/10 bg-[#111113]/95 p-1.5 shadow-2xl backdrop-blur-xl md:top-16 md:bottom-auto md:left-[84px] md:translate-x-0 lg:left-[236px]"
      >
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onQuickEntry();
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.08]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-[#070709] text-white">
            <ReceiptText className="h-4 w-4" strokeWidth={1.85} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">Quick Entry</span>
            <span className="block truncate text-[11px] font-medium text-zinc-400">
              Manual entry form
            </span>
          </span>
        </button>

        <div className="mx-2 my-1 h-px bg-white/[0.06]" aria-hidden="true" />

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onAskVlt();
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.08]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#38BDF8]">
            <Terminal className="h-4 w-4" strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">Ask V</span>
            <span className="block truncate text-[11px] font-medium text-zinc-400">
              Command &amp; affordability
            </span>
          </span>
        </button>
      </div>
    </div>
  );
}
