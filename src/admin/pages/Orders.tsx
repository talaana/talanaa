import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { admin } from '../api';
import { Search, ArrowRight, ShoppingBag, FileText } from 'lucide-react';
import { toPersianDigits, formatToman } from '../../utils';
import { toUserError } from '../../lib/errors';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  StatusPill,
  type BadgeTone,
  type Column,
  type SortState,
} from '../../components/ui';

interface Order {
  id: number;
  type: string;
  title: string;
  date: string;
  status: string;
  amount_toman: number;
  weight_grams: number | null;
  invoice_id: number | null;
  user?: { id: number; name: string; phone: string };
}

interface Props { onClose?: () => void; }

type SortField = 'id' | 'title' | 'type' | 'amount_toman' | 'status' | 'date';

const statusLabels: Record<string, string> = {
  pending: 'در انتظار',
  completed: 'تکمیل شده',
  cancelled: 'لغو شده',
  failed: 'ناموفق',
};

const statusTones: Record<string, BadgeTone> = {
  pending: 'warning',
  completed: 'success',
  cancelled: 'danger',
  failed: 'neutral',
};

export default function AdminOrders({ onClose }: Props) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortState>({ key: 'date', dir: 'desc' });

  const sortField = (sort?.key || 'date') as SortField;
  const sortDir = sort?.dir || 'desc';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await admin.orders.list({ search, sort: sortField, direction: sortDir });
      setOrders(Array.isArray(data) ? data : data.data || []);
    } catch (err) {
      setError(toUserError(err));
    } finally {
      setLoading(false);
    }
  }, [search, sortField, sortDir]);

  useEffect(() => { load(); }, [load]);

  const sortFn = (a: Order, b: Order) => {
    let va: any, vb: any;
    switch (sortField) {
      case 'id': va = a.id; vb = b.id; break;
      case 'title': va = a.title; vb = b.title; break;
      case 'type': va = a.type; vb = b.type; break;
      case 'amount_toman': va = a.amount_toman; vb = b.amount_toman; break;
      case 'status': va = a.status; vb = b.status; break;
      case 'date': va = a.date; vb = b.date; break;
      default: return 0;
    }
    if (va < vb) return sortDir === 'asc' ? -1 : 1;
    if (va > vb) return sortDir === 'asc' ? 1 : -1;
    return 0;
  };

  const filtered = useMemo(() => {
    let list = orders;
    if (search) {
      list = list.filter(order =>
        order.title.includes(search) ||
        order.type.includes(search) ||
        (order.user?.name || '').includes(search),
      );
    }
    return [...list].sort(sortFn);
  }, [orders, search, sortField, sortDir]);

  const columns: Column<Order>[] = [
    {
      key: 'id',
      header: '#',
      sortable: true,
      numeric: true,
      render: order => <span className="text-text-muted" dir="ltr">#{toPersianDigits(order.id)}</span>,
    },
    {
      key: 'title',
      header: 'عنوان',
      sortable: true,
      render: order => (
        <div>
          <p className="font-bold text-text-strong">{order.title}</p>
          {order.user && <p className="mt-0.5 text-2xs text-text-muted">{order.user.name || order.user.phone}</p>}
        </div>
      ),
    },
    {
      key: 'amount_toman',
      header: 'مبلغ',
      sortable: true,
      numeric: true,
      align: 'center',
      render: order => <span className="font-bold text-accent-ink">{formatToman(order.amount_toman)}</span>,
    },
    {
      key: 'status',
      header: 'وضعیت',
      sortable: true,
      align: 'center',
      render: order => (
        <StatusPill
          label={statusLabels[order.status] || order.status}
          tone={statusTones[order.status] || 'neutral'}
        />
      ),
    },
    {
      key: 'invoice',
      header: 'فاکتور',
      align: 'center',
      render: order => order.invoice_id
        ? <Badge tone="success" size="sm"><FileText className="h-3 w-3" aria-hidden="true" />دارد</Badge>
        : <span className="text-text-faint">—</span>,
    },
    {
      key: 'date',
      header: 'تاریخ',
      sortable: true,
      align: 'center',
      render: order => <span className="whitespace-nowrap text-text-muted">{new Date(order.date).toLocaleDateString('fa-IR')}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          {onClose && (
            <Button variant="ghost" size="sm" aria-label="بازگشت" onClick={onClose}>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Button>
          )}
          <div>
            <h2 className="text-xl font-extrabold text-text-strong">سفارشات</h2>
            <p className="mt-1 text-sm text-text-muted">مدیریت سفارشات مشتریان</p>
          </div>
        </div>
      </div>

      <Input
        label="جستجو در سفارشات"
        type="search"
        value={search}
        onChange={event => setSearch(event.target.value)}
        placeholder="عنوان، نوع سفارش یا نام مشتری"
        startIcon={<Search className="h-4 w-4" aria-hidden="true" />}
        wrapperClassName="max-w-md"
      />

      <Card padding="none" className="overflow-hidden">
        {loading ? (
          <LoadingState label="در حال بارگذاری سفارشات…" />
        ) : error ? (
          <ErrorState message={error} onRetry={load} className="m-4" />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-6 w-6" aria-hidden="true" />}
            title="سفارشی ثبت نشده"
            description="سفارشات جدید مشتریان در این بخش نمایش داده می‌شود."
          />
        ) : (
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={order => order.id}
            sort={sort}
            sortCycle="asc-desc"
            onSortChange={setSort}
            caption="فهرست سفارشات مشتریان"
          />
        )}
      </Card>
    </div>
  );
}
