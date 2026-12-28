import { cx } from '../core/format';

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="et-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fae19a" />
          <stop offset="0.48" stopColor="#dca548" />
          <stop offset="1" stopColor="#8f4c1d" />
        </linearGradient>
      </defs>
      <path d="M32 5 54 17v22L32 59 10 39V17Z" fill="#11131b" stroke="url(#et-gold)" strokeWidth="2.4" />
      <path
        d="M32 13 47 21.5v13L32 50 17 34.5v-13Z"
        fill="none"
        stroke="url(#et-gold)"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      <path d="M23 23h18M23 32h13M23 41h18" stroke="url(#et-gold)" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="44" cy="32" r="2.7" fill="#fae19a" />
    </svg>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cx('brand', compact && 'brand--compact')}>
      <BrandMark size={compact ? 30 : 36} />
      {!compact && (
        <div className="brand__text">
          <div className="brand__name">
            <span>POE MIRROR</span> <span className="brand__accent">TRADER</span>
          </div>
          <div className="brand__sub">PoE 1 &amp; 2 · Trade Companion</div>
        </div>
      )}
    </div>
  );
}
