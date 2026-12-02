import { useCallback, useEffect, useMemo, useState } from 'react';
import { admin } from '../api';
import TaxProfileView from './tax/TaxProfileView';
import { toUserError } from '../../lib/errors';
import { formatToman, toPersianDigits } from '../../utils';
import {
  Calculator,
  Calendar,
  CheckCircle,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Receipt,
  RefreshCw,
  Send,
  Shield,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  StatCard,
  StatusPill,
  TabPanel,
  Tabs,
  type BadgeTone,
  type Column,
} from '../../components/ui';

type Tab = 'overview' | 'electronic' | 'reports' | 'profile';

interface VatItem {
  description: string;
  weight_grams: string;
  tablo_price: string;
  wage_percentage: string;
  profit_percentage: string;
  commission_amount: string;
}

interface VatCalcResult {
  items: Array<{
    gold_value: number;
    wage_amount: number;
    profit_amount: number;
    commission_amount: number;
    vat_taxable_amount: number;
    vat_exempt_amount: number;
    vat_amount: number;
    total: number;
  }>;
  summary: {
    total_gold_value: number;
    total_wage: number;
    total_profit: number;
    total_commission: number;
    total_vat_taxable: number;
    total_vat_exempt: number;
    total_vat: number;
    grand_total: number;
  };
  vat_rate: number;
}

interface ElectronicInvoice {
  id?: string | number;
  electronic_invoice_id: number;
  invoice_id: number;
  invoice_number: string;
  contact_name: string;
  status: string;
  total_amount: number;
  vat_amount: number;
  submission_id: string;
  reference_number: string;
  receipt_code: string;
  submitted_at: string;
  accepted_at: string;
}

interface QuarterlyReport {
  tax_period_id: number;
  type: string;
  year: number;
  quarter: number;
  start_date: string;
  end_date: string;
  summary: {
    total_sales: number;
    total_purchases: number;
    total_vat_taxable: number;
    total_vat_exempt: number;
    total_vat_amount: number;
    invoice_count: number;
  };
  status: string;
  invoices_count: number;
}

const emptyVatItem = (): VatItem => ({
  description: '',
  weight_grams: '',
  tablo_price: '',
  wage_percentage: '12',
  profit_percentage: '7',
  commission_amount: '0',
});

const invoiceStatusMap: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: 'در انتظار', tone: 'neutral' },
  submitted: { label: 'ارسال شده', tone: 'info' },
  accepted: { label: 'تأیید شده', tone: 'success' },
  rejected: { label: 'رد شده', tone: 'danger' },
  failed: { label: 'خطا', tone: 'danger' },
};

const reportStatusMap: Record<string, { label: string; tone: BadgeTone }> = {
  accepted: { label: 'تأیید شده', tone: 'success' },
  submitted: { label: 'ارسال شده', tone: 'info' },
  calculated: { label: 'محاسبه شده', tone: 'warning' },
  open: { label: 'باز', tone: 'warning' },
};

export default function AdminTaxDashboard() {
  const [tab, setTab] = useState<Tab>('overview');
  const tabs = [
    { id: 'overview', label: 'محاسبه VAT', icon: <Calculator className="h-4 w-4" aria-hidden="true" /> },
    { id: 'electronic', label: 'فاکتورهای الکترونیکی', icon: <FileText className="h-4 w-4" aria-hidden="true" /> },
    { id: 'reports', label: 'گزارش‌های فصلی', icon: <TrendingUp className="h-4 w-4" aria-hidden="true" /> },
    { id: 'profile', label: 'پروفایل مالیاتی', icon: <Shield className="h-4 w-4" aria-hidden="true" /> },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-text-strong">
          <Receipt className="h-5 w-5 text-accent-ink" aria-hidden="true" />
          سامانه مؤدیان و مالیات
        </h2>
        <p className="mt-1 text-sm text-text-muted">مدیریت مالیات بر ارزش افزوده و ارسال صورتحساب الکترونیکی</p>
      </div>

      <Tabs items={tabs} value={tab} onChange={(value) => setTab(value as Tab)} aria-label="بخش‌های مالیاتی" variant="underline" className="overflow-x-auto" />

      <TabPanel id="overview" active={tab === 'overview'}><VatCalculatorView /></TabPanel>
      <TabPanel id="electronic" active={tab === 'electronic'}><ElectronicInvoicesView /></TabPanel>
      <TabPanel id="reports" active={tab === 'reports'}><ReportsView /></TabPanel>
      <TabPanel id="profile" active={tab === 'profile'}><TaxProfileView /></TabPanel>
    </div>
  );
}

