import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { cx } from '../../lib/cx';
import { Button } from './Button';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal dialog: focus trap, Escape to dismiss, focus restore, scroll lock, and
 * a bottom sheet on narrow viewports. The scrim is `bg-slate-950/50` rather
 * than pure black so gold surfaces do not shift hue against it.
 */
export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  /** `sheet` slides from the inline bottom on mobile; `center` stays centred. */
  presentation?: 'center' | 'sheet';
  closeLabel?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tone?: 'surface' | 'ink';
  dismissable?: boolean;
}

const SIZES = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
} as const;

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  presentation = 'center',
  closeLabel = 'بستن',
  size = 'md',
  tone = 'surface',
  dismissable = true,
}: DialogProps) {
  const rawId = useId();
  const titleId = `dlg-${rawId}-title`;
  const descId = `dlg-${rawId}-desc`;
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';

    // Move focus after paint so the panel exists.
    const raf = requestAnimationFrame(() => {
      const target =
        panelRef.current?.querySelector<HTMLElement>('[data-autofocus]') ??
        panelRef.current?.querySelector<HTMLElement>(FOCUSABLE) ??
        panelRef.current;
      target?.focus({ preventScroll: true });
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissable) {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const nodes: HTMLElement[] = [];
      panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE).forEach((node) => {
        if (node.offsetParent !== null || node === document.activeElement) nodes.push(node);
      });
      if (!nodes.length) {
        event.preventDefault();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey && (active === first || !panelRef.current?.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = overflow;
      restoreRef.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose, dismissable]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="presentation"
    >
      <div
        className="absolute inset-0 bg-slate-950/50 animate-fade-in"
        onClick={dismissable ? onClose : undefined}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cx(
          'relative flex max-h-[92vh] w-full flex-col overflow-hidden border shadow-overlay outline-none',
          tone === 'ink' ? 'border-line-ink bg-surface-ink text-white' : 'border-line bg-surface text-text',
          SIZES[size],
          presentation === 'sheet'
            ? 'rounded-t-overlay animate-slide-up sm:rounded-overlay sm:animate-fade-in'
            : 'rounded-overlay animate-fade-in',
        )}
      >
        <div className={cx('flex items-start justify-between gap-3 border-b px-4 py-3', tone === 'ink' ? 'border-line-ink' : 'border-line-soft')}>
          <div className="min-w-0">
            <h2 id={titleId} className={cx('text-base font-bold', tone === 'ink' ? 'text-white' : 'text-text-strong')}>
              {title}
            </h2>
            {description && (
              <p id={descId} className={cx('mt-0.5 text-2xs leading-relaxed', tone === 'ink' ? 'text-text-ink-muted' : 'text-text-muted')}>
                {description}
              </p>
            )}
          </div>
          <Button variant={tone === 'ink' ? 'ink' : 'ghost'} size="sm" aria-label={closeLabel} onClick={onClose} disabled={!dismissable}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>

        {footer && (
          <div className={cx('flex flex-wrap items-center justify-end gap-2 border-t px-4 py-3', tone === 'ink' ? 'border-line-ink bg-surface-ink-raised' : 'border-line-soft bg-surface-subtle')}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Destructive confirmation. Defaults match the existing ConfirmDialog contract
 * so pages can swap in without re-deriving the copy.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'تأیید',
  cancelLabel = 'انصراف',
  tone = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: React.ReactNode;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={loading ? () => {} : onCancel}
      dismissable={!loading}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={tone} onClick={onConfirm} loading={loading} data-autofocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-text">{message}</p>
    </Dialog>
  );
}
