import React, { useState, memo, useMemo, useEffect, useCallback } from 'react';
import { UserWallet, Transaction } from '../types';
import { categories as categoriesApi } from '../api';
import { formatToman, formatGram, toPersianDigits } from '../utils';
import {
  ChevronLeft,
  ChevronDown,
  Eye,
  EyeOff,
  Coins,
  CircleDollarSign,
  CalendarDays,
  Repeat,
  Hammer,
  Truck,
  History,
  Gift,
  Users,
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
import { Button, Card, Dialog } from './ui';

interface HomeDashboardProps {
  wallet: UserWallet;
  goldPrice18k: number;
  silverPrice999: number;
  priceTrend: 'up' | 'down' | 'stable';
  activeMetal: 'gold' | 'silver';
  showBalances: boolean;
  onToggleBalances: () => void;
  onNavigateToTab: (tabId: string, categoryFilter?: string | null) => void;
  onTransaction: (tx: Transaction) => void;
  onServicePageToggle: (open: boolean) => void;
  onMutationPendingChange: (pending: boolean) => void;
  isMarketplace?: boolean;
}

const HomeDashboard = memo(function HomeDashboard({
  wallet,
  goldPrice18k,
  silverPrice999,
  activeMetal,
  showBalances,
  onToggleBalances,
  onNavigateToTab,
  onServicePageToggle,
  onMutationPendingChange,
  isMarketplace = true,
}: HomeDashboardProps) {
  const [selectedInterval, setSelectedInterval] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [showVaultModal, setShowVaultModal] = useState(false);
  const [servicePage, setServicePage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const closeVaultModal = useCallback(() => setShowVaultModal(false), []);

  const [apiCategories, setApiCategories] = useState<{ id: string; name: string; icon: string }[]>([]);
  useEffect(() => {
    categoriesApi.list().then(data => setApiCategories(data.map((c: any) => ({
      id: c.slug, name: c.name, icon: c.icon,
    })))).catch(() => {});
  }, []);

  const activePrice = activeMetal === 'gold' ? goldPrice18k : silverPrice999;
  const activeMetalLabel = activeMetal === 'gold' ? 'طلای ۱۸ عیار' : 'نقره ۹۹۹';
  const activeMetalHolding = activeMetal === 'gold' ? wallet.goldGrams : (wallet.silverGrams || 0);

  const goldHistory = {
    daily: [
      { date: '۰۸:۰۰', price: 8590000 },
      { date: '۱۰:۰۰', price: 8610000 },
      { date: '۱۲:۰۰', price: 8625000 },
      { date: '۱۴:۰۰', price: 8615000 },
      { date: '۱۶:۰۰', price: 8638000 },
      { date: '۱۸:۰۰', price: 8620000 },
      { date: '۲۰:۰۰', price: 8642000 },
      { date: '۲۲:۰۰', price: goldPrice18k },
    ],
    weekly: [
      { date: 'شنبه', price: 8480000 },
      { date: 'یکشنبه', price: 8520000 },
      { date: 'دوشنبه', price: 8570000 },
      { date: 'سه‌شنبه', price: 8540000 },
      { date: 'چهارشنبه', price: 8610000 },
      { date: 'پنجشنبه', price: 8620000 },
      { date: 'جمعه', price: goldPrice18k },
    ],
    monthly: [
      { date: 'هفته اول', price: 8120000 },
      { date: 'هفته دوم', price: 8290000 },
      { date: 'هفته سوم', price: 8450000 },
      { date: 'هفته چهارم', price: 8580000 },
      { date: 'هفته پنجم', price: goldPrice18k },
    ],
  };

  const silverHistory = {
    daily: [
      { date: '۰۸:۰۰', price: 122600 },
      { date: '۱۰:۰۰', price: 123100 },
      { date: '۱۲:۰۰', price: 123900 },
      { date: '۱۴:۰۰', price: 123500 },
      { date: '۱۶:۰۰', price: 124400 },
      { date: '۱۸:۰۰', price: 123800 },
      { date: '۲۰:۰۰', price: 124600 },
      { date: '۲۲:۰۰', price: silverPrice999 },
    ],
    weekly: [
      { date: 'شنبه', price: 119800 },
      { date: 'یکشنبه', price: 121200 },
      { date: 'دوشنبه', price: 122500 },
      { date: 'سه‌شنبه', price: 121900 },
      { date: 'چهارشنبه', price: 123800 },
      { date: 'پنجشنبه', price: 124150 },
      { date: 'جمعه', price: silverPrice999 },
    ],
    monthly: [
      { date: 'هفته اول', price: 109500 },
      { date: 'هفته دوم', price: 114200 },
      { date: 'هفته سوم', price: 119400 },
      { date: 'هفته چهارم', price: 122800 },
      { date: 'هفته پنجم', price: silverPrice999 },
    ],
  };

  const activeHistory = activeMetal === 'gold' ? goldHistory[selectedInterval] : silverHistory[selectedInterval];
  const chartWidth = 380;
  const chartHeight = 140;
  const paddingX = 40;
  const paddingY = 15;

  const { points, pathD, areaD, percentChange, percentSign, percentColor, intervalLabel } = useMemo(() => {
    const prices = activeHistory.map((h: any) => h.price);
    const minPrice = Math.min(...prices) * 0.997;
    const maxPrice = Math.max(...prices) * 1.003;
    const priceRange = maxPrice - minPrice;

    const pts = activeHistory.map((pt: any, index: number) => {
      const x = paddingX + ((activeHistory.length - 1 - index) / (activeHistory.length - 1)) * (chartWidth - paddingX * 2);
      const y = chartHeight - paddingY - ((pt.price - minPrice) / priceRange) * (chartHeight - paddingY * 2);
      return { x, y, data: pt };
    });

    const d = pts.reduce((acc: string, p: any, i: number) => i === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`, '');
    const a = pts.length > 0 ? `${d} L ${pts[pts.length - 1].x} ${chartHeight - paddingY} L ${pts[0].x} ${chartHeight - paddingY} Z` : '';
    const fPrice = activeHistory[0].price;
    const lPrice = activeHistory[activeHistory.length - 1].price;
    const change = ((lPrice - fPrice) / fPrice) * 100;
    const sign = change >= 0 ? '+' : '';
    const color = change >= 0 ? 'text-success' : 'text-danger';
    const label = selectedInterval === 'daily' ? 'روزانه' : selectedInterval === 'weekly' ? 'هفتگی' : 'ماهانه';

    return { points: pts, pathD: d, areaD: a, percentChange: change, percentSign: sign, percentColor: color, intervalLabel: label };
  }, [activeHistory, selectedInterval]);

  const servicesList = useMemo(() => [
    { id: 'loan', label: 'وام آنی', sub: 'بدون ضامن', icon: <CircleDollarSign className="h-5 w-5" /> },
    { id: 'installment', label: 'خرید قسطی', sub: 'بیمه صنف طلا', icon: <CalendarDays className="h-5 w-5" /> },
    { id: 'auto', label: 'سفارش خودکار', sub: 'خرید پس‌انداز', icon: <Repeat className="h-5 w-5" /> },
    { id: 'zargar', label: 'طرح زرگر', sub: 'سفارش آنلاین ملزومات', icon: <Hammer className="h-5 w-5" /> },
    { id: 'delivery', label: 'تحویل طلا', sub: 'پست بیمه‌شده', icon: <Truck className="h-5 w-5" /> },
    { id: 'history', label: 'تاریخچه', sub: 'تراکنش‌ها', icon: <History className="h-5 w-5" /> },
    { id: 'gift', label: 'کارت هدیه', sub: 'طرح شکیل سفارشی', icon: <Gift className="h-5 w-5" /> },
    { id: 'invite', label: 'دعوت از دوستان', sub: 'کد هدیه طلایی', icon: <Users className="h-5 w-5" /> },
  ], []);

  const handleServiceClick = (id: string) => {
    if (id === 'history') { onNavigateToTab('orders'); return; }
    if (id === 'invite') { onNavigateToTab('profile'); return; }
    if (id === 'zargar') { onServicePageToggle(true); setServicePage('zargar'); return; }
    onServicePageToggle(true);
    setServicePage(id);
  };

  const intervalItems: { id: 'daily' | 'weekly' | 'monthly'; label: string }[] = [
    { id: 'daily', label: 'روزانه' },
    { id: 'weekly', label: 'هفتگی' },
    { id: 'monthly', label: 'ماهانه' },
  ];

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 py-5 text-start lg:max-w-none lg:px-6" id="home-dashboard">
      {servicePage === 'zargar' && <ServiceZargar activeMetal={activeMetal} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onMutationPendingChange={onMutationPendingChange} onToast={setToast} />}
      {servicePage === 'loan' && <ServiceLoan wallet={wallet} activeMetal={activeMetal} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={setToast} />}
      {servicePage === 'installment' && <ServiceInstallment wallet={wallet} activeMetal={activeMetal} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={setToast} />}
      {servicePage === 'auto' && <ServiceAutoOrder wallet={wallet} activeMetal={activeMetal} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={setToast} />}
      {servicePage === 'delivery' && <ServiceDelivery wallet={wallet} activeMetal={activeMetal} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={setToast} />}
      {servicePage === 'gift' && <ServiceGiftCard wallet={wallet} activeMetal={activeMetal} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={setToast} />}

      {!servicePage && (
        <>
          <Card as="section" elevation="raised" padding="lg" className="space-y-4" id="wealth-card" aria-labelledby="wallet-heading">
            <h2 id="wallet-heading" className="sr-only">موجودی حساب</h2>
            <div className="flex items-center justify-between gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowVaultModal(true)}
                className="-ms-2 min-h-11 px-2 text-2xs"
                aria-haspopup="dialog"
                aria-expanded={showVaultModal}
              >
                {activeMetal === 'gold' ? 'طلای در دسترس' : 'نقره در دسترس'}
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </Button>

              <div className="flex items-center gap-2">
                <div className="flex flex-col items-end text-end">
                  <div className="flex items-baseline gap-1 text-xl font-bold text-text-strong" data-numeric="true">
                    {showBalances ? (
                      <>
                        <span className="tnum">{formatGram(activeMetalHolding)}</span>
                        <span className="text-xs font-bold text-text-muted">گرم</span>
                      </>
                    ) : (
                      <span className="text-sm tracking-widest">****</span>
                    )}
                  </div>
                  {showBalances ? (
                    <div className={`mt-0.5 text-xs font-bold ${activeMetal === 'gold' ? 'text-accent-ink' : 'text-text-muted'}`} data-numeric="true">
                      {formatToman(Math.round(activeMetalHolding * activePrice))} تومان
                    </div>
                  ) : (
                    <div className="mt-0.5 text-2xs text-text-faint">****</div>
                  )}
                </div>

                <Button
                  variant="ghost"
                  size="md"
                  onClick={onToggleBalances}
                  aria-label={showBalances ? 'مخفی کردن مبالغ' : 'نمایش مبالغ'}
                  aria-pressed={showBalances}
                  title={showBalances ? 'مخفی کردن مبالغ' : 'نمایش مبالغ'}
                >
                  {showBalances ? <Eye className="h-5 w-5" aria-hidden="true" /> : <EyeOff className="h-5 w-5" aria-hidden="true" />}
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-line-soft pt-3">
              <span className="text-sm font-bold text-text-muted">موجودی کیف پول</span>
              <div className="tnum flex items-baseline gap-1 text-sm font-bold text-text-strong" data-numeric="true">
                {showBalances ? (
                  <>
                    <span>{formatToman(wallet.cashToman)}</span>
                    <span className="text-xs font-bold text-text-muted">تومان</span>
                  </>
                ) : (
                  <span className="text-xs tracking-widest">****</span>
                )}
              </div>
            </div>
          </Card>

          {isMarketplace && (
            <Card as="section" elevation="raised" padding="md" id={activeMetal === 'gold' ? 'services-grid-section' : 'silver-services-grid-section'} aria-labelledby="quick-services-heading">
              <h3 id="quick-services-heading" className="mb-3 text-sm font-bold text-text-strong">
                {activeMetal === 'gold' ? 'دسترسی سریع و خدمات طلانا' : 'خدمات نقره طلانا'}
              </h3>
              <div className="grid grid-cols-4 gap-2 lg:grid-cols-8">
                {activeMetal === 'gold' ? servicesList.map((srv) => (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => handleServiceClick(srv.id)}
                    className="group flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-card border border-line bg-surface p-2.5 text-center transition-colors hover:border-accent-soft hover:bg-accent-softer"
                  >
                    <span className="grid h-10 w-10 place-items-center rounded-control border border-line bg-surface-subtle text-text-muted transition-colors group-hover:border-accent-soft group-hover:bg-accent-soft group-hover:text-accent-ink">
                      {srv.icon}
                    </span>
                    <span className="text-2xs font-bold leading-tight text-text-strong">{srv.label}</span>
                    <span className="line-clamp-2 text-2xs leading-snug text-text-muted">{srv.sub}</span>
                  </button>
                )) : [
                  { id: 'deposit', label: 'واریز', icon: <Coins className="h-5 w-5" /> },
                  { id: 'withdraw', label: 'برداشت', icon: <CircleDollarSign className="h-5 w-5" /> },
                  { id: 'delivery', label: 'تحویل نقره', icon: <Truck className="h-5 w-5" /> },
                  { id: 'history', label: 'تاریخچه', icon: <History className="h-5 w-5" /> },
                ].map((srv) => (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => handleServiceClick(srv.id)}
                    className="group flex min-h-28 flex-col items-center justify-center gap-2 rounded-card border border-line bg-surface p-2.5 text-center transition-colors hover:border-line-strong hover:bg-surface-subtle"
                  >
                    <span className="grid h-10 w-10 place-items-center rounded-control border border-line bg-surface-subtle text-text-muted">
                      {srv.icon}
                    </span>
                    <span className="text-2xs font-bold leading-tight text-text-strong">{srv.label}</span>
                  </button>
                ))}
              </div>
            </Card>
          )}

          <BannerSlider />

          <Card as="section" elevation="raised" padding="md" id="gold-chart-card" aria-labelledby="price-chart-heading">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 id="price-chart-heading" className="text-sm font-bold text-text-strong">نمودار قیمت {activeMetal === 'gold' ? 'طلا' : 'نقره'}</h3>
              <div className="text-2xs font-bold text-text-muted">
                {hoveredIndex !== null && activeHistory[hoveredIndex] ? (
                  <span className={activeMetal === 'gold' ? 'text-accent-ink' : 'text-text'}>
                    {toPersianDigits(`${activeHistory[hoveredIndex].date}: ${formatToman(activeHistory[hoveredIndex].price)} تومان`)}
                  </span>
                ) : (
                  <span className={percentColor}>
                    تغییرات {intervalLabel}: {toPersianDigits(`${percentSign}${percentChange.toFixed(2)}٪`)}
                  </span>
                )}
              </div>
            </div>

            <div className="relative flex h-40 items-center justify-center">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className={`h-full w-full cursor-crosshair ${activeMetal === 'gold' ? 'text-accent' : 'text-text-muted'}`}
                role="img"
                aria-label={`نمودار قیمت ${activeMetalLabel} در بازه ${intervalLabel}`}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const scaleX = chartWidth / rect.width;
                  const svgX = (e.clientX - rect.left) * scaleX;
                  const chartContentWidth = chartWidth - paddingX * 2;
                  const step = chartContentWidth / (activeHistory.length - 1);
                  const rawIdx = Math.min(
                    activeHistory.length - 1,
                    Math.max(0, Math.round((svgX - paddingX) / step)),
                  );
                  const idx = activeHistory.length - 1 - rawIdx;
                  setHoveredIndex(idx);
                }}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                <title>{`قیمت ${activeMetalLabel}: از ${formatToman(activeHistory[0].price)} به ${formatToman(activeHistory[activeHistory.length - 1].price)} تومان`}</title>
                <defs>
                  <linearGradient id="metalChartGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="currentColor" stopOpacity="0.12" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                  </linearGradient>
                </defs>

                <line x1={paddingX} y1={paddingY} x2={chartWidth - paddingX} y2={paddingY} className="stroke-line-soft" />
                <line x1={paddingX} y1={chartHeight / 2} x2={chartWidth - paddingX} y2={chartHeight / 2} className="stroke-line-soft" strokeDasharray="3,3" />
                <line x1={paddingX} y1={chartHeight - paddingY} x2={chartWidth - paddingX} y2={chartHeight - paddingY} className="stroke-line-soft" />
                <path d={areaD} fill="url(#metalChartGradient)" />
                <path d={pathD} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

                {hoveredIndex !== null && points[hoveredIndex] && (
                  <>
                    <line
                      x1={points[hoveredIndex].x}
                      y1={paddingY}
                      x2={points[hoveredIndex].x}
                      y2={chartHeight - paddingY}
                      stroke="currentColor"
                      strokeWidth="1"
                      strokeDasharray="2,2"
                    />
                    <circle
                      cx={points[hoveredIndex].x}
                      cy={points[hoveredIndex].y}
                      r="4.5"
                      fill="currentColor"
                      className="stroke-surface"
                      strokeWidth="2"
                    />
                  </>
                )}

                <text
                  x={chartWidth - paddingX}
                  y={chartHeight - 3}
                  textAnchor="end"
                  dir="ltr"
                  className="fill-text-muted text-2xs font-bold"
                >
                  {toPersianDigits(formatToman(activeHistory[0].price))}
                </text>
                <text
                  x={paddingX}
                  y={chartHeight - 3}
                  textAnchor="start"
                  dir="ltr"
                  className="fill-current text-2xs font-bold"
                >
                  {toPersianDigits(formatToman(activeHistory[activeHistory.length - 1].price))}
                </text>
              </svg>
            </div>

            <div className="mx-auto mt-3 flex max-w-xs rounded-control bg-surface-sunken p-1" role="group" aria-label="بازه نمودار قیمت">
              {intervalItems.map((item) => {
                const selected = selectedInterval === item.id;
                return (
                  <Button
                    key={item.id}
                    variant={selected ? 'primary' : 'ghost'}
                    size="sm"
                    onClick={() => setSelectedInterval(item.id)}
                    aria-pressed={selected}
                    className="min-h-11 flex-1"
                    style={selected && activeMetal === 'silver' ? { backgroundColor: 'var(--color-surface-ink)', color: 'var(--color-text-inverse)' } : undefined}
                  >
                    {item.label}
                  </Button>
                );
              })}
            </div>
          </Card>

          <section className="space-y-3" id="home-compact-vitrine" aria-labelledby="compact-vitrine-heading">
            <div className="flex items-center justify-between gap-3">
              <h3 id="compact-vitrine-heading" className="text-sm font-bold text-text-strong">ویترین</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigateToTab('vitrine', null)}
                className="min-h-11 text-2xs"
              >
                مشاهده ویترین کامل
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {apiCategories.filter(cat => activeMetal === 'gold' || cat.id !== 'secondhand').slice(0, 8).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onNavigateToTab('vitrine', cat.id)}
                  aria-label={`مشاهده دسته ${cat.name}`}
                  className="group flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-card border border-line bg-surface p-2 text-center transition-colors hover:border-accent-soft hover:bg-accent-softer"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-control border border-line bg-surface-subtle text-text-muted transition-colors group-hover:border-accent-soft group-hover:text-accent-ink">
                    <CategoryIcon id={cat.id} className="h-5 w-5" />
                  </span>
                  <span className="text-2xs font-bold leading-tight text-text-strong">{toPersianDigits(cat.name)}</span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      <Dialog
        open={showVaultModal}
        onClose={closeVaultModal}
        title={activeMetal === 'gold' ? 'موجودی صندوق طلای ۱۸ عیار' : 'موجودی صندوق نقره ۹۹۹'}
        description="این مقدار همان موجودی ثبت‌شده حساب شماست."
        presentation="sheet"
        size="sm"
        footer={<Button variant="secondary" block onClick={closeVaultModal}>متوجه شدم</Button>}
      >
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="md"
            onClick={onToggleBalances}
            aria-label={showBalances ? 'مخفی کردن مبالغ' : 'نمایش مبالغ'}
            aria-pressed={showBalances}
          >
            {showBalances ? <Eye className="h-5 w-5" aria-hidden="true" /> : <EyeOff className="h-5 w-5" aria-hidden="true" />}
          </Button>
          <dl className="flex-1 rounded-card border border-line bg-surface-subtle p-4">
            <dt className="text-sm font-bold text-text-muted">قابل برداشت / معامله</dt>
            <dd className="mt-1 flex items-baseline gap-1 text-base font-bold text-text-strong" data-numeric="true">
              {showBalances ? (
                <>
                  <span className="tnum">{formatGram(activeMetalHolding)}</span>
                  <span className="text-xs font-bold text-text-muted">گرم</span>
                </>
              ) : (
                <span className="tracking-widest">****</span>
              )}
            </dd>
          </dl>
        </div>
      </Dialog>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed bottom-24 start-4 end-4 z-[200] mx-auto w-fit max-w-sm rounded-card bg-surface-ink px-4 py-3 text-xs font-bold text-text-inverse shadow-float"
            role="status"
            aria-live="polite"
            onAnimationComplete={() => setTimeout(() => setToast(null), 2000)}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

export default HomeDashboard;