function VatCalculatorView() {
  const [items, setItems] = useState<VatItem[]>(() => [emptyVatItem()]);
  const [result, setResult] = useState<VatCalcResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const addItem = () => setItems((current) => [...current, emptyVatItem()]);

  const removeItem = (index: number) => {
    setItems((current) => current.length > 1 ? current.filter((_, itemIndex) => itemIndex !== index) : current);
  };

  const updateItem = (index: number, field: keyof VatItem, value: string) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  };

  const calculate = async () => {
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const payload = {
        items: items.map((item) => ({
          description: item.description || 'آیتم',
          weight_grams: parseFloat(item.weight_grams) || undefined,
          tablo_price: parseInt(item.tablo_price) || undefined,
          wage_percentage: parseFloat(item.wage_percentage) || undefined,
          profit_percentage: parseFloat(item.profit_percentage) || undefined,
          commission_amount: parseInt(item.commission_amount) || undefined,
        })),
      };
      const response = await admin.tax.calculateVat(payload);
      setResult(response.data);
    } catch (caughtError) {
      setError(toUserError(caughtError, 'خطا در محاسبه VAT'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card elevation="raised">
        <CardHeader title="محاسبه‌گر VAT" description="اقلام فاکتور را وارد کنید؛ محاسبه نهایی توسط سامانه مالیاتی انجام می‌شود." icon={<Calculator className="h-4 w-4" aria-hidden="true" />} />
        <CardBody className="space-y-3">
          {items.map((item, index) => (
            <Card key={index} as="article" padding="md" className="bg-surface-subtle">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-sm font-bold text-text-strong">قلم {toPersianDigits(index + 1)}</p>
                {items.length > 1 && (
                  <Button variant="ghost" size="sm" className="h-11 text-danger hover:bg-danger-soft hover:text-danger-ink sm:h-8" onClick={() => removeItem(index)} disabled={loading}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    حذف
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Input label="توضیحات" value={item.description} onChange={(event) => updateItem(index, 'description', event.target.value)} placeholder="مثلاً انگشتر طلا" controlSize="lg" disabled={loading} />
                <Input label="وزن" labelHint="گرم" type="number" step="0.01" value={item.weight_grams} onChange={(event) => updateItem(index, 'weight_grams', event.target.value)} inputMode="decimal" dir="ltr" className="text-start font-mono" controlSize="lg" disabled={loading} />
                <Input label="قیمت تابلو" labelHint="ریال/گرم" type="number" value={item.tablo_price} onChange={(event) => updateItem(index, 'tablo_price', event.target.value)} inputMode="numeric" dir="ltr" className="text-start font-mono" controlSize="lg" disabled={loading} />
                <Input label="اجرت" labelHint="٪" type="number" step="0.1" value={item.wage_percentage} onChange={(event) => updateItem(index, 'wage_percentage', event.target.value)} inputMode="decimal" dir="ltr" className="text-start font-mono" controlSize="lg" disabled={loading} />
                <Input label="سود" labelHint="٪" type="number" step="0.1" value={item.profit_percentage} onChange={(event) => updateItem(index, 'profit_percentage', event.target.value)} inputMode="decimal" dir="ltr" className="text-start font-mono" controlSize="lg" disabled={loading} />
                <Input label="حق‌العمل" labelHint="تومان" type="number" value={item.commission_amount} onChange={(event) => updateItem(index, 'commission_amount', event.target.value)} inputMode="numeric" dir="ltr" className="text-start font-mono" controlSize="lg" disabled={loading} />
              </div>
            </Card>
          ))}

          <div className="flex flex-wrap gap-2 border-t border-line-soft pt-4">
            <Button variant="secondary" size="lg" onClick={addItem} disabled={loading}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              افزودن قلم
            </Button>
            <Button size="lg" loading={loading} onClick={calculate}>
              <Calculator className="h-4 w-4" aria-hidden="true" />
              محاسبه VAT
            </Button>
          </div>
        </CardBody>
      </Card>

      {error && <ErrorState title="خطا در محاسبه VAT" message={error} />}

      {result && (
        <Card elevation="raised">
          <CardHeader
            title="نتیجه محاسبه"
            icon={<FileText className="h-4 w-4" aria-hidden="true" />}
            actions={<Badge tone="accent">نرخ VAT: {toPersianDigits(result.vat_rate)}٪</Badge>}
          />
          <CardBody className="space-y-4">
            {result.items.map((item, index) => (
              <Card key={index} padding="md" className="bg-surface-subtle">
                <p className="mb-3 text-sm font-bold text-text-strong">قلم {toPersianDigits(index + 1)}</p>
                <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <ResultMetric label="ارزش طلا (معاف)" value={formatToman(item.gold_value)} />
                  <ResultMetric label="اجرت (مشمول)" value={formatToman(item.wage_amount)} tone="info" />
                  <ResultMetric label="سود (مشمول)" value={formatToman(item.profit_amount)} tone="info" />
                  <ResultMetric label="حق‌العمل" value={formatToman(item.commission_amount)} />
                  <ResultMetric label="مجموع مشمول" value={formatToman(item.vat_taxable_amount)} tone="accent" />
                  <ResultMetric label="مالیات" value={formatToman(item.vat_amount)} tone="danger" />
                  <ResultMetric label="جمع کل قلم" value={formatToman(item.total)} tone="success" className="col-span-2" />
                </dl>
              </Card>
            ))}

            <Card padding="lg" className="border-accent-soft bg-accent-softer">
              <h3 className="text-base font-extrabold text-text-strong">جمع کل فاکتور</h3>
              <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <ResultMetric label="ارزش طلا (معاف)" value={formatToman(result.summary.total_vat_exempt)} />
                <ResultMetric label="مشمول VAT" value={formatToman(result.summary.total_vat_taxable)} />
                <ResultMetric label="مالیات بر ارزش افزوده" value={formatToman(result.summary.total_vat)} tone="danger" />
                <ResultMetric label="مبلغ نهایی" value={formatToman(result.summary.grand_total)} tone="success" prominent />
              </dl>
            </Card>

            <Card padding="sm" className="border-info-line bg-info-soft" role="note">
              <p className="flex items-start gap-2 text-xs leading-relaxed text-info-ink">
                <Shield className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                طبق قانون مالیات بر ارزش افزوده ایران، مالیات فقط به اجرت، سود فروشنده و حق‌العمل تعلق می‌گیرد و اصل طلا معاف است.
              </p>
            </Card>
          </CardBody>
        </Card>
      )}
    </div>
  );
}

function ResultMetric({ label, value, tone = 'neutral', prominent = false, className = '' }: {
  label: string;
  value: string;
  tone?: 'neutral' | 'accent' | 'danger' | 'success' | 'info';
  prominent?: boolean;
  className?: string;
}) {
  const toneClass = {
    neutral: 'text-text-strong',
    accent: 'text-accent-ink',
    danger: 'text-danger-ink',
    success: 'text-success-ink',
    info: 'text-info-ink',
  }[tone];
  return (
    <div className={className}>
      <dt className="text-2xs text-text-muted">{label}</dt>
      <dd className={`mt-1 font-mono font-bold tnum ${toneClass} ${prominent ? 'text-lg' : 'text-sm'}`}>{value}</dd>
    </div>
  );
}

function ElectronicInvoicesView() {
  const [invoices, setInvoices] = useState<ElectronicInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [pagination, setPagination] = useState({ total: 0, current_page: 1, last_page: 1 });

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    setLoadError('');
    try {
      const params: Record<string, string> = { page: String(page) };
      if (filterStatus) params.status = filterStatus;
      const response = await admin.tax.electronicInvoices(params);
      setInvoices(response.data.data || []);
      setPagination({ total: response.data.total, current_page: response.data.current_page, last_page: response.data.last_page });
    } catch (error) {
      setLoadError(toUserError(error, 'خطا در دریافت فاکتورهای الکترونیکی'));
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => { load(); }, [load]);

  const columns = useMemo<Column<ElectronicInvoice>[]>(() => [
    { key: 'invoice_number', header: 'شماره فاکتور', render: (invoice) => <span className="font-mono font-bold text-text-strong">{toPersianDigits(invoice.invoice_number)}</span> },
    { key: 'contact_name', header: 'مشتری', render: (invoice) => invoice.contact_name || '—' },
    { key: 'status', header: 'وضعیت', render: (invoice) => {
      const config = invoiceStatusMap[invoice.status] || invoiceStatusMap.pending;
      return <StatusPill label={config.label} tone={config.tone} />;
    } },
    { key: 'total_amount', header: 'مبلغ', numeric: true, render: (invoice) => formatToman(invoice.total_amount) },
    { key: 'vat_amount', header: 'VAT', numeric: true, render: (invoice) => <span className="text-danger-ink">{formatToman(invoice.vat_amount)}</span> },
    { key: 'submission_id', header: 'کد ارسال', render: (invoice) => <span className="font-mono text-2xs text-text-muted" dir="ltr">{invoice.submission_id || '—'}</span> },
    { key: 'submitted_at', header: 'تاریخ ارسال', render: (invoice) => invoice.submitted_at ? new Date(invoice.submitted_at).toLocaleDateString('fa-IR') : '—' },
  ], []);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <Select label="وضعیت فاکتور" value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)} wrapperClassName="w-full sm:w-56" controlSize="lg">
          <option value="">همه وضعیت‌ها</option>
          <option value="pending">در انتظار</option>
          <option value="submitted">ارسال شده</option>
          <option value="accepted">تأیید شده</option>
          <option value="rejected">رد شده</option>
          <option value="failed">خطا</option>
        </Select>
        <Button variant="secondary" size="lg" loading={loading} onClick={() => load(pagination.current_page)}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          بروزرسانی
        </Button>
      </div>

      {loadError ? (
        <ErrorState message={loadError} onRetry={() => load(pagination.current_page)} />
      ) : (
        <Card elevation="raised" padding="none" className="overflow-hidden">
          <DataTable<ElectronicInvoice>
            columns={columns}
            rows={invoices}
            rowKey={(invoice) => invoice.electronic_invoice_id}
            loading={loading}
            density="sm"
            caption="فهرست فاکتورهای الکترونیکی"
            empty={<EmptyState icon={<FileText className="h-6 w-6" aria-hidden="true" />} title="فاکتور الکترونیکی یافت نشد" description="هنوز فاکتور الکترونیکی ارسال نشده است." />}
          />
        </Card>
      )}

      {!loading && !loadError && pagination.last_page > 1 && (
        <nav className="flex flex-wrap justify-center gap-2" aria-label="صفحه‌بندی فاکتورها">
          {Array.from({ length: pagination.last_page }, (_, index) => index + 1).map((page) => (
            <Button
              key={page}
              variant={page === pagination.current_page ? 'primary' : 'secondary'}
              size="lg"
              className="h-11 w-11 px-0 sm:h-9 sm:w-9"
              aria-label={`صفحه ${toPersianDigits(page)}`}
              aria-current={page === pagination.current_page ? 'page' : undefined}
              onClick={() => load(page)}
            >
              {toPersianDigits(page)}
            </Button>
          ))}
        </nav>
      )}
    </div>
  );
}

