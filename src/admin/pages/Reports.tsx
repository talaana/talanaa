import React, { useState, useEffect } from 'react';
import { admin } from '../api';
import { BarChart3, TrendingUp, Package, FileText, Calendar } from 'lucide-react';
import { formatToman, toPersianDigits, formatGram } from '../../utils';
import { toUserError } from '../../lib/errors';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  StatCard,
  TabPanel,
  Tabs,
  type Column,
} from '../../components/ui';

type Tab = 'balance' | 'profit' | 'inventory' | 'transactions';

interface BalanceSheet {
  assets: {
    gold_grams: number;
    gold_value_toman: number;
    silver_grams: number;
    silver_value_toman: number;
    cash_toman: number;
    total_assets_toman: number;
  };
  rates: {
    gold_18k_per_gram: number;
    silver_999_per_gram: number;
  };
  trading: {
    total_purchases_toman: number;
    total_sales_toman: number;
    total_profit_toman: number;
    total_transactions: number;
  };
}

interface ProfitLoss {
  period: { from: string; to: string };
  summary: {
    total_income_toman: number;
    total_expense_toman: number;
    net_toman: number;
  };
  by_type: Array<{
    type: string;
    total_toman: number;
    transactions: number;
  }>;
}

interface Inventory {
  total_gold_grams: number;
  total_silver_grams: number;
  cash_toman: number;
  by_form: Array<{
    id: number;
    slug: string;
    name: string;
    metal: string;
    purity: number;
    estimated_grams: number;
    price_per_gram: number;
    estimated_value_toman: number;
  }>;
}

interface Transactions {
  accounting_entries: Array<{
    id: number;
    type: 'income' | 'expense';
    category: string;
    description: string;
    amount: number;
    balance_after: number;
    entry_date: string;
    user?: { name: string };
  }>;
}

const metalLabels: Record<string, string> = {
  gold: 'طلا',
  silver: 'نقره',
};

const tabItems = [
  { id: 'balance', label: 'ترازنامه', icon: <BarChart3 className="h-4 w-4" aria-hidden="true" /> },
  { id: 'profit', label: 'سود و زیان', icon: <TrendingUp className="h-4 w-4" aria-hidden="true" /> },
  { id: 'inventory', label: 'موجودی', icon: <Package className="h-4 w-4" aria-hidden="true" /> },
  { id: 'transactions', label: 'تراکنش‌ها', icon: <FileText className="h-4 w-4" aria-hidden="true" /> },
];

const emptyErrors: Record<Tab, string> = {
  balance: '',
  profit: '',
  inventory: '',
  transactions: '',
};

