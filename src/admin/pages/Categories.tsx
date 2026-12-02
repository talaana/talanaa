import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { admin } from '../api';
import { toPersianDigits } from '../../utils';
import { toUserError } from '../../lib/errors';
import { Plus, Search, Edit, Trash2, ArrowRight, Check, Package } from 'lucide-react';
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
  StatusPill,
  type Column,
  type SortState,
} from '../../components/ui';

interface Category {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
  is_active: boolean;
  products_count: number;
}

interface Props {
  onClose?: () => void;
}

type SortField = 'name' | 'slug' | 'products_count' | 'is_active';
type SortDir = 'asc' | 'desc';

export default function AdminCategories({ onClose }: Props) {
  const [cats, setCats] = useState<Category[]>([]);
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
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [isActive, setIsActive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await admin.categories.list({ search, sort: sortField, direction: sortDir });
      setCats(data.data || data || []);
    } catch (err) {
      setLoadError(toUserError(err, 'خطا در دریافت دسته‌بندی‌ها'));
    } finally {
      setLoading(false);
    }
  }, [search, sortField, sortDir]);

  useEffect(() => { load(); }, [load]);

  const resetForm = useCallback(() => {
    setName('');
    setSlug('');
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

  const handleNameChange = (value: string) => {
    setName(value);
    if (!editId) setSlug(autoSlug(value));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (editId) await admin.categories.update(editId, { name, slug, is_active: isActive });
      else await admin.categories.create({ name, slug, is_active: isActive });
      closeForm();
      load();
    } catch (err) {
      setFormError(toUserError(err, 'خطا در ذخیره دسته‌بندی'));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (category: Category) => {
    setEditId(category.id);
    setName(category.name);
    setSlug(category.slug);
    setIsActive(category.is_active);
    setFormError('');
    setShowForm(true);
  };

  const cancelDelete = useCallback(() => setDeleteId(null), []);

  const confirmDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    setActionError('');
    try {
      await admin.categories.remove(deleteId);
      setDeleteId(null);
      load();
    } catch (err) {
      setActionError(toUserError(err, 'خطا در حذف دسته‌بندی'));
      setDeleteId(null);
    } finally {
      setDeleting(false);
    }
  };

  const filteredCats = useMemo(() => {
    if (!search) return cats;
    return cats.filter((category) => category.name.includes(search) || category.slug.includes(search));
  }, [cats, search]);

  const columns = useMemo<Column<Category>[]>(() => [
    { key: 'name', header: 'نام', sortable: true, render: (category) => <span className="font-bold text-text-strong">{category.name}</span> },
    { key: 'slug', header: 'اسلاگ', sortable: true, render: (category) => <span className="font-mono text-2xs text-text-muted" dir="ltr">{category.slug}</span> },
    { key: 'products_count', header: 'محصولات', sortable: true, numeric: true, align: 'end', render: (category) => toPersianDigits(category.products_count ?? 0) },
    { key: 'is_active', header: 'وضعیت', sortable: true, align: 'center', render: (category) => <StatusPill label={category.is_active ? 'فعال' : 'غیرفعال'} tone={category.is_active ? 'success' : 'neutral'} /> },
    {
      key: 'actions',
      header: 'عملیات',
      align: 'center',
      render: (category) => (
        <div className="flex items-center justify-center gap-1">
          <Button variant="ghost" size="sm" className="h-11 w-11 sm:h-8 sm:w-8" aria-label={`ویرایش ${category.name}`} onClick={() => handleEdit(category)}><Edit className="h-4 w-4" aria-hidden="true" /></Button>
          <Button variant="ghost" size="sm" className="h-11 w-11 text-danger hover:bg-danger-soft hover:text-danger-ink sm:h-8 sm:w-8" aria-label={`حذف ${category.name}`} onClick={() => { setActionError(''); setDeleteId(category.id); }}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
        </div>
      ),
    },
  ], []);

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
            <h2 className="text-lg font-extrabold text-text-strong lg:text-xl">دسته‌بندی‌ها</h2>
            <p className="mt-1 text-sm text-text-muted">مدیریت دسته‌بندی محصولات</p>
          </div>
        </div>
        <Button size="lg" onClick={openCreate}><Plus className="h-4 w-4" aria-hidden="true" /> دسته‌بندی جدید</Button>
      </div>

      <Input
        label="جستجوی دسته‌بندی"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="نام یا اسلاگ دسته‌بندی"
        startIcon={<Search className="h-4 w-4" aria-hidden="true" />}
        controlSize="lg"
        wrapperClassName="max-w-md"
      />

      {actionError && <ErrorState title="خطا در حذف دسته‌بندی" message={actionError} />}

      {loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : (
        <Card elevation="raised" padding="none" className="overflow-hidden">
          <DataTable
            columns={columns}
            rows={filteredCats}
            rowKey={(category) => category.id}
            sort={sort}
            onSortChange={handleSort}
            sortCycle="asc-desc"
            loading={loading}
            caption="فهرست دسته‌بندی محصولات"
            empty={(
              <EmptyState
                icon={<Package className="h-6 w-6" aria-hidden="true" />}
                title={search ? 'دسته‌بندی‌ای یافت نشد' : 'دسته‌بندی‌ای وجود ندارد'}
                description={search ? 'عبارت جستجو را تغییر دهید.' : 'اولین دسته‌بندی محصولات را ایجاد کنید.'}
                action={!search ? <Button size="lg" onClick={openCreate}><Plus className="h-4 w-4" aria-hidden="true" /> دسته‌بندی جدید</Button> : undefined}
              />
            )}
          />
        </Card>
      )}

      <Dialog
        open={showForm}
        onClose={saving ? keepFormOpen : closeForm}
        dismissable={!saving}
        title={editId ? 'ویرایش دسته‌بندی' : 'دسته‌بندی جدید'}
        description="نام، اسلاگ و وضعیت انتشار دسته‌بندی را تنظیم کنید."
        presentation="sheet"
        footer={(
          <>
            <Button variant="secondary" size="lg" onClick={closeForm} disabled={saving}>انصراف</Button>
            <Button type="submit" form="category-form" size="lg" loading={saving}><Check className="h-4 w-4" aria-hidden="true" /> {editId ? 'بروزرسانی' : 'ایجاد'}</Button>
          </>
        )}
      >
        <form id="category-form" onSubmit={handleSubmit} className="space-y-4">
          <Input label="نام" required value={name} onChange={(event) => handleNameChange(event.target.value)} data-autofocus />
          <Input label="اسلاگ (انگلیسی)" required value={slug} onChange={(event) => setSlug(event.target.value.replace(/[^a-z0-9_-]/g, ''))} dir="ltr" className="text-start font-mono" />
          <Checkbox label="فعال" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          {formError && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">{formError}</p>}
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleteId !== null}
        title="حذف دسته‌بندی"
        message="محصولات مرتبط با این دسته‌بندی حذف نمی‌شوند، اما از دسته‌بندی خارج می‌شوند."
        confirmLabel="حذف دسته‌بندی"
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
        loading={deleting}
      />
    </div>
  );
}