function ReportsView() {
  const [year, setYear] = useState(2026);
  const [quarter, setQuarter] = useState(1);
  const [report, setReport] = useState<QuarterlyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const quarterNames = ['', 'بهار', 'تابستان', 'پاییز', 'زمستان'];

  const downloadReport = async (format: 'pdf' | 'excel') => {
    if (!report) return;
    setDownloading(true);
    setDownloadError('');
    try {
      if (format === 'pdf') await admin.tax.downloadReportPdf(report.tax_period_id);
      else await admin.tax.downloadReportExcel(report.tax_period_id);
    } catch (caughtError) {
      setDownloadError(toUserError(caughtError, 'خطا در دریافت فایل گزارش'));
    } finally {
      setDownloading(false);
    }
  };

  const generate = async () => {
    setLoading(true);
    setError('');
    setSuccessMessage('');
    try {
      const response = await admin.tax.quarterlyReport({ year, quarter });
      setReport(response.data);
    } catch (caughtError) {
      setError(toUserError(caughtError, 'خطا در تولید گزارش'));
    } finally {
      setLoading(false);
    }
  };

  const submitReport = async () => {
    if (!report) return;
    setSubmitting(true);
    setError('');
    setSuccessMessage('');
    try {
      const response = await admin.tax.submitReport({ tax_period_id: report.tax_period_id });
      setReport({ ...report, status: response.data?.status || 'submitted' });
      setSuccessMessage('گزارش با موفقیت ارسال شد.');
    } catch (caughtError) {
      setError(toUserError(caughtError, 'خطا در ارسال گزارش'));
    } finally {
      setSubmitting(false);
    }
  };

  const reportStatus = report ? reportStatusMap[report.status] : null;

  return (
    <div className="space-y-4">
      <Card elevation="raised">
        <CardHeader title="تولید گزارش فصلی VAT" description="سال و فصل گزارش را انتخاب کنید." icon={<Calendar className="h-4 w-4" aria-hidden="true" />} />
        <CardBody>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void generate();
            }}
          >
            <Input label="سال" type="number" value={year} onChange={(event) => setYear(parseInt(event.target.value) || 2026)} inputMode="numeric" dir="ltr" className="w-28 text-start font-mono" controlSize="lg" disabled={loading} />
            <Select label="فصل" value={quarter} onChange={(event) => setQuarter(parseInt(event.target.value))} wrapperClassName="w-full sm:w-40" controlSize="lg" disabled={loading}>
              <option value={1}>بهار</option>
              <option value={2}>تابستان</option>
              <option value={3}>پاییز</option>
              <option value={4}>زمستان</option>
            </Select>
            <Button type="submit" size="lg" loading={loading}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              تولید گزارش
            </Button>
          </form>
        </CardBody>
      </Card>

      {error && <ErrorState title="خطا در گزارش فصلی" message={error} />}
      {downloadError && <ErrorState title="خطا در دریافت فایل" message={downloadError} />}
      {successMessage && <Card padding="sm" className="border-success-line bg-success-soft" role="status"><p className="flex items-center gap-2 text-sm font-bold text-success-ink"><CheckCircle className="h-4 w-4" aria-hidden="true" />{successMessage}</p></Card>}

      {loading && !report && <Card elevation="raised"><LoadingState label="در حال تولید گزارش…" /></Card>}

      {report && (
        <Card elevation="raised">
          <CardHeader
            title={`گزارش ${quarterNames[report.quarter] || toPersianDigits(report.quarter)} ${toPersianDigits(report.year)}`}
            description={`${report.start_date || '—'} تا ${report.end_date || '—'}`}
            icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
            actions={reportStatus ? <StatusPill label={reportStatus.label} tone={reportStatus.tone} /> : undefined}
          />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="جمع فروش" value={formatToman(report.summary.total_sales)} />
              <StatCard label="جمع خرید" value={formatToman(report.summary.total_purchases)} />
              <StatCard label="مشمول VAT" value={formatToman(report.summary.total_vat_taxable)} tone="accent" />
              <StatCard label="معاف" value={formatToman(report.summary.total_vat_exempt)} />
            </div>

            <Card padding="lg" className="border-danger-line bg-danger-soft">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-2xs font-bold text-danger-ink">مالیات بر ارزش افزوده قابل پرداخت</p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-danger-ink tnum">{formatToman(report.summary.total_vat_amount)}</p>
                </div>
                <div className="text-start">
                  <p className="text-2xs text-danger-ink">تعداد فاکتورها</p>
                  <p className="mt-1 text-lg font-bold text-danger-ink tnum">{toPersianDigits(report.invoices_count)}</p>
                </div>
              </div>
            </Card>

            <div className="flex flex-wrap gap-2 border-t border-line-soft pt-4">
              {(report.status === 'calculated' || report.status === 'open') && (
                <Button variant="success" size="lg" loading={submitting} onClick={submitReport}>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  ارسال به سامانه مؤدیان
                </Button>
              )}
              <Button variant="secondary" size="lg" loading={downloading} onClick={() => downloadReport('pdf')}>
                <Download className="h-4 w-4" aria-hidden="true" />
                دریافت PDF
              </Button>
              <Button variant="secondary" size="lg" loading={downloading} onClick={() => downloadReport('excel')}>
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                دریافت Excel
              </Button>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
