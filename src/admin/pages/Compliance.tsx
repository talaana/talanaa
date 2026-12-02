import { useCallback, useEffect, useMemo, useState } from 'react';
import { amlApi } from '../api';
import { toUserError } from '../../lib/errors';
import { toPersianDigits } from '../../utils';
import {
  AlertTriangle,
  CheckCircle,
  Download,
  Eye,
  FileText,
  Plus,
  Search,
  Settings,
  Shield,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Label,
  LoadingState,
  Select,
  StatusPill,
  TabPanel,
  Tabs,
  Textarea,
  type BadgeTone,
  type Column,
} from '../../components/ui';

type Tab = 'customers' | 'alerts' | 'reports' | 'settings';
type Can = (permission: string) => boolean;

interface Contact {
  id: number;
  full_name?: string;
  name?: string;
  phone?: string;
  national_code?: string;
  kyc_status?: string;
  kyc?: Kyc | null;
}

interface KycDocument {
  id: number;
  type: string;
  status: string;
}

interface Kyc {
  id: number;
  status: string;
  national_code?: string;
  full_name?: string;
  father_name?: string;
  birth_date?: string;
  documents?: KycDocument[];
}

interface ComplianceAlert {
  id: number;
  rule?: string;
  rule_name?: string;
  severity: string;
  status: string;
  contact_name?: string;
  created_at?: string;
}

interface ComplianceReport {
  id: number;
  report_number?: string | number;
  type: string;
  status: string;
  deadline?: string;
  contact_name?: string;
}

interface ComplianceSettings {
  identification_threshold: string | number;
  cash_threshold: string | number;
  velocity_daily_limit: string | number;
  enforce_kyc_block: boolean;
}

const tabLabels: Record<Tab, string> = {
  customers: 'مشتریان',
  alerts: 'هشدارها',
  reports: 'گزارش‌ها',
  settings: 'تنظیمات',
};

const tabItems = [
  { id: 'customers', label: tabLabels.customers, icon: <Shield className="h-4 w-4" aria-hidden="true" /> },
  { id: 'alerts', label: tabLabels.alerts, icon: <AlertTriangle className="h-4 w-4" aria-hidden="true" /> },
  { id: 'reports', label: tabLabels.reports, icon: <FileText className="h-4 w-4" aria-hidden="true" /> },
  { id: 'settings', label: tabLabels.settings, icon: <Settings className="h-4 w-4" aria-hidden="true" /> },
];

const kycStatusMap: Record<string, { label: string; tone: BadgeTone }> = {
  none: { label: 'شروع نشده', tone: 'neutral' },
  pending: { label: 'در انتظار', tone: 'warning' },
  approved: { label: 'تأیید شده', tone: 'success' },
  rejected: { label: 'رد شده', tone: 'danger' },
  expired: { label: 'منقضی', tone: 'warning' },
};

const severityMap: Record<string, { label: string; tone: BadgeTone }> = {
  low: { label: 'کم', tone: 'neutral' },
  medium: { label: 'متوسط', tone: 'warning' },
  high: { label: 'زیاد', tone: 'warning' },
  critical: { label: 'بحرانی', tone: 'danger' },
};

const alertStatusMap: Record<string, { label: string; tone: BadgeTone }> = {
  open: { label: 'باز', tone: 'danger' },
  reviewing: { label: 'در بررسی', tone: 'warning' },
  closed: { label: 'بسته', tone: 'success' },
};

const reportStatusMap: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: 'پیش‌نویس', tone: 'neutral' },
  approved: { label: 'تأیید شده', tone: 'success' },
  filed: { label: 'ثبت ارسال', tone: 'info' },
  dismissed: { label: 'مختومه', tone: 'neutral' },
};

function KycBadge({ status }: { status: string }) {
  const config = kycStatusMap[status] || kycStatusMap.none;
  return <StatusPill label={config.label} tone={config.tone} />;
}

function SeverityBadge({ severity }: { severity: string }) {
  const config = severityMap[severity] || severityMap.low;
  return <StatusPill label={config.label} tone={config.tone} />;
}

function AlertStatusBadge({ status }: { status: string }) {
  const config = alertStatusMap[status] || alertStatusMap.open;
  return <StatusPill label={config.label} tone={config.tone} />;
}

