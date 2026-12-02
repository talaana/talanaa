import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { admin } from '../api';
import { toUserError } from '../../lib/errors';
import { Plus, Search, Edit, Trash2, ArrowRight, Check, X, Store } from 'lucide-react';
import {
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  type Column,
  type SortState,
} from '../../components/ui';

interface Branch {
  id: number;
  name: string;
  slug: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  is_active: boolean;
  staff_count?: number;
}

interface Props { onClose?: () => void; }

type SortField = 'name' | 'slug' | 'city' | 'is_active';
type SortDir = 'asc' | 'desc';

export default function AdminBranches({ onClose }: Props) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [editId, setEditId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [isActive, setIsActive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await admin.branches.list({ search, sort: sortField, direction: sortDir });
      setBranches(data.data || data || []);
    } catch (err) {
      setLoadError(toUserError(err, 'خطا در دریافت شعب'));
    } finally {
      setLoading(false);
    }
  }, [search, sortField, sortDir]);

  useEffect(() => { load(); }, [load]);

  const resetForm = useCallback(() => {
    setName('');
    setSlug('');
    setCity('');
    setAddress('');
    setPhone('');
    setIsActive(true);
    setEditId(null);
    setFormError('');
  }, []);

  const closeForm = useCallback(() => {
    setShowForm(false);
    resetForm();
  }, [resetForm]);

  const keepFormOpen = useCallback(() => {}, []);

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const autoSlug = (value: string) => value.replace(/[^\w\s]/g, '').trim().toLowerCase().replace(/\s+/g, '-').substring(0, 40);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = { name, slug, city: city || null, address: address || null, phone: phone || null, is_active: isActive };
      if (editId) await admin.branches.update(editId, payload);
      else await admin.branches.create(payload);
      closeForm();
      load();
    } catch (err) {
      setFormError(toUserError(err, 'خطا در ذخیره شعبه'));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (branch: Branch) => {
    setEditId(branch.id);
    setName(branch.name);
    setSlug(branch.slug);
    setCity(branch.city || '');
    setAddress(branch.address || '');
    setPhone(branch.phone || '');
    setIsActive(branch.is_active);
    setFormError('');
    setShowForm(true);
  };

  const handleToggle = async (branch: Branch) => {
    setTogglingId(branch.id);
    setActionError('');
    try {
      await admin.branches.update(branch.id, { ...branch, is_active: !branch.is_active });
      await load();
    } catch (err) {
      setActionError(toUserError(err, 'خطا در تغییر وضعیت شعبه'));
    } finally {
      setTogglingId(null);
    }
  };

  const cancelDelete = useCallback(() => setDeleteId(null), []);

  const confirmDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    setActionError('');
    try {
      await admin.branches.remove(deleteId);
      setDeleteId(null);
      load();
    } catch (err) {
      setActionError(toUserError(err, 'خطا در حذف شعبه'));
      setDeleteId(null);
    } finally {
      setDeleting(false);
    }
  };

  const columns = useMemo<Column<Branch>[]>(() => [
    { key: 'name', header: 'نام', sortable: true, render: (branch) => <span className="font-bold text-text-strong">{branch.name}</span> },
    { key: 'slug', header: 'اسلاگ', sortable: true, render: (branch) => <span className="font-mono text-2xs text-text-muted" dir="ltr">{branch.slug}</span> },
    { key: 'city', header: 'شهر', sortable: true, render: (branch) => branch.city || '—' },
    { key: 'address', header: 'آدرس', render: (branch) => <span className="block max-w-56 truncate text-text-muted" title={branch.address || undefined}>{branch.address || '—'}</span> },
    {
      key: 'is_active',
      header: 'وضعیت',
      sortable: true,
      align: 'center',
      render: (branch) => (
        <Button
          variant={branch.is_active ? 'soft' : 'secondary'}
          size="sm"
          className="min-h-11 sm:min-h-8"
          aria-label={branch.is_active ? `غیرفعال کردن ${branch.name}` : `فعال کردن ${branch.name}`}
          aria-pressed={branch.is_active}
          loading={togglingId === branch.id}
          onClick={() => handleToggle(branch)}
        >
          {branch.is_active ? <Check className="h-3 w-3" aria-hidden="true" /> : <X className="h-3 w-3" aria-hidden="true" />}
          {branch.is_active ? 'فعال' : 'غیرفعال'}
        </Button>
      ),
    },
    {
      key: 'actions',
      header: 'عملیات',
      align: 'center',
      render: (branch) => (
        <div className="flex items-center justify-center gap-1">
          <Button variant="ghost" size="sm" className="h-11 w-11 sm:h-8 sm:w-8" aria-label={`ویرایش ${branch.name}`} onClick={() => handleEdit(branch)}><Edit className="h-4 w-4" aria-hidden="true" /></Button>
          <Button variant="ghost" size="sm" className="h-11 w-11 text-danger hover:bg-danger-soft hover:text-danger-ink sm:h-8 sm:w-8" aria-label={`حذف ${branch.name}`} onClick={() => { setActionError(''); setDeleteId(branch.id); }}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
        </div>
      ),
    },
  ], [togglingId, load]);

  const sort: SortState = { key: sortField, dir: sortDir };
  const handleSort = (next: SortState) => {
    if (!next) return;
    setSortField(next.key as SortField);
    setSortDir(next.dir);
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          {onClose && <Button variant="ghost" size="lg" className="sm:h-9 sm:w-9" aria-label="بازگشت" onClick={onClose}><ArrowRight className="h-5 w-5" aria-hidden="true" /></Button>}
          <div>
            <h2 className="text-lg font-extrabold text-text-strong lg:text-xl">شعب فروشگاه</h2>
            <p className="mt-1 text-sm text-text-muted">مدیریت شعب و آدرس‌های فیزیکی</p>
          </div>
        </div>
        <Button size="lg" onClick={openCreate}><Plus className="h-4 w-4" aria-hidden="true" /> شعبه جدید</Button>
      </div>

      <Input
        label="جستجوی شعبه"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="نام، اسلاگ یا شهر"
        startIcon={<Search className="h-4 w-4" aria-hidden="true" />}
        controlSize="lg"
        wrapperClassName="max-w-md"
      />

      {actionError && <ErrorState title="خطا در عملیات شعبه" message={actionError} />}

      {loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : (
        <Card elevation="raised" padding="none" className="overflow-hidden">
          <DataTable
            columns={columns}
            rows={branches}
            rowKey={(branch) => branch.id}
            sort={sort}
            onSortChange={handleSort}
            sortCycle="asc-desc"
            loading={loading}
            caption="فهرست شعب فروشگاه"
            empty={(
              <EmptyState
                icon={<Store className="h-6 w-6" aria-hidden="true" />}
                title={search ? 'شعبه‌ای یافت نشد' : 'شعبه‌ای ثبت نشده'}
                description={search ? 'عبارت جستجو را تغییر دهید.' : 'شعب فیزیکی فروشگاه خود را اضافه کنید.'}
                action={!search ? <Button size="lg" onClick={openCreate}><Plus className="h-4 w-4" aria-hidden="true" /> شعبه جدید</Button> : undefined}
              />
            )}
          />
        </Card>
      )}

      <Dialog
        open={showForm}
        onClose={saving ? keepFormOpen : closeForm}
        dismissable={!saving}
        title={editId ? 'ویرایش شعبه' : 'شعبه جدید'}
        description="اطلاعات شعبه فیزیکی را وارد کنید."
        presentation="sheet"
        footer={(
          <>
            <Button variant="secondary" size="lg" onClick={closeForm} disabled={saving}>انصراف</Button>
            <Button type="submit" form="branch-form" size="lg" loading={saving}><Check className="h-4 w-4" aria-hidden="true" /> {editId ? 'بروزرسانی' : 'ایجاد'}</Button>
          </>
        )}
      >
        <form id="branch-form" onSubmit={handleSubmit} className="space-y-4">
          <Input label="نام شعبه" required value={name} onChange={(event) => { setName(event.target.value); if (!editId) setSlug(autoSlug(event.target.value)); }} data-autofocus />
          <Input label="اسلاگ" required value={slug} onChange={(event) => setSlug(event.target.value.replace(/[^a-z0-9_-]/g, ''))} dir="ltr" className="text-start font-mono" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="شهر" value={city} onChange={(event) => setCity(event.target.value)} />
            <Input label="تلفن" value={phone} onChange={(event) => setPhone(event.target.value)} dir="ltr" className="text-start font-mono" inputMode="tel" />
          </div>
          <Input label="آدرس" value={address} onChange={(event) => setAddress(event.target.value)} />
          <Checkbox label="فعال" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          {formError && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">{formError}</p>}
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleteId !== null}
        title="حذف شعبه"
        message="آیا از حذف این شعبه اطمینان دارید؟ این عمل قابل بازگشت نیست."
        confirmLabel="حذف شعبه"
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
        loading={deleting}
      />
    </div>
  );
}
