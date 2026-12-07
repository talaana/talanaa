import React, { useState, memo, useMemo, useEffect } from 'react';
import { UserWallet, Transaction } from '../types';
import { categories as categoriesApi, prices as pricesApi } from '../api';
import { formatToman, formatGram, toPersianDigits, formatTomanWithUnit, formatAgeFa } from '../utils';
import type { PriceDisplayStatus } from '../App';
import { 
  ChevronLeft, 
  ChevronDown, 
  Eye, 
  EyeOff, 
  Coins, 
  Wallet, 
  TrendingUp, 
  ChevronRight,
  CircleDollarSign,
  CalendarDays,
  Repeat,
  Hammer,
  Truck,
  History,
  Gift,
  Users,
  Check,
  Sparkles,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import BannerSlider from './BannerSlider';
import CategoryIcon from './CategoryIcon';
import ServiceLoan from './ServiceLoan';
import ServiceInstallment from './ServiceInstallment';
import ServiceAutoOrder from './ServiceAutoOrder';
import ServiceDelivery from './ServiceDelivery';
import ServiceGiftCard from './ServiceGiftCard';
import ServiceZargar from './ServiceZargar';

interface HomeDashboardProps {
  wallet: UserWallet;
  goldPrice18k: number | null;
  silverPrice999: number | null;
  priceTrend: 'up' | 'down' | 'stable';
  priceStatus: PriceDisplayStatus;
  priceAgeSeconds: number | null;
  activeMetal: 'gold' | 'silver';
  showBalances: boolean;
  onToggleBalances: () => void;
  onNavigateToTab: (tabId: string, categoryFilter?: string | null) => void;
  onTransaction: (tx: Transaction) => void;
  onServicePageToggle: (open: boolean) => void;
  isMarketplace?: boolean;
}

const HomeDashboard = memo(function HomeDashboard({
  wallet,
  goldPrice18k,
  silverPrice999,
  priceTrend,
  priceStatus,
  priceAgeSeconds,
  activeMetal,
  showBalances,
  onToggleBalances,
  onNavigateToTab,
  onTransaction,
  onServicePageToggle,
  isMarketplace = true,
}: HomeDashboardProps) {
  const [selectedInterval, setSelectedInterval] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [showVaultModal, setShowVaultModal] = useState(false);
  const [servicePage, setServicePage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [activeHistory, setActiveHistory] = useState<{ date: string; price: number }[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError(false);
    setActiveHistory([]);
    setHoveredIndex(null);
    pricesApi.history(activeMetal === 'gold' ? 'gold_18k' : 'silver_999', selectedInterval)
      .then(rows => {
        if (cancelled || !Array.isArray(rows)) return;
        setActiveHistory(rows
          .map(row => ({ date: row.date, price: Number(row.price) }))
          .filter(row => Number.isFinite(row.price) && row.price > 0));
      })
      .catch(() => { if (!cancelled) setHistoryError(true); })
      .finally(() => { if (!cancelled) setHistoryLoading(false); });
    return () => { cancelled = true; };
  }, [activeMetal, selectedInterval]);

  // API-loaded categories
  const [apiCategories, setApiCategories] = useState<{id: string; name: string; icon: string}[]>([]);
  useEffect(() => {
    categoriesApi.list().then(data => setApiCategories(data.map((c: any) => ({
      id: c.slug, name: c.name, icon: c.icon
    })))).catch(() => {});
  }, []);

  // Live metal price and label based on active tab
  const activePrice = activeMetal === 'gold' ? goldPrice18k : silverPrice999;
  const activeMetalLabel = activeMetal === 'gold' ? 'طلای ۱۸ عیار' : 'نقره ۹۹۹';
  const activeMetalUnit = 'گرم';

  // Use real wallet silver grams instead of hardcoded value
  const activeMetalHolding = activeMetal === 'gold' ? wallet.goldGrams : (wallet.silverGrams || 0);

  // Gold vault has total balance vs withdrawable balance
  //
  // These used to be the constants 2.858 / 48.500, so the card named "موجودی کل در صندوق"
  // showed a box of gold that does not exist whenever the real balance differed. The wallet has
  // no holds/locked concept, so there is exactly one real figure until a backend adds one.
  const activeTotalMetal = activeMetalHolding;
  const activeWithdrawableMetal = activeMetalHolding;

  // Chart price history comes only from /api/prices/history.
  // SVG Chart Calculations (memoized)
  const chartWidth = 380;
  const chartHeight = 140;
  const paddingX = 40;
  const paddingY = 15;

  const { points, pathD, areaD, percentChange, percentSign, percentColor, intervalLabel } = useMemo(() => {
    const label = selectedInterval === 'daily' ? 'روزانه' : selectedInterval === 'weekly' ? 'هفتگی' : 'ماهانه';
    if (activeHistory.length < 2) {
      return { points: [], pathD: '', areaD: '', percentChange: null, percentSign: '', percentColor: '', intervalLabel: label };
    }
    const prices = activeHistory.map(h => h.price);
    const minPrice = Math.min(...prices) * 0.997;
    const maxPrice = Math.max(...prices) * 1.003;
    const priceRange = Math.max(1, maxPrice - minPrice);

    const pts = activeHistory.map((pt, index) => {
      const x = paddingX + ((activeHistory.length - 1 - index) / (activeHistory.length - 1)) * (chartWidth - paddingX * 2);
      const y = chartHeight - paddingY - ((pt.price - minPrice) / priceRange) * (chartHeight - paddingY * 2);
      return { x, y, data: pt };
    });

    const d = pts.reduce((acc, p, i) => i === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`, '');
    const a = `${d} L ${pts[pts.length - 1].x} ${chartHeight - paddingY} L ${pts[0].x} ${chartHeight - paddingY} Z`;

    const fPrice = activeHistory[0].price;
    const lPrice = activeHistory[activeHistory.length - 1].price;
    const change = fPrice === 0 ? null : ((lPrice - fPrice) / fPrice) * 100;
    const sign = change !== null && change >= 0 ? '+' : '';
    const color = change !== null && change >= 0 ? 'text-emerald-500' : 'text-rose-500';

    return { points: pts, pathD: d, areaD: a, percentChange: change, percentSign: sign, percentColor: color, intervalLabel: label };
  }, [activeHistory, selectedInterval]);

  const activeDisplayPoint = hoveredIndex !== null ? points[hoveredIndex]?.data : activeHistory[activeHistory.length - 1];

  // Services Grid Mapping (static, no deps needed)
  const servicesList = useMemo(() => [
    { id: 'loan', label: 'وام آنی', sub: 'بدون ضامن', icon: <CircleDollarSign className="w-5 h-5" />, color: 'bg-amber-50 text-amber-600 border-amber-100' },
    { id: 'installment', label: 'خرید قسطی', sub: 'بیمه صنف طلا', icon: <CalendarDays className="w-5 h-5" />, color: 'bg-emerald-50 text-emerald-600 border-emerald-100' },
    { id: 'auto', label: 'سفارش خودکار', sub: 'خرید پس‌انداز', icon: <Repeat className="w-5 h-5" />, color: 'bg-blue-50 text-blue-600 border-blue-100' },
    { id: 'zargar', label: 'طرح زرگر', sub: 'سفارش آنلاین ملزومات', icon: <Hammer className="w-5 h-5" />, color: 'bg-purple-50 text-purple-600 border-purple-100' },
    { id: 'delivery', label: 'تحویل طلا', sub: 'پست بیمه‌شده', icon: <Truck className="w-5 h-5" />, color: 'bg-teal-50 text-teal-600 border-teal-100' },
    { id: 'history', label: 'تاریخچه', sub: 'تراکنش‌ها', icon: <History className="w-5 h-5" />, color: 'bg-slate-50 text-slate-600 border-slate-100' },
    { id: 'gift', label: 'کارت هدیه', sub: 'طرح شکیل سفارشی', icon: <Gift className="w-5 h-5" />, color: 'bg-rose-50 text-rose-600 border-rose-100' },
    { id: 'invite', label: 'دعوت از دوستان', sub: 'کد هدیه طلایی', icon: <Users className="w-5 h-5" />, color: 'bg-indigo-50 text-indigo-600 border-indigo-100' },
  ], []);

  const handleServiceClick = (id: string) => {
    if (id === 'history') { onNavigateToTab('orders'); return; }
    if (id === 'invite') { onNavigateToTab('profile'); return; }
    if (id === 'zargar') { onServicePageToggle(true); setServicePage('zargar'); return; }
    onServicePageToggle(true);
    setServicePage(id);
  };

  return (
    <div className="space-y-3.5 px-4 py-2 text-slate-800 pb-2 text-right max-w-md mx-auto lg:max-w-none lg:mx-0 lg:px-6" id="home-dashboard">
      {/* Service Pages */}
      {servicePage === 'zargar' && <ServiceZargar wallet={wallet} activeMetal={activeMetal} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={setToast} />}
      {servicePage === 'loan' && <ServiceLoan wallet={wallet} activeMetal={activeMetal} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={setToast} />}
      {servicePage === 'installment' && <ServiceInstallment wallet={wallet} activeMetal={activeMetal} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={setToast} />}
      {servicePage === 'auto' && <ServiceAutoOrder wallet={wallet} activeMetal={activeMetal} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={setToast} />}
      {servicePage === 'delivery' && <ServiceDelivery wallet={wallet} activeMetal={activeMetal} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={setToast} />}
      {servicePage === 'gift' && <ServiceGiftCard wallet={wallet} activeMetal={activeMetal} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={setToast} />}

      {servicePage && <div />}

      {!servicePage && (<>
      
      {/* 1. Unified User Authenticated Wallet Box */}
      <div className="bg-white border border-slate-100 rounded-3xl p-5 shadow-sm space-y-4 relative overflow-hidden" id="wealth-card">
        {/* Section A: Metal Balance (Above Cash Balance) with down arrow */}
        <div className="flex items-center justify-between">
          {/* Label on the right (renders on right in RTL) */}
          <div>
            <button 
              onClick={() => setShowVaultModal(true)}
              className="flex items-center gap-1.5 text-slate-400 font-extrabold text-[11px] bg-slate-50 border border-slate-100/60 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition-all focus:outline-none"
            >
              <span>{activeMetal === 'gold' ? 'طلای در دسترس' : 'نقره در دسترس'}</span>
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>

          {/* Value and eye icon on the left (renders on left in RTL) */}
          <div className="flex items-center gap-2">
            <div className="flex flex-col items-end text-right">
              <div className="text-lg font-black text-slate-800 flex items-baseline gap-1">
                {showBalances ? (
                  <>
                    <span>{formatGram(activeMetalHolding)}</span>
                    <span className="text-xs font-bold text-slate-400">{activeMetalUnit}</span>
                  </>
                ) : (
                  <span className="text-sm leading-none tracking-widest font-black">****</span>
                )}
              </div>
              {/* Show price equivalent under grams */}
              {showBalances ? (
                <div className={`text-xs font-extrabold ${activeMetal === 'gold' ? 'text-amber-600' : 'text-slate-500'} mt-0.5`} dir="rtl">
                  {priceStatus === 'loading'
                    ? 'در حال دریافت نرخ...'
                    : priceStatus === 'error'
                      ? 'نرخ در دسترس نیست'
                      : activePrice === null
                        ? 'ناموجود'
                        : formatTomanWithUnit(Math.round(activeMetalHolding * activePrice), 'تومان')}
                  {priceStatus === 'stale' && activePrice !== null && (
                    <span className="block text-[9px] font-bold text-amber-600">
                      بر اساس نرخ {priceAgeSeconds !== null ? formatAgeFa(priceAgeSeconds) : 'قدیمی'}
                    </span>
                  )}
                </div>
              ) : (
                <div className="text-[10px] font-bold text-slate-300 mt-0.5">****</div>
              )}
            </div>

            {/* The eye button right next to the grams */}
            <button 
              onClick={onToggleBalances}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-50 transition-all focus:outline-none"
              title={showBalances ? "مخفی کردن مبالغ" : "نمایش مبالغ"}
            >
              {showBalances ? <Eye className="w-4.5 h-4.5" /> : <EyeOff className="w-4.5 h-4.5" />}
            </button>
          </div>
        </div>

        {/* Section B: Cash Balance (Below Metal Balance) */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <span className="text-slate-400 font-extrabold text-[11px]">موجودی کیف پول</span>
          <div className="text-sm font-extrabold text-slate-700 flex items-baseline gap-1">
            {showBalances ? (
              <>
                <span>{formatToman(wallet.cashToman)}</span>
                <span className="text-xs font-bold text-slate-400">تومان</span>
              </>
            ) : (
              <span className="text-xs leading-none tracking-widest font-black">****</span>
            )}
          </div>
        </div>
      </div>

      {/* 3. Quick Services Grid — marketplace only */}
      {isMarketplace && (<>
      {activeMetal === 'gold' ? (
        <div className="bg-white border border-slate-100 rounded-3xl p-3.5 shadow-sm" id="services-grid-section">
          <h3 className="text-xs font-black text-slate-700 mb-2.5 text-right">دسترسی سریع و خدمات طلانا</h3>
          <div className="grid grid-cols-4 lg:grid-cols-8 gap-1.5">
            {servicesList.map((srv) => (
              <button
                key={srv.id}
                onClick={() => handleServiceClick(srv.id)}
                className="bg-slate-50 border border-slate-100/60 hover:border-amber-200/80 hover:bg-amber-50/10 p-2 rounded-2xl flex flex-col items-center justify-center text-center gap-1 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 focus:outline-none group"
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center transition-transform group-hover:scale-102 border ${srv.color}`}>
                  {srv.icon}
                </div>
                <span className="text-[9.5px] font-black text-slate-700 leading-tight block mt-0.5">{srv.label}</span>
                <span className="text-[7px] font-bold text-slate-500 tracking-tight leading-none block mt-0.5">{srv.sub}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-100 rounded-3xl p-3.5 shadow-sm" id="silver-services-grid-section">
          <h3 className="text-xs font-black text-slate-700 mb-2.5 text-right">خدمات نقره طلانا</h3>
          <div className="grid grid-cols-4 lg:grid-cols-8 gap-1.5">
            <button
              onClick={() => handleServiceClick('deposit')}
              className="bg-slate-50 border border-slate-100/60 hover:border-slate-200 hover:bg-slate-100/40 p-2 rounded-2xl flex flex-col items-center justify-center text-center gap-1 transition-all focus:outline-none group"
            >
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 text-slate-600 border border-slate-200/50">
                <Coins className="w-4.5 h-4.5 text-slate-500" />
              </div>
              <span className="text-[9.5px] font-black text-slate-700 leading-tight block mt-1">واریز</span>
            </button>

            <button
              onClick={() => handleServiceClick('withdraw')}
              className="bg-slate-50 border border-slate-100/60 hover:border-slate-200 hover:bg-slate-100/40 p-2 rounded-2xl flex flex-col items-center justify-center text-center gap-1 transition-all focus:outline-none group"
            >
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 text-slate-600 border border-slate-200/50">
                <CircleDollarSign className="w-4.5 h-4.5 text-slate-500" />
              </div>
              <span className="text-[9.5px] font-black text-slate-700 leading-tight block mt-1">برداشت</span>
            </button>

            <button
              onClick={() => handleServiceClick('delivery')}
              className="bg-slate-50 border border-slate-100/60 hover:border-slate-200 hover:bg-slate-100/40 p-2 rounded-2xl flex flex-col items-center justify-center text-center gap-1 transition-all focus:outline-none group"
            >
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 text-slate-600 border border-slate-200/50">
                <Truck className="w-4.5 h-4.5 text-slate-500" />
              </div>
              <span className="text-[9.5px] font-black text-slate-700 leading-tight block mt-1">تحویل نقره</span>
            </button>

            <button
              onClick={() => handleServiceClick('history')}
              className="bg-slate-50 border border-slate-100/60 hover:border-slate-200 hover:bg-slate-100/40 p-2 rounded-2xl flex flex-col items-center justify-center text-center gap-1 transition-all focus:outline-none group"
            >
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 text-slate-600 border border-slate-200/50">
                <History className="w-4.5 h-4.5 text-slate-500" />
              </div>
              <span className="text-[9.5px] font-black text-slate-700 leading-tight block mt-1">تاریخچه</span>
            </button>
          </div>
        </div>
      )}
      </>)}

      {/* 4. Banner Slider Section */}
      <BannerSlider />

      {/* 5. Pricing Chart Section (Daily, Weekly, Monthly) */}
      <div className="bg-white border border-slate-100 rounded-3xl p-4 shadow-sm" id="gold-chart-card">
        <div className="flex items-center justify-between mb-4 flex-row">
          <h3 className="text-xs font-black text-slate-700 flex items-center gap-1 flex-row">
            <span>نمودار قیمت {activeMetal === 'gold' ? 'طلا' : 'نقره'}</span>
          </h3>
          
          {/* Real-time interval percentage change display or hovered price */}
          <div className="text-[10px] font-black text-slate-500">
            {hoveredIndex !== null && activeHistory[hoveredIndex] ? (
              <span className={activeMetal === 'gold' ? 'text-amber-600' : 'text-slate-600'}>
                {toPersianDigits(`${activeHistory[hoveredIndex].date}: ${formatTomanWithUnit(activeHistory[hoveredIndex].price, 'تومان')}`)}
              </span>
            ) : historyLoading ? (
              <span>در حال دریافت تاریخچه...</span>
            ) : percentChange !== null ? (
              <span className={percentColor}>
                تغییرات {intervalLabel}: {toPersianDigits(`${percentSign}${percentChange.toFixed(2)}٪`)}
              </span>
            ) : (
              <span>{historyError ? 'دریافت تاریخچه ناموفق بود' : 'تاریخچه کافی موجود نیست'}</span>
            )}
          </div>
        </div>

        {/* Interactive SVG Chart */}
        {activeHistory.length >= 2 ? <div className="relative h-36 flex items-center justify-center">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-full cursor-crosshair"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              // Scale mouse pixel position to SVG viewBox coordinates
              const scaleX = chartWidth / rect.width;
              const svgX = (e.clientX - rect.left) * scaleX;
              const chartContentWidth = chartWidth - paddingX * 2;
              const step = chartContentWidth / (activeHistory.length - 1);
              const rawIdx = Math.min(
                activeHistory.length - 1,
                Math.max(0, Math.round((svgX - paddingX) / step))
              );
              const idx = activeHistory.length - 1 - rawIdx;
              setHoveredIndex(idx);
            }}
            onMouseLeave={() => setHoveredIndex(null)}
          >
            <defs>
              <linearGradient id="metalChartGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={activeMetal === 'gold' ? '#ca8a04' : '#64748b'} stopOpacity="0.12" />
                <stop offset="100%" stopColor={activeMetal === 'gold' ? '#ca8a04' : '#64748b'} stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Grid lines */}
            <line x1={paddingX} y1={paddingY} x2={chartWidth - paddingX} y2={paddingY} stroke="#f8fafc" />
            <line x1={paddingX} y1={chartHeight / 2} x2={chartWidth - paddingX} y2={chartHeight / 2} stroke="#f1f5f9" strokeDasharray="3,3" />
            <line x1={paddingX} y1={chartHeight - paddingY} x2={chartWidth - paddingX} y2={chartHeight - paddingY} stroke="#f1f5f9" />

            {/* Area path */}
            <path d={areaD} fill="url(#metalChartGradient)" />

            {/* Main price path */}
            <path d={pathD} fill="none" stroke={activeMetal === 'gold' ? '#ca8a04' : '#64748b'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

            {/* Hover tooltip guide line & dot */}
            {hoveredIndex !== null && points[hoveredIndex] && (
              <>
                <line
                  x1={points[hoveredIndex].x}
                  y1={paddingY}
                  x2={points[hoveredIndex].x}
                  y2={chartHeight - paddingY}
                  stroke={activeMetal === 'gold' ? '#ca8a04' : '#64748b'}
                  strokeWidth="1"
                  strokeDasharray="2,2"
                />
                <circle
                  cx={points[hoveredIndex].x}
                  cy={points[hoveredIndex].y}
                  r="4.5"
                  fill={activeMetal === 'gold' ? '#ca8a04' : '#64748b'}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              </>
            )}

            {/* Start & End Price Labels instead of dates */}
            <text
              x={chartWidth - paddingX}
              y={chartHeight - 3}
              textAnchor="end"
              dir="ltr"
              className="fill-slate-400 font-bold text-[9.5px] [direction:ltr]"
            >
              {toPersianDigits(formatToman(activeHistory[0].price))}
            </text>
            <text
              x={paddingX}
              y={chartHeight - 3}
              textAnchor="start"
              dir="ltr"
              className={`font-black text-[9.5px] [direction:ltr] ${activeMetal === 'gold' ? 'fill-amber-600' : 'fill-slate-600'}`}
            >
              {toPersianDigits(formatToman(activeHistory[activeHistory.length - 1].price))}
            </text>
          </svg>
        </div> : (
          <div className="relative h-36 flex items-center justify-center text-xs font-bold text-slate-400" role="status">
            {historyLoading ? 'در حال دریافت تاریخچه واقعی...' : historyError ? 'تاریخچه قیمت در دسترس نیست' : 'تاریخچه واقعی کافی برای نمایش نمودار موجود نیست'}
          </div>
        )}
        <div className="flex bg-slate-50/80 p-1 rounded-xl text-[10px] font-extrabold flex-row justify-center max-w-[220px] mx-auto mt-2">
          <button
            onClick={() => setSelectedInterval('daily')}
            className={`flex-1 py-1.5 rounded-lg text-center transition-all ${selectedInterval === 'daily' ? `${activeMetal === 'gold' ? 'bg-amber-600' : 'bg-slate-600'} text-white font-extrabold shadow-xs` : 'text-slate-400 hover:text-slate-700'}`}
          >
            روزانه
          </button>
          <button
            onClick={() => setSelectedInterval('weekly')}
            className={`flex-1 py-1.5 rounded-lg text-center transition-all ${selectedInterval === 'weekly' ? `${activeMetal === 'gold' ? 'bg-amber-600' : 'bg-slate-600'} text-white font-extrabold shadow-xs` : 'text-slate-400 hover:text-slate-700'}`}
          >
            هفتگی
          </button>
          <button
            onClick={() => setSelectedInterval('monthly')}
            className={`flex-1 py-1.5 rounded-lg text-center transition-all ${selectedInterval === 'monthly' ? `${activeMetal === 'gold' ? 'bg-amber-600' : 'bg-slate-600'} text-white font-extrabold shadow-xs` : 'text-slate-400 hover:text-slate-700'}`}
          >
            ماهانه
          </button>
        </div>
      </div>

      {/* 6. Compact Vitrine Section at the bottom */}
      <div className="space-y-3" id="home-compact-vitrine">
        <div className="flex justify-between items-center flex-row">
          <h3 className="text-xs font-black text-slate-700">ویترین</h3>
          <button 
            onClick={() => onNavigateToTab('vitrine', null)}
            className={`text-[10px] ${activeMetal === 'gold' ? 'text-amber-600 hover:text-amber-700' : 'text-slate-600 hover:text-slate-700'} font-extrabold flex items-center gap-0.5 focus:outline-none`}
          >
            مشاهده ویترین کامل <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {apiCategories.filter(cat => activeMetal === 'gold' || cat.id !== 'secondhand').slice(0, 8).map((cat) => (
            <button
              key={cat.id}
              onClick={() => onNavigateToTab('vitrine', cat.id)}
              className={`bg-white border border-slate-100 ${activeMetal === 'gold' ? 'hover:border-amber-200/80 hover:bg-amber-50/10' : 'hover:border-slate-300 hover:bg-slate-50'} p-2 rounded-2xl flex flex-col items-center justify-center text-center gap-1.5 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 focus:outline-none group shadow-xs`}
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${activeMetal === 'gold' ? 'bg-amber-500/5 border border-amber-500/10 text-amber-600 group-hover:bg-amber-500/15 group-hover:text-amber-700' : 'bg-slate-500/5 border border-slate-500/10 text-slate-600 group-hover:bg-slate-500/15 group-hover:text-slate-700'} transition-all duration-200 group-hover:scale-103`}>
                <CategoryIcon id={cat.id} className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-black text-slate-700 leading-tight block mt-0.5">{toPersianDigits(cat.name)}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 7. Vault Modal Bottom Sheet */}
      <AnimatePresence>
        {showVaultModal && (
          <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 bg-black/60 ">
            {/* Backdrop Closer */}
            <div className="fixed inset-0" onClick={() => setShowVaultModal(false)} />

            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="bg-white border-t border-slate-100 rounded-t-[32px] w-full max-w-md p-6 text-right shadow-2xl relative z-10 space-y-5"
              id="vault-bottom-sheet"
            >
              {/* Header inside Bottom Sheet with Eye toggle on the right */}
              <div className="flex justify-between items-center border-b border-slate-50 pb-3 flex-row-reverse">
                <h4 className="text-sm font-black text-slate-800">
                  {activeMetal === 'gold' ? 'موجودی صندوق طلای ۱۸ عیار' : 'موجودی صندوق نقره ۹۹۹'}
                </h4>
                {/* Eye toggle on the right side of bottom sheet header as requested */}
                <button 
                  onClick={onToggleBalances}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-50 focus:outline-none flex items-center justify-center"
                  title="مخفی‌سازی مبالغ"
                >
                  {showBalances ? <Eye className="w-4.5 h-4.5" /> : <EyeOff className="w-4.5 h-4.5" />}
                </button>
              </div>

              {/* Two fields: موجودی کل & طلای قابل برداشت */}
              <div className="space-y-3">
                <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl flex justify-between items-center flex-row-reverse shadow-xs">
                  <span className="text-[11px] text-slate-500 font-extrabold">موجودی کل در صندوق</span>
                  <div className="font-black text-slate-800 text-sm flex items-baseline gap-1 flex-row-reverse">
                    {showBalances ? (
                      <>
                        <span>{formatGram(activeTotalMetal)}</span>
                        <span className="text-[10px] text-slate-400 font-bold">{activeMetalUnit}</span>
                      </>
                    ) : (
                      <span>****</span>
                    )}
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl flex justify-between items-center flex-row-reverse shadow-xs">
                  <span className="text-[11px] text-slate-500 font-extrabold">قابل برداشت / معامله</span>
                  <div className={`font-black ${activeMetal === 'gold' ? 'text-amber-600' : 'text-slate-600'} text-sm flex items-baseline gap-1 flex-row-reverse`}>
                    {showBalances ? (
                      <>
                        <span>{formatGram(activeWithdrawableMetal)}</span>
                        <span className="text-[10px] text-slate-400 font-bold">{activeMetalUnit}</span>
                      </>
                    ) : (
                      <span>****</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Green "Got it" Button at bottom */}
              <button
                onClick={() => setShowVaultModal(false)}
                className="w-full py-3.5 rounded-2xl text-white font-black text-xs bg-gradient-to-r from-emerald-600 to-teal-500 hover:shadow-lg hover:shadow-emerald-100 transition-all focus:outline-none"
                id="btn-close-vault-modal"
              >
                متوجه شدم
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[200] bg-slate-800 text-white px-5 py-3 rounded-2xl text-xs font-bold shadow-lg"
            onAnimationComplete={() => setTimeout(() => setToast(null), 2000)}>{toast}</motion.div>
        )}
      </AnimatePresence>

      </>)}
    </div>
  );
});

export default HomeDashboard;
