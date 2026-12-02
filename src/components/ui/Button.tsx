import React from 'react';
import { cx } from '../../lib/cx';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'soft'
  | 'ghost'
  | 'danger'
  | 'success'
  | 'ink';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

const BASE =
  'inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-control ' +
  'font-bold leading-none transition-[background-color,color,border-color,box-shadow,transform] ' +
  'duration-[140ms] ease-[cubic-bezier(0.16,0.84,0.44,1)] ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ' +
  'focus-visible:ring-offset-surface active:translate-y-px ' +
  'disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none';

const VARIANTS: Record<ButtonVariant, string> = {
  /* The only gold-on-white action in the product. One per view. */
  primary: 'bg-accent text-white shadow-raised hover:bg-accent-hover active:bg-accent-active',
  /* Everything that is not the primary action. */
  secondary: 'bg-surface text-text border border-line hover:bg-surface-subtle hover:border-line-strong',
  /* Brand-tinted, for repeated in-list actions and selected states. */
  soft: 'bg-accent-softer text-accent-ink hover:bg-accent-soft',
  ghost: 'text-text-muted hover:bg-surface-sunken hover:text-text',
  danger: 'bg-danger text-white shadow-raised hover:brightness-95 active:brightness-90',
  success: 'bg-success text-white shadow-raised hover:brightness-95 active:brightness-90',
  /* Chrome sitting on the dark superadmin surface. */
  ink: 'bg-white/10 text-white border border-white/15 hover:bg-white/20 focus-visible:ring-white focus-visible:ring-offset-surface-ink',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-2xs',
  md: 'h-9 px-3.5 text-sm',
  lg: 'h-11 px-5 text-base',
  xl: 'h-12 px-6 text-base',
};

/* Icon-only buttons grow square and drop their padding. */
const ICON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
  xl: 'h-12 w-12',
};

export interface ButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  loading?: boolean;
  /** Required for an icon-only button: the accessible name is not optional. */
  'aria-label': string;
  children?: never;
}

export interface ButtonWithChildrenProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  loading?: boolean;
  'aria-label'?: string;
  children: React.ReactNode;
}

export type ButtonPropsAny = ButtonProps | ButtonWithChildrenProps;

const Spinner = () => (
  <svg
    className="h-4 w-4 animate-spin"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

export const Button = React.forwardRef<HTMLButtonElement, ButtonPropsAny>(
  function Button(props, ref) {
    const {
      variant = 'primary',
      size = 'md',
      block = false,
      loading = false,
      className,
      disabled,
      children,
      type = 'button',
      ...rest
    } = props as ButtonWithChildrenProps;

    const hasLabel = children != null && String(children).trim() !== '';
    const isIconOnly = !hasLabel;

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cx(
          BASE,
          VARIANTS[variant],
          isIconOnly ? ICON_SIZES[size] : SIZES[size],
          block && 'w-full',
          className,
        )}
        {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)}
      >
        {loading && <Spinner />}
        {children}
      </button>
    );
  },
);

/**
 * A link that is visually a button. Used on the landing pages where the action
 * navigates instead of mutating.
 */
export function ButtonLink({
  href,
  variant = 'primary',
  size = 'md',
  block = false,
  className,
  children,
  ...rest
}: Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'className'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  className?: string;
}) {
  return (
    <a
      href={href}
      className={cx(
        BASE,
        VARIANTS[variant],
        SIZES[size],
        block && 'w-full',
        'no-underline',
        className,
      )}
      {...rest}
    >
      {children}
    </a>
  );
}