function ReportStatusBadge({ status }: { status: string }) {
  const config = reportStatusMap[status] || reportStatusMap.draft;
  return <StatusPill label={config.label} tone={config.tone} />;
}

function formatDate(value?: string) {
  return value ? new Date(value).toLocaleDateString('fa-IR') : '—';
}

function asRows<T>(data: unknown, key: 'contacts' | 'alerts' | 'reports'): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    if (Array.isArray(record.data)) return record.data as T[];
    if (Array.isArray(record[key])) return record[key] as T[];
  }
  return [];
}

export default function AdminCompliance({ can }: { can: Can }) {
  const [tab, setTab] = useState<Tab>('customers');
  const availableTabs = tabItems.filter((item) => item.id !== 'settings' || can('compliance.manage'));

  if (!can('compliance.view')) {
    return (
      <Card padding="lg" className="mx-auto max-w-lg">
        <EmptyState
          icon={<Shield className="h-6 w-6" aria-hidden="true" />}
          title="دسترسی به این بخش ندارید"
          description="برای مشاهده انطباق و احراز هویت به دسترسی compliance.view نیاز دارید."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4 lg:space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-text-strong">انطباق و احراز هویت (AML/KYC)</h2>
        <p className="mt-1 text-sm text-text-muted">مدیریت احراز هویت مشتریان، هشدارها و گزارش‌های انطباق</p>
      </div>

      <Tabs
        items={availableTabs}
        value={tab}
        onChange={(value) => setTab(value as Tab)}
        variant="underline"
        aria-label="بخش‌های انطباق"
        className="overflow-x-auto"
      />

      <TabPanel id="customers" active={tab === 'customers'}><CustomersTab can={can} /></TabPanel>
      <TabPanel id="alerts" active={tab === 'alerts'}><AlertsTab can={can} /></TabPanel>
      <TabPanel id="reports" active={tab === 'reports'}><ReportsTab can={can} /></TabPanel>
      <TabPanel id="settings" active={tab === 'settings' && can('compliance.manage')}><SettingsTab /></TabPanel>
    </div>
  );
}

function CustomersTab({ can }: { can: Can }) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await amlApi.listContacts(search ? { search } : undefined);
      setContacts(asRows<Contact>(data, 'contacts'));
    } catch (error) {
      setLoadError(toUserError(error, 'خطا در دریافت مشتریان'));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { load(); }, [load]);

  const closeContact = useCallback(() => setSelectedContact(null), []);

  const columns = useMemo<Column<Contact>[]>(() => [
    { key: 'name', header: 'نام', render: (contact) => <span className="font-bold text-text-strong">{contact.full_name || contact.name || '—'}</span> },
    { key: 'phone', header: 'موبایل', render: (contact) => toPersianDigits(contact.phone || '—') },
    { key: 'national_code', header: 'کد ملی', render: (contact) => toPersianDigits(contact.national_code || '—') },
    { key: 'kyc_status', header: 'وضعیت KYC', render: (contact) => <KycBadge status={contact.kyc_status || 'none'} /> },
    {
      key: 'actions',
      header: 'عملیات',
      align: 'center',
      render: (contact) => (
        <Button variant="soft" size="sm" className="min-h-11 sm:min-h-8" onClick={() => setSelectedContact(contact)}>
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          جزئیات
        </Button>
      ),
    },
  ], []);

  return (
    <div className="space-y-4">
      <Input
        label="جستجوی مشتری"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="نام، موبایل یا کد ملی"
        startIcon={<Search className="h-4 w-4" aria-hidden="true" />}
        controlSize="lg"
        wrapperClassName="max-w-xl"
      />

      {loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : (
        <Card elevation="raised" padding="none" className="overflow-hidden">
          <DataTable
            columns={columns}
            rows={contacts}
            rowKey={(contact) => contact.id}
            loading={loading}
            density="sm"
            caption="فهرست مشتریان و وضعیت احراز هویت"
            empty={<EmptyState icon={<Shield className="h-6 w-6" aria-hidden="true" />} title="مشتری‌ای یافت نشد" description={search ? 'عبارت جستجو را تغییر دهید.' : 'مشتریانی برای احراز هویت ثبت نشده‌اند.'} />}
          />
        </Card>
      )}

      <ContactDetailModal
        contact={selectedContact}
        can={can}
        onClose={closeContact}
        onRefresh={load}
      />
    </div>
  );
}

