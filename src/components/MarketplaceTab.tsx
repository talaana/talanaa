import React, { useState, useEffect, memo, useMemo, lazy, Suspense, useCallback, useRef } from 'react';
import { Product, UserWallet, Transaction } from '../types';
import { calculateGoldProductPrice, formatToman, formatGram, toPersianDigits } from '../utils';
import { products as productsApi, categories as categoriesApi, sellers as sellersApi, customDesigns } from '../api';
import { Search, MapPin, Sparkles, Check, ShieldAlert } from 'lucide-react';
import { toUserError } from '../lib/errors';
import CategoryIcon from './CategoryIcon';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Input, LoadingState, Textarea } from './ui';

const ProductDetail = lazy(() => import('./ProductDetail'));

interface MarketplaceTabProps {
  wallet: UserWallet;
  goldPrice18k: number;
  silverPrice999: number;
  activeMetal: 'gold' | 'silver';
  onTransaction: (tx: Transaction) => Promise<void>;
  onMutationPendingChange: (pending: boolean) => void;
  onProductDetailToggle: (isOpen: boolean) => void;
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
  isStandaloneStore?: boolean;
  platformName?: string;
  platformLogo?: string;
}

const MarketplaceTab = memo(function MarketplaceTab({
  wallet,
  goldPrice18k,
  silverPrice999,
  activeMetal,
  onTransaction,
  onMutationPendingChange,
  onProductDetailToggle,
  selectedCategory,
  onSelectCategory,
  isStandaloneStore = false,
  platformName = 'طلانا',
  platformLogo = '/talana_logo.png',
}: MarketplaceTabProps) {
  const basePrice = activeMetal === 'silver' ? silverPrice999 : goldPrice18k;
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<{
    product: Product;
    metal: 'gold' | 'silver';
    basePrice: number;
  } | null>(null);
  const [showFilterSecondHand, setShowFilterSecondHand] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);

  const [customName, setCustomName] = useState('');
  const [customWeight, setCustomWeight] = useState('3.5');
  const [customDescription, setCustomDescription] = useState('');
  const [customMetal, setCustomMetal] = useState<'gold' | 'silver'>(activeMetal);
  const [customProductId, setCustomProductId] = useState<number | null>(null);
  const [isCustomProductLoading, setIsCustomProductLoading] = useState(false);
  const [customProductError, setCustomProductError] = useState<string | null>(null);
  const [customProductReloadKey, setCustomProductReloadKey] = useState(0);
  const [customError, setCustomError] = useState<string | null>(null);
  const customSubmittingRef = useRef(false);
  const customAttemptRef = useRef<{ signature: string; id: string } | null>(null);

  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [apiProducts, setApiProducts] = useState<Product[]>([]);
  const [apiCategories, setApiCategories] = useState<{ id: string; name: string; icon: string }[]>([]);
  const [apiSellers, setApiSellers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const params: Record<string, string> = { metal: activeMetal };
        if (selectedCategory) params.category = selectedCategory;
        if (searchQuery) params.search = searchQuery;
        const data = await productsApi.list(params);
        if (cancelled) return;
        setApiProducts(data.data.map((p: any) => ({
          id: String(p.id),
          title: p.title,
          category: p.category?.slug || '',
          weight: parseFloat(p.weight),
          wagePercentage: p.wage_percentage,
          taxPercentage: p.tax_percentage,
          effectiveTaxPercentage: p.effective_tax_percentage,
          sellerName: p.seller?.name || '',
          sellerRating: parseFloat(p.seller?.rating || '0'),
          city: p.seller?.city || '',
          image: p.image || '/assets/images.jpg',
          description: p.description || '',
          isSecondHand: p.is_second_hand,
          isFeatured: p.is_featured,
          isCustom: p.is_custom,
          metal: p.metal,
        })));
      } catch (error) {
        if (cancelled) return;
        setApiProducts([]);
        setLoadError(toUserError(error, 'دریافت محصولات ممکن نشد. دوباره تلاش کنید.'));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [activeMetal, selectedCategory, searchQuery, reloadKey]);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await categoriesApi.list();
        setApiCategories(data.map((c: any) => ({
          id: c.slug,
          name: c.name,
          icon: c.icon,
        })));
      } catch {}
    };
    load();
  }, []);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await sellersApi.list();
        setApiSellers(data.map((s: any) => ({
          id: s.slug,
          name: s.name,
          rating: parseFloat(s.rating),
          city: s.city,
          logo: s.logo || '',
          banner: s.banner || '',
          productsCount: s.products_count || 0,
        })));
      } catch {}
    };
    load();
  }, []);

  useEffect(() => {
    onProductDetailToggle(selectedProduct !== null);
  }, [selectedProduct, onProductDetailToggle]);

  useEffect(() => {
    if (!showCustomModal) return;
    let cancelled = false;
    setIsCustomProductLoading(true);
    setCustomProductError(null);
    setCustomProductId(null);
    productsApi.list({ metal: customMetal, is_custom: true })
      .then(data => {
        if (cancelled) return;
        const product = data.data?.find((item: any) => item.is_custom && item.metal === customMetal);
        setCustomProductId(product ? Number(product.id) : null);
      })
      .catch(error => {
        if (!cancelled) setCustomProductError(toUserError(error, 'دریافت طرح‌های سفارشی ممکن نشد.'));
      })
      .finally(() => {
        if (!cancelled) setIsCustomProductLoading(false);
      });
    return () => { cancelled = true; };
  }, [showCustomModal, customMetal, customProductReloadKey]);

  const filteredProducts = useMemo(() => {
    let list = apiProducts;
    if (activeMetal === 'gold' && showFilterSecondHand) {
      list = list.filter(p => p.isSecondHand);
    }
    return list;
  }, [apiProducts, activeMetal, showFilterSecondHand]);

  const handleCustomOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (customSubmittingRef.current) return;

    const designName = customName.trim();
    const normalizedWeight = customWeight
      .replace(/[۰-۹]/g, digit => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit).toString())
      .replace(/[٠-٩]/g, digit => '٠١٢٣٤٥٦٧٨٩'.indexOf(digit).toString());
    const weight = Number(normalizedWeight);

    if (!designName) {
      setCustomError('اسم دلخواه برای طراحی را وارد کنید.');
      return;
    }
    if (!Number.isFinite(weight) || weight <= 0 || weight > 100000) {
      setCustomError('وزن باید عددی بزرگ‌تر از صفر باشد.');
      return;
    }
    if (designName.length > 255) {
      setCustomError('اسم طراحی نمی‌تواند بیش از ۲۵۵ نویسه باشد.');
      return;
    }
    if (customDescription.length > 2000) {
      setCustomError('توضیحات طرح نمی‌تواند بیش از ۲۰۰۰ نویسه باشد.');
      return;
    }
    if (customProductId === null) {
      setCustomError('طرح سفارشی مناسب در حال حاضر در دسترس نیست.');
      return;
    }

    const payload = {
      product_id: customProductId,
      metal: customMetal,
      design_name: designName,
      weight_grams: weight,
      design_details: customDescription.trim() || null,
    };
    const signature = JSON.stringify(payload);
    if (customAttemptRef.current?.signature !== signature) {
      customAttemptRef.current = { signature, id: `design-${crypto.randomUUID()}` };
    }

    customSubmittingRef.current = true;
    setSubmitting(true);
    setCustomError(null);
    onMutationPendingChange(true);
    try {
      await customDesigns.create(payload, customAttemptRef.current.id);
      setShowCustomModal(false);
      setCustomName('');
      setCustomWeight('3.5');
      setCustomDescription('');
      customAttemptRef.current = null;
      setStatusMessage({
        type: 'success',
        text: 'درخواست طراحی ثبت شد. قیمت و زمان ساخت پس از بررسی کارشناس به شما اعلام می‌شود.',
      });
    } catch (error) {
      setCustomError(toUserError(error, 'ثبت درخواست طراحی انجام نشد. دوباره تلاش کنید.'));
    } finally {
      customSubmittingRef.current = false;
      setSubmitting(false);
      onMutationPendingChange(false);
    }
  };

  const getInitials = (name: string) => {
    const parts = name.split(' ');
    if (parts.length >= 2) {
      return parts[0][0] + ' ' + parts[1][0];
    }
    return name.slice(0, 2);
  };

  const closeCustomModal = useCallback(() => {
    if (customSubmittingRef.current) return;
    setShowCustomModal(false);
    setCustomError(null);
  }, []);
  const closeStatusMessage = useCallback(() => setStatusMessage(null), []);
  const resetFilters = () => {
    setSearchQuery('');
    onSelectCategory(null);
    setShowFilterSecondHand(false);
  };

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 py-5 text-start lg:max-w-none lg:px-6" id="marketplace-view">
      {selectedProduct && (
        <Suspense fallback={<LoadingState label="در حال آماده‌سازی جزئیات محصول…" className="py-12" />}>
          <ProductDetail
            product={selectedProduct.product}
            wallet={wallet}
            metal={selectedProduct.metal}
            basePrice={selectedProduct.basePrice}
            onBack={() => setSelectedProduct(null)}
            onTransaction={async (tx) => {
              await onTransaction(tx);
              setStatusMessage({ type: 'success', text: `سفارش ${tx.title} با موفقیت ثبت شد!` });
            }}
          />
        </Suspense>
      )}

      {!selectedProduct && (
        <>
          <Card elevation="flat" padding="md" className="flex items-center justify-between gap-4 border-accent-soft bg-accent-softer">
            <div className="min-w-0 space-y-2">
              <Badge tone="accent" size="sm">ویترین آنلاین {activeMetal === 'gold' ? 'طلا' : 'نقره'}</Badge>
              <h3 className="text-base font-bold text-text-strong">
                {isStandaloneStore ? 'ویترین' : 'مارکت‌پلیس'} زیورآلات {activeMetal === 'gold' ? 'طلایی' : 'نقره‌ای'} {platformName}
              </h3>
              <p className="text-xs leading-relaxed text-text-muted">
                {activeMetal === 'gold'
                  ? 'طلاهای سرمایه‌گذاری آب‌شده خود را به زیباترین مصنوعات طلا و شمش فیزیکی تبدیل کنید.'
                  : 'نقره‌های سرمایه‌گذاری خود را به زیباترین مصنوعات نقره و شمش فیزیکی تبدیل کنید.'}
              </p>
            </div>
            <img src={platformLogo} alt={platformName} className="h-12 w-12 shrink-0 rounded-card object-contain" />
          </Card>

          <div className="space-y-4">
            <Input
              type="search"
              label="جستجوی محصولات"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isStandaloneStore ? 'جستجو در بین محصولات...' : 'جستجو در بین محصولات، فروشگاه‌ها...'}
              startIcon={<Search className="h-4 w-4" aria-hidden="true" />}
              controlSize="lg"
            />

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-text">{isStandaloneStore ? 'دسته‌بندی‌های فروشگاه:' : 'دسته‌بندی‌های اصلی بازارچه:'}</h4>
              <div className="flex snap-x gap-2 overflow-x-auto pb-1" dir="rtl" role="group" aria-label="دسته‌بندی محصولات">
                <Button
                  variant={selectedCategory === null ? (activeMetal === 'gold' ? 'primary' : 'secondary') : 'secondary'}
                  size="md"
                  onClick={() => onSelectCategory(null)}
                  aria-pressed={selectedCategory === null}
                  className="min-h-11 shrink-0 snap-start"
                  style={selectedCategory === null && activeMetal === 'silver' ? { backgroundColor: 'var(--color-surface-ink)', borderColor: 'var(--color-surface-ink)', color: 'var(--color-text-inverse)' } : undefined}
                >
                  همه دسته‌ها
                </Button>
                {apiCategories.filter(cat => activeMetal === 'gold' || cat.id !== 'secondhand').map((cat) => {
                  const selected = selectedCategory === cat.id;
                  return (
                    <Button
                      key={cat.id}
                      variant={selected ? (activeMetal === 'gold' ? 'primary' : 'secondary') : 'secondary'}
                      size="md"
                      onClick={() => onSelectCategory(cat.id)}
                      aria-pressed={selected}
                      className="min-h-11 shrink-0 snap-start"
                      style={selected && activeMetal === 'silver' ? { backgroundColor: 'var(--color-surface-ink)', borderColor: 'var(--color-surface-ink)', color: 'var(--color-text-inverse)' } : undefined}
                    >
                      <CategoryIcon id={cat.id} className="h-4 w-4" />
                      <span>{toPersianDigits(cat.name)}</span>
                    </Button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {activeMetal === 'gold' ? (
                <Button
                  variant={showFilterSecondHand ? 'soft' : 'secondary'}
                  size="md"
                  onClick={() => setShowFilterSecondHand(!showFilterSecondHand)}
                  aria-pressed={showFilterSecondHand}
                  className="min-h-11 text-2xs"
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${showFilterSecondHand ? 'bg-accent' : 'bg-line-strong'}`} aria-hidden="true" />
                  طلاهای بدون اجرت (دست‌دوم)
                </Button>
              ) : <div />}

              <Button
                variant={activeMetal === 'gold' ? 'soft' : 'secondary'}
                size="md"
                onClick={() => {
                  setCustomMetal(activeMetal);
                  setCustomError(null);
                  setShowCustomModal(true);
                }}
                className="min-h-11 text-2xs"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                سفارش پلاک با اسم دلخواه ({activeMetal === 'gold' ? 'طلا' : 'نقره'})
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" id="products-grid" aria-busy={isLoading} aria-label="محصولات ویترین">
            {isLoading ? (
              <LoadingState label="در حال دریافت محصولات…" className="col-span-full rounded-card border border-line bg-surface" />
            ) : loadError ? (
              <ErrorState
                className="col-span-full"
                title="دریافت محصولات ممکن نشد"
                message={loadError}
                onRetry={() => setReloadKey(key => key + 1)}
              />
            ) : filteredProducts.length === 0 ? (
              <EmptyState
                className="col-span-full rounded-card border border-line bg-surface"
                icon={<Search className="h-6 w-6" aria-hidden="true" />}
                title="محصولی با فیلترهای مشخص شده یافت نشد"
                description="عبارت جستجو یا دسته‌بندی را تغییر دهید و دوباره امتحان کنید."
                action={<Button variant="secondary" onClick={resetFilters}>پاک کردن فیلترها</Button>}
              />
            ) : filteredProducts.map((product) => {
              const priceDetails = calculateGoldProductPrice(product.weight, basePrice, product.wagePercentage, product.effectiveTaxPercentage);
              return (
                <Card
                  as="article"
                  key={product.id}
                  padding="none"
                  elevation="raised"
                  className="group relative overflow-hidden transition-colors hover:border-line-strong"
                >
                  <div className="pointer-events-none relative aspect-square overflow-hidden bg-surface-subtle">
                    <img
                      src={product.image}
                      alt={product.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute start-2 top-2 flex flex-col gap-1">
                      {product.isFeatured && (
                        <Badge tone="accent" size="sm">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          منتخب
                        </Badge>
                      )}
                      {product.isSecondHand && <Badge tone="neutral" size="sm">بدون اجرت</Badge>}
                    </div>
                    <Badge tone="neutral" size="sm" className="absolute bottom-2 end-2 bg-surface">
                      {formatGram(product.weight)} گرم
                    </Badge>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-3 p-3 text-start">
                    <div className="space-y-1">
                      {!isStandaloneStore && <span className="block text-2xs text-text-muted">{toPersianDigits(product.sellerName)}</span>}
                      <h4 className="line-clamp-2 text-sm font-bold leading-snug text-text-strong">
                        <button
                          type="button"
                          onClick={() => {
                            const metal = product.metal ?? activeMetal;
                            setSelectedProduct({
                              product,
                              metal,
                              basePrice: metal === 'silver' ? silverPrice999 : goldPrice18k,
                            });
                          }}
                          className="text-start after:absolute after:inset-0 after:z-10 after:rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                          aria-label={`${product.title}، ${formatGram(product.weight)} گرم، ${formatToman(priceDetails.finalPrice)} تومان`}
                        >
                          {toPersianDigits(product.title)}
                        </button>
                      </h4>
                    </div>
                    <div className="border-t border-line-soft pt-2">
                      <span className="block text-2xs text-text-muted">قیمت با اجرت و مالیات:</span>
                      <span className={`mt-0.5 block text-sm font-bold ${activeMetal === 'gold' ? 'text-accent-ink' : 'text-text-strong'}`} data-numeric="true">
                        {formatToman(priceDetails.finalPrice)} <span className="text-2xs font-bold text-text-muted">تومان</span>
                      </span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {!selectedCategory && !isStandaloneStore && apiSellers.length > 0 && (
            <Card as="section" elevation="raised" padding="md" aria-labelledby="sellers-heading">
              <h4 id="sellers-heading" className="border-b border-line-soft pb-3 text-sm font-bold text-text-strong">طلافروشی‌ها و همکاران رسمی طلانا</h4>
              <div className="mt-3 space-y-2">
                {apiSellers.map((seller) => (
                  <div key={seller.id} className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface-subtle p-3">
                    <Button
                      variant={activeMetal === 'gold' ? 'soft' : 'secondary'}
                      size="sm"
                      onClick={() => setSearchQuery(seller.name)}
                      className="min-h-11 text-2xs"
                    >
                      مشاهده غرفه
                    </Button>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-control border border-line bg-surface text-xs font-bold text-text-muted">
                        {getInitials(seller.name)}
                      </div>
                      <div className="min-w-0 text-start">
                        <span className="block truncate text-xs font-bold text-text-strong">{toPersianDigits(seller.name)}</span>
                        <span className="mt-0.5 flex items-center gap-1 text-2xs text-text-muted">
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{toPersianDigits(seller.city)}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}

      <Dialog
        open={showCustomModal}
        onClose={closeCustomModal}
        dismissable={!submitting}
        title={<span className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-accent" aria-hidden="true" />سفارش طراحی اختصاصی پلاک</span>}
        description="نام، وزن تقریبی و جزئیات طرح را وارد کنید."
        size="sm"
        footer={customProductId !== null ? <Button type="submit" form="custom-order-form" block size="lg" loading={submitting}>ثبت درخواست طراحی</Button> : undefined}
      >
        {isCustomProductLoading ? (
          <LoadingState label="در حال بررسی طرح‌های سفارشی…" className="py-8" />
        ) : customProductError ? (
          <ErrorState
            title="دریافت طرح‌های سفارشی ممکن نشد"
            message={customProductError}
            onRetry={() => setCustomProductReloadKey(key => key + 1)}
          />
        ) : customProductId === null ? (
          <EmptyState
            icon={<Sparkles className="h-6 w-6" aria-hidden="true" />}
            title="طرح سفارشی در دسترس نیست"
            description={`در حال حاضر طرح سفارشی ${customMetal === 'gold' ? 'طلایی' : 'نقره‌ای'} در دسترس نیست.`}
          />
        ) : (
          <form id="custom-order-form" onSubmit={handleCustomOrderSubmit} className="space-y-4">
            <Input
              type="text"
              label="اسم دلخواه برای طراحی (فارسی یا انگلیسی):"
              required
              maxLength={255}
              disabled={submitting}
              value={customName}
              onChange={(e) => { setCustomName(e.target.value); setCustomError(null); }}
              placeholder="مثلاً: علی، مهسا، Love..."
              controlSize="lg"
              dir="auto"
              data-autofocus
            />
            <Input
              type="text"
              label={`وزن ${customMetal === 'gold' ? 'طلای' : 'نقره'} حدودی مد نظر (گرم):`}
              required
              disabled={submitting}
              value={customWeight ? toPersianDigits(customWeight) : ''}
              onChange={(e) => { setCustomWeight(e.target.value); setCustomError(null); }}
              placeholder="مثلاً: ۳.۵"
              controlSize="lg"
              inputMode="decimal"
              dir="ltr"
              className="text-start font-mono"
            />
            <Textarea
              label="توضیحات فونت یا طرح پیشنهادی (اختیاری):"
              maxLength={2000}
              disabled={submitting}
              value={customDescription}
              onChange={(e) => { setCustomDescription(e.target.value); setCustomError(null); }}
              placeholder="مثلاً: طرح نستعلیق دارای قاب گل..."
              rows={3}
            />
            {customError && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-xs font-bold leading-relaxed text-danger">{customError}</p>}
            <Card padding="sm" className="space-y-1 border-line bg-surface-subtle">
              <p className="text-xs font-bold text-text-strong">این مرحله فقط ثبت درخواست است.</p>
              <p className="text-2xs leading-relaxed text-text-muted">
                کارشناس فروشگاه وزن و طرح را بررسی می‌کند. قیمت و زمان ساخت پیش از پرداخت اعلام می‌شود و تا تأیید شما مبلغی از کیف پول کسر نمی‌شود.
              </p>
            </Card>
          </form>
        )}
      </Dialog>

      <Dialog
        open={statusMessage !== null}
        onClose={closeStatusMessage}
        title={statusMessage?.type === 'success' ? 'عملیات موفقیت‌آمیز بود' : 'خطا در عملیات'}
        size="sm"
        footer={<Button variant="secondary" block onClick={closeStatusMessage}>متوجه شدم</Button>}
      >
        <div className="text-center">
          <div className={`mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full ${statusMessage?.type === 'success' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`}>
            {statusMessage?.type === 'success' ? <Check className="h-6 w-6" aria-hidden="true" /> : <ShieldAlert className="h-6 w-6" aria-hidden="true" />}
          </div>
          <p className="text-sm leading-relaxed text-text" role={statusMessage?.type === 'success' ? 'status' : 'alert'}>
            {statusMessage?.text}
          </p>
        </div>
      </Dialog>
    </div>
  );
});

export default MarketplaceTab;
