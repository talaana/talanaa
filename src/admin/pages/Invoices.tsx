import React, { useState, useEffect } from 'react';
import { admin, amlApi } from '../api';
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  Check,
  CheckCircle,
  CreditCard,
  Edit,
  Eye,
  FileText,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { formatToman, toPersianDigits } from '../../utils';
import { toUserError } from '../../lib/errors';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  StatusPill,
  TableToolbar,
  Textarea,
  type BadgeTone,
  type Column,
} from '../../components/ui';
import DocumentPreview from '../components/DocumentPreview';

interface Invoice {
  id: number;
  invoice_number: string;
  type: 'sale' | 'purchase' | 'service';
  status: 'issued' | 'paid' | 'overdue' | 'cancelled';
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  paid_amount: number;
  due_date: string;
  issued_at: string;
  paid_at: string | null;
  notes: string | null;
  gold_value: number;
  wage_amount: number;
  profit_amount: number;
  commission_amount: number;
  vat_taxable_amount: number;
  vat_exempt_amount: number;
  tax_version: number;
  vat_rate_applied: number;
  electronic_invoice?: {
    id: number;
    status: string;
    submission_id: string | null;
    reference_number: string | null;
  } | null;
  contact?: { id: number; name: string; phone: string; type: string };
  user?: { id: number; name: string };
  items?: Array<{
    description: string;
    amount?: number;
    weight_grams?: number;
    tablo_price?: number;
    wage_percentage?: number;
    profit_percentage?: number;
    commission_amount?: number;
  }>;
  template_snapshot?: {
    blocks: any[];
    styles: Record<string, any> | null;
    template_id: number;
    template_slug: string;
    snapshot_at: string;
  } | null;
}

interface Contact {
  id: number;
  name: string;
  phone: string;
  type: string;
}

const statusLabels: Record<string, string> = {
  issued: 'صادر شده',
  paid: 'پرداخت شده',
  overdue: 'سررسید گذشته',
  cancelled: 'لغو شده',
};

const statusTones: Record<string, BadgeTone> = {
  issued: 'warning',
  paid: 'success',
  overdue: 'danger',
  cancelled: 'neutral',
};

const typeLabels: Record<string, string> = {
  sale: 'فروش',
  purchase: 'خرید',
  service: 'خدمات',
};

const authorityStatusLabels: Record<string, string> = {
  pending: 'در انتظار',
  submitted: 'ارسال شده',
  accepted: 'تأیید شده',
  rejected: 'رد شده',
  failed: 'خطا',
};

const authorityStatusTones: Record<string, BadgeTone> = {
  pending: 'neutral',
  submitted: 'info',
  accepted: 'success',
  rejected: 'danger',
  failed: 'danger',
};

const INVOICE_PAYMENT_FORM_ID = 'admin-invoice-payment-form';
const INVOICE_CREATE_FORM_ID = 'admin-invoice-create-form';
const INVOICE_EDIT_FORM_ID = 'admin-invoice-edit-form';

