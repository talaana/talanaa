import React, { useState, useEffect } from 'react';
import { admin } from '../api';
import { Receipt, Search, Eye, Check } from 'lucide-react';
import { formatToman } from '../../utils';
import { toUserError } from '../../lib/errors';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  StatCard,
  StatusPill,
  TableToolbar,
  type BadgeTone,
  type Column,
} from '../../components/ui';
import DocumentPreview from '../components/DocumentPreview';

interface Bill {
  id: number;
  tenant_id: number;
  contact_id: number;
  type: 'payable' | 'receivable';
  status: 'pending' | 'paid' | 'issued' | 'overdue' | 'partial';
  description: string;
  amount: number;
  paid_amount: number;
  due_date: string;
  paid_at: string | null;
  reference: string;
  contact?: { id: number; name: string; phone: string; type: string };
}

const statusLabels: Record<string, string> = {
  pending: 'در انتظار',
  paid: 'پرداخت شده',
  issued: 'صادر شده',
  overdue: 'سررسید گذشته',
  partial: 'پرداخت جزئی',
};

const statusTones: Record<string, BadgeTone> = {
  pending: 'warning',
  paid: 'success',
  issued: 'info',
  overdue: 'danger',
  partial: 'info',
};

const typeLabels: Record<string, string> = {
  payable: 'پرداختنی',
  receivable: 'دریافتنی',
};

const BILL_PAYMENT_FORM_ID = 'admin-bill-payment-form';

