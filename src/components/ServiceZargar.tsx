import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Gem, Hammer, Shapes } from 'lucide-react';
import { customDesigns, products as productsApi } from '../api';
import { toPersianDigits } from '../utils';
import { toUserError } from '../lib/errors';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState, Textarea } from './ui';

interface Props {
  activeMetal: 'gold' | 'silver';
  onBack: () => void;
  onMutationPendingChange: (pending: boolean) => void;
  onToast: (message: string) => void;
}

const CATEGORIES = [
  { id: 'plaque', label: 'پلاک اسم', icon: Shapes },
  { id: 'necklace', label: 'گردنبند اختصاصی', icon: Gem },
  { id: 'bracelet', label: 'دستبند سفارشی', icon: Shapes },
  { id: 'ring', label: 'انگشتر اختصاصی', icon: Gem },
  { id: 'earring', label: 'گوشواره سفارشی', icon: Gem },
  { id: 'other', label: 'سایر طرح‌ها', icon: Hammer },
];

const FONTS = [
  { id: 'nastaliq', label: 'نستعلیق' },
  { id: 'naskh', label: 'نسخ' },
  { id: 'latin', label: 'لاتین' },
  { id: 'sols', label: 'ثلث' },
];

function normalizeWeight(value: string): number {
  const normalized = value
    .replace(/[۰-۹]/g, digit => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit).toString())
    .replace(/[٠-٩]/g, digit => '٠١٢٣٤٥٦٧٨٩'.indexOf(digit).toString());
  return Number(normalized);
}

