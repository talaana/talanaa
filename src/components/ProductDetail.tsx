import React from 'react';
import { Product, UserWallet, Transaction } from '../types';
import { formatWeight, toPersianDigits } from '../utils';
import { ArrowRight } from 'lucide-react';
import { motion } from 'motion/react';

interface ProductDetailProps {
  product: Product;
  wallet: UserWallet;
  goldPrice18k: number | null;
  silverPrice999: number | null;
  activeMetal: 'gold' | 'silver';
  basePrice: number | null;
  onBack: () => void;
  onTransaction: (tx: Transaction) => void;
}

/**
 * A storefront invoice needs raw metal + wage + profit + VAT. The public price API
 * supplies the raw rate and the product payload supplies wage/VAT, but the union
 * profit percentage is only exposed behind the admin pricing endpoint. No amount is
 * therefore derived here: the screen shows «ناموجود» and the action stays disabled
 * until the server can price the line (the server also reprices every purchase).
 */
export default function ProductDetail({ product, wallet, goldPrice18k, silverPrice999, activeMetal, basePrice, onBack, onTransaction }: ProductDetailProps) {

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.12, ease: 'easeOut' }} className="space-y-5" id="product-detail-page">
      <div className="flex items-center justify-between pb-3 mb-4">
        <button onClick={onBack} className="text-slate-600 hover:text-slate-800 transition-colors focus:outline-none p-1" title="بازگشت به ویترین">
          <ArrowRight className="w-5 h-5" />
        </button>
        <span className="text-sm font-black text-slate-800">جزئیات و ساخت فاکتور رسمی</span>
        <div className="w-6 h-6"></div>
      </div>

      <div className="space-y-4">
        <div className="relative aspect-video rounded-3xl overflow-hidden bg-slate-50 border border-slate-100 shadow-sm">
          <img src={product.image} alt={product.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          <span className="absolute bottom-3 right-3 bg-white/95 px-2.5 py-1 rounded-xl text-xs font-black text-amber-800 border border-slate-100 shadow-sm">
            {formatWeight(product.weight)} گرم طلا
          </span>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-slate-100/80 shadow-xs space-y-1.5">
          <div className="flex justify-between items-center flex-row-reverse">
            <span className="text-[9px] bg-amber-50 text-amber-700 px-2.5 py-0.5 rounded-full font-black">عیار ۱۸ (۷۵۰)</span>
            {product.sellerName ? <span className="text-[10px] text-slate-400 font-extrabold">غرفه: {toPersianDigits(product.sellerName)}</span> : <span />}
          </div>
          <h3 className="text-sm font-black text-slate-800">{toPersianDigits(product.title)}</h3>
          <p className="text-[11px] text-slate-500 leading-relaxed pt-1.5 border-t border-slate-50 mt-1.5 font-medium">{toPersianDigits(product.description)}</p>
        </div>

        <div className="rounded-2xl bg-amber-50 p-4 text-center text-xs font-bold text-amber-700" role="status">
          قیمت لحظه‌ای ناموجود است؛ فاکتور و خرید موقتاً غیرفعال است.
        </div>

        <div className="space-y-3">
          <button disabled className="w-full bg-gradient-to-r from-amber-600 to-amber-500 text-white py-4 rounded-2xl font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition-all disabled:opacity-40 disabled:cursor-not-allowed">
            <span>پرداخت آنلاین نقدی فاکتور (ناموجود)</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
}
