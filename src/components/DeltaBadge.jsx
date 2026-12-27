import { formatPct } from '../lib/format';

export default function DeltaBadge({ value = 0 }) {
  const arrow = value >= 0 ? '▲' : '▼';
  let tone = 'text-obs-muted bg-obs-inset border border-obs-line';
  if (value > 0) {
    tone = 'text-gain bg-gain/15';
  } else if (value < 0) {
    tone = 'text-loss bg-loss/15';
  }

  return (
    <span
      className={`num inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${tone}`}
    >
      <span className="text-[11px] leading-none" aria-hidden="true">
        {arrow}
      </span>
      <span>{formatPct(value)}</span>
    </span>
  );
}
