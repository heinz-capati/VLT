import { useId } from 'react';

const DEFAULT_DATA = [12, 14, 13, 16, 15, 18, 17, 21, 20, 24, 23, 27];

const TONES = {
  accent: { color: '#38BDF8', glow: 'rgba(56, 189, 248, 0.45)' },
  gain: { color: '#10B981', glow: 'rgba(16, 185, 129, 0.45)' },
  loss: { color: '#F43F5E', glow: 'rgba(244, 63, 94, 0.45)' },
};

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function buildSmoothPath(coords, minY, maxY) {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  if (coords.length === 2) {
    const [p0, p1] = coords;
    const midX = (p0.x + p1.x) / 2;
    return `M ${p0.x.toFixed(1)},${p0.y.toFixed(1)} C ${midX.toFixed(1)},${p0.y.toFixed(1)} ${midX.toFixed(1)},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
  }

  let d = `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clamp(p1.y + (p2.y - p0.y) / 6, minY, maxY);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clamp(p2.y - (p3.y - p1.y) / 6, minY, maxY);

    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

export default function Sparkline({
  data = DEFAULT_DATA,
  showEndDot = false,
  showBaseline = false,
  tone = 'accent',
  className = '',
}) {
  const rawId = useId().replace(/:/g, '');
  const vGradId = `sp-v-${rawId}`;
  const hGradId = `sp-h-${rawId}`;
  const maskId = `sp-m-${rawId}`;

  const palette = TONES[tone] ?? TONES.accent;

  const width = 132;
  const height = 52;
  const padTop = 9;
  const padBottom = 9;
  const padLeft = 3;
  const padRight = showEndDot ? 9 : 3;
  const minY = padTop;
  const maxY = height - padBottom;
  const plotWidth = width - padLeft - padRight;

  const series = data && data.length >= 2 ? data : [data?.[0] ?? 0, data?.[0] ?? 0];
  const min = Math.min(...series);
  const max = Math.max(...series);
  const isFlat = max === min;
  const range = max - min || 1;
  const stepX = plotWidth / (series.length - 1);

  const coords = series.map((val, idx) => {
    const x = padLeft + idx * stepX;
    const y = isFlat ? height / 2 : maxY - ((val - min) / range) * (maxY - minY);
    return { x, y };
  });

  const linePath = buildSmoothPath(coords, minY, maxY);
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath = `${linePath} L ${last.x.toFixed(1)},${height} L ${first.x.toFixed(1)},${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio={showEndDot ? 'xMidYMid meet' : 'none'}
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={vGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: palette.color, stopOpacity: 0.22 }} />
          <stop offset="100%" style={{ stopColor: palette.color, stopOpacity: 0 }} />
        </linearGradient>

        <linearGradient id={hGradId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="10%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="94%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.65" />
        </linearGradient>

        <mask id={maskId}>
          <rect x="0" y="0" width={width} height={height} fill={`url(#${hGradId})`} />
        </mask>
      </defs>

      {showBaseline && (
        <line
          x1={first.x}
          y1={first.y}
          x2={last.x}
          y2={first.y}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
          strokeDasharray="2 3"
        />
      )}

      <path d={areaPath} fill={`url(#${vGradId})`} mask={`url(#${maskId})`} />

      <path
        d={linePath}
        fill="none"
        stroke={palette.color}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        style={{ filter: `drop-shadow(0 0 4px ${palette.glow})` }}
      />

      {showEndDot && (
        <g style={{ filter: `drop-shadow(0 0 5px ${palette.glow})` }}>
          <circle cx={last.x} cy={last.y} r="6.5" fill={palette.color} fillOpacity="0.18" />
          <circle cx={last.x} cy={last.y} r="3.5" fill={palette.color} fillOpacity="0.45" />
          <circle cx={last.x} cy={last.y} r="2" fill="#FFFFFF" />
        </g>
      )}
    </svg>
  );
}
