import React, { useCallback, useEffect, useState } from 'react';
import { admin } from '../api';
import { Plus, Search, Edit, Trash2, ArrowRight, Check, Package } from 'lucide-react';
import { toPersianDigits, formatToman, formatGram } from '../../utils';
import { toUserError } from '../../lib/errors';
import {
  Badge,
  Button,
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
  Textarea,
  type Column,
  type SortState,
} from '../../components/ui';

interface Product {
  id: number;
  title: string;
  category_id: number;
  seller_id: number | null;
  weight: number;
  wage_percentage: number;
  tax_percentage: number | null;
  effective_tax_percentage: number;
  metal: 'gold' | 'silver';
  is_active: boolean;
  calculated_price?: { final_price: number } | null;
  description: string | null;
  category?: { id: number; name: string };
  seller?: { id: number; name: string };
}

interface Props { onClose?: () => void; }

type SortField = 'title' | 'metal' | 'weight' | 'wage_percentage' | 'calculated_price' | 'is_active';
type SortDir = 'asc' | 'desc';

const PRODUCT_FORM_ID = 'admin-product-form';

export default function AdminProducts({ onClose }: Props) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('title');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [editId, setEditId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [categories, setCategories] = useState<any[]>([]);
  const [categoriesError, setCategoriesError] = useState('');
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [metal, setMetal] = useState<'gold' | 'silver'>('gold');
  const [weight, setWeight] = useState('');
  const [wagePercent, setWagePercent] = useState('8');
  const [taxPercent, setTaxPercent] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await admin.products.list({ search, sort: sortField, direction: sortDir });
      setProducts(Array.isArray(data) ? data : data.data || []);
    } catch (err) {
      setLoadError(toUserError(err));
    } finally {
      setLoading(false);
    }
  }, [search, sortField, sortDir]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    admin.categories.list({ per_page: 100 })
      .then(data => setCategories(Array.isArray(data) ? data : data.data || []))
      .catch(err => setCategoriesError(toUserError(err)));
  }, []);

  const resetForm = useCallback(() => {
    setTitle('');
    setCategoryId('');
    setMetal('gold');
    setWeight('');
    setWagePercent('8');
    setTaxPercent('');
    setDescription('');
    setIsActive(true);
    setEditId(null);
    setFormError('');
  }, []);

  const closeForm = useCallback(() => {
    setShowForm(false);
    resetForm();
  }, [resetForm]);

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        title,
        category_id: categoryId || null,
        metal,
        weight: parseFloat(weight),
        wage_percentage: parseInt(wagePercent) || 0,
        // Empty means no merchant override; the server resolves the statutory rate.
        tax_percentage: taxPercent.trim() === '' ? null : parseInt(taxPercent, 10),
        description: description || null,
        is_active: isActive,
      };
      if (editId) await admin.products.update(editId, payload);
      else await admin.products.create(payload);
      closeForm();
      await load();
    } catch (err) {
      setFormError(toUserError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (product: Product) => {
    setEditId(product.id);
    setTitle(product.title);
    setCategoryId(product.category_id || '');
    setMetal(product.metal);
    setWeight(String(product.weight));
    setWagePercent(String(product.wage_percentage));
    setDescription(product.description ?? '');
    setTaxPercent(product.tax_percentage == null ? '' : String(product.tax_percentage));
    setIsActive(product.is_active);
    setFormError('');
    setShowForm(true);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    setActionError('');
    try {
      await admin.products.remove(deleteId);
      setDeleteId(null);
      await load();
    } catch (err) {
      setActionError(toUserError(err));
      setDeleteId(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSortChange = (next: SortState) => {
    if (!next) return;
    setSortField(next.key as SortField);
    setSortDir(next.dir);
  };

  const columns: Column<Product>[] = [
    {
      key: 'title',
      header: 'نام',
      sortable: true,
      render: product => (
        <div>
          <p className="font-bold text-text-strong">{product.title}</p>
          {product.category && <p className="mt-0.5 text-2xs text-text-muted">{product.category.name}</p>}
        </div>
      ),
    },
    {
      key: 'metal',
      header: 'فلز',
      sortable: true,
      align: 'center',
      render: product => <Badge tone={product.metal === 'gold' ? 'accent' : 'neutral'} size="sm">{product.metal === 'gold' ? 'طلا' : 'نقره'}</Badge>,
    },
    {
      key: 'weight',
      header: 'وزن',
      sortable: true,
      numeric: true,
      align: 'center',
      render: product => <span dir="ltr">{formatGram(product.weight)}</span>,
    },
    {
      key: 'wage_percentage',
      header: 'اجرت',
      sortable: true,
      numeric: true,
      align: 'center',
      render: product => <span dir="ltr">{toPersianDigits(product.wage_percentage)}٪</span>,
    },
    {
      key: 'calculated_price',
      header: 'قیمت',
      sortable: true,
      numeric: true,
      align: 'center',
      render: product => (
        <span className="font-bold text-accent-ink">
          {product.calculated_price?.final_price != null ? formatToman(product.calculated_price.final_price) : '—'}
        </span>
      ),
    },
    {
      key: 'is_active',
      header: 'وضعیت',
      sortable: true,
      align: 'center',
      render: product => <StatusPill label={product.is_active ? 'فعال' : 'غیرفعال'} tone={product.is_active ? 'success' : 'neutral'} />,
    },
    {
      key: 'actions',
      header: 'عملیات',
      align: 'center',
      className: 'whitespace-nowrap',
      render: product => (
        <div className="flex items-center justify-center gap-1">
          <Button variant="ghost" size="sm" aria-label={`ویرایش ${product.title}`} onClick={() => handleEdit(product)}>
            <Edit className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="sm" aria-label={`حذف ${product.title}`} onClick={() => { setActionError(''); setDeleteId(product.id); }}>
            <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
          </Button>
        </div>
      ),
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
            <h2 className="text-xl font-extrabold text-text-strong">محصولات</h2>
            <p className="mt-1 text-sm text-text-muted">مدیریت محصولات فروشگاه</p>
          </div>
        </div>
        <Button onClick={openCreateForm} className="self-start sm:self-auto">
          <Plus className="h-4 w-4" aria-hidden="true" />
          محصول جدید
        </Button>
      </div>

      <Input
        label="جستجوی محصول"
        type="search"
        value={search}
        onChange={event => setSearch(event.target.value)}
        placeholder="نام محصول یا دسته‌بندی"
        startIcon={<Search className="h-4 w-4" aria-hidden="true" />}
        wrapperClassName="max-w-md"
      />

      {actionError && (
        <p role="alert" className="rounded-card border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger-ink">
          {actionError}
        </p>
      )}

      <Card padding="none" className="overflow-hidden">
        {loading ? (
          <LoadingState label="در حال بارگذاری محصولات…" />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={load} className="m-4" />
        ) : products.length === 0 ? (
          <EmptyState
            icon={<Package className="h-6 w-6" aria-hidden="true" />}
            title="محصولی ثبت نشده"
            description="اولین محصول فروشگاه خود را اضافه کنید."
            action={<Button onClick={openCreateForm}><Plus className="h-4 w-4" aria-hidden="true" />محصول جدید</Button>}
          />
        ) : (
          <DataTable
            columns={columns}
            rows={products}
            rowKey={product => product.id}
            sort={{ key: sortField, dir: sortDir }}
            sortCycle="asc-desc"
            onSortChange={handleSortChange}
            caption="فهرست محصولات فروشگاه"
          />
        )}
      </Card>

      <Dialog
        open={showForm}
        onClose={saving ? () => {} : closeForm}
        title={editId ? 'ویرایش محصول' : 'محصول جدید'}
        description="اطلاعات محصول و نرخ‌های محاسبه قیمت را وارد کنید."
        presentation="sheet"
        size="lg"
        dismissable={!saving}
        footer={
          <>
            <Button variant="secondary" type="button" onClick={closeForm} disabled={saving}>انصراف</Button>
            <Button type="submit" form={PRODUCT_FORM_ID} loading={saving}>
              <Check className="h-4 w-4" aria-hidden="true" />
              {editId ? 'بروزرسانی' : 'ایجاد'}
            </Button>
          </>
        }
      >
        <form id={PRODUCT_FORM_ID} onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="نام محصول"
            value={title}
            onChange={event => setTitle(event.target.value)}
            required
            data-autofocus
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="دسته‌بندی" value={categoryId} onChange={event => setCategoryId(event.target.value ? Number(event.target.value) : '')}>
              <option value="">انتخاب کنید</option>
              {categories.map((category: any) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </Select>
            <Select label="فلز" value={metal} onChange={event => setMetal(event.target.value as 'gold' | 'silver')}>
              <option value="gold">طلا</option>
              <option value="silver">نقره</option>
            </Select>
          </div>
          {categoriesError && <p role="alert" className="text-2xs text-warning-ink">{categoriesError}</p>}
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="وزن (گرم)" type="number" step="0.01" min="0.01" value={weight} onChange={event => setWeight(event.target.value)} required dir="ltr" />
            <Input label="اجرت (%)" type="number" min="0" max="100" value={wagePercent} onChange={event => setWagePercent(event.target.value)} dir="ltr" />
            <Input
              label="مالیات (%)"
              type="number"
              min="0"
              max="100"
              value={taxPercent}
              onChange={event => setTaxPercent(event.target.value)}
              placeholder="نرخ قانونی"
              description="خالی = نرخ قانونی سال جاری"
              dir="ltr"
            />
          </div>
          <Textarea label="توضیحات" value={description} onChange={event => setDescription(event.target.value)} rows={3} />
          <Checkbox label="فعال" checked={isActive} onChange={event => setIsActive(event.target.checked)} />
          {formError && (
            <p role="alert" className="rounded-control border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger-ink">
              {formError}
            </p>
          )}
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleteId !== null}
        title="حذف محصول"
        message="آیا از حذف این محصول اطمینان دارید؟ این عمل قابل بازگشت نیست."
        confirmLabel="حذف محصول"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
        loading={deleting}
      />
    </div>
  );
}
