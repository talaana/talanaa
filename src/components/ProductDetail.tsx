import React, { useRef, useState } from 'react';
import { Product, UserWallet, Transaction } from '../types';
import { calculateGoldProductPrice, formatToman, formatGram, toPersianDigits } from '../utils';
import { toUserError } from '../lib/errors';
import { ArrowRight, Sparkles, ShoppingBag, ArrowLeftRight } from 'lucide-react';
import { motion } from 'motion/react';
import { Badge, Button, Card, ErrorState } from './ui';

interface ProductDetailProps {
  product: Product;
  wallet: UserWallet;
  metal: 'gold' | 'silver';
  basePrice: number;
  onBack: () => void;
  onTransaction: (tx: Transaction) => Promise<void>;
}

type PendingAction = 'cash' | 'exchange';

export default function ProductDetail({ product, wallet, metal, basePrice, onBack, onTransaction }: ProductDetailProps) {
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const pendingActionRef = useRef(false);
  const attemptIdsRef = useRef<Partial<Record<PendingAction, string>>>({});

  const submitTransaction = async (action: PendingAction, tx: Transaction) => {
    if (pendingActionRef.current) return;
    pendingActionRef.current = true;
    setActionError(null);
    setPendingAction(action);
    try {
      await onTransaction(tx);
      onBack();
    } catch (error) {
      setActionError(toUserError(error, 'ثبت سفارش انجام نشد. دوباره تلاش کنید.'));
    } finally {
      pendingActionRef.current = false;
      setPendingAction(null);
    }
  };

  const attemptId = (action: PendingAction) => {
    attemptIdsRef.current[action] ??= `tx-${crypto.randomUUID()}`;
    return attemptIdsRef.current[action];
  };

  const handleBuyWithToman = () => {
    const priceDetails = calculateGoldProductPrice(product.weight, basePrice, product.wagePercentage, product.effectiveTaxPercentage);
    if (wallet.cashToman < priceDetails.finalPrice) {
      setActionError('موجودی کیف پول ریالی شما کافی نیست.');
      return;
    }
    const date = toPersianDigits(new Date().toLocaleDateString('fa-IR') + ' ' + new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }));
    void submitTransaction('cash', {
      id: attemptId('cash'), type: 'buy_product', title: `خرید ${product.title}`, date,
      amountToman: priceDetails.finalPrice, weightGrams: product.weight, status: 'completed',
      metal, productId: Number(product.id), paymentMethod: 'cash',
      details: `خرید فیزیکی محصول ${metal === 'gold' ? 'طلا' : 'نقره'} از غرفه «${product.sellerName}».`,
      image: product.image,
    });
  };

  const handleExchangeWithGold = () => {
    const priceDetails = calculateGoldProductPrice(product.weight, basePrice, product.wagePercentage, product.effectiveTaxPercentage);
    const wagesAndTaxes = priceDetails.wageVal + priceDetails.profitVal + priceDetails.taxVal;
    if (wallet.goldGrams < product.weight) {
      setActionError('موجودی طلای آب‌شده شما کافی نیست.');
      return;
    }
    if (wallet.cashToman < wagesAndTaxes) {
      setActionError('موجودی ریالی شما برای پرداخت اجرت و مالیات کافی نیست.');
      return;
    }
    const date = toPersianDigits(new Date().toLocaleDateString('fa-IR') + ' ' + new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }));
    void submitTransaction('exchange', {
      id: attemptId('exchange'), type: 'buy_product', title: `مبادله طلا با ${product.title}`, date,
      amountToman: wagesAndTaxes, weightGrams: product.weight, status: 'completed',
      metal, productId: Number(product.id), paymentMethod: 'gold',
      details: `مبادله ${formatGram(product.weight)} گرم طلای آب‌شده + ${formatToman(wagesAndTaxes)} تومان اجرت.`,
      image: product.image,
    });
  };

  const priceDetails = calculateGoldProductPrice(product.weight, basePrice, product.wagePercentage, product.effectiveTaxPercentage);
  const wagesAndTaxes = priceDetails.wageVal + priceDetails.profitVal + priceDetails.taxVal;
  const metalLabel = metal === 'gold' ? 'طلا' : 'نقره';

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.12, ease: 'easeOut' }} className="space-y-5" id="product-detail-page">
      <div className="flex items-center gap-3 border-b border-line-soft pb-3">
        <Button variant="ghost" size="lg" onClick={onBack} title="بازگشت به ویترین" aria-label="بازگشت به ویترین" disabled={pendingAction !== null}>
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Button>
        <h2 className="text-base font-bold text-text-strong">جزئیات و ساخت فاکتور رسمی</h2>
      </div>

      <div className="space-y-4">
        <Card padding="none" elevation="raised" className="relative aspect-video overflow-hidden bg-surface-subtle">
          <img src={product.image} alt={product.title} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          <Badge tone="accent" className="absolute bottom-3 end-3 bg-surface/95">{formatGram(product.weight)} گرم {metalLabel}</Badge>
        </Card>

        <Card as="section" padding="md" aria-labelledby="product-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="accent">{metal === 'gold' ? 'عیار ۱۸ (۷۵۰)' : 'نقره ۹۹۹'}</Badge>
            {product.sellerName ? <span className="text-2xs text-text-muted">غرفه: {toPersianDigits(product.sellerName)}</span> : null}
          </div>
          <h3 id="product-title" className="mt-2 text-base font-bold text-text-strong">{toPersianDigits(product.title)}</h3>
          <p className="mt-2 border-t border-line-soft pt-3 text-xs leading-relaxed text-text-muted">{toPersianDigits(product.description)}</p>
        </Card>

        <Card as="section" padding="md" aria-labelledby="invoice-formula-heading">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-3">
            <h4 id="invoice-formula-heading" className="text-sm font-bold text-text-strong">فرمول رسمی صنف طلا و جواهر</h4>
            <Badge tone="accent" size="sm">اتحادیه طلا</Badge>
          </div>
          <dl className="space-y-3 py-3 text-xs">
            <div className="flex items-start justify-between gap-4">
              <dt className="text-text-muted">ارزش {metal === 'gold' ? 'طلای خام ۱۸ عیار' : 'نقره خام ۹۹۹'}:</dt>
              <dd className="tnum shrink-0 font-bold text-text-strong" data-numeric="true">{formatToman(priceDetails.rawGoldVal)} تومان</dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-text-muted">اجرت ساخت کارمزد ({toPersianDigits(product.wagePercentage)}٪):</dt>
              <dd className="tnum shrink-0 font-bold text-text-strong" data-numeric="true">{formatToman(priceDetails.wageVal)} تومان</dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-text-muted">سود گالری طلا (۷٪ اتحادیه):</dt>
              <dd className="tnum shrink-0 font-bold text-text-strong" data-numeric="true">{formatToman(priceDetails.profitVal)} تومان</dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-text-muted">مالیات بر ارزش افزوده ({toPersianDigits(product.effectiveTaxPercentage)}٪ از سود و اجرت):</dt>
              <dd className="tnum shrink-0 font-bold text-text-strong" data-numeric="true">{formatToman(priceDetails.taxVal)} تومان</dd>
            </div>
          </dl>
          <div role="note" className="flex items-start gap-2 rounded-card border border-success-line bg-success-soft p-3 text-2xs leading-relaxed text-success-ink">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>قانون معافیت مالیاتی {metalLabel}: طبق مصوبه رسمی صنف، اصل {metalLabel} از مالیات معاف بوده و مالیات صرفاً بر روی سود و اجرت گالری اعمال شده است.</p>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <span className="text-xs font-bold text-text-strong">قیمت نهایی فاکتور رسمی:</span>
            <span className={`tnum text-base font-bold ${metal === 'gold' ? 'text-accent-ink' : 'text-text-strong'}`} data-numeric="true">{formatToman(priceDetails.finalPrice)} تومان</span>
          </div>
        </Card>

        <div className="space-y-3">
          {actionError && (
            <ErrorState
              title="ثبت سفارش انجام نشد"
              message={actionError}
              className="px-4 py-4"
            />
          )}

          <Button onClick={handleBuyWithToman} block size="xl" loading={pendingAction === 'cash'} disabled={pendingAction !== null} className="h-auto min-h-12 whitespace-normal py-3 text-sm">
            <ShoppingBag className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>پرداخت آنلاین نقدی فاکتور ({formatToman(priceDetails.finalPrice)} تومان)</span>
          </Button>

          {metal === 'gold' && (
            <Card as="section" padding="md">
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-sm font-bold text-accent-ink">مبادله بدون کارمزد با طلای آب‌شده</h4>
                <ArrowLeftRight className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-text-muted">
                با کسر دقیق {formatGram(product.weight)} گرم از موجودی طلای آب‌شده شما، فقط مابه‌التفاوت اجرت ساخت، سود و مالیات معادل <span className="font-bold text-accent-ink">{formatToman(wagesAndTaxes)} تومان</span> را از کیف پول پرداخت نمایید.
              </p>
              <Button onClick={handleExchangeWithGold} variant="secondary" block size="lg" loading={pendingAction === 'exchange'} disabled={pendingAction !== null} className="mt-3 h-auto min-h-12 py-3 text-xs">
                کسر گرم طلای آب‌شده + پرداخت نقدی کارمزد
              </Button>
            </Card>
          )}
        </div>
      </div>
    </motion.div>
  );
}
