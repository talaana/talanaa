import React, { useId } from 'react';
import { cx } from '../../lib/cx';

/**
 * Form primitives. Everything here is label-first: a control without a bound
 * label does not exist. Sizing and icons use logical properties so the same
 * component is correct in RTL and LTR.
 */

export type FieldSize = 'sm' | 'md' | 'lg';
export type FieldTone = 'default' | 'error' | 'success';

const CONTROL_BASE =
  'w-full rounded-control border bg-surface text-text placeholder:text-text-faint ' +
  'transition-[border-color,box-shadow,background-color] duration-[140ms] ease-[cubic-bezier(0.16,0.84,0.44,1)] ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ' +
  'focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:opacity-60';

const TONES: Record<FieldTone, string> = {
  default: 'border-line focus-visible:border-accent',
  error: 'border-danger focus-visible:border-danger focus-visible:ring-danger/30',
  success: 'border-success focus-visible:border-success',
};

const SIZES: Record<FieldSize, string> = {
  sm: 'h-8 text-2xs',
  md: 'h-9 text-sm',
  lg: 'h-11 text-base',
};

/** Padding for the icon / unit slots. Logical, so RTL mirrors for free. */
const SLOT_PAD = {
  none: 'px-3',
  start: 'ps-10 pe-3',
  end: 'ps-3 pe-10',
  both: 'ps-10 pe-10',
} as const;

export function Label({
  htmlFor,
  required,
  hint,
  className,
  children,
}: {
  htmlFor: string;
  required?: boolean;
  hint?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={cx('flex items-baseline justify-between gap-2 text-2xs font-bold text-text', className)}
    >
      <span>
        {children}
        {required && (
          <span className="text-danger" aria-hidden="true">
            {' *'}
          </span>
        )}
      </span>
      {hint && <span className="font-normal text-text-faint">{hint}</span>}
    </label>
  );
}

export function FieldShell({
  label,
  htmlFor,
  required,
  labelHint,
  error,
  description,
  className,
  children,
}: {
  label?: React.ReactNode;
  htmlFor: string;
  required?: boolean;
  labelHint?: React.ReactNode;
  error?: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const describedBy = description ? `${htmlFor}-desc` : undefined;
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {label && (
        <Label htmlFor={htmlFor} required={required} hint={labelHint}>
          {label}
        </Label>
      )}
      {children}
      {description && (
        <p id={describedBy} className="text-2xs leading-relaxed text-text-muted">
          {description}
        </p>
      )}
      {error && (
        <p id={`${htmlFor}-error`} role="alert" className="text-2xs font-bold leading-relaxed text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Wraps a control with inline start/end slots positioned logically. */
function SlotWrapper({
  start,
  end,
  children,
}: {
  start?: React.ReactNode;
  end?: React.ReactNode;
  children: React.ReactNode;
}) {
  if (!start && !end) return <>{children}</>;
  return (
    <div className="relative flex items-center">
      {start && (
        <span className="pointer-events-none absolute inset-y-0 start-0 grid w-10 place-items-center text-text-faint">
          {start}
        </span>
      )}
      {children}
      {end && (
        <span className="pointer-events-none absolute inset-y-0 end-0 grid w-10 place-items-center text-2xs font-bold text-text-muted">
          {end}
        </span>
      )}
    </div>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: React.ReactNode;
  error?: React.ReactNode;
  description?: React.ReactNode;
  labelHint?: React.ReactNode;
  required?: boolean;
  controlSize?: FieldSize;
  tone?: FieldTone;
  startIcon?: React.ReactNode;
  /** Persian unit label such as `گرم` or `تومان` — always at the inline end. */
  suffix?: React.ReactNode;
  wrapperClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    error,
    description,
    labelHint,
    required,
    controlSize = 'md',
    tone,
    startIcon,
    suffix,
    className,
    wrapperClassName,
    id,
    ...rest
  },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const resolvedTone: FieldTone = error ? 'error' : (tone ?? 'default');
  const slot = startIcon && suffix ? 'both' : startIcon ? 'start' : suffix ? 'end' : 'none';

  return (
    <FieldShell
      label={label}
      htmlFor={fieldId}
      required={required}
      labelHint={labelHint}
      error={error}
      description={description}
      className={wrapperClassName}
    >
      <SlotWrapper start={startIcon} end={suffix}>
        <input
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [error ? `${fieldId}-error` : null, description ? `${fieldId}-desc` : null]
              .filter(Boolean)
              .join(' ') || undefined
          }
          className={cx(
            CONTROL_BASE,
            TONES[resolvedTone],
            SIZES[controlSize],
            SLOT_PAD[slot],
            rest.inputMode === 'numeric' && 'tnum',
            className,
          )}
          {...rest}
        />
      </SlotWrapper>
    </FieldShell>
  );
});

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: React.ReactNode;
  error?: React.ReactNode;
  description?: React.ReactNode;
  required?: boolean;
  controlSize?: FieldSize;
  wrapperClassName?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, description, required, controlSize = 'md', className, wrapperClassName, id, children, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell
      label={label}
      htmlFor={fieldId}
      required={required}
      error={error}
      description={description}
      className={wrapperClassName}
    >
      <div className="relative">
        <select
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={error ? true : undefined}
          className={cx(
            CONTROL_BASE,
            TONES[error ? 'error' : 'default'],
            SIZES[controlSize],
            'appearance-none ps-3 pe-9',
            className,
          )}
          {...rest}
        >
          {children}
        </select>
        <svg
          className="pointer-events-none absolute inset-y-0 end-3 my-auto h-4 w-4 text-text-muted"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </FieldShell>
  );
});

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: React.ReactNode;
  error?: React.ReactNode;
  description?: React.ReactNode;
  required?: boolean;
  wrapperClassName?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, description, required, className, wrapperClassName, id, rows = 4, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell
      label={label}
      htmlFor={fieldId}
      required={required}
      error={error}
      description={description}
      className={wrapperClassName}
    >
      <textarea
        ref={ref}
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        className={cx(CONTROL_BASE, TONES[error ? 'error' : 'default'], 'min-h-20 resize-y px-3 py-2 text-sm', className)}
        {...rest}
      />
    </FieldShell>
  );
});

export function Checkbox({
  label,
  id,
  className,
  ...rest
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: React.ReactNode }) {
  const autoId = useId();
  const boxId = id ?? autoId;
  return (
    <label
      htmlFor={boxId}
      className={cx('inline-flex cursor-pointer items-center gap-2 text-sm text-text', className)}
    >
      <input
        id={boxId}
        type="checkbox"
        className="h-4 w-4 shrink-0 cursor-pointer rounded-[4px] border border-line-strong bg-surface accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
        {...rest}
      />
      <span>{label}</span>
    </label>
  );
}