function ContactDetailModal({ contact, can, onClose, onRefresh }: {
  contact: Contact | null;
  can: Can;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [detail, setDetail] = useState<Contact | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [kycForm, setKycForm] = useState({ national_code: '', full_name: '', father_name: '', birth_date: '' });
  const [docType, setDocType] = useState('national_card');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [notes, setNotes] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [showRejectForm, setShowRejectForm] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!contact) return;
    setLoading(true);
    setLoadError('');
    try {
      const data = await amlApi.getContact(contact.id) as Contact;
      setDetail(data);
      const kyc = data.kyc;
      if (kyc) {
        setKycForm({
          national_code: kyc.national_code || '',
          full_name: kyc.full_name || '',
          father_name: kyc.father_name || '',
          birth_date: kyc.birth_date || '',
        });
      }
    } catch (error) {
      setLoadError(toUserError(error, 'خطا در دریافت جزئیات مشتری'));
    } finally {
      setLoading(false);
    }
  }, [contact]);

  useEffect(() => {
    setDetail(null);
    setActionError('');
    setActionMessage('');
    setShowRejectForm(false);
    setRejectReason('');
    setDocFile(null);
    loadDetail();
  }, [contact, loadDetail]);

  const handleInitiateKyc = async () => {
    if (!contact) return;
    setActionLoading(true);
    setActionError('');
    setActionMessage('');
    try {
      await amlApi.initiateKyc(contact.id, kycForm);
      onRefresh();
      await loadDetail();
      setActionMessage('فرآیند احراز هویت آغاز شد.');
    } catch (error) {
      setActionError(toUserError(error, 'خطا در آغاز احراز هویت'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpload = async () => {
    if (!docFile || !detail?.kyc?.id) return;
    setActionLoading(true);
    setActionError('');
    setActionMessage('');
    try {
      await amlApi.uploadDocument(detail.kyc.id, docType, docFile);
      setDocFile(null);
      await loadDetail();
      setActionMessage('مدرک بارگذاری شد.');
    } catch (error) {
      setActionError(toUserError(error, 'خطا در بارگذاری مدرک'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!detail?.kyc?.id) return;
    setActionLoading(true);
    setActionError('');
    try {
      await amlApi.approveKyc(detail.kyc.id, notes || undefined);
      onRefresh();
      onClose();
    } catch (error) {
      setActionError(toUserError(error, 'خطا در تأیید احراز هویت'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!detail?.kyc?.id || !rejectReason) return;
    setActionLoading(true);
    setActionError('');
    setActionMessage('');
    try {
      await amlApi.rejectKyc(detail.kyc.id, rejectReason);
      onRefresh();
      setShowRejectForm(false);
      setRejectReason('');
      await loadDetail();
      setActionMessage('احراز هویت رد شد.');
    } catch (error) {
      setActionError(toUserError(error, 'خطا در رد احراز هویت'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleDownload = async (kycId: number, docId: number) => {
    setActionLoading(true);
    setActionError('');
    try {
      await amlApi.downloadDocument(kycId, docId);
    } catch (error) {
      setActionError(toUserError(error, 'خطا در دریافت مدرک'));
    } finally {
      setActionLoading(false);
    }
  };

  const closeModal = useCallback(() => {
    if (!actionLoading) onClose();
  }, [actionLoading, onClose]);
  const keepOpen = useCallback(() => {}, []);
  const kyc = detail?.kyc;
  const documents = kyc?.documents || [];

  return (
    <Dialog
      open={Boolean(contact)}
      onClose={actionLoading ? keepOpen : closeModal}
      dismissable={!actionLoading}
      title="جزئیات احراز هویت"
      description="اطلاعات مشتری، مدارک و تصمیم احراز هویت"
      size="lg"
      presentation="sheet"
      footer={actionLoading ? undefined : (
        <Button variant="secondary" size="lg" onClick={onClose}>بستن</Button>
      )}
    >
      {loading ? (
        <LoadingState label="در حال دریافت جزئیات…" />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={loadDetail} />
      ) : (
        <div className="space-y-5">
          <Card padding="md" className="bg-surface-subtle">
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-2xs text-text-muted">نام</dt><dd className="mt-1 font-bold text-text-strong">{contact?.full_name || contact?.name || '—'}</dd></div>
              <div><dt className="text-2xs text-text-muted">موبایل</dt><dd className="mt-1 font-bold text-text-strong">{toPersianDigits(contact?.phone || '—')}</dd></div>
              <div><dt className="text-2xs text-text-muted">وضعیت KYC</dt><dd className="mt-1"><KycBadge status={kyc?.status || contact?.kyc_status || 'none'} /></dd></div>
            </dl>
          </Card>

          {actionError && <ErrorState title="خطا در عملیات احراز هویت" message={actionError} />}
          {actionMessage && <Card padding="sm" className="border-success-line bg-success-soft" role="status"><p className="text-sm font-bold text-success-ink">{actionMessage}</p></Card>}

          <section className="space-y-3" aria-labelledby="kyc-form-title">
            <h3 id="kyc-form-title" className="text-sm font-bold text-text-strong">فرم احراز هویت</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="کد ملی" value={kycForm.national_code} onChange={(event) => setKycForm((current) => ({ ...current, national_code: event.target.value }))} inputMode="numeric" dir="ltr" className="text-start font-mono" disabled={Boolean(kyc) || actionLoading} />
              <Input label="نام و نام خانوادگی" value={kycForm.full_name} onChange={(event) => setKycForm((current) => ({ ...current, full_name: event.target.value }))} disabled={Boolean(kyc) || actionLoading} />
              <Input label="نام پدر" value={kycForm.father_name} onChange={(event) => setKycForm((current) => ({ ...current, father_name: event.target.value }))} disabled={Boolean(kyc) || actionLoading} />
              <Input label="تاریخ تولد" type="date" value={kycForm.birth_date} onChange={(event) => setKycForm((current) => ({ ...current, birth_date: event.target.value }))} dir="ltr" className="text-start" disabled={Boolean(kyc) || actionLoading} />
            </div>
            {!kyc && (
              <Button size="lg" loading={actionLoading} disabled={!kycForm.national_code || !kycForm.full_name} onClick={handleInitiateKyc}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                شروع فرآیند KYC
              </Button>
            )}
          </section>

          {kyc && (
            <section className="space-y-3 border-t border-line-soft pt-4" aria-labelledby="kyc-documents-title">
              <h3 id="kyc-documents-title" className="text-sm font-bold text-text-strong">مدارک</h3>
              <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
                <Select label="نوع مدرک" value={docType} onChange={(event) => setDocType(event.target.value)} disabled={actionLoading}>
                  <option value="national_card">کارت ملی</option>
                  <option value="birth_certificate">شناسنامه</option>
                  <option value="selfie">سلفی</option>
                  <option value="proof_of_address">مدرک سکونت</option>
                  <option value="other">سایر</option>
                </Select>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="kyc-document-file">فایل</Label>
                  <input
                    id="kyc-document-file"
                    type="file"
                    onChange={(event) => setDocFile(event.target.files?.[0] || null)}
                    disabled={actionLoading}
                    className="min-h-11 w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-text file:me-2 file:min-h-8 file:rounded-control file:border-0 file:bg-accent-softer file:px-2 file:text-2xs file:font-bold file:text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                  />
                </div>
              </div>
              <Button variant="success" size="lg" loading={actionLoading} disabled={!docFile} onClick={handleUpload}>
                <Upload className="h-4 w-4" aria-hidden="true" />
                بارگذاری مدرک
              </Button>

              {documents.length > 0 && (
                <ul className="space-y-2">
                  {documents.map((document) => (
                    <li key={document.id} className="flex items-center justify-between gap-3 rounded-card bg-surface-subtle p-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
                        <span className="truncate text-xs font-bold text-text">{document.type}</span>
                        <span className="text-2xs text-text-muted">{document.status}</span>
                      </div>
                      <Button variant="ghost" size="sm" className="h-11 w-11 sm:h-8 sm:w-8" aria-label={`دریافت مدرک ${document.type}`} loading={actionLoading} onClick={() => handleDownload(kyc.id, document.id)}>
                        <Download className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}

              {can('compliance.review') && kyc.status === 'pending' && (
                <div className="space-y-3 border-t border-line-soft pt-4">
                  <Textarea label="یادداشت" value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} placeholder="یادداشت اختیاری" disabled={actionLoading} />
                  <div className="flex flex-wrap gap-2">
                    <Button variant="success" size="lg" loading={actionLoading} onClick={handleApprove}>
                      <CheckCircle className="h-4 w-4" aria-hidden="true" />
                      تأیید
                    </Button>
                    <Button variant="secondary" size="lg" aria-expanded={showRejectForm} onClick={() => setShowRejectForm((current) => !current)} disabled={actionLoading}>
                      <XCircle className="h-4 w-4 text-danger" aria-hidden="true" />
                      رد کردن
                    </Button>
                  </div>
                  {showRejectForm && (
                    <div className="flex flex-col items-end gap-2 sm:flex-row">
                      <Input label="دلیل رد" required value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} wrapperClassName="flex-1" disabled={actionLoading} />
                      <Button variant="danger" size="lg" loading={actionLoading} disabled={!rejectReason} onClick={handleReject}>ثبت رد</Button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </Dialog>
  );
}

function AlertsTab({ can }: { can: Can }) {
  const [alerts, setAlerts] = useState<ComplianceAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('');
  const [reviewingAlert, setReviewingAlert] = useState<ComplianceAlert | null>(null);
  const [decision, setDecision] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const params: { status?: string; severity?: string } = {};
    if (filterStatus) params.status = filterStatus;
    if (filterSeverity) params.severity = filterSeverity;
    try {
      const data = await amlApi.listAlerts(params);
      setAlerts(asRows<ComplianceAlert>(data, 'alerts'));
    } catch (error) {
      setLoadError(toUserError(error, 'خطا در دریافت هشدارها'));
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterSeverity]);

  useEffect(() => { load(); }, [load]);

  const openReview = (alert: ComplianceAlert, nextDecision: string) => {
    setReviewingAlert(alert);
    setDecision(nextDecision);
    setReviewNotes('');
    setActionError('');
  };

  const closeReview = useCallback(() => {
    if (!actionLoading) setReviewingAlert(null);
  }, [actionLoading]);
  const keepOpen = useCallback(() => {}, []);

  const handleReview = async () => {
    if (!reviewingAlert || !decision) return;
    setActionLoading(true);
    setActionError('');
    try {
      await amlApi.reviewAlert(reviewingAlert.id, decision, reviewNotes || undefined);
      setReviewingAlert(null);
      setDecision('');
      setReviewNotes('');
      await load();
    } catch (error) {
      setActionError(toUserError(error, 'خطا در ثبت تصمیم هشدار'));
    } finally {
      setActionLoading(false);
    }
  };

  const columns = useMemo<Column<ComplianceAlert>[]>(() => [
    { key: 'rule', header: 'قانون', render: (alert) => <span className="font-bold text-text-strong">{alert.rule || alert.rule_name || '—'}</span> },
    { key: 'severity', header: 'شدت', render: (alert) => <SeverityBadge severity={alert.severity} /> },
    { key: 'status', header: 'وضعیت', render: (alert) => <AlertStatusBadge status={alert.status} /> },
    { key: 'contact_name', header: 'مشتری', render: (alert) => alert.contact_name || '—' },
    { key: 'created_at', header: 'تاریخ', render: (alert) => formatDate(alert.created_at) },
    {
      key: 'actions',
      header: 'عملیات',
      render: (alert) => can('compliance.review') && alert.status === 'open' ? (
        <div className="flex flex-wrap gap-1">
          <Button variant="soft" size="sm" className="min-h-11 sm:min-h-8" onClick={() => openReview(alert, 'close')}>بستن</Button>
          <Button variant="secondary" size="sm" className="min-h-11 sm:min-h-8" onClick={() => openReview(alert, 'false_positive')}>مثبت کاذب</Button>
          <Button variant="danger" size="sm" className="min-h-11 sm:min-h-8" onClick={() => openReview(alert, 'create_str')}>ساخت STR</Button>
        </div>
      ) : <span className="text-text-muted">—</span>,
    },
  ], [can]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Select label="وضعیت هشدار" value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)} wrapperClassName="w-full sm:w-48" controlSize="lg">
          <option value="">همه وضعیت‌ها</option>
          <option value="open">باز</option>
          <option value="reviewing">در بررسی</option>
          <option value="closed">بسته</option>
        </Select>
        <Select label="شدت هشدار" value={filterSeverity} onChange={(event) => setFilterSeverity(event.target.value)} wrapperClassName="w-full sm:w-48" controlSize="lg">
          <option value="">همه شدت‌ها</option>
          <option value="low">کم</option>
          <option value="medium">متوسط</option>
          <option value="high">زیاد</option>
          <option value="critical">بحرانی</option>
        </Select>
      </div>

      {loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : (
        <Card elevation="raised" padding="none" className="overflow-hidden">
          <DataTable
            columns={columns}
            rows={alerts}
            rowKey={(alert) => alert.id}
            loading={loading}
            density="sm"
            caption="فهرست هشدارهای انطباق"
            empty={<EmptyState icon={<AlertTriangle className="h-6 w-6" aria-hidden="true" />} title="هشداری یافت نشد" description="فیلترها را تغییر دهید یا بعداً دوباره بررسی کنید." />}
          />
        </Card>
      )}

      <Dialog
        open={Boolean(reviewingAlert)}
        onClose={actionLoading ? keepOpen : closeReview}
        dismissable={!actionLoading}
        title="بررسی هشدار"
        description="تصمیم بررسی را ثبت کنید"
        size="sm"
        presentation="sheet"
        footer={(
          <>
            <Button variant="secondary" size="lg" onClick={closeReview} disabled={actionLoading}>انصراف</Button>
            <Button size="lg" loading={actionLoading} disabled={!decision} onClick={handleReview}>ثبت تصمیم</Button>
          </>
        )}
      >
        <div className="space-y-4">
          {reviewingAlert && (
            <Card padding="sm" className="bg-surface-subtle">
              <p className="text-xs text-text-muted">قانون</p>
              <p className="mt-1 text-sm font-bold text-text-strong">{reviewingAlert.rule || reviewingAlert.rule_name || '—'}</p>
              <div className="mt-2"><SeverityBadge severity={reviewingAlert.severity} /></div>
            </Card>
          )}
          <Select label="تصمیم" value={decision} onChange={(event) => setDecision(event.target.value)} controlSize="lg" disabled={actionLoading}>
            <option value="close">بستن هشدار</option>
            <option value="false_positive">مثبت کاذب</option>
            <option value="create_str">ساخت STR</option>
          </Select>
          <Textarea label="یادداشت" value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} rows={3} placeholder="توضیحات اختیاری" disabled={actionLoading} />
          {actionError && <ErrorState title="خطا در بررسی هشدار" message={actionError} />}
        </div>
      </Dialog>
    </div>
  );
}

function ReportsTab({ can }: { can: Can }) {
  const [reports, setReports] = useState<ComplianceReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filingReport, setFilingReport] = useState<ComplianceReport | null>(null);
  const [dismissingReport, setDismissingReport] = useState<ComplianceReport | null>(null);
  const [authorityRef, setAuthorityRef] = useState('');
  const [dismissReason, setDismissReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const params: { status?: string; type?: string } = {};
    if (filterStatus) params.status = filterStatus;
    if (filterType) params.type = filterType;
    try {
      const data = await amlApi.listReports(params);
      setReports(asRows<ComplianceReport>(data, 'reports'));
    } catch (error) {
      setLoadError(toUserError(error, 'خطا در دریافت گزارش‌ها'));
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterType]);

  useEffect(() => { load(); }, [load]);

  const handleApprove = async (id: number) => {
    setActionLoading(true);
    setActionError('');
    try {
      await amlApi.approveReport(id);
      await load();
    } catch (error) {
      setActionError(toUserError(error, 'خطا در تأیید گزارش'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleFile = async () => {
    if (!filingReport || !authorityRef) return;
    setActionLoading(true);
    setActionError('');
    try {
      await amlApi.fileReport(filingReport.id, authorityRef);
      setFilingReport(null);
      setAuthorityRef('');
      await load();
    } catch (error) {
      setActionError(toUserError(error, 'خطا در ثبت ارسال گزارش'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleDismiss = async () => {
    if (!dismissingReport || !dismissReason) return;
    setActionLoading(true);
    setActionError('');
    try {
      await amlApi.dismissReport(dismissingReport.id, dismissReason);
      setDismissingReport(null);
      setDismissReason('');
      await load();
    } catch (error) {
      setActionError(toUserError(error, 'خطا در مختومه کردن گزارش'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleDownload = async (id: number) => {
    setDownloadingId(id);
    setActionError('');
    try {
      await amlApi.downloadReportPdf(id);
    } catch (error) {
      setActionError(toUserError(error, 'خطا در دریافت فایل گزارش'));
    } finally {
      setDownloadingId(null);
    }
  };

  const closeFiling = useCallback(() => {
    if (!actionLoading) setFilingReport(null);
  }, [actionLoading]);
  const closeDismiss = useCallback(() => {
    if (!actionLoading) setDismissingReport(null);
  }, [actionLoading]);
  const keepOpen = useCallback(() => {}, []);

  const columns = useMemo<Column<ComplianceReport>[]>(() => [
    { key: 'report_number', header: 'شماره', render: (report) => <span className="font-bold text-text-strong">{toPersianDigits(report.report_number || report.id)}</span> },
    { key: 'type', header: 'نوع', render: (report) => <Badge tone={report.type === 'STR' ? 'danger' : 'info'}>{report.type}</Badge> },
    { key: 'status', header: 'وضعیت', render: (report) => <ReportStatusBadge status={report.status} /> },
    { key: 'deadline', header: 'مهلت', render: (report) => formatDate(report.deadline) },
    { key: 'contact_name', header: 'مشتری', render: (report) => report.contact_name || '—' },
    {
      key: 'actions',
      header: 'عملیات',
      render: (report) => (
        <div className="flex flex-wrap gap-1">
          <Button variant="secondary" size="sm" className="min-h-11 sm:min-h-8" loading={downloadingId === report.id} onClick={() => handleDownload(report.id)}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            PDF
          </Button>
          {can('compliance.review') && report.status === 'draft' && (
            <>
              <Button variant="success" size="sm" className="min-h-11 sm:min-h-8" loading={actionLoading} onClick={() => handleApprove(report.id)}>تأیید</Button>
              <Button variant="ghost" size="sm" className="min-h-11 text-danger hover:bg-danger-soft hover:text-danger-ink sm:min-h-8" disabled={actionLoading} onClick={() => { setActionError(''); setDismissReason(''); setDismissingReport(report); }}>مختومه</Button>
            </>
          )}
          {can('compliance.review') && report.status === 'approved' && (
            <Button variant="soft" size="sm" className="min-h-11 sm:min-h-8" onClick={() => { setActionError(''); setAuthorityRef(''); setFilingReport(report); }}>ثبت ارسال</Button>
          )}
        </div>
      ),
    },
  ], [can, actionLoading, downloadingId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Select label="وضعیت گزارش" value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)} wrapperClassName="w-full sm:w-48" controlSize="lg">
          <option value="">همه وضعیت‌ها</option>
          <option value="draft">پیش‌نویس</option>
          <option value="approved">تأیید شده</option>
          <option value="filed">ثبت ارسال</option>
          <option value="dismissed">مختومه</option>
        </Select>
        <Select label="نوع گزارش" value={filterType} onChange={(event) => setFilterType(event.target.value)} wrapperClassName="w-full sm:w-48" controlSize="lg">
          <option value="">همه انواع</option>
          <option value="STR">STR</option>
          <option value="CTR">CTR</option>
        </Select>
      </div>

      {actionError && <ErrorState title="خطا در عملیات گزارش" message={actionError} />}
      {loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : (
        <Card elevation="raised" padding="none" className="overflow-hidden">
          <DataTable
            columns={columns}
            rows={reports}
            rowKey={(report) => report.id}
            loading={loading}
            density="sm"
            caption="فهرست گزارش‌های انطباق"
            empty={<EmptyState icon={<FileText className="h-6 w-6" aria-hidden="true" />} title="گزارشی یافت نشد" description="فیلترها را تغییر دهید یا بعداً دوباره بررسی کنید." />}
          />
        </Card>
      )}

      <Dialog
        open={Boolean(filingReport)}
        onClose={actionLoading ? keepOpen : closeFiling}
        dismissable={!actionLoading}
        title="ثبت ارسال گزارش"
        description="شماره مرجع مقام قضایی را وارد کنید"
        size="sm"
        presentation="sheet"
        footer={(
          <>
            <Button variant="secondary" size="lg" onClick={closeFiling} disabled={actionLoading}>انصراف</Button>
            <Button size="lg" loading={actionLoading} disabled={!authorityRef} onClick={handleFile}>ثبت ارسال</Button>
          </>
        )}
      >
        <Input label="شماره مرجع مقام قضایی" required value={authorityRef} onChange={(event) => setAuthorityRef(event.target.value)} placeholder="شماره مرجع" controlSize="lg" disabled={actionLoading} data-autofocus />
        {actionError && <ErrorState title="خطا در ثبت ارسال" message={actionError} />}
      </Dialog>

      <Dialog
        open={Boolean(dismissingReport)}
        onClose={actionLoading ? keepOpen : closeDismiss}
        dismissable={!actionLoading}
        title="مختومه کردن گزارش"
        description="دلیل مختومه کردن الزامی است."
        size="sm"
        presentation="sheet"
        footer={(
          <>
            <Button variant="secondary" size="lg" onClick={closeDismiss} disabled={actionLoading}>انصراف</Button>
            <Button variant="danger" size="lg" loading={actionLoading} disabled={!dismissReason} onClick={handleDismiss}>مختومه کردن</Button>
          </>
        )}
      >
        <Textarea label="دلیل مختومه کردن" required value={dismissReason} onChange={(event) => setDismissReason(event.target.value)} rows={3} disabled={actionLoading} data-autofocus />
        {actionError && <ErrorState title="خطا در مختومه کردن" message={actionError} />}
      </Dialog>
    </div>
  );
}

function SettingsTab() {
  const [settings, setSettings] = useState<ComplianceSettings>({
    identification_threshold: '',
    cash_threshold: '',
    velocity_daily_limit: '',
    enforce_kyc_block: false,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await amlApi.getSettings();
      setSettings({
        identification_threshold: data.identification_threshold ?? '',
        cash_threshold: data.cash_threshold ?? '',
        velocity_daily_limit: data.velocity_daily_limit ?? '',
        enforce_kyc_block: data.enforce_kyc_block ?? false,
      });
    } catch (error) {
      setLoadError(toUserError(error, 'خطا در دریافت تنظیمات انطباق'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    setActionError('');
    try {
      await amlApi.updateSettings({
        identification_threshold: Number(settings.identification_threshold) || 0,
        cash_threshold: Number(settings.cash_threshold) || 0,
        velocity_daily_limit: Number(settings.velocity_daily_limit) || 0,
        enforce_kyc_block: settings.enforce_kyc_block,
      });
      setSaved(true);
    } catch (error) {
      setActionError(toUserError(error, 'خطا در ذخیره تنظیمات انطباق'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Card elevation="raised"><LoadingState label="در حال دریافت تنظیمات…" /></Card>;
  if (loadError) return <ErrorState message={loadError} onRetry={load} />;

  return (
    <Card elevation="raised" className="max-w-lg">
      <CardHeader title="تنظیمات انطباق" description="آستانه‌های پایش و مسدودسازی مشتریان" icon={<Settings className="h-4 w-4" aria-hidden="true" />} />
      <CardBody>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSave();
          }}
        >
          <Input label="آستانه شناسایی" labelHint="ریال" type="number" value={settings.identification_threshold} onChange={(event) => setSettings((current) => ({ ...current, identification_threshold: event.target.value }))} inputMode="numeric" controlSize="lg" disabled={saving} />
          <Input label="آستانه وجه نقد" labelHint="ریال" type="number" value={settings.cash_threshold} onChange={(event) => setSettings((current) => ({ ...current, cash_threshold: event.target.value }))} inputMode="numeric" controlSize="lg" disabled={saving} />
          <Input label="محدودیت سرعت روزانه" type="number" value={settings.velocity_daily_limit} onChange={(event) => setSettings((current) => ({ ...current, velocity_daily_limit: event.target.value }))} inputMode="numeric" controlSize="lg" disabled={saving} />
          <Checkbox
            label="مسدودسازی مشتریان بدون KYC"
            checked={settings.enforce_kyc_block}
            onChange={(event) => setSettings((current) => ({ ...current, enforce_kyc_block: event.target.checked }))}
            disabled={saving}
            className="min-h-11"
          />
          {actionError && <ErrorState title="خطا در ذخیره تنظیمات" message={actionError} />}
          <div className="flex items-center gap-3 border-t border-line-soft pt-4">
            <Button type="submit" size="lg" loading={saving}>
              <CheckCircle className="h-4 w-4" aria-hidden="true" />
              ذخیره تنظیمات
            </Button>
            {saved && <span role="status" className="text-sm font-bold text-success-ink">ذخیره شد.</span>}
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
