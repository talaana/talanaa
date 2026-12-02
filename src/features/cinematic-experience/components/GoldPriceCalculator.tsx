import React from 'react';
import type { GoldProduct } from '../types/goldProduct';
import {
  computePriceBreakdown,
  gramsToMesghal,
  gramsToSoot,
} from '../types/goldProduct';
import { toPersianDigits } from '../utils/jalali';

function fmtToman(n: number): string {
  return toPersianDigits(Math.round(n).toLocaleString('en-US'));
}

function fmtWeight(n: number): string {
  return toPersianDigits(n.toFixed(3));
}

interface Props {
  product: GoldProduct;
  rawGoldPerGramToman: number;
}

/**
 * Live gold price breakdown for a jewelry piece, following the gold union
 * formula: ((raw gram price + making wage) × weight) + gallery profit + tax.
 */
export default function GoldPriceCalculator({ product, rawGoldPerGramToman }: Props) {
  const b = computePriceBreakdown(product, rawGoldPerGramToman);
  const mesghal = gramsToMesghal(product.weightGrams);
  const soot = gramsToSoot(product.weightGrams);

  const rows: Array<{ label: string; value: string; strong?: boolean }> = [
    { label: 'قیمت هر گرم طلای خام', value: `${fmtToman(b.rawGoldPerGramToman)} تومان` },
    { label: 'اجرت ساخت هر گرم', value: `${fmtToman(product.makingWagePerGramToman)} تومان` },
    { label: 'ارزش طلای خام', value: `${fmtToman(b.rawGoldTotalToman)} تومان` },
    { label: 'اجرت ساخت کل', value: `${fmtToman(b.makingWageTotalToman)} تومان` },
    { label: 'سود گالری', value: `${fmtToman(b.galleryProfitToman)} تومان` },
    { label: 'مالیات بر ارزش افزوده', value: `${fmtToman(b.taxToman)} تومان` },
    { label: 'قیمت نهایی فاکتور', value: `${fmtToman(b.finalPriceToman)} تومان`, strong: true },
  ];

  return (
    <div className="space-y-3 text-2xs" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-subtle px-3 py-2">
        <span className="font-bold text-text-muted">وزن دقیق</span>
        <span className="font-bold text-text-strong tnum">
          {fmtWeight(product.weightGrams)} گرم · {fmtWeight(mesghal)} مثقال · {fmtWeight(soot)} سوت
        </span>
      </div>
      <div className="space-y-2 pt-1">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start justify-between gap-4">
            <span className={row.strong ? 'font-extrabold text-accent-ink' : 'font-bold text-text-muted'}>{row.label}</span>
            <span className={`text-end font-bold tnum ${row.strong ? 'text-sm text-accent-ink' : 'text-text'}`}>{row.value}</span>
          </div>
        ))}
      </div>
      <p className="rounded-control bg-success-soft px-3 py-2 text-2xs font-bold leading-relaxed text-success-ink">
        اصل طلا از مالیات معاف است؛ مالیات صرفاً بر اجرت ساخت و سود گالری اعمال شده است.
      </p>
    </div>
  );
}
