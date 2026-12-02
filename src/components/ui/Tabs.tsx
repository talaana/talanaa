import React, { useRef } from 'react';
import { cx } from '../../lib/cx';

/**
 * Segmented tabs with real tab semantics: roving tabindex, arrow keys that
 * follow the writing direction, and `aria-selected`.
 *
 * `dir` is read from the DOM so Home/End land on the visual first/last tab in
 * RTL, not the DOM first/last.
 */
export interface TabItem {
  id: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
}

export function Tabs({
  items,
  value,
  onChange,
  variant = 'segmented',
  size = 'md',
  className,
  'aria-label': ariaLabel,
}: {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  variant?: 'segmented' | 'underline';
  size?: 'sm' | 'md';
  className?: string;
  'aria-label': string;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  const enabledTabs = (): HTMLElement[] => {
    const list = listRef.current;
    return list ? Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]:not([disabled])')) : [];
  };

  const selectTab = (tab: HTMLElement | undefined) => {
    if (!tab) return;
    tab.focus();
    onChange(tab.dataset.tabId as string);
  };

  const move = (from: number, delta: number) => {
    const nodes = enabledTabs();
    if (!nodes.length) return;
    const current = nodes.findIndex((node) => node.dataset.tabIndex === String(from));
    const nextIndex = (Math.max(0, current) + delta + nodes.length) % nodes.length;
    selectTab(nodes[nextIndex]);
  };

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const rtl = getComputedStyle(listRef.current ?? document.documentElement).direction === 'rtl';
    const nextKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    const prevKey = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (event.key === nextKey) { event.preventDefault(); move(index, 1); }
    else if (event.key === prevKey) { event.preventDefault(); move(index, -1); }
    else if (event.key === 'Home') {
      event.preventDefault();
      selectTab(enabledTabs()[0]);
    } else if (event.key === 'End') {
      event.preventDefault();
      const nodes = enabledTabs();
      selectTab(nodes[nodes.length - 1]);
    }
  };

  const ITEM =
    'relative inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-bold ' +
    'transition-colors duration-[140ms] focus-visible:outline-none focus-visible:ring-2 ' +
    'focus-visible:ring-accent focus-visible:ring-offset-1 disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cx(
        'flex items-center gap-1',
        variant === 'segmented' && 'rounded-control border border-line bg-surface-sunken p-1',
        variant === 'underline' && 'border-b border-line',
        className,
      )}
    >
      {items.map((item, index) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            id={`tab-${item.id}`}
            aria-selected={selected}
            aria-controls={`tabpanel-${item.id}`}
            tabIndex={selected ? 0 : -1}
            disabled={item.disabled}
            data-tab-index={index}
            data-tab-id={item.id}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={cx(
              ITEM,
              size === 'sm' ? 'h-7 px-2.5 text-2xs' : 'h-8 px-3.5 text-sm',
              variant === 'segmented' &&
                (selected
                  ? 'rounded-[7px] bg-surface text-text shadow-raised'
                  : 'rounded-[7px] text-text-muted hover:text-text'),
              variant === 'underline' &&
                (selected
                  ? '-mb-px rounded-none border-b-2 border-accent text-accent-ink'
                  : '-mb-px rounded-none border-b-2 border-transparent text-text-muted hover:text-text'),
            )}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge != null && (
              <span className="ms-0.5 rounded-full bg-accent px-1.5 py-px text-[0.62rem] font-extrabold text-white tnum">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({
  id,
  active,
  children,
  className,
}: {
  id: string;
  active: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  if (!active) return null;
  return (
    <div role="tabpanel" id={`tabpanel-${id}`} aria-labelledby={`tab-${id}`} className={className}>
      {children}
    </div>
  );
}
