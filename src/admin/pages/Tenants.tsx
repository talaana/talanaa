import { useCallback, useEffect, useState } from 'react';
import { admin } from '../api';
import { toPersianDigits } from '../../utils';
import { toUserError } from '../../lib/errors';
import { Plus, ToggleLeft, ToggleRight, Save, LogIn, ShoppingBag, Users } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  StatusPill,
} from '../../components/ui';

interface Tenant {
  id: number;
  name: string;
  slug: string;
  domain?: string | null;
  type: string;
  is_active: boolean;
  users_count?: number;
}

const EMPTY_FORM = { name: '', slug: '', domain: '', type: 'marketplace' };

export default function AdminTenants({ onImpersonate }: { onImpersonate?: (tenantId: number) => void }) {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editId, setEditId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await admin.tenants.list();
      setTenants(Array.isArray(data) ? data : data?.data || []);
    } catch (err) {
      setError(toUserError(err, 'خطا در دریافت فروشگاه‌ها'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const closeForm = useCallback(() => {
    setShowForm(false);
    setEditId(null);
    setForm(EMPTY_FORM);
    setFormError('');
  }, []);

  const keepFormOpen = useCallback(() => {}, []);

  const openCreate = () => {
    setEditId(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setShowForm(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setFormError('');
    try {
      if (editId) await admin.tenants.update(editId, form);
      else await admin.tenants.create(form);
      closeForm();
      load();
    } catch (err) {
      setFormError(toUserError(err, 'خطا در ذخیره فروشگاه'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id: number) => {
    setTogglingId(id);
    setError('');
    try {
      await admin.tenants.toggle(id);
      await load();
    } catch (err) {
      setError(toUserError(err, 'خطا در تغییر وضعیت فروشگاه'));
    } finally {
      setTogglingId(null);
    }
  };

  const typeLabel = (type: string) => type === 'marketplace' ? 'بازارچه' : type === 'store' ? 'فروشگاه' : type;

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-text-strong">مدیریت فروشگاه‌ها</h2>
          <p className="mt-1 text-sm text-text-muted">فروشگاه‌ها، وضعیت فعال‌سازی و دسترسی به پنل هر کسب‌وکار</p>
        </div>
        <Button size="lg" onClick={openCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" /> فروشگاه جدید
        </Button>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}

      {loading ? (
        <LoadingState label="در حال بارگذاری فروشگاه‌ها…" />
      ) : tenants.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" aria-hidden="true" />}
          title="فروشگاهی ثبت نشده است"
          description="اولین فروشگاه را بسازید تا مدیریت آن آغاز شود."
          action={<Button size="lg" onClick={openCreate}><Plus className="h-4 w-4" aria-hidden="true" /> فروشگاه جدید</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tenants.map((tenant) => {
            const isMarketplace = tenant.type === 'marketplace';
            return (
              <Card key={tenant.id} as="article" elevation="raised" className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-card ${isMarketplace ? 'bg-accent-softer text-accent-ink' : 'bg-success-soft text-success-ink'}`}>
                      {isMarketplace ? <Users className="h-5 w-5" aria-hidden="true" /> : <ShoppingBag className="h-5 w-5" aria-hidden="true" />}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-text-strong">{toPersianDigits(tenant.name)}</h3>
                      <p className="mt-0.5 truncate font-mono text-2xs text-text-muted" dir="ltr">{tenant.slug}</p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="lg"
                    className="sm:h-9 sm:w-9"
                    aria-label={tenant.is_active ? `غیرفعال کردن ${tenant.name}` : `فعال کردن ${tenant.name}`}
                    aria-pressed={tenant.is_active}
                    loading={togglingId === tenant.id}
                    onClick={() => handleToggle(tenant.id)}
                  >
                    {tenant.is_active ? <ToggleRight className="h-6 w-6 text-success" aria-hidden="true" /> : <ToggleLeft className="h-6 w-6 text-text-faint" aria-hidden="true" />}
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-2xs font-bold text-text-muted">
                  <span>{toPersianDigits(tenant.users_count || 0)} کاربر</span>
                  <Badge tone={isMarketplace ? 'accent' : 'success'} size="sm">{typeLabel(tenant.type)}</Badge>
                  <StatusPill label={tenant.is_active ? 'فعال' : 'غیرفعال'} tone={tenant.is_active ? 'success' : 'neutral'} />
                  {tenant.domain && <span className="min-w-0 truncate font-mono" dir="ltr">{tenant.domain}</span>}
                </div>

                {onImpersonate && (
                  <Button variant="primary" size="lg" block onClick={() => onImpersonate(tenant.id)}>
                    <LogIn className="h-4 w-4" aria-hidden="true" /> ورود به فروشگاه
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={showForm}
        onClose={saving ? keepFormOpen : closeForm}
        dismissable={!saving}
        title={editId ? 'ویرایش فروشگاه' : 'فروشگاه جدید'}
        description="اطلاعات شناسه و نوع فروشگاه را وارد کنید."
        presentation="sheet"
        footer={(
          <>
            <Button variant="secondary" size="lg" onClick={closeForm} disabled={saving}>انصراف</Button>
            <Button size="lg" loading={saving} onClick={handleSave}><Save className="h-4 w-4" aria-hidden="true" /> ذخیره</Button>
          </>
        )}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="نام فروشگاه" required value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} data-autofocus />
          <Input label="اسلاگ" required value={form.slug} onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))} dir="ltr" className="text-start font-mono" placeholder="my-store" />
          <Input label="دامنه" value={form.domain} onChange={(event) => setForm((current) => ({ ...current, domain: event.target.value }))} dir="ltr" className="text-start font-mono" placeholder="example.com" />
          <Select label="نوع فروشگاه" value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))}>
            <option value="marketplace">بازارچه (چند فروشنده)</option>
            <option value="store">فروشگاه (تک فروشنده)</option>
          </Select>
        </div>
        {formError && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">{formError}</p>}
      </Dialog>
    </div>
  );
}