export default function AdminReports() {
  const [tab, setTab] = useState<Tab>('balance');
  const [balance, setBalance] = useState<BalanceSheet | null>(null);
  const [profit, setProfit] = useState<ProfitLoss | null>(null);
  const [inventory, setInventory] = useState<Inventory | null>(null);
  const [transactions, setTransactions] = useState<Transactions | null>(null);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<Tab, string>>(emptyErrors);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    if (tab === 'balance' && !balance) loadBalance();
    if (tab === 'profit' && !profit) loadProfit();
    if (tab === 'inventory' && !inventory) loadInventory();
    if (tab === 'transactions' && !transactions) loadTransactions();
  }, [tab]);

  const loadBalance = async () => {
    setLoading(true);
    setErrors(current => ({ ...current, balance: '' }));
    try {
      const data = await admin.reports.balanceSheet();
      setBalance(data);
    } catch (error) {
      setErrors(current => ({ ...current, balance: toUserError(error, 'بارگذاری ترازنامه انجام نشد.') }));
    } finally {
      setLoading(false);
    }
  };

  const loadProfit = async () => {
    setLoading(true);
    setErrors(current => ({ ...current, profit: '' }));
    try {
      const params: Record<string, string> = {};
      if (dateFrom) params.from = dateFrom;
      if (dateTo) params.to = dateTo;
      const data = await admin.reports.profitLoss(params);
      setProfit(data);
    } catch (error) {
      setErrors(current => ({ ...current, profit: toUserError(error, 'بارگذاری گزارش سود و زیان انجام نشد.') }));
    } finally {
      setLoading(false);
    }
  };

  const loadInventory = async () => {
    setLoading(true);
    setErrors(current => ({ ...current, inventory: '' }));
    try {
      const data = await admin.reports.inventory();
      setInventory(data);
    } catch (error) {
      setErrors(current => ({ ...current, inventory: toUserError(error, 'بارگذاری گزارش موجودی انجام نشد.') }));
    } finally {
      setLoading(false);
    }
  };

  const loadTransactions = async () => {
    setLoading(true);
    setErrors(current => ({ ...current, transactions: '' }));
    try {
      const data = await admin.reports.transactions({ limit: '50' });
      setTransactions(data);
    } catch (error) {
      setErrors(current => ({ ...current, transactions: toUserError(error, 'بارگذاری تراکنش‌ها انجام نشد.') }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-text-strong">گزارشات مالی</h2>
        <p className="mt-1 text-sm text-text-muted">تحلیل عملکرد و وضعیت مالی</p>
      </div>

      <Tabs
        items={tabItems}
        value={tab}
        onChange={value => setTab(value as Tab)}
        variant="underline"
        aria-label="گزارشات مالی"
        className="max-w-full overflow-x-auto"
      />

      <TabPanel id="balance" active={tab === 'balance'}>
        {loading ? (
          <LoadingState label="در حال بارگذاری ترازنامه…" />
        ) : errors.balance ? (
          <ErrorState message={errors.balance} onRetry={loadBalance} />
        ) : balance ? (
          <BalanceSheetView data={balance} />
        ) : null}
      </TabPanel>

      <TabPanel id="profit" active={tab === 'profit'}>
        {loading ? (
          <LoadingState label="در حال بارگذاری سود و زیان…" />
        ) : errors.profit ? (
          <ErrorState message={errors.profit} onRetry={loadProfit} />
        ) : profit ? (
          <ProfitLossView
            data={profit}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFrom={setDateFrom}
            onDateTo={setDateTo}
            onReload={() => { setProfit(null); loadProfit(); }}
          />
        ) : null}
      </TabPanel>

      <TabPanel id="inventory" active={tab === 'inventory'}>
        {loading ? (
          <LoadingState label="در حال بارگذاری موجودی…" />
        ) : errors.inventory ? (
          <ErrorState message={errors.inventory} onRetry={loadInventory} />
        ) : inventory ? (
          <InventoryView data={inventory} />
        ) : null}
      </TabPanel>

      <TabPanel id="transactions" active={tab === 'transactions'}>
        {loading ? (
          <LoadingState label="در حال بارگذاری تراکنش‌ها…" />
        ) : errors.transactions ? (
          <ErrorState message={errors.transactions} onRetry={loadTransactions} />
        ) : transactions ? (
          <TransactionsView data={transactions} />
        ) : null}
      </TabPanel>
    </div>
  );
}

function BalanceSheetView({ data }: { data: BalanceSheet }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard label="موجودی طلا" value={`${formatGram(data.assets.gold_grams)} گرم`} hint={`${formatToman(data.assets.gold_value_toman)} تومان`} tone="accent" />
        <StatCard label="موجودی نقره" value={`${formatGram(data.assets.silver_grams)} گرم`} hint={`${formatToman(data.assets.silver_value_toman)} تومان`} />
        <StatCard label="موجودی نقدی" value={`${formatToman(data.assets.cash_toman)} تومان`} tone="success" />
      </div>

      <Card padding="none">
        <CardHeader title="قیمت‌های روز" description="قیمت هر گرم فلز" icon={<Calendar className="h-4 w-4" aria-hidden="true" />} />
        <dl className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
          <div>
            <dt className="text-2xs text-text-muted">طلای ۱۸ عیار (هر گرم)</dt>
            <dd className="mt-1 text-lg font-extrabold text-text-strong tnum">{formatToman(data.rates.gold_18k_per_gram)} تومان</dd>
          </div>
          <div>
            <dt className="text-2xs text-text-muted">نقره ۹۹۹ (هر گرم)</dt>
            <dd className="mt-1 text-lg font-extrabold text-text-strong tnum">{formatToman(data.rates.silver_999_per_gram)} تومان</dd>
          </div>
        </dl>
      </Card>

      <Card padding="none">
        <CardHeader title="خلاصه معاملات" description="مجموع خرید، فروش و سود خالص" icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />} />
        <div className="grid grid-cols-2 gap-4 p-4 md:grid-cols-4">
          <div>
            <p className="text-2xs text-text-muted">کل خریدها</p>
            <p className="mt-1 text-sm font-extrabold text-danger-ink tnum">{formatToman(data.trading.total_purchases_toman)}</p>
          </div>
          <div>
            <p className="text-2xs text-text-muted">کل فروش‌ها</p>
            <p className="mt-1 text-sm font-extrabold text-success-ink tnum">{formatToman(data.trading.total_sales_toman)}</p>
          </div>
          <div>
            <p className="text-2xs text-text-muted">سود خالص</p>
            <p className="mt-1 text-sm font-extrabold text-accent-ink tnum">{formatToman(data.trading.total_profit_toman)}</p>
          </div>
          <div>
            <p className="text-2xs text-text-muted">تعداد تراکنش</p>
            <p className="mt-1 text-sm font-extrabold text-text-strong tnum">{toPersianDigits(data.trading.total_transactions)}</p>
          </div>
        </div>
      </Card>

      <StatCard label="ارزش کل دارایی‌ها" value={`${formatToman(data.assets.total_assets_toman)} تومان`} tone="accent" />
    </div>
  );
}

