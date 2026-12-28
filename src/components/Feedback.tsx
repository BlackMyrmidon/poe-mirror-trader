import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Gauge, Info, X, XCircle } from 'lucide-react';
import type { RateLimitInfo } from '../core/types';
import { cx } from '../core/format';
import { useToast } from '../state/ToastContext';

export function EmptyState({
  icon,
  title,
  description,
  children,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('empty-state', className)}>
      {icon && <div className="empty-state__icon">{icon}</div>}
      <div className="empty-state__title">{title}</div>
      {description && <div className="empty-state__desc">{description}</div>}
      {children && <div className="empty-state__actions">{children}</div>}
    </div>
  );
}

export function ToastHost() {
  const { toasts, dismissToast } = useToast();
  if (!toasts.length) return null;
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'error'
              ? XCircle
              : toast.tone === 'warning'
                ? AlertTriangle
                : Info;
        return (
          <div key={toast.id} className={cx('toast', `toast--${toast.tone}`)}>
            <Icon size={17} className="toast__icon" />
            <div className="toast__body">
              {toast.title && <div className="toast__title">{toast.title}</div>}
              <div className="toast__msg">{toast.message}</div>
            </div>
            <button
              type="button"
              className="toast__close"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function RateLimitBadge({ info, compact = false }: { info?: RateLimitInfo; compact?: boolean }) {
  if (!info || !info.rules.length) return null;
  const rule = info.rules[0];
  const used = rule.used ?? 0;
  const pct = rule.max > 0 ? used / rule.max : 0;
  const tone = pct >= 0.99 ? 'danger' : pct >= 0.7 ? 'warn' : 'ok';
  const label = `${used}/${rule.max} · ${rule.windowSeconds}s`;
  return (
    <span
      className={cx('rate-badge', `rate-badge--${tone}`, compact && 'rate-badge--compact')}
      title={`Trade API rate limit (${rule.rule ?? 'Ip'}): ${used} of ${rule.max} used in the current ${rule.windowSeconds}s window.`}
    >
      <Gauge size={12} />
      <span>{label}</span>
      {rule.retrySeconds != null && rule.retrySeconds > 0 && <span>· retry in {rule.retrySeconds}s</span>}
    </span>
  );
}

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg className={cx('spinner', className)} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function SectionTitle({
  title,
  subtitle,
  right,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('section-title', className)}>
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {right && <div className="section-title__right">{right}</div>}
    </div>
  );
}
