import { useId } from 'react';

interface SparklineProps {
  data: number[];
  width?: number;
  height?: number;
  strokeWidth?: number;
  area?: boolean;
  color?: string;
  className?: string;
  title?: string;
}

/**
 * Lightweight dependency-free sparkline. `data` may be cumulative % changes
 * (from poe.ninja) or any numeric series.
 */
export function Sparkline({
  data,
  width = 112,
  height = 34,
  strokeWidth = 1.7,
  area = true,
  color,
  className,
  title,
}: SparklineProps) {
  const id = useId().replace(/:/g, '');
  const values = data.length >= 2 ? data : data.length === 1 ? [data[0], data[0]] : [0, 0];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = 4;
  const w = width;
  const h = height;
  const points = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (v - min) / span) * (h - pad * 2);
    return [x, y] as const;
  });
  const line = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const zeroY = min <= 0 && max >= 0 ? pad + (1 - (0 - min) / span) * (h - pad * 2) : points[0][1];
  const areaPath = `${line} L${points[points.length - 1][0].toFixed(2)},${h - 1} L${points[0][0].toFixed(2)},${h - 1} Z`;
  const first = values[0];
  const last = values[values.length - 1];
  const tone = color ?? (last >= first ? '#52d1a0' : '#f07d72');

  return (
    <svg
      className={className}
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={title ?? 'Price trend'}
    >
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tone} stopOpacity="0.26" />
          <stop offset="100%" stopColor={tone} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line
        x1={pad}
        x2={w - pad}
        y1={zeroY}
        y2={zeroY}
        stroke="rgba(255,255,255,0.09)"
        strokeWidth="1"
        strokeDasharray="2 3"
      />
      {area && <path d={areaPath} fill={`url(#spark-${id})`} />}
      <path d={line} fill="none" stroke={tone} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={points[points.length - 1][0]} cy={points[points.length - 1][1]} r={2.1} fill={tone} />
    </svg>
  );
}