function ProfitLossView({ data, dateFrom, dateTo, onDateFrom, onDateTo, onReload }: { data: ProfitLoss; dateFrom: string; dateTo: string; onDateFrom: (value: string) => void; onDateTo: (value: string) => void; onReload: () => void }) {
  const rows = (data.by_type || []).map((item, index) => ({ ...item, id: index }));
  const columns: Column<(typeof rows)[number]>[] = [
    {
      key: 'type',
      header: 'نوع',
      render: item => item.type === 'sale' ? 'فروش' : item.type === 'purchase' ? 'خرید' : item.type,
    },
    {
      key: 'total_toman',
      header: 'مبلغ کل',
      numeric: true,
      align: 'end',
      render: item => <span className="font-bold text-text-strong">{formatToman(item.total_toman)}</span>,
    },
    {
      key: 'transactions',
      header: 'تعداد',
      numeric: true,
      align: 'end',
      render: item => toPersianDigits(item.transactions),
    },
  ];

  return (
    <div className="space-y-4">
      <Card padding="none">
        <CardHeader title="بازه زمانی" description="گزارش را برای بازه دلخواه بروزرسانی کنید." icon={<Calendar className="h-4 w-4" aria-hidden="true" />} />
        <div className="space-y-4 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input id="profit-date-from" label="از تاریخ" type="date" value={dateFrom} onChange={event => onDateFrom(event.target.value)} controlSize="lg" />
            <Input id="profit-date-to" label="تا تاریخ" type="date" value={dateTo} onChange={event => onDateTo(event.target.value)} controlSize="lg" />
          </div>
          <Button size="lg" onClick={onReload}>اعمال فیلتر</Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard label="کل درآمد" value={`${formatToman(data.summary.total_income_toman)} تومان`} tone="success" />
        <StatCard label="کل هزینه" value={`${formatToman(data.summary.total_expense_toman)} تومان`} tone="danger" />
        <StatCard label="سود/زیان خالص" value={`${formatToman(data.summary.net_toman)} تومان`} tone={data.summary.net_toman >= 0 ? 'success' : 'danger'} />
      </div>

      <Card padding="none">
        <CardHeader title="تفکیک بر اساس نوع" description="مجموع مبلغ و تعداد معاملات" />
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={item => item.id}
          caption="تفکیک سود و زیان بر اساس نوع"
          empty={<EmptyState title="داده‌ای برای این بازه ثبت نشده" description="بازه زمانی دیگری را انتخاب کنید." />}
        />
      </Card>
    </div>
  );
}

