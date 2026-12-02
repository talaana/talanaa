import React from 'react';
import { cx } from '../../lib/cx';

export type BadgeTone =
  | 'neutral'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'ink';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-sunken text-text-muted border-line',
  accent: 'bg-accent-softer text-accent-ink border-accent-soft',
  success: 'bg-success-soft text-success-ink border-success-line',
  warning: 'bg-warning-soft text-warning-ink border-warning-line',
  danger: 'bg-danger-soft text-danger-ink border-danger-line',
  info: 'bg-info-soft text-info-ink border-info-line',
  ink: 'bg-white/10 text-white border-white/15',
};

export function Badge({
  tone = 'neutral',
  size = 'md',
  dot = false,
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone;
  size?: 'sm' | 'md';
  dot?: boolean;
}) {
  return (
    <span
      className={cx(
        'inline-flex max-w-full items-center gap-1.5 rounded-full border font-bold leading-none',
        size === 'sm' ? 'px-2 py-0.5 text-2xs' : 'px-2.5 py-1 text-2xs',
        TONES[tone],
        className,
      )}
      {...rest}
    >
      {dot && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />}
      <span className="truncate">{children}</span>
    </span>
  );
}

/**
 * Status pill for workflow states. The dot is decorative; the text always
 * carries the meaning, so colour is never the only signal.
 */
export function StatusPill({
  label,
  tone = 'neutral',
}: {
  label: React.ReactNode;
  tone?: BadgeTone;
}) {
  return (
    <Badge tone={tone} dot>
      {label}
    </Badge>
  );
}