export default function AdminInvoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactsLoading, setContactsLoading] = useState(true);
  const [contactsError, setContactsError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState<Invoice | null>(null);
  const [showPay, setShowPay] = useState<Invoice | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<Invoice | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterType, setFilterType] = useState('');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [payError, setPayError] = useState('');
  const [editError, setEditError] = useState('');
  const [actionError, setActionError] = useState('');

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const params: Record<string, string> = {};
      if (filterStatus) params.status = filterStatus;
      if (filterType) params.type = filterType;
      const data = await admin.invoices.list(params);
      setInvoices(data.data || []);
    } catch (error) {
      setLoadError(toUserError(error, 'بارگذاری فاکتورها انجام نشد.'));
    } finally {
      setLoading(false);
    }
  };

  const loadContacts = async () => {
    setContactsLoading(true);
    setContactsError('');
    try {
      const data = await admin.contacts.list();
      setContacts(data.data || data || []);
    } catch (error) {
      setContactsError(toUserError(error, 'بارگذاری مخاطبان انجام نشد.'));
    } finally {
      setContactsLoading(false);
    }
  };

  useEffect(() => { load(); }, [filterStatus, filterType]);
  useEffect(() => { loadContacts(); }, []);

  const handlePay = async (amount: number, method: string, accountId?: number) => {
    if (!showPay) return;
    setPayError('');
    try {
      await admin.invoices.pay(showPay.id, { amount, payment_method: method, payment_account_id: accountId });
      setShowPay(null);
      load();
    } catch (error) {
      setPayError(toUserError(error, 'پرداخت فاکتور انجام نشد.'));
    }
  };

  const handleEdit = async (data: any) => {
    if (!showEdit) return;
    try {
      await admin.invoices.update(showEdit.id, data);
      setShowEdit(null);
      load();
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'aml_kyc_required') {
        setEditError('برای ویرایش فاکتور با این مبلغ، احراز هویت مشتری الزامی است.');
      } else {
        throw error;
      }
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    setActionError('');
    try {
      await admin.invoices.delete(deleteConfirm.id);
      setDeleteConfirm(null);
      load();
    } catch (error) {
      setActionError(toUserError(error, 'حذف فاکتور انجام نشد.'));
      setDeleteConfirm(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSendToAuthority = async (invoice: Invoice) => {
    setSendingId(invoice.id);
    setNotice(null);
    try {
      const response = await admin.tax.submitInvoice({ invoice_id: invoice.id });
      setNotice({
        tone: 'success',
        text: `فاکتور ${toPersianDigits(invoice.invoice_number)} با کد ارسال ${toPersianDigits(response.data?.submission_id || '')} به سامانه مؤدیان ارسال شد.`,
      });
      load();
    } catch (error) {
      setNotice({ tone: 'error', text: toUserError(error, 'ارسال فاکتور به سامانه مؤدیان انجام نشد.') });
    } finally {
      setSendingId(null);
    }
  };

  const filtered = invoices.filter(invoice => {
    if (search) {
      return invoice.invoice_number.includes(search) ||
        invoice.contact?.name.includes(search) ||
        invoice.contact?.phone.includes(search);
    }
    return true;
  });

  const columns: Column<Invoice>[] = [
    {
      key: 'invoice_number',
      header: 'شماره',
      render: invoice => <span className="font-bold text-text-strong tnum">{toPersianDigits(invoice.invoice_number)}</span>,
    },
    { key: 'type', header: 'نوع', render: invoice => typeLabels[invoice.type] || invoice.type },
    { key: 'contact', header: 'مخاطب', render: invoice => invoice.contact?.name || '—' },
    {
      key: 'total_amount',
      header: 'مبلغ کل',
      numeric: true,
      align: 'end',
      render: invoice => <span className="font-bold text-text-strong">{formatToman(invoice.total_amount)}</span>,
    },
    {
      key: 'tax_amount',
      header: 'مالیات',
      numeric: true,
      align: 'end',
      render: invoice => (
        <div>
          <span className="font-bold text-accent-ink">{formatToman(invoice.tax_amount || 0)}</span>
          {invoice.tax_version === 2 && <span className="block text-2xs text-text-muted">ارزش افزوده</span>}
        </div>
      ),
    },
    {
      key: 'paid_amount',
      header: 'پرداخت شده',
      numeric: true,
      align: 'end',
      render: invoice => <span className="text-success-ink">{formatToman(invoice.paid_amount || 0)}</span>,
    },
    {
      key: 'status',
      header: 'وضعیت',
      render: invoice => <StatusPill label={statusLabels[invoice.status] || invoice.status} tone={statusTones[invoice.status] || 'neutral'} />,
    },
    {
      key: 'authority',
      header: 'سامانه مؤدیان',
      render: invoice => invoice.electronic_invoice ? (
        <StatusPill
          label={authorityStatusLabels[invoice.electronic_invoice.status] || invoice.electronic_invoice.status}
          tone={authorityStatusTones[invoice.electronic_invoice.status] || 'neutral'}
        />
      ) : <span className="text-text-faint">—</span>,
    },
    { key: 'due_date', header: 'سررسید', render: invoice => invoice.due_date?.slice(0, 10) || '—' },
    {
      key: 'actions',
      header: 'عملیات',
      className: 'whitespace-nowrap',
      render: invoice => (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`مشاهده فاکتور ${invoice.invoice_number}`}
            onClick={() => setSelectedInvoice(invoice)}
            className="h-11 w-11 sm:h-8 sm:w-8"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
          </Button>
          {invoice.status !== 'paid' && invoice.status !== 'cancelled' && (
            <>
              <Button variant="soft" size="sm" onClick={() => { setPayError(''); setShowPay(invoice); }} className="min-h-11 sm:min-h-0">
                پرداخت
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`ویرایش فاکتور ${invoice.invoice_number}`}
                onClick={() => { setEditError(''); setShowEdit(invoice); }}
                className="h-11 w-11 sm:h-8 sm:w-8"
              >
                <Edit className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`حذف فاکتور ${invoice.invoice_number}`}
                onClick={() => { setActionError(''); setDeleteConfirm(invoice); }}
                className="h-11 w-11 sm:h-8 sm:w-8"
              >
                <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
              </Button>
            </>
          )}
          {invoice.status !== 'cancelled' &&
            !(invoice.electronic_invoice && ['submitted', 'accepted'].includes(invoice.electronic_invoice.status)) && (
              <Button
                variant="secondary"
                size="sm"
                loading={sendingId === invoice.id}
                onClick={() => handleSendToAuthority(invoice)}
                className="min-h-11 sm:min-h-0"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                ارسال به مؤدیان
              </Button>
            )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-text-strong">فاکتورها</h2>
          <p className="mt-1 text-sm text-text-muted">مدیریت فاکتورهای فروش و خرید</p>
        </div>
        <Button size="lg" onClick={() => setShowCreate(true)} className="self-start sm:self-auto">
          <Plus className="h-4 w-4" aria-hidden="true" />
          فاکتور جدید
        </Button>
      </div>

      <Card padding="none" className="overflow-hidden">
        <TableToolbar
          search={
            <Input
              label="جستجوی فاکتور"
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="شماره، مخاطب یا موبایل"
              startIcon={<Search className="h-4 w-4" aria-hidden="true" />}
            />
          }
          filters={
            <>
              <Select label="نوع فاکتور" value={filterType} onChange={event => setFilterType(event.target.value)} controlSize="lg">
                <option value="">همه انواع</option>
                <option value="sale">فروش</option>
                <option value="purchase">خرید</option>
                <option value="service">خدمات</option>
              </Select>
              <Select label="وضعیت فاکتور" value={filterStatus} onChange={event => setFilterStatus(event.target.value)} controlSize="lg">
                <option value="">همه وضعیت‌ها</option>
                <option value="issued">صادر شده</option>
                <option value="paid">پرداخت شده</option>
                <option value="overdue">سررسید گذشته</option>
                <option value="cancelled">لغو شده</option>
              </Select>
            </>
          }
        />

        {loading ? (
          <LoadingState label="در حال بارگذاری فاکتورها…" />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={load} className="m-4" />
        ) : (
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={invoice => invoice.id}
            caption="فهرست فاکتورها"
            empty={
              <EmptyState
                icon={<FileText className="h-6 w-6" aria-hidden="true" />}
                title={search || filterStatus || filterType ? 'فاکتوری با این فیلترها پیدا نشد' : 'فاکتوری ثبت نشده'}
                description={search || filterStatus || filterType ? 'عبارت جستجو یا فیلترها را تغییر دهید.' : 'اولین فاکتور فروش یا خرید را ثبت کنید.'}
                action={!search && !filterStatus && !filterType ? <Button size="lg" onClick={() => setShowCreate(true)}><Plus className="h-4 w-4" aria-hidden="true" />فاکتور جدید</Button> : undefined}
              />
            }
          />
        )}
      </Card>

      {notice && (
        <Card
          padding="sm"
          role={notice.tone === 'success' ? 'status' : 'alert'}
          className={`flex items-start gap-2 ${notice.tone === 'success' ? 'border-success-line bg-success-soft text-success-ink' : 'border-danger-line bg-danger-soft text-danger-ink'}`}
        >
          {notice.tone === 'success' ? <CheckCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
          <p className="min-w-0 flex-1 text-sm font-bold leading-relaxed">{notice.text}</p>
          <Button variant="ghost" size="sm" aria-label="بستن پیام" onClick={() => setNotice(null)} className="h-11 w-11 sm:h-8 sm:w-8">
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Card>
      )}

      {actionError && (
        <ErrorState
          title="عملیات انجام نشد"
          message={actionError}
          secondaryAction={<Button variant="secondary" size="sm" onClick={() => setActionError('')}>بستن</Button>}
        />
      )}

      {showPay && (
        <PayModal
          invoice={showPay}
          error={payError}
          onClose={() => { setShowPay(null); setPayError(''); }}
          onPay={handlePay}
        />
      )}

      {showCreate && (
        <CreateModal
          contacts={contacts}
          contactsLoading={contactsLoading}
          contactsError={contactsError}
          onRetryContacts={loadContacts}
          onClose={() => setShowCreate(false)}
          onCreated={() => { setShowCreate(false); load(); }}
        />
      )}

      {showEdit && (
        <EditModal
          invoice={showEdit}
          contacts={contacts}
          contactsLoading={contactsLoading}
          contactsError={contactsError}
          onRetryContacts={loadContacts}
          error={editError}
          onClose={() => { setShowEdit(null); setEditError(''); }}
          onSaved={handleEdit}
        />
      )}

      <div className="[&_button]:min-h-11 sm:[&_button]:min-h-0">
        <ConfirmDialog
          open={deleteConfirm !== null}
          title="حذف فاکتور"
          message={`آیا از حذف فاکتور شماره ${toPersianDigits(deleteConfirm?.invoice_number || '')} برای ${deleteConfirm?.contact?.name || '—'} به مبلغ ${formatToman(deleteConfirm?.total_amount)} تومان اطمینان دارید؟ این عملیات قابل بازگشت نیست.`}
          confirmLabel="حذف فاکتور"
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteConfirm(null)}
        />
      </div>

      {selectedInvoice && (
        <DocumentPreview
          kind="invoice"
          document={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
        />
      )}
    </div>
  );
}

interface PaymentAccount {
  id: number;
  account_type: 'bank_account' | 'card' | 'wallet';
  bank_name: string | null;
  account_number: string | null;
  card_number: string | null;
  account_holder: string | null;
  is_default: boolean;
}

function PayModal({ invoice, error, onClose, onPay }: { invoice: Invoice; error: string; onClose: () => void; onPay: (amount: number, method: string, accountId?: number) => Promise<void> }) {
  const remaining = invoice.total_amount - (invoice.paid_amount || 0);
  const [amount, setAmount] = useState(remaining.toString());
  const [method, setMethod] = useState<'cash' | 'card' | 'transfer'>('cash');
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsError, setAccountsError] = useState('');
  const [selectedAccount, setSelectedAccount] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const loadAccounts = async () => {
    setAccountsLoading(true);
    setAccountsError('');
    try {
      const data = await admin.paymentAccounts.list();
      setAccounts(data || []);
      const defaultAccount = (data || []).find((account: PaymentAccount) => account.is_default);
      if (defaultAccount) setSelectedAccount(defaultAccount.id);
    } catch (loadError) {
      setAccountsError(toUserError(loadError, 'بارگذاری حساب‌های پرداخت انجام نشد.'));
    } finally {
      setAccountsLoading(false);
    }
  };

  useEffect(() => {
    if (method === 'transfer') loadAccounts();
  }, [method]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await onPay(parseInt(amount) || 0, method, method === 'transfer' ? selectedAccount || undefined : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={saving ? () => {} : onClose}
      title="پرداخت فاکتور"
      description="روش و مبلغ پرداخت را انتخاب کنید."
      presentation="sheet"
      dismissable={!saving}
      footer={
        <>
          <Button variant="secondary" size="lg" onClick={onClose} disabled={saving}>انصراف</Button>
          <Button
            type="submit"
            form={INVOICE_PAYMENT_FORM_ID}
            size="lg"
            loading={saving}
            disabled={method === 'transfer' && !selectedAccount}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            پرداخت
          </Button>
        </>
      }
    >
      <form id={INVOICE_PAYMENT_FORM_ID} onSubmit={handleSubmit} className="space-y-4">
        <dl className="space-y-3 rounded-card border border-line-soft bg-surface-subtle p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-text-muted">شماره فاکتور</dt>
            <dd className="font-bold text-text-strong tnum">{toPersianDigits(invoice.invoice_number)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-text-muted">مبلغ کل</dt>
            <dd className="font-bold text-text-strong tnum">{formatToman(invoice.total_amount)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-text-muted">پرداخت شده</dt>
            <dd className="font-bold text-success-ink tnum">{formatToman(invoice.paid_amount || 0)}</dd>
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

        <fieldset>
          <legend className="mb-2 text-2xs font-bold text-text">روش پرداخت</legend>
          <div className="grid grid-cols-3 gap-2">
            {([
              { value: 'cash', label: 'نقدی', icon: Banknote },
              { value: 'card', label: 'کارت‌خوان', icon: CreditCard },
              { value: 'transfer', label: 'کارت به کارت', icon: ArrowLeftRight },
            ] as const).map(option => {
              const Icon = option.icon;
              return (
                <Button
                  key={option.value}
                  type="button"
                  variant={method === option.value ? 'soft' : 'secondary'}
                  aria-pressed={method === option.value}
                  onClick={() => setMethod(option.value)}
                  className="h-auto min-h-24 flex-col px-2 py-3"
                >
                  <Icon className={`h-6 w-6 ${method === option.value ? 'text-accent-ink' : 'text-text-muted'}`} aria-hidden="true" />
                  <span className="text-2xs">{option.label}</span>
                </Button>
              );
            })}
          </div>
        </fieldset>

        {method === 'transfer' && (
          <div className="space-y-2">
            <p className="text-2xs font-bold text-text">حساب مقصد</p>
            {accountsLoading ? (
              <LoadingState label="در حال بارگذاری حساب‌ها…" className="py-6" />
            ) : accountsError ? (
              <ErrorState message={accountsError} onRetry={loadAccounts} className="px-3 py-6" />
            ) : accounts.length === 0 ? (
              <EmptyState
                title="حسابی برای دریافت وجه تعریف نشده"
                description="ابتدا در بخش حساب‌های پرداخت، حساب خود را اضافه کنید."
                className="px-3 py-6"
              />
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto" role="group" aria-label="حساب‌های مقصد">
                {accounts.map(account => (
                  <Button
                    key={account.id}
                    variant={selectedAccount === account.id ? 'soft' : 'secondary'}
                    aria-pressed={selectedAccount === account.id}
                    onClick={() => setSelectedAccount(account.id)}
                    className="h-auto min-h-11 w-full justify-start px-3 py-2.5 text-start"
                  >
                    <span className="min-w-0">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-bold text-text-strong">{account.bank_name || 'حساب بانکی'}</span>
                        {account.is_default && <Badge tone="accent" size="sm">پیش‌فرض</Badge>}
                      </span>
                      {account.card_number && <span className="mt-1 block text-2xs text-text-muted tnum" dir="ltr">{account.card_number}</span>}
                      {account.account_holder && <span className="mt-0.5 block text-2xs text-text-muted">{account.account_holder}</span>}
                    </span>
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        {error && <ErrorState title="پرداخت انجام نشد" message={error} />}
      </form>
    </Dialog>
  );
}

interface InvoiceItem {
  description: string;
  amount: number;
  is_gold?: boolean;
  weight_grams?: number;
  tablo_price?: number;
  wage_percentage?: number;
  profit_percentage?: number;
  commission_amount?: number;
}

interface VatSummary {
  total_vat: number;
  total_vat_taxable: number;
  total_vat_exempt: number;
  grand_total: number;
}

interface KycCheck {
  allowed: boolean;
}

interface ContactsState {
  contacts: Contact[];
  contactsLoading: boolean;
  contactsError: string;
  onRetryContacts: () => void;
}

function CreateModal({ contacts, contactsLoading, contactsError, onRetryContacts, onClose, onCreated }: ContactsState & { onClose: () => void; onCreated: () => void }) {
  const [type, setType] = useState<'sale' | 'purchase'>('sale');
  const [contactId, setContactId] = useState('');
  const [items, setItems] = useState<InvoiceItem[]>([{ description: '', amount: 0, is_gold: false }]);
  const [discount, setDiscount] = useState(0);
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [vatSummary, setVatSummary] = useState<VatSummary | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [vatError, setVatError] = useState('');
  const [kycCheck, setKycCheck] = useState<KycCheck | null>(null);
  const [kycError, setKycError] = useState('');
  const [error, setError] = useState('');

  const addItem = () => setItems(current => [...current, { description: '', amount: 0, is_gold: false }]);
  const removeItem = (index: number) => setItems(current => current.filter((_, itemIndex) => itemIndex !== index));
  const updateItem = (index: number, field: keyof InvoiceItem, value: string | number | boolean) => {
    setItems(current => current.map((item, itemIndex) => itemIndex === index ? Object.assign({}, item, { [field]: value }) : item));
  };

  const calculateVat = async () => {
    if (items.length === 0 || items.every(item => !item.description)) return;
    setCalculating(true);
    setVatError('');
    try {
      const apiItems = items.map(item => {
        if (item.is_gold) {
          return {
            description: item.description,
            weight_grams: item.weight_grams || 0,
            tablo_price: item.tablo_price || 0,
            wage_percentage: item.wage_percentage || 0,
            profit_percentage: item.profit_percentage || 0,
            commission_amount: item.commission_amount || 0,
          };
        }
        return { description: item.description, amount: item.amount || 0 };
      });
      // VAT rate and taxable base are server-owned; never derive them with a client-side formula.
      const result = await admin.tax.calculateVat({ items: apiItems });
      setVatSummary(result.data.summary);
    } catch (calculateError) {
      setVatSummary(null);
      setVatError(toUserError(calculateError, 'محاسبه مالیات بر ارزش افزوده انجام نشد.'));
    } finally {
      setCalculating(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (items.some(item => item.description)) {
        calculateVat();
      } else {
        setVatSummary(null);
        setVatError('');
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [items]);

  const subtotal = vatSummary ? vatSummary.total_vat_exempt + vatSummary.total_vat_taxable : items.reduce((sum, item) => sum + (item.amount || 0), 0);
  const tax = vatSummary ? vatSummary.total_vat : null;
  const total = vatSummary ? vatSummary.grand_total - (discount || 0) : null;

  useEffect(() => {
    // KYC precheck is advisory and uses only the server-calculated total; submission remains server-enforced.
    if (contactId && total !== null && total > 0) {
      setKycError('');
      amlApi.check(parseInt(contactId), total)
        .then(result => { setKycCheck(result); setKycError(''); })
        .catch(checkError => { setKycCheck(null); setKycError(toUserError(checkError, 'بررسی احراز هویت انجام نشد.')); });
    } else {
      setKycCheck(null);
      setKycError('');
    }
  }, [contactId, total]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!contactId) { setError('مخاطب را انتخاب کنید.'); return; }
    if (items.some(item => !item.description || (!item.amount && !item.is_gold))) { setError('تمام آیتم‌ها را پر کنید.'); return; }
    setLoading(true);
    setError('');
    try {
      const apiItems = items.map(item => {
        if (item.is_gold) {
          return {
            description: item.description,
            weight_grams: item.weight_grams || 0,
            tablo_price: item.tablo_price || 0,
            wage_percentage: item.wage_percentage || 0,
            profit_percentage: item.profit_percentage || 0,
            commission_amount: item.commission_amount || 0,
          };
        }
        return { description: item.description, amount: item.amount || 0 };
      });
      await admin.invoices.create({
        type,
        contact_id: parseInt(contactId),
        items: apiItems,
        discount_amount: discount || 0,
        due_date: dueDate || undefined,
        notes: notes || undefined,
      });
      onCreated();
    } catch (submitError) {
      if (typeof submitError === 'object' && submitError !== null && 'code' in submitError && submitError.code === 'aml_kyc_required') {
        if (total !== null) {
          amlApi.check(parseInt(contactId), total)
            .then(result => { setKycCheck(result); setKycError(''); })
            .catch(checkError => { setKycCheck(null); setKycError(toUserError(checkError, 'بررسی احراز هویت انجام نشد.')); });
        }
      } else {
        setError(toUserError(submitError, 'ثبت فاکتور انجام نشد.'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open
      onClose={loading ? () => {} : onClose}
      title="فاکتور جدید"
      description="اطلاعات فاکتور و آیتم‌های آن را وارد کنید."
      size="xl"
      presentation="sheet"
      dismissable={!loading}
      footer={
        <>
          <Button variant="secondary" size="lg" onClick={onClose} disabled={loading}>انصراف</Button>
          <Button type="submit" form={INVOICE_CREATE_FORM_ID} size="lg" loading={loading}>
            <Check className="h-4 w-4" aria-hidden="true" />
            ثبت فاکتور
          </Button>
        </>
      }
    >
      <form id={INVOICE_CREATE_FORM_ID} onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="نوع فاکتور" value={type} onChange={event => setType(event.target.value as 'sale' | 'purchase')} controlSize="lg" data-autofocus>
            <option value="sale">فروش</option>
            <option value="purchase">خرید</option>
          </Select>
          <Select
            label="مخاطب"
            value={contactId}
            onChange={event => { setContactId(event.target.value); if (error) setError(''); }}
            disabled={contactsLoading || !!contactsError}
            controlSize="lg"
          >
            <option value="">{contactsLoading ? 'در حال بارگذاری مخاطبان…' : 'انتخاب کنید...'}</option>
            {contacts.map(contact => <option key={contact.id} value={contact.id}>{contact.name} — {contact.phone}</option>)}
          </Select>
        </div>

        {contactsLoading ? (
          <LoadingState label="در حال بارگذاری مخاطبان…" className="py-4" />
        ) : contactsError ? (
          <ErrorState message={contactsError} onRetry={onRetryContacts} className="px-3 py-5" />
        ) : null}

        <InvoiceItemsEditor items={items} idPrefix="create-invoice" onAdd={addItem} onRemove={removeItem} onUpdate={updateItem} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input id="invoice-discount" label="تخفیف (تومان)" type="number" value={discount || ''} onChange={event => setDiscount(parseInt(event.target.value) || 0)} controlSize="lg" />
          <Input id="invoice-due-date" label="سررسید" type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} controlSize="lg" />
        </div>

        <Textarea id="invoice-notes" label="یادداشت" value={notes} onChange={event => setNotes(event.target.value)} rows={2} />

        <InvoiceTotals
          subtotal={subtotal}
          vatSummary={vatSummary}
          discount={discount}
          calculating={calculating}
          vatError={vatError}
          tax={tax}
          total={total}
          onRetryVat={calculateVat}
        />

        {kycCheck && !kycCheck.allowed && (
          <ErrorState
            title="احراز هویت مشتری الزامی است"
            message="برای صدور فاکتور با این مبلغ، احراز هویت مشتری الزامی است."
            secondaryAction={
              <ButtonLink href={`#/admin/compliance?contact=${contactId}`} variant="soft" size="sm">
                ثبت احراز هویت
              </ButtonLink>
            }
          />
        )}

        {kycError && (
          <ErrorState
            title="بررسی احراز هویت انجام نشد"
            message={`${kycError} هنگام ثبت فاکتور، احراز هویت توسط سرور بررسی می‌شود.`}
          />
        )}

        {error && <ErrorState title="ثبت فاکتور انجام نشد" message={error} />}
      </form>
    </Dialog>
  );
}

function EditModal({ invoice, contacts, contactsLoading, contactsError, onRetryContacts, error: externalError, onClose, onSaved }: ContactsState & { invoice: Invoice; error: string; onClose: () => void; onSaved: (data: any) => Promise<void> }) {
  const [type, setType] = useState<'sale' | 'purchase' | 'service'>(invoice.type);
  const [contactId, setContactId] = useState(invoice.contact?.id.toString() || '');
  const [items, setItems] = useState<InvoiceItem[]>(invoice.items?.length ? invoice.items.map(item => ({
    description: item.description || '',
    amount: item.amount || 0,
    is_gold: !!item.weight_grams,
    weight_grams: item.weight_grams,
    tablo_price: item.tablo_price,
    wage_percentage: item.wage_percentage,
    profit_percentage: item.profit_percentage,
    commission_amount: item.commission_amount,
  })) : [{ description: '', amount: 0, is_gold: false }]);
  const [discount, setDiscount] = useState(invoice.discount_amount || 0);
  const [dueDate, setDueDate] = useState(invoice.due_date?.slice(0, 10) || '');
  const [notes, setNotes] = useState(invoice.notes || '');
  const [loading, setLoading] = useState(false);
  const [vatSummary, setVatSummary] = useState<VatSummary | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [vatError, setVatError] = useState('');
  const [kycCheck, setKycCheck] = useState<KycCheck | null>(null);
  const [kycError, setKycError] = useState('');
  const [error, setError] = useState('');

  const addItem = () => setItems(current => [...current, { description: '', amount: 0, is_gold: false }]);
  const removeItem = (index: number) => setItems(current => current.filter((_, itemIndex) => itemIndex !== index));
  const updateItem = (index: number, field: keyof InvoiceItem, value: string | number | boolean) => {
    setItems(current => current.map((item, itemIndex) => itemIndex === index ? Object.assign({}, item, { [field]: value }) : item));
  };

  const calculateVat = async () => {
    if (items.length === 0 || items.every(item => !item.description)) return;
    setCalculating(true);
    setVatError('');
    try {
      const apiItems = items.map(item => {
        if (item.is_gold) {
          return {
            description: item.description,
            weight_grams: item.weight_grams || 0,
            tablo_price: item.tablo_price || 0,
            wage_percentage: item.wage_percentage || 0,
            profit_percentage: item.profit_percentage || 0,
            commission_amount: item.commission_amount || 0,
          };
        }
        return { description: item.description, amount: item.amount || 0 };
      });
      // VAT rate and taxable base are server-owned; never derive them with a client-side formula.
      const result = await admin.tax.calculateVat({ items: apiItems });
      setVatSummary(result.data.summary);
    } catch (calculateError) {
      setVatSummary(null);
      setVatError(toUserError(calculateError, 'محاسبه مالیات بر ارزش افزوده انجام نشد.'));
    } finally {
      setCalculating(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (items.some(item => item.description)) {
        calculateVat();
      } else {
        setVatSummary(null);
        setVatError('');
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [items]);

  const subtotal = vatSummary ? vatSummary.total_vat_exempt + vatSummary.total_vat_taxable : items.reduce((sum, item) => sum + (item.amount || 0), 0);
  const tax = vatSummary ? vatSummary.total_vat : null;
  const total = vatSummary ? vatSummary.grand_total - (discount || 0) : null;

  useEffect(() => {
    // KYC precheck is advisory and uses only the server-calculated total; submission remains server-enforced.
    if (contactId && total !== null && total > 0) {
      setKycError('');
      amlApi.check(parseInt(contactId), total)
        .then(result => { setKycCheck(result); setKycError(''); })
        .catch(checkError => { setKycCheck(null); setKycError(toUserError(checkError, 'بررسی احراز هویت انجام نشد.')); });
    } else {
      setKycCheck(null);
      setKycError('');
    }
  }, [contactId, total]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!contactId) { setError('مخاطب را انتخاب کنید.'); return; }
    setLoading(true);
    setError('');
    try {
      const data: any = {
        discount_amount: discount || 0,
        due_date: dueDate || undefined,
        notes: notes || undefined,
      };
      if (items.length > 0 && items.some(item => item.description)) {
        data.items = items.map(item => {
          if (item.is_gold) {
            return {
              description: item.description,
              weight_grams: item.weight_grams || 0,
              tablo_price: item.tablo_price || 0,
              wage_percentage: item.wage_percentage || 0,
              profit_percentage: item.profit_percentage || 0,
              commission_amount: item.commission_amount || 0,
            };
          }
          return { description: item.description, amount: item.amount || 0 };
        });
      }
      await onSaved(data);
    } catch (submitError) {
      setError(toUserError(submitError, 'ذخیره فاکتور انجام نشد.'));
    } finally {
      setLoading(false);
    }
  };

  const visibleError = externalError || error;

  return (
    <Dialog
      open
      onClose={loading ? () => {} : onClose}
      title="ویرایش فاکتور"
      description="اطلاعات قابل ویرایش فاکتور را بروزرسانی کنید."
      size="xl"
      presentation="sheet"
      dismissable={!loading}
      footer={
        <>
          <Button variant="secondary" size="lg" onClick={onClose} disabled={loading}>انصراف</Button>
          <Button type="submit" form={INVOICE_EDIT_FORM_ID} size="lg" loading={loading}>
            <Check className="h-4 w-4" aria-hidden="true" />
            ذخیره تغییرات
          </Button>
        </>
      }
    >
      <form id={INVOICE_EDIT_FORM_ID} onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="نوع فاکتور" value={type} onChange={event => setType(event.target.value as 'sale' | 'purchase' | 'service')} controlSize="lg" data-autofocus>
            <option value="sale">فروش</option>
            <option value="purchase">خرید</option>
            <option value="service">خدمات</option>
          </Select>
          <Select
            label="مخاطب"
            value={contactId}
            onChange={event => { setContactId(event.target.value); if (error) setError(''); }}
            disabled={contactsLoading || !!contactsError}
            controlSize="lg"
          >
            <option value="">{contactsLoading ? 'در حال بارگذاری مخاطبان…' : 'انتخاب کنید...'}</option>
            {contacts.map(contact => <option key={contact.id} value={contact.id}>{contact.name} — {contact.phone}</option>)}
          </Select>
        </div>

        {contactsLoading ? (
          <LoadingState label="در حال بارگذاری مخاطبان…" className="py-4" />
        ) : contactsError ? (
          <ErrorState message={contactsError} onRetry={onRetryContacts} className="px-3 py-5" />
        ) : null}

        <InvoiceItemsEditor items={items} idPrefix="edit-invoice" onAdd={addItem} onRemove={removeItem} onUpdate={updateItem} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input id="edit-invoice-discount" label="تخفیف (تومان)" type="number" value={discount || ''} onChange={event => setDiscount(parseInt(event.target.value) || 0)} controlSize="lg" />
          <Input id="edit-invoice-due-date" label="سررسید" type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} controlSize="lg" />
        </div>

        <Textarea id="edit-invoice-notes" label="یادداشت" value={notes} onChange={event => setNotes(event.target.value)} rows={2} />

        <InvoiceTotals
          subtotal={subtotal}
          vatSummary={vatSummary}
          discount={discount}
          calculating={calculating}
          vatError={vatError}
          tax={tax}
          total={total}
          onRetryVat={calculateVat}
        />

        {kycCheck && !kycCheck.allowed && (
          <ErrorState
            title="احراز هویت مشتری الزامی است"
            message="برای ویرایش فاکتور با این مبلغ، احراز هویت مشتری الزامی است."
            secondaryAction={
              <ButtonLink href={`#/admin/compliance?contact=${contactId}`} variant="soft" size="sm">
                ثبت احراز هویت
              </ButtonLink>
            }
          />
        )}

        {kycError && (
          <ErrorState
            title="بررسی احراز هویت انجام نشد"
            message={`${kycError} هنگام ذخیره فاکتور، احراز هویت توسط سرور بررسی می‌شود.`}
          />
        )}

        {visibleError && <ErrorState title="ذخیره فاکتور انجام نشد" message={visibleError} />}
      </form>
    </Dialog>
  );
}

function InvoiceItemsEditor({ items, idPrefix, onAdd, onRemove, onUpdate }: {
  items: InvoiceItem[];
  idPrefix: string;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onUpdate: (index: number, field: keyof InvoiceItem, value: string | number | boolean) => void;
}) {
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="mb-3 w-full">
        <span className="flex items-center justify-between gap-3">
          <span className="text-2xs font-bold text-text">آیتم‌ها</span>
          <Button variant="soft" size="sm" type="button" onClick={onAdd} className="min-h-11 sm:min-h-0">
            <Plus className="h-4 w-4" aria-hidden="true" />
            افزودن آیتم
          </Button>
        </span>
      </legend>

      {items.map((item, index) => (
        <Card key={index} padding="sm" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <Checkbox
              id={`${idPrefix}-gold-${index}`}
              label={`آیتم ${toPersianDigits(index + 1)} طلایی`}
              checked={item.is_gold || false}
              onChange={event => onUpdate(index, 'is_gold', event.target.checked)}
            />
            {items.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`حذف آیتم ${toPersianDigits(index + 1)}`}
                onClick={() => onRemove(index)}
                className="h-11 w-11 sm:h-8 sm:w-8"
              >
                <X className="h-4 w-4 text-danger" aria-hidden="true" />
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              id={`${idPrefix}-description-${index}`}
              label="توضیحات آیتم"
              value={item.description}
              onChange={event => onUpdate(index, 'description', event.target.value)}
              placeholder="توضیح"
              wrapperClassName="sm:col-span-2"
            />
            {!item.is_gold && (
              <Input
                id={`${idPrefix}-amount-${index}`}
                label="مبلغ (تومان)"
                type="number"
                value={item.amount || ''}
                onChange={event => onUpdate(index, 'amount', parseInt(event.target.value) || 0)}
              />
            )}
          </div>

          {item.is_gold && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Input id={`${idPrefix}-weight-${index}`} label="وزن (گرم)" type="number" step="0.01" value={item.weight_grams || ''} onChange={event => onUpdate(index, 'weight_grams', parseFloat(event.target.value) || 0)} />
              <Input id={`${idPrefix}-tablo-${index}`} label="قیمت تابلو (تومان)" type="number" value={item.tablo_price || ''} onChange={event => onUpdate(index, 'tablo_price', parseInt(event.target.value) || 0)} />
              <Input id={`${idPrefix}-wage-${index}`} label="درصد اجرت" type="number" step="0.1" value={item.wage_percentage || ''} onChange={event => onUpdate(index, 'wage_percentage', parseFloat(event.target.value) || 0)} />
              <Input id={`${idPrefix}-profit-${index}`} label="درصد سود" type="number" step="0.1" value={item.profit_percentage || ''} onChange={event => onUpdate(index, 'profit_percentage', parseFloat(event.target.value) || 0)} />
              <Input id={`${idPrefix}-commission-${index}`} label="کمیسیون (تومان)" type="number" value={item.commission_amount || ''} onChange={event => onUpdate(index, 'commission_amount', parseInt(event.target.value) || 0)} wrapperClassName="sm:col-span-2 lg:col-span-1" />
            </div>
          )}
        </Card>
      ))}
    </fieldset>
  );
}

function InvoiceTotals({ subtotal, vatSummary, discount, calculating, vatError, tax, total, onRetryVat }: {
  subtotal: number;
  vatSummary: VatSummary | null;
  discount: number;
  calculating: boolean;
  vatError: string;
  tax: number | null;
  total: number | null;
  onRetryVat: () => void;
}) {
  return (
    <Card padding="md" className="space-y-3 bg-surface-subtle">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-text-muted">جمع کل</span>
        <span className="font-bold text-text-strong tnum">{formatToman(subtotal)}</span>
      </div>
      {vatSummary && vatSummary.total_vat_exempt > 0 && (
        <div className="flex items-center justify-between gap-3 text-xs text-text-muted">
          <span>ارزش طلا (معاف)</span>
          <span className="tnum">{formatToman(vatSummary.total_vat_exempt)}</span>
        </div>
      )}
      {vatSummary && vatSummary.total_vat_taxable > 0 && (
        <div className="flex items-center justify-between gap-3 text-xs text-text-muted">
          <span>مشمول مالیات</span>
          <span className="tnum">{formatToman(vatSummary.total_vat_taxable)}</span>
        </div>
      )}
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-text-muted">مالیات بر ارزش افزوده</span>
        <span className="font-bold text-accent-ink tnum" role={calculating ? 'status' : undefined}>
          {calculating ? 'در حال محاسبه…' : tax === null ? (vatError ? 'محاسبه نشد' : '—') : formatToman(tax)}
        </span>
      </div>
      {discount > 0 && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-text-muted">تخفیف</span>
          <span className="font-bold text-danger-ink tnum">-{formatToman(discount)}</span>
        </div>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
        <span className="font-extrabold text-text-strong">مبلغ نهایی</span>
        <span className="font-extrabold text-accent-ink tnum" role={calculating ? 'status' : undefined}>
          {calculating ? 'در حال محاسبه…' : total === null ? (vatError ? 'محاسبه نشد' : '—') : formatToman(total)}
        </span>
      </div>
      {vatError && (
        <ErrorState
          title="محاسبه مالیات انجام نشد"
          message={`${vatError} مبلغ نهایی هنگام ثبت فاکتور توسط سرور محاسبه می‌شود.`}
          secondaryAction={<Button variant="secondary" size="sm" onClick={onRetryVat}>محاسبه دوباره</Button>}
          className="px-3 py-5"
        />
      )}
    </Card>
  );
}