function InventoryView({ data }: { data: Inventory }) {
  const columns: Column<Inventory['by_form'][number]>[] = [
    { key: 'name', header: 'نام', render: form => <span className="font-bold text-text-strong">{form.name}</span> },
    { key: 'metal', header: 'فلز', render: form => metalLabels[form.metal] || form.metal },
    { key: 'purity', header: 'عیار', numeric: true, align: 'end', render: form => toPersianDigits(form.purity) },
    { key: 'estimated_grams', header: 'وزن تخمینی', numeric: true, align: 'end', render: form => `${formatGram(form.estimated_grams)} گرم` },
    { key: 'price_per_gram', header: 'قیمت/گرم', numeric: true, align: 'end', render: form => formatToman(form.price_per_gram) },
    {
      key: 'estimated_value_toman',
      header: 'ارزش کل',
      numeric: true,
      align: 'end',
      render: form => <span className="font-bold text-accent-ink">{formatToman(form.estimated_value_toman)}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard label="کل طلای موجود" value={`${formatGram(data.total_gold_grams)} گرم`} tone="accent" />
        <StatCard label="کل نقره موجود" value={`${formatGram(data.total_silver_grams)} گرم`} />
        <StatCard label="موجودی نقدی" value={`${formatToman(data.cash_toman)} تومان`} tone="success" />
      </div>

      <Card padding="none">
        <CardHeader title="تفکیک بر اساس نوع فلز" description="وزن و ارزش تخمینی موجودی" icon={<Package className="h-4 w-4" aria-hidden="true" />} />
        <DataTable
          columns={columns}
          rows={data.by_form}
          rowKey={form => form.id}
          caption="تفکیک موجودی بر اساس نوع فلز"
          empty={<EmptyState title="تفکیک موجودی ثبت نشده" description="پس از ثبت موجودی، جزئیات آن در این بخش نمایش داده می‌شود." />}
        />
      </Card>
    </div>
  );
}

function TransactionsView({ data }: { data: Transactions }) {
  const columns: Column<Transactions['accounting_entries'][number]>[] = [
    {
      key: 'type',
      header: 'نوع',
      render: entry => <Badge tone={entry.type === 'income' ? 'success' : 'danger'} size="sm">{entry.type === 'income' ? 'درآمد' : 'هزینه'}</Badge>,
    },
    { key: 'description', header: 'توضیحات', render: entry => entry.description },
    {
      key: 'amount',
      header: 'مبلغ',
      numeric: true,
      align: 'end',
      render: entry => <span className="font-bold text-text-strong">{formatToman(entry.amount)}</span>,
    },
    { key: 'balance_after', header: 'مانده', numeric: true, align: 'end', render: entry => formatToman(entry.balance_after) },
    { key: 'user', header: 'کاربر', render: entry => entry.user?.name || '—' },
    { key: 'entry_date', header: 'تاریخ', render: entry => entry.entry_date?.slice(0, 10) || '—' },
  ];

  return (
    <Card padding="none">
      <CardHeader title="ثبت‌های حسابداری" description="آخرین تراکنش‌های ثبت‌شده" icon={<FileText className="h-4 w-4" aria-hidden="true" />} />
      <DataTable
        columns={columns}
        rows={data.accounting_entries}
        rowKey={entry => entry.id}
        caption="فهرست ثبت‌های حسابداری"
        empty={<EmptyState title="تراکنشی ثبت نشده" description="ثبت‌های حسابداری در این بخش نمایش داده می‌شوند." />}
      />
    </Card>
  );
}
