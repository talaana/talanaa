import React from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';
import { cx } from '../../lib/cx';

/**
 * One table grammar for the whole back office: hairline row rules, a sticky
 * muted header, `text-start` alignment so RTL never inherits an LTR default,
 * tabular numerals on numeric columns, and sort state exposed as `aria-sort`
 * instead of only a colour change.
 */
export interface Column<T> {
  key: string;
  header: React.ReactNode;
  /** Cell renderer. Return a string/number for the default text treatment. */
  render: (row: T, index: number) => React.ReactNode;
  align?: 'start' | 'center' | 'end';
  /** Numeric columns get tabular figures and a nowrap treatment. */
  numeric?: boolean;
  sortable?: boolean;
  width?: string;
  className?: string;
  headerClassName?: string;
}

export type SortState = { key: string; dir: 'asc' | 'desc' } | null;

const ALIGN = { start: 'text-start', center: 'text-center', end: 'text-end' } as const;

export function DataTable<T extends { id?: string | number }>({
  columns,
  rows,
  rowKey,
  sort,
  onSortChange,
  sortCycle = 'asc-desc-none',
  onRowClick,
  density = 'md',
  caption,
  empty,
  loading = false,
  className,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string | number;
  sort?: SortState;
  onSortChange?: (next: SortState) => void;
  sortCycle?: 'asc-desc' | 'asc-desc-none';
  onRowClick?: (row: T, index: number) => void;
  density?: 'sm' | 'md';
  caption?: React.ReactNode;
  empty?: React.ReactNode;
  loading?: boolean;
  className?: string;
}) {
  const cellPad = density === 'sm' ? 'px-3 py-2' : 'px-3 py-2.5';

  const handleSort = (column: Column<T>) => {
    if (!column.sortable || !onSortChange) return;
    const next: SortState =
      sort?.key === column.key
        ? sortCycle === 'asc-desc' || sort.dir === 'asc'
          ? { key: column.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' }
          : null
        : { key: column.key, dir: 'asc' };
    onSortChange(next);
  };

  return (
    <div className={cx('w-full overflow-x-auto', className)}>
      <table className="w-full min-w-[36rem] border-collapse text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-line bg-surface-subtle">
            {columns.map((column) => {
              const isSorted = sort?.key === column.key;
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={isSorted ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  style={column.width ? { width: column.width } : undefined}
                  className={cx(
                    'whitespace-nowrap font-bold text-text-muted',
                    cellPad,
                    column.align ? ALIGN[column.align] : 'text-start',
                    column.headerClassName,
                  )}
                >
                  {column.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => handleSort(column)}
                      className={cx(
                        'inline-flex max-w-full items-center gap-1 rounded-[6px] px-1 py-0.5 text-2xs font-bold transition-colors',
                        'hover:bg-surface-sunken hover:text-text',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                        isSorted && 'text-accent-ink',
                      )}
                    >
                      <span className="truncate">{column.header}</span>
                      {isSorted &&
                        (sort!.dir === 'asc' ? (
                          <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                        ))}
                    </button>
                  ) : (
                    <span className="text-2xs">{column.header}</span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {loading
            ? Array.from({ length: 6 }).map((_, i) => (
                <tr key={`skeleton-${i}`}>
                  {columns.map((column) => (
                    <td key={column.key} className={cellPad}>
                      <span className="skeleton block h-4 w-full" />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row, index) => (
                <tr
                  key={rowKey(row, index)}
                  onClick={onRowClick ? () => onRowClick(row, index) : undefined}
                  className={cx(
                    'transition-colors',
                    onRowClick && 'cursor-pointer',
                    'hover:bg-accent-softer/60 focus-within:bg-accent-softer/60',
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cx(
                        cellPad,
                        column.align ? ALIGN[column.align] : 'text-start',
                        column.numeric && 'whitespace-nowrap tnum',
                        column.className,
                      )}
                    >
                      {column.render(row, index)}
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
      {!loading && rows.length === 0 && empty && (
        <div className="border-t border-line-soft">{empty}</div>
      )}
    </div>
  );
}

/** Toolbar row that sits above a table: search, filters, primary action. */
export function TableToolbar({
  search,
  filters,
  actions,
  className,
}: {
  search?: React.ReactNode;
  filters?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        'flex flex-wrap items-center gap-2 border-b border-line-soft px-3 py-2.5',
        className,
      )}
    >
      {search && <div className="w-full sm:w-64">{search}</div>}
      {filters && <div className="flex flex-wrap items-center gap-2">{filters}</div>}
      {actions && <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
