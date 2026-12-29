import { cx } from '../core/format';

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <img
      src="/icon.png"
      alt=""
      width={size}
      height={size}
      className="brand-mark"
      draggable={false}
      aria-hidden="true"
    />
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