export default function ServiceZargar({
  activeMetal,
  onBack,
  onMutationPendingChange,
  onToast,
}: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState({ category: '', weight: '', design: '', font: 'nastaliq', details: '' });
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [productId, setProductId] = useState<number | null>(null);
  const [productLoading, setProductLoading] = useState(true);
  const [productError, setProductError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const submittingRef = useRef(false);
  const attemptRef = useRef<{ signature: string; id: string } | null>(null);
  const isGold = activeMetal === 'gold';
  const metalLabel = isGold ? 'طلا' : 'نقره';

  useEffect(() => {
    let cancelled = false;
    setProductLoading(true);
    setProductError(null);
    setProductId(null);
    productsApi.list({ metal: activeMetal, is_custom: true })
      .then(data => {
        if (cancelled) return;
        const product = data.data?.find((item: any) => item.is_custom && item.metal === activeMetal);
        setProductId(product ? Number(product.id) : null);
      })
      .catch(fetchError => {
        if (!cancelled) setProductError(toUserError(fetchError, 'دریافت طرح‌های سفارشی ممکن نشد.'));
      })
      .finally(() => {
        if (!cancelled) setProductLoading(false);
      });
    return () => { cancelled = true; };
  }, [activeMetal, reloadKey]);

  const goBack = () => {
    if (!submittingRef.current) onBack();
  };

  const updateForm = (patch: Partial<typeof form>) => {
    setForm(current => ({ ...current, ...patch }));
    setError(null);
  };

  const handleContinue = (event: React.FormEvent) => {
    event.preventDefault();
    const weight = normalizeWeight(form.weight);
    if (!form.category) {
      setError('نوع مصنوع را انتخاب کنید.');
      return;
    }
    if (!Number.isFinite(weight) || weight <= 0 || weight > 100000) {
      setError('وزن باید عددی بزرگ‌تر از صفر باشد.');
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;

    const designName = form.design.trim();
    const weight = normalizeWeight(form.weight);
    const category = CATEGORIES.find(item => item.id === form.category);
    const font = FONTS.find(item => item.id === form.font);
    const categoryDetails = category ? `نوع مصنوع: ${category.label}` : '';
    const designDetails = [categoryDetails, form.details.trim()].filter(Boolean).join('\n');

    if (!designName) {
      setError('طرح یا اسم مورد نظر را وارد کنید.');
      return;
    }
    if (designName.length > 255) {
      setError('نام طراحی نمی‌تواند بیش از ۲۵۵ نویسه باشد.');
      return;
    }
    if (!Number.isFinite(weight) || weight <= 0 || weight > 100000) {
      setError('وزن باید عددی بزرگ‌تر از صفر باشد.');
      return;
    }
    if (designDetails.length > 2000) {
      setError('توضیحات طرح نمی‌تواند بیش از ۲۰۰۰ نویسه باشد.');
      return;
    }
    if (productId === null) {
      setError('طرح سفارشی مناسب در حال حاضر در دسترس نیست.');
      return;
    }

    const payload = {
      product_id: productId,
      metal: activeMetal,
      design_name: designName,
      weight_grams: weight,
      design_font: form.font,
      design_details: designDetails,
    };
    const signature = JSON.stringify(payload);
    if (attemptRef.current?.signature !== signature) {
      attemptRef.current = { signature, id: `zargar-design-${crypto.randomUUID()}` };
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    onMutationPendingChange(true);
    try {
      await customDesigns.create(payload, attemptRef.current.id);
      setSubmitted(true);
      attemptRef.current = null;
      onToast('درخواست طراحی ثبت شد و برای بررسی کارشناس ارسال می‌شود.');
    } catch (submitError) {
      setError(toUserError(submitError, 'ثبت درخواست طراحی انجام نشد. دوباره تلاش کنید.'));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
      onMutationPendingChange(false);
    }
  };

  if (submitted) {
    return (
      <section className="mx-auto w-full max-w-2xl space-y-5 px-4 py-5 sm:px-6" dir="rtl" aria-labelledby="zargar-success-title">
        <div className="flex items-center justify-between gap-3">
          <h1 id="zargar-success-title" className="text-base font-extrabold text-text-strong">طرح زرگر</h1>
          <Badge tone="success">درخواست پیش‌نویس</Badge>
        </div>
        <Card padding="lg" className="mx-auto max-w-lg space-y-4 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-success-soft text-success">
            <Check className="h-8 w-8" aria-hidden="true" />
          </span>
          <div className="space-y-2">
            <h2 className="text-xl font-extrabold text-text-strong">درخواست طراحی ثبت شد</h2>
            <p className="text-sm leading-7 text-text-muted">
              درخواست شما برای بررسی کارشناس ارسال شد. قیمت و زمان ساخت پس از بررسی وزن و طرح اعلام می‌شود و تا تأیید شما مبلغی از کیف پول کسر نمی‌شود.
            </p>
          </div>
          <Button onClick={goBack} block size="lg">بازگشت</Button>
        </Card>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-2xl space-y-5 px-4 py-5 sm:px-6" dir="rtl" aria-labelledby="zargar-title">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={goBack} disabled={submitting} aria-label="بازگشت">
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          بازگشت
        </Button>
        <div className="text-center">
          <h1 id="zargar-title" className="text-base font-extrabold text-text-strong">طرح زرگر</h1>
          <p className="mt-0.5 text-2xs text-text-muted">مرحله {toPersianDigits(step)} از ۲</p>
        </div>
        <span className="w-20" aria-hidden="true" />
      </div>

      <Card padding="sm" className="flex items-start gap-3 border-line bg-accent-softer">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-surface text-accent-ink">
          <Hammer className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-bold text-text-strong">سفارش طراحی نزد زرگر</p>
          <p className="text-2xs leading-6 text-text-muted">
            طرح دلخواه‌تان را برای ساخت اختصاصی {metalLabel} ثبت کنید. این مرحله فقط یک درخواست بررسی است؛ قیمت، مالیات و زمان ساخت پس از تأیید کارشناس مشخص می‌شوند.
          </p>
        </div>
      </Card>

      {productLoading ? (
        <LoadingState label="در حال بررسی طرح‌های سفارشی…" />
      ) : productError ? (
        <ErrorState
          title="دریافت طرح‌های سفارشی ممکن نشد"
          message={productError}
          onRetry={() => setReloadKey(key => key + 1)}
        />
      ) : productId === null ? (
        <EmptyState
          icon={<Hammer className="h-6 w-6" aria-hidden="true" />}
          title="طرح سفارشی در دسترس نیست"
          description={`در حال حاضر طرح سفارشی ${isGold ? 'طلایی' : 'نقره‌ای'} در دسترس نیست.`}
        />
      ) : step === 1 ? (
        <Card as="section" padding="lg">
          <form onSubmit={handleContinue} className="space-y-5">
            <fieldset disabled={submitting}>
              <legend className="mb-3 text-sm font-bold text-text-strong">نوع مصنوع {metalLabel}</legend>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {CATEGORIES.map(category => {
                  const Icon = category.icon;
                  const selected = form.category === category.id;
                  return (
                    <button
                      key={category.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => updateForm({ category: category.id })}
                      className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-card border px-3 py-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
                        selected
                          ? 'border-accent bg-accent-softer text-accent-ink'
                          : 'border-line bg-surface text-text-muted hover:border-line-strong hover:bg-surface-subtle'
                      }`}
                    >
                      <Icon className="h-6 w-6" aria-hidden="true" />
                      <span className="text-xs font-bold text-text">{category.label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <Input
              type="text"
              label="وزن تقریبی (گرم)"
              required
              value={form.weight ? toPersianDigits(form.weight) : ''}
              onChange={event => updateForm({ weight: event.target.value })}
              placeholder="مثلاً ۳.۵"
              inputMode="decimal"
              dir="ltr"
              controlSize="lg"
              className="text-start font-mono"
              disabled={submitting}
            />
            {error && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-xs font-bold text-danger">{error}</p>}
            <Button type="submit" block size="lg" disabled={!form.category || !form.weight}>ادامه</Button>
          </form>
        </Card>
      ) : (
        <Card as="section" padding="lg">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-3">
              <div>
                <p className="text-sm font-bold text-text-strong">جزئیات طرح</p>
                <p className="mt-0.5 text-2xs text-text-muted">
                  {CATEGORIES.find(item => item.id === form.category)?.label} · {toPersianDigits(form.weight)} گرم {metalLabel}
                </p>
              </div>
              <Button variant="ghost" size="sm" type="button" onClick={() => { setStep(1); setError(null); }} disabled={submitting}>
                تغییر وزن یا نوع مصنوع
              </Button>
            </div>
            <Input
              type="text"
              label="طرح یا اسم مورد نظر"
              required
              maxLength={255}
              dir="auto"
              value={form.design}
              onChange={event => updateForm({ design: event.target.value })}
              placeholder="مثلاً: علی، مهسا، LOVE، طرح اسلیمی..."
              controlSize="lg"
              disabled={submitting}
            />
            <fieldset disabled={submitting}>
              <legend className="mb-2 text-xs font-bold text-text">فونت و تایپوگرافی</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {FONTS.map(font => (
                  <Button
                    key={font.id}
                    type="button"
                    variant={form.font === font.id ? 'soft' : 'secondary'}
                    aria-pressed={form.font === font.id}
                    onClick={() => updateForm({ font: font.id })}
                  >
                    {font.label}
                  </Button>
                ))}
              </div>
            </fieldset>
            <Textarea
              label="توضیحات تکمیلی (اختیاری)"
              maxLength={2000}
              rows={4}
              value={form.details}
              onChange={event => updateForm({ details: event.target.value })}
              placeholder="توضیح طرح، ابعاد، رنگ، نگین‌های خاص..."
              disabled={submitting}
            />
            <Card padding="sm" className="space-y-1 bg-surface-subtle">
              <p className="text-xs font-bold text-text-strong">ثبت درخواست بدون پرداخت</p>
              <p className="text-2xs leading-6 text-text-muted">
                کارشناس فروشگاه وزن و طرح را بررسی می‌کند. قیمت نهایی و زمان ساخت پیش از پرداخت اعلام می‌شود؛ هیچ مبلغی از کیف پول شما کسر نمی‌شود.
              </p>
            </Card>
            {error && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-xs font-bold leading-relaxed text-danger">{error}</p>}
            <Button type="submit" block size="lg" loading={submitting}>ثبت درخواست طراحی</Button>
          </form>
        </Card>
      )}
    </section>
  );
}
