import React from 'react';
import { ShoppingBag, Gem, Scale } from 'lucide-react';
import type { GoldProduct } from '../types/goldProduct';
import { gramsToMesghal, gramsToSoot } from '../types/goldProduct';
import { toPersianDigits } from '../utils/jalali';
import GoldPriceCalculator from './GoldPriceCalculator';
import { Badge, Button, Dialog } from '../../../components/ui';

interface Props {
  product: GoldProduct | null;
  rawGoldPerGramToman: number;
  onClose: () => void;
  onAddToBag: (product: GoldProduct) => void;
  onDirectPurchase: (product: GoldProduct) => void;
  onBookVip: () => void;
}

export default function HotspotDetailModal({
  product,
  rawGoldPerGramToman,
  onClose,
  onAddToBag,
  onDirectPurchase,
  onBookVip,
}: Props) {
  if (!product) return null;

  return (
    <Dialog
      open
      onClose={onClose}
      tone="ink"
      presentation="sheet"
      size="md"
      title={
        <span className="flex flex-col items-start gap-2">
          <Badge tone="accent" size="sm">عیار {toPersianDigits(product.karat)}</Badge>
          <span>{product.title}</span>
        </span>
      }
      description="مشخصات قطعه و محاسبه شفاف قیمت"
      footer={
        <div className="grid w-full gap-2 sm:grid-cols-2">
          <Button variant="ink" onClick={() => onAddToBag(product)}>
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            افزودن به سبد
          </Button>
          <Button variant="secondary" className="border-white/15 bg-white text-slate-950 hover:bg-accent-softer" onClick={() => onDirectPurchase(product)}>
            خرید مستقیم
          </Button>
          <Button variant="ink" block className="sm:col-span-2" onClick={onBookVip}>
            رزرو سالن VIP برای این قطعه
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-card border border-white/10 bg-white/5 p-3">
          <Scale className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          <div>
            <p className="text-sm font-bold text-white">
              {toPersianDigits(product.weightGrams.toFixed(3))} گرم
            </p>
            <p className="mt-0.5 text-2xs text-text-ink-muted">
              {toPersianDigits(gramsToMesghal(product.weightGrams).toFixed(3))} مثقال ·{' '}
              {toPersianDigits(gramsToSoot(product.weightGrams).toFixed(2))} سوت
            </p>
          </div>
        </div>

        {product.gemstone && (
          <div className="rounded-card border border-white/10 bg-white/5 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-accent">
              <Gem className="h-4 w-4" aria-hidden="true" />
              مشخصات سنگ قیمتی
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-2xs">
              <SpecRow label="قیراط" value={toPersianDigits(product.gemstone.carat)} />
              <SpecRow label="رنگ" value={product.gemstone.color} />
              <SpecRow label="شفافیت" value={product.gemstone.clarity} />
              <SpecRow label="تراش" value={product.gemstone.cut} />
            </dl>
            <p className="mt-3 border-t border-white/10 pt-3 text-2xs font-bold text-text-ink-muted">
              گواهی {product.gemstone.certificate}
            </p>
          </div>
        )}

        <GoldPriceCalculator product={product} rawGoldPerGramToman={rawGoldPerGramToman} />
      </div>
    </Dialog>
  );
}

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="font-bold text-text-ink-muted">{label}</dt>
      <dd className="text-start font-bold text-white">{value}</dd>
    </>
  );
}
