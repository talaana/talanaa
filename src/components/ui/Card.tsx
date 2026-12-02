import React from 'react';
import { cx } from '../../lib/cx';

/**
 * The panel primitive. Structure comes from a hairline border; `raised` adds a
 * shadow only when the panel actually floats above the page.
 */
export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevation?: 'flat' | 'raised' | 'float';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  as?: 'div' | 'section' | 'article' | 'li';
}

const ELEVATION = {
  flat: 'border border-line bg-surface',
  raised: 'border border-line-soft bg-surface shadow-raised',
  float: 'border border-line-soft bg-surface shadow-float',
} as const;

const PADDING = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5',
} as const;

export const Card = React.forwardRef<HTMLElement, CardProps>(function Card(
  { elevation = 'flat', padding = 'md', as = 'div', className, children, ...rest },
  ref,
) {
  const Tag = as as React.ElementType;
  return (
    <Tag
      ref={ref as never}
      className={cx('rounded-card', ELEVATION[elevation], PADDING[padding], className)}
      {...rest}
    >
      {children}
    </Tag>
  );
});

/** Panel title row. Owns the bottom hairline so bodies never hand-roll one. */
export function CardHeader({
  title,
  description,
  actions,
  icon,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        'flex flex-wrap items-start justify-between gap-3 border-b border-line-soft px-4 py-3',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {icon && (
          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-control bg-accent-softer text-accent-ink">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold text-text-strong">{title}</h2>
          {description && (
            <p className="mt-0.5 text-2xs leading-relaxed text-text-muted">{description}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('p-4', className)} {...rest} />;
}

/** Action row. Left-aligned in LTR, inline-end in RTL — never both at once. */
export function CardFooter({ className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx(
        'flex flex-wrap items-center justify-end gap-2 border-t border-line-soft px-4 py-3',
        className,
      )}
      {...rest}
    />
  );
}

/** Compact metric tile for dense back-office grids. */
export function StatCard({
  label,
  value,
  hint,
  trend,
  tone = 'neutral',
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  trend?: { dir: 'up' | 'down' | 'flat'; text: React.ReactNode };
  tone?: 'neutral' | 'accent' | 'success' | 'danger';
  className?: string;
}) {
  const valueTone = {
    neutral: 'text-text-strong',
    accent: 'text-accent-ink',
    success: 'text-success',
    danger: 'text-danger',
  }[tone];

  const trendTone = trend
    ? trend.dir === 'up'
      ? 'text-success'
      : trend.dir === 'down'
        ? 'text-danger'
        : 'text-text-muted'
    : '';

  return (
    <div className={cx('rounded-card border border-line-soft bg-surface p-4 shadow-raised', className)}>
      <p className="text-2xs font-bold text-text-muted">{label}</p>
      <p className={cx('mt-1.5 break-words text-xl font-extrabold leading-snug tnum [overflow-wrap:anywhere]', valueTone)} data-numeric="true">
        {value}
      </p>
      {(hint || trend) && (
        <p className={cx('mt-1 text-2xs', trend ? trendTone : 'text-text-muted')}>
          {trend ? trend.text : hint}
        </p>
      )}
    </div>
  );
}
