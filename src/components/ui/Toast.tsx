import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { cx } from '../../lib/cx';

/**
 * Toasts anchor to the inline-end edge (visual left in RTL) and stack upward,
 * so they never cover the primary action a user just pressed. Announced
 * through a live region: `role="status"` for info/success, `role="alert"` for
 * warning/danger.
 */
export type ToastTone = 'success' | 'info' | 'warning' | 'danger';

export interface ToastRecord {
  id: number;
  message: React.ReactNode;
  tone: ToastTone;
  duration: number;
}

interface ToastApi {
  push: (message: React.ReactNode, tone?: ToastTone, duration?: number) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const TONE_META: Record<ToastTone, { icon: typeof Info; ring: string; ink: string; role: 'status' | 'alert' }> = {
  success: { icon: CheckCircle2, ring: 'border-success-line bg-success-soft', ink: 'text-success-ink', role: 'status' },
  info: { icon: Info, ring: 'border-info-line bg-info-soft', ink: 'text-info-ink', role: 'status' },
  warning: { icon: AlertTriangle, ring: 'border-warning-line bg-warning-soft', ink: 'text-warning-ink', role: 'alert' },
  danger: { icon: XCircle, ring: 'border-danger-line bg-danger-soft', ink: 'text-danger-ink', role: 'alert' },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastRecord[]>([]);
  const seq = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (message: React.ReactNode, tone: ToastTone = 'info', duration = tone === 'danger' ? 6000 : 3800) => {
      const id = ++seq.current;
      setItems((prev) => [...prev.slice(-2), { id, message, tone, duration }]);
      if (duration > 0) {
        timers.current.set(id, setTimeout(() => dismiss(id), duration));
      }
      return id;
    },
    [dismiss],
  );

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((t) => clearTimeout(t));
      map.clear();
    };
  }, []);

  const api = useMemo(() => ({ push, dismiss }), [push, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 start-4 z-[300] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2"
        aria-live="polite"
        aria-relevant="additions text"
      >
        {items.map((toast) => {
          const meta = TONE_META[toast.tone];
          const Icon = meta.icon;
          return (
            <div
              key={toast.id}
              role={meta.role}
              className={cx(
                'pointer-events-auto flex items-start gap-2.5 rounded-card border px-3 py-2.5 shadow-float animate-slide-up',
                meta.ring,
              )}
            >
              <Icon className={cx('mt-px h-4 w-4 shrink-0', meta.ink)} aria-hidden="true" />
              <p className={cx('min-w-0 flex-1 text-sm font-bold leading-relaxed', meta.ink)}>
                {toast.message}
              </p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="بستن پیام"
                className={cx(
                  'shrink-0 rounded-[6px] p-1 transition-colors hover:bg-black/5',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  meta.ink,
                )}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // Surfaces mounted outside the provider must not crash; the old code just
    // passed `onToast={() => {}}`, which silently dropped every message.
    return { push: () => 0, dismiss: () => {} };
  }
  return ctx;
}
