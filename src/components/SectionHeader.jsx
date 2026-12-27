import { ChevronRight } from 'lucide-react';

export default function SectionHeader({ title, hint, actionLabel, onAction }) {
  return (
    <div className="flex items-center justify-between gap-2 px-1 pb-2.5">
      <h2 className="text-sm font-semibold tracking-tight text-porc-ink">{title}</h2>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-0.5 text-xs font-semibold text-porc-accent outline-none transition-opacity hover:opacity-80 focus-visible:underline"
        >
          <span>{actionLabel}</span>
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      ) : hint ? (
        <span className="text-[11px] font-medium text-porc-muted">{hint}</span>
      ) : null}
    </div>
  );
}