export default function AdminBills() {
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [payError, setPayError] = useState('');
  const [showPay, setShowPay] = useState<Bill | null>(null);
  const [selectedBill, setSelectedBill] = useState<Bill | null>(null);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterType, setFilterType] = useState('');
  const [search, setSearch] = useState('');
  const [stats, setStats] = useState<{ total_payable: number; total_receivable: number }>({ total_payable: 0, total_receivable: 0 });

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const params: Record<string, string> = {};
      if (filterStatus) params.status = filterStatus;
      if (filterType) params.type = filterType;
      const data = await admin.bills.list(params);
      setBills(data.data || []);
      if (data.additional) setStats(data.additional);
    } catch (error) {
      setLoadError(toUserError(error, 'بارگذاری اسناد مالی انجام نشد.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [filterStatus, filterType]);

  const handlePay = async (amount: number) => {
    if (!showPay) return;
    setPayError('');
    try {
      await admin.bills.pay(showPay.id, { amount });
      setShowPay(null);
      load();
    } catch (error) {
      setPayError(toUserError(error, 'پرداخت سند انجام نشد.'));
    }
  };

  const filtered = bills.filter(bill => {
    if (search) {
      return bill.description.includes(search) ||
        bill.reference.includes(search) ||
        bill.contact?.name.includes(search);
    }
    return true;
  });

  const columns: Column<Bill>[] = [
    {
      key: 'type',
      header: 'نوع',
      render: bill => (
        <Badge tone={bill.type === 'payable' ? 'danger' : 'success'} size="sm">
          {typeLabels[bill.type]}
        </Badge>
      ),
    },
    {
      key: 'description',
      header: 'توضیحات',
      render: bill => (
        <div className="min-w-48">
          <p className="font-bold text-text-strong">{bill.description}</p>
          {bill.reference && <p className="mt-0.5 text-2xs text-text-muted">{bill.reference}</p>}
        </div>
      ),
    },
    { key: 'contact', header: 'مخاطب', render: bill => bill.contact?.name || '—' },
    {
      key: 'amount',
      header: 'مبلغ',
      numeric: true,
      align: 'end',
      render: bill => <span className="font-bold text-text-strong">{formatToman(bill.amount)}</span>,
    },
    {
      key: 'paid_amount',
      header: 'پرداخت شده',
      numeric: true,
      align: 'end',
      render: bill => <span className="text-success-ink">{formatToman(bill.paid_amount || 0)}</span>,
    },
    {
      key: 'status',
      header: 'وضعیت',
      render: bill => <StatusPill label={statusLabels[bill.status] || bill.status} tone={statusTones[bill.status] || 'neutral'} />,
    },
    { key: 'due_date', header: 'سررسید', render: bill => bill.due_date?.slice(0, 10) || '—' },
    {
      key: 'actions',
      header: 'عملیات',
      className: 'whitespace-nowrap',
      render: bill => (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`مشاهده سند ${bill.description}`}
            onClick={() => setSelectedBill(bill)}
            className="min-h-11 sm:min-h-0"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            <span className="sm:sr-only">مشاهده</span>
          </Button>
          {bill.status !== 'paid' && (
            <Button
              variant="soft"
              size="sm"
              onClick={() => { setPayError(''); setShowPay(bill); }}
              className="min-h-11 sm:min-h-0"
            >
              پرداخت
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-text-strong">اسناد مالی</h2>
        <p className="mt-1 text-sm text-text-muted">مدیریت پرداخت‌ها و دریافت‌ها</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:gap-4">
        <StatCard label="کل پرداختنی" value={formatToman(stats.total_payable)} hint="تومان" tone="danger" />
        <StatCard label="کل دریافتنی" value={formatToman(stats.total_receivable)} hint="تومان" tone="success" />
      </div>

      <Card padding="none" className="overflow-hidden">
        <TableToolbar
          search={
            <Input
              label="جستجوی سند"
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="توضیحات، مرجع یا مخاطب"
              startIcon={<Search className="h-4 w-4" aria-hidden="true" />}
            />
          }
          filters={
            <>
              <Select label="نوع سند" value={filterType} onChange={event => setFilterType(event.target.value)} controlSize="lg">
                <option value="">همه انواع</option>
                <option value="payable">پرداختنی</option>
                <option value="receivable">دریافتنی</option>
              </Select>
              <Select label="وضعیت سند" value={filterStatus} onChange={event => setFilterStatus(event.target.value)} controlSize="lg">
                <option value="">همه وضعیت‌ها</option>
                <option value="pending">در انتظار</option>
                <option value="partial">پرداخت جزئی</option>
                <option value="paid">پرداخت شده</option>
                <option value="issued">صادر شده</option>
                <option value="overdue">سررسید گذشته</option>
              </Select>
            </>
          }
        />

        {loading ? (
          <LoadingState label="در حال بارگذاری اسناد مالی…" />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={load} className="m-4" />
        ) : (
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={bill => bill.id}
            caption="فهرست اسناد مالی"
            empty={
              <EmptyState
                icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
                title={search || filterStatus || filterType ? 'سندی با این فیلترها پیدا نشد' : 'سندی ثبت نشده'}
                description={search || filterStatus || filterType ? 'عبارت جستجو یا فیلترها را تغییر دهید.' : 'اسناد پرداخت و دریافت پس از ثبت در این بخش نمایش داده می‌شوند.'}
              />
            }
          />
        )}
      </Card>

      {showPay && (
        <PayModal
          bill={showPay}
          error={payError}
          onClose={() => { setShowPay(null); setPayError(''); }}
          onPay={handlePay}
        />
      )}

      {selectedBill && (
        <DocumentPreview
          kind="bill"
          document={selectedBill}
          onClose={() => setSelectedBill(null)}
        />
      )}
    </div>
  );
}

function PayModal({ bill, error, onClose, onPay }: { bill: Bill; error: string; onClose: () => void; onPay: (amount: number) => Promise<void> }) {
  const remaining = bill.amount - (bill.paid_amount || 0);
  const [amount, setAmount] = useState(remaining.toString());
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await onPay(parseInt(amount) || 0);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={saving ? () => {} : onClose}
      title="پرداخت سند"
      description="مبلغ پرداخت را برای این سند ثبت کنید."
      presentation="sheet"
      dismissable={!saving}
      footer={
        <>
          <Button variant="secondary" size="lg" onClick={onClose} disabled={saving}>انصراف</Button>
          <Button type="submit" form={BILL_PAYMENT_FORM_ID} size="lg" loading={saving}>
            <Check className="h-4 w-4" aria-hidden="true" />
            پرداخت
          </Button>
        </>
      }
    >
      <form id={BILL_PAYMENT_FORM_ID} onSubmit={handleSubmit} className="space-y-4">
        <dl className="space-y-3 rounded-card border border-line-soft bg-surface-subtle p-4 text-sm">
          <div className="flex items-start justify-between gap-3">
            <dt className="text-text-muted">توضیحات</dt>
            <dd className="text-end font-bold text-text-strong">{bill.description}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-text-muted">نوع</dt>
            <dd><Badge tone={bill.type === 'payable' ? 'danger' : 'success'} size="sm">{typeLabels[bill.type]}</Badge></dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-text-muted">مبلغ کل</dt>
            <dd className="font-bold text-text-strong tnum">{formatToman(bill.amount)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-text-muted">پرداخت شده</dt>
            <dd className="font-bold text-success-ink tnum">{formatToman(bill.paid_amount || 0)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
            <dt className="text-text-muted">باقی‌مانده</dt>
            <dd className="font-extrabold text-accent-ink tnum">{formatToman(remaining)}</dd>
          </div>
        </dl>

        <Input
          label="مبلغ پرداخت (تومان)"
          type="number"
          value={amount}
          onChange={event => setAmount(event.target.value)}
          controlSize="lg"
          data-autofocus
        />

        {error && <ErrorState title="پرداخت انجام نشد" message={error} />}
      </form>
    </Dialog>
  );
}
