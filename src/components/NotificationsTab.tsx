import React, { useEffect, useState } from 'react';
import { ArrowRight, Bell, Sparkles, ShoppingBag, TrendingUp, Info } from 'lucide-react';
import { motion } from 'motion/react';
import { toPersianDigits, formatTomanWithUnit } from '../utils';
import { prices } from '../api';

interface NotificationsTabProps {
  onBack: () => void;
}

type MarketState =
  | { state: 'loading' }
  | { state: 'error' }
  | { state: 'empty' }
  | { state: 'ready'; last: { date: string; price: number }; previous: { date: string; price: number } | null };

/**
 * Observed at in Tehran time. History rows carry a server timestamp but no
 * `generated_at`, so a relative "N minutes ago" would compare it with the
 * visitor's clock; the absolute Tehran time is the honest label here.
 */
function tehranStamp(date: string): string {
  const parsed = new Date(date);
  if (!Number.isFinite(parsed.getTime())) return '—';
  return parsed.toLocaleString('fa-IR', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function marketNotification(market: MarketState) {
  if (market.state === 'loading') {
    return { title: 'نرخ بازار طلا', text: 'در حال دریافت تاریخچه واقعی نرخ بازار...', time: '—', unread: false, action: null };
  }
  if (market.state === 'error') {
    return { title: 'نرخ بازار طلا', text: 'دریافت تغییر قیمت بازار ممکن نشد؛ دوباره تلاش کنید.', time: '—', unread: false, action: null };
  }
  if (market.state === 'empty') {
    return { title: 'نرخ بازار طلا', text: 'تاریخچه‌ای از نرخ بازار ثبت نشده است؛ تغییر قیمت در دسترس نیست.', time: '—', unread: false, action: null };
  }

  const { last, previous } = market;
  const time = tehranStamp(last.date);
  if (previous === null) {
    return {
      title: 'نرخ بازار طلا',
      text: `آخرین نرخ ثبت‌شده طلای ۱۸ عیار ${formatTomanWithUnit(last.price, 'تومان')} است.`,
      time,
      unread: false,
      action: null,
    };
  }

  const diff = last.price - previous.price;
  if (diff === 0) {
    return {
      title: 'نرخ بازار طلا',
      text: `طلای ۱۸ عیار بدون تغییر در ${formatTomanWithUnit(last.price, 'تومان')} ماند.`,
      time,
      unread: false,
      action: null,
    };
  }

  const percent = previous.price > 0 ? Math.abs((diff / previous.price) * 100) : null;
  if (percent === null) {
    return {
      title: 'نرخ بازار طلا',
      text: `نرخ طلای ۱۸ عیار به ${formatTomanWithUnit(last.price, 'تومان')} تغییر کرد.`,
      time,
      unread: false,
      action: null,
    };
  }

  const direction = diff > 0 ? 'با رشد' : 'با کاهش';
  const percentText = toPersianDigits(String(Number(percent.toFixed(2))));
  return {
    title: 'نرخ بازار طلا',
    text: `طلای ۱۸ عیار ${direction} ${percentText}٪ به ${formatTomanWithUnit(last.price, 'تومان')} رسید.`,
    time,
    unread: false,
    action: null,
  };
}

export default function NotificationsTab({ onBack }: NotificationsTabProps) {
  const [market, setMarket] = useState<MarketState>({ state: 'loading' });

  useEffect(() => {
    let cancelled = false;
    prices.history('gold_18k', 'weekly')
      .then((rows: any[]) => {
        if (cancelled) return;
        const valid = Array.isArray(rows)
          ? rows.filter((row) => row && row.date && row.price !== null && Number.isFinite(Number(row.price)) && Number(row.price) > 0)
            .map((row) => ({ date: String(row.date), price: Number(row.price) }))
          : [];
        if (valid.length === 0) {
          setMarket({ state: 'empty' });
          return;
        }
        setMarket({
          state: 'ready',
          last: valid[valid.length - 1],
          previous: valid.length > 1 ? valid[valid.length - 2] : null,
        });
      })
      .catch(() => { if (!cancelled) setMarket({ state: 'error' }); });
    return () => { cancelled = true; };
  }, []);

  const marketItem = marketNotification(market);
  const notifications = [
    {
      id: 1,
      title: marketItem.title,
      text: marketItem.text,
      unread: marketItem.unread,
      time: marketItem.time,
      type: 'market',
      icon: <TrendingUp className="w-4 h-4 text-emerald-500" />,
    },
    // The remaining feed is product/system copy with no market figures in it; it is
    // still static sample content and is reported as such rather than presented as live.
    {
      id: 2,
      title: 'سفارش موفق زیورآلات',
      text: 'خرید انگشتر طرح اسلیمی ثبت شد و آماده ارسال از گالری زرین است.',
      unread: false,
      time: 'دیروز',
      type: 'order',
      icon: <ShoppingBag className="w-4 h-4 text-amber-500" />,
    },
    {
      id: 3,
      title: 'بروزرسانی بازار طلانا',
      text: 'طلافروشی جدید «گالری مهر» به ویترین طلانا اضافه شد. از کارهای جدید دیدن کنید.',
      unread: false,
      time: '۲ روز پیش',
      type: 'info',
      icon: <Sparkles className="w-4 h-4 text-indigo-500" />,
    },
    {
      id: 4,
      title: 'امنیت حساب کاربری',
      text: 'ورود با اثر انگشت برای امنیت بالاتر به بخش تنظیمات طلانا اضافه شد.',
      unread: false,
      time: '۴ روز پیش',
      type: 'system',
      icon: <Info className="w-4 h-4 text-slate-500" />,
    },
  ];

  return (
    <div className="space-y-4 max-w-md mx-auto lg:max-w-none lg:mx-0 lg:px-6 px-4 py-4 text-right" id="notifications-view">
      
      {/* Dedicated Header with Left aligned back button */}
      <div className="flex items-center justify-between pb-3 mb-2">
        <button 
          onClick={onBack}
          className="text-slate-600 hover:text-slate-800 transition-colors focus:outline-none p-1"
          title="بازگشت"
        >
          <ArrowRight className="w-5 h-5" />
        </button>
        <span className="text-sm font-black text-slate-800">اطلاع‌رسانی و اخبار طلانا</span>
        <div className="w-6 h-6"></div> {/* Spacer for symmetry */}
      </div>

      <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
        {notifications.map((n, i) => (
          <motion.div
            key={n.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className={`p-4 rounded-2xl border transition-all flex flex-row-reverse items-start gap-3.5 ${
              n.unread 
                ? 'bg-amber-50/50 border-amber-200/60 shadow-sm shadow-amber-50/20' 
                : 'bg-white border-slate-100 shadow-xs'
            }`}
          >
            {/* Visual Icon Badge */}
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
              n.unread ? 'bg-amber-100 text-amber-700' : 'bg-slate-50 text-slate-600'
            }`}>
              {n.icon}
            </div>

            {/* Notification content */}
            <div className="flex-1 space-y-1">
              <div className="flex justify-between items-center flex-row-reverse">
                <span className="text-[9px] text-slate-400 font-bold">{toPersianDigits(n.time)}</span>
                <span className={`text-xs font-black ${n.unread ? 'text-amber-800' : 'text-slate-800'}`}>
                  {n.title}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed font-medium">
                {toPersianDigits(n.text)}
              </p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
