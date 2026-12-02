import React from 'react';
import { cx } from '../../lib/cx';
import { Button } from './Button';

/**
 * Loading, empty and error states are content, not decoration: each one names
 * what happened and what to do next, and each is announced.
 */

export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      className={cx('h-5 w-5 animate-spin text-accent', className)}
      viewBox="0 0 24 24"
      fill="none"
      role="status"
      aria-label="در حال بارگذاری"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function LoadingState({
  label = 'در حال بارگذاری…',
  className,
}: {
  label?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cx('flex flex-col items-center justify-center gap-3 py-12 text-text-muted', className)}
    >
      <Spinner />
      <p className="text-sm font-bold">{label}</p>
    </div>
  );
}

/** Skeleton rows keep the table height stable so nothing jumps on arrival. */
export function SkeletonTable({
  rows = 5,
  columns = 4,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div className={cx('space-y-2 p-4', className)} role="status" aria-label="در حال بارگذاری جدول">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }).map((__, colIndex) => (
            <div
              key={colIndex}
              className={cx('skeleton h-4', colIndex === 0 ? 'w-full' : 'w-3/4')}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx('flex flex-col items-center justify-center gap-2 px-6 py-12 text-center', className)}
    >
      {icon && (
        <span className="mb-1 grid h-12 w-12 place-items-center rounded-overlay border border-line-soft bg-surface-subtle text-text-faint">
          {icon}
        </span>
      )}
      <p className="text-sm font-bold text-text-strong">{title}</p>
      {description && <p className="max-w-sm text-2xs leading-relaxed text-text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'خطا در بارگذاری',
  message,
  onRetry,
  retryLabel = 'تلاش دوباره',
  secondaryAction,
  className,
}: {
  title?: React.ReactNode;
  /** Already localised — pass the result of `toUserError`. */
  message?: React.ReactNode;
  onRetry?: () => void;
  retryLabel?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cx(
        'flex flex-col items-center justify-center gap-2 rounded-card border border-danger-line bg-danger-soft px-6 py-10 text-center',
        className,
      )}
    >
      <span className="mb-1 grid h-11 w-11 place-items-center rounded-full bg-surface text-danger shadow-raised">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <path d="M12 8v5" strokeLinecap="round" />
          <circle cx="12" cy="16.5" r="1.1" fill="currentColor" stroke="none" />
          <path d="M10.3 3.9 2.6 17.4A1.9 1.9 0 0 0 4.3 20.3h15.4a1.9 1.9 0 0 0 1.7-2.9L13.7 3.9a1.9 1.9 0 0 0-3.4 0Z" strokeLinejoin="round" />
        </svg>
      </span>
      <p className="text-sm font-bold text-danger-ink">{title}</p>
      {message && <p className="max-w-md text-2xs leading-relaxed text-text">{message}</p>}
      {(onRetry || secondaryAction) && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {onRetry && (
            <Button variant="primary" size="sm" onClick={onRetry}>
              {retryLabel}
            </Button>
          )}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
