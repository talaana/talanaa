import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CircleDollarSign,
  Coins,
  Clock,
  RefreshCw,
  Scale,
  TrendingUp,
} from 'lucide-react';
import { prices } from '../api';
import { goldBoardErrorMessage } from '../goldBoardErrors';
import GoldBoardHistoryChart from './GoldBoardHistoryChart';
import { formatToman, toPersianDigits } from '../utils';

interface GoldBoardMoney {
  rial: number;
  toman: number;
}

interface GoldBoardCoin {
  key: string;
  label: string;
  rial: number;
  toman: number;
  recorded_at: string | null;
  age_seconds: number | null;
  stale: boolean;
  bubble: { rial: number; toman: number; source: string } | null;
}

interface GoldBoardSource {
  name: string;
  available?: boolean;
  stale: boolean;
  stale_reason: string | null;
  served_from: string | null;
  fallback_from?: string | null;
  fetched_at: string | null;
  recorded_at: string | null;
  age_seconds: number | null;
}

interface GoldBoardResponse {
  prices: {
    ounce_usd: number;
    usd_rate: GoldBoardMoney;
    gram_18k: GoldBoardMoney;
    mesghal_17k: GoldBoardMoney;
    coins: GoldBoardCoin[];
  };
  recorded_at: string | null;
  fetched_at: string | null;
  age_seconds: number | null;
  oldest_age_seconds: number | null;
  fx_age_seconds: number | null;
  coins_age_seconds: number | null;
  data_state: 'live' | 'delayed' | 'closed';
  stale: boolean;
  stale_reasons: Array<{ source: string; reason: string; served_from: string; required: boolean }>;
  unit_note: string;
  sources: {
    ounce: GoldBoardSource;
    fx: GoldBoardSource;
    coins: GoldBoardSource;
    fx_cross_check: {
      name: string;
      available: boolean;
      stale?: boolean;
      stale_reason?: string | null;
      recorded_at: string | null;
      rial?: number | null;
    };
    reference_board?: {
      name: string;
      gram_18k_rial: number | null;
      mesghal_17k_rial: number | null;
      recorded_at: string | null;
    } | null;
  };
  market_status: string | null;
  fx_premium_percent: { gram_18k: number | null; mesghal_17k: number | null; baseline: string };
  implied_calculation_dollar: {
    rial_from_gram_18k: number | null;
    rial_from_mesghal_17k: number | null;
    free_market_quoted_rial: number;
  };
  bubble_availability: {
    gram_18k: { available: boolean; reason: string };
    mesghal_17k: { available: boolean; reason: string };
  };
  bubbles: { coins: Record<string, { rial: number; toman: number; source: string } | null> };
}

interface GoldBoardPageProps {
  onBack: () => void;
}

// A minute was longer than the capture interval the board is written on, so this page could sit on a
// rate the server had already replaced. Half a capture interval means a new observation reaches the
// shopkeeper inside one cycle; the request itself is a cached board read, not a fresh upstream fetch.
const REFRESH_MS = 30_000;

const DATA_STATE_LABELS: Record<GoldBoardResponse['data_state'], string> = {
  live: 'زنده',
  delayed: 'داده تأخیری',
  closed: 'بازار بسته',
};

const DATA_STATE_CLASSES: Record<GoldBoardResponse['data_state'], string> = {
  live: 'bg-emerald-100 text-emerald-800',
  delayed: 'bg-amber-100 text-amber-800',
  closed: 'bg-slate-200 text-slate-700',
};

function isFutureTimestamp(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) && ts > Date.now();
}

function ageLabel(seconds: number | null, iso: string | null = null): string {
  if (seconds === null) return 'نامشخص';
  // A source clock ahead of ours yields a clamped age of 0. Say "now", but flag
  // the anomaly separately instead of claiming freshness.
  if (isFutureTimestamp(iso)) return 'همین حالا (زمان ثبت جلوتر از ساعت ماست)';
  if (seconds <= 0) return 'همین حالا';
  if (seconds < 60) return `${toPersianDigits(seconds)} ثانیه پیش`;
  if (seconds < 3600) return `${toPersianDigits(Math.floor(seconds / 60))} دقیقه پیش`;
  return `${toPersianDigits(Math.floor(seconds / 3600))} ساعت پیش`;
}

function tehranTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tehran' });
}

function tehranDateTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('fa-IR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Tehran',
  });
}

export default function GoldBoardPage({ onBack }: GoldBoardPageProps) {
  const [board, setBoard] = useState<GoldBoardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);

  const load = useCallback(async (isRefresh: boolean) => {
    if (isRefresh) setRefreshing(true);
    try {
      const data: GoldBoardResponse = await prices.goldBoard();
      if (!mounted.current) return;
      setBoard(data);
      setError(null);
    } catch (err) {
      if (!mounted.current) return;
      // 500 is an internal error, 503 an outage; the copy must say which (see helper).
      setError(goldBoardErrorMessage(err, 'board'));
    } finally {
      if (!mounted.current) return;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    load(false);
    const timer = window.setInterval(() => load(true), REFRESH_MS);
    return () => {
      mounted.current = false;
      window.clearInterval(timer);
    };
  }, [load]);

  const moneyRow = (label: string, value: GoldBoardMoney, icon: React.ReactNode) => (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
      <div className="flex items-center gap-2 text-slate-500 text-sm font-bold mb-3">
        {icon}
        <span>{label}</span>
      </div>
      <div className="text-2xl font-black text-slate-800 leading-tight">{formatToman(value.toman)}</div>
      <div className="text-xs text-slate-400 mt-1">تومان</div>
    </div>
  );

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 font-sans">
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-amber-600"
              aria-label="بازگشت"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-xl md:text-2xl font-black text-slate-800">تابلوی قیمت طلا</h1>
              <p className="text-xs text-slate-500 mt-1">
                اونس جهانی و نرخ دلار، قیمت محاسباتی گرم ۱۸ و مثقال ۱۷ و سکه‌های بازار
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {(board?.stale || (board && error)) ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold px-3 py-1">
                <AlertTriangle className="w-4 h-4" />
                از آخرین خوانش موفق
              </span>
            ) : board ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full text-xs font-bold px-3 py-1 ${DATA_STATE_CLASSES[board.data_state]}`}
              >
                <Clock className="w-4 h-4" />
                {DATA_STATE_LABELS[board.data_state]}
              </span>
            ) : null}
            <button
              onClick={() => load(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 text-white text-sm font-bold px-4 py-2 hover:bg-amber-700 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              به‌روزرسانی
            </button>
          </div>
        </div>

        {board && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span>
              آخرین ثبت اونس: <b className="text-slate-700">{tehranDateTime(board.recorded_at)}</b>
            </span>
            <span>
              آخرین به‌روزرسانی تابلو: <b className="text-slate-700">{tehranDateTime(board.fetched_at)}</b>
            </span>
            <span>
              قدیمی‌ترین داده: <b className="text-slate-700">{ageLabel(board.oldest_age_seconds)}</b>
            </span>
            {(isFutureTimestamp(board.recorded_at) || isFutureTimestamp(board.fetched_at)) && (
              <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 font-bold">
                زمان ثبت جلوتر از ساعت فعلی است؛ سن با صفر نمایش داده می‌شود
              </span>
            )}
            {board.market_status && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 text-slate-700 px-2 py-0.5 font-bold">
                {board.market_status}
              </span>
            )}
          </div>
        )}

        {loading && !board && (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {error && !board && (
          <div className="bg-white rounded-2xl p-8 text-center border border-slate-100">
            <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
            <p className="font-bold text-slate-700">{error}</p>
            <button
              onClick={() => load(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-600 text-white text-sm font-bold px-4 py-2 hover:bg-amber-700"
            >
              <RefreshCw className="w-4 h-4" />
              تلاش دوباره
            </button>
          </div>
        )}

        {board && (
          <>
            {error && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-4 py-2">
                <span className="block">
                  آخرین تلاش برای به‌روزرسانی ناموفق بود؛ اعداد زیر از آخرین خوانش موفق هستند.
                </span>
                {/* Keep the specific failure (500 vs 503) visible after a refresh, not only on first load. */}
                <span className="block mt-1 font-normal">{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
                <div className="flex items-center gap-2 text-slate-500 text-sm font-bold mb-3">
                  <CircleDollarSign className="w-4 h-4" />
                  <span>انس جهانی</span>
                </div>
                <div className="text-2xl font-black text-slate-800">
                  {toPersianDigits(board.prices.ounce_usd.toLocaleString('en-US', { maximumFractionDigits: 3 }))}
                </div>
                <div className="text-xs text-slate-400 mt-1">دلار بر اونس</div>
              </div>
              {moneyRow('دلار', board.prices.usd_rate, <CircleDollarSign className="w-4 h-4" />)}
              {moneyRow('گرم ۱۸ عیار', board.prices.gram_18k, <Scale className="w-4 h-4" />)}
              {moneyRow('مثقال ۱۷ (مظنه)', board.prices.mesghal_17k, <TrendingUp className="w-4 h-4" />)}
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-100">
                <Coins className="w-5 h-5 text-amber-600" />
                <h2 className="font-black text-slate-800">سکه</h2>
                <span className="text-xs text-slate-400">
                  (قیمت اعلامی {board.sources.coins.name}؛ حباب هر ردیف از منبع خودش)
                </span>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs">
                  <tr>
                    <th className="text-right font-bold px-4 py-3">سکه</th>
                    <th className="text-left font-bold px-4 py-3">قیمت (تومان)</th>
                    <th className="text-left font-bold px-4 py-3">حباب (تومان)</th>
                    <th className="text-left font-bold px-4 py-3 hidden sm:table-cell">زمان ثبت</th>
                  </tr>
                </thead>
                <tbody>
                  {board.prices.coins.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                        قیمت سکه‌ها در دسترس نیست.
                      </td>
                    </tr>
                  )}
                  {board.prices.coins.map((coin) => (
                    <tr key={coin.key} className="border-t border-slate-50">
                      <td className="px-4 py-3 font-bold text-slate-700">{coin.label}</td>
                      <td className="px-4 py-3 text-left font-black text-slate-800">{formatToman(coin.toman)}</td>
                      <td className="px-4 py-3 text-left">
                        {coin.bubble ? (
                          <div>
                            <span className={coin.bubble.rial >= 0 ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                              {formatToman(coin.bubble.toman)}
                            </span>
                            <div className="text-[10px] font-normal text-slate-400 mt-0.5" dir="ltr">
                              {coin.bubble.source}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">منتشر نشده</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-left text-xs text-slate-400 hidden sm:table-cell">
                        {tehranTime(coin.recorded_at)}
                        {coin.stale && (
                          <span className="mr-1 rounded bg-amber-100 px-1 py-0.5 text-[10px] font-bold text-amber-800">
                            قدیمی
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 space-y-3">
              <h2 className="font-black text-slate-800">اختلاف با تابلوی مرجع (دلار محاسباتی)</h2>
              <p className="text-xs leading-6 text-slate-500">
                حباب گرم و مثقال توسط هیچ منبع عمومی منتشر نمی‌شود؛ آنچه در ادامه می‌آید اختلاف قیمت محاسباتی ما با تابلوی tgju است.
              </p>
              <p className="text-xs leading-6 text-slate-500">
                {board.bubble_availability.gram_18k.reason}
              </p>
              <p className="text-xs leading-6 text-slate-500">
                {board.bubble_availability.mesghal_17k.reason}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-xs text-slate-500 font-bold">اختلاف با تابلوی tgju — گرم ۱۸</div>
                  <div className="font-black text-slate-800 mt-1">
                    {board.fx_premium_percent.gram_18k === null
                      ? '—'
                      : `${toPersianDigits(board.fx_premium_percent.gram_18k.toFixed(4))}٪`}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-xs text-slate-500 font-bold">اختلاف با تابلوی tgju — مثقال ۱۷</div>
                  <div className="font-black text-slate-800 mt-1">
                    {board.fx_premium_percent.mesghal_17k === null
                      ? '—'
                      : `${toPersianDigits(board.fx_premium_percent.mesghal_17k.toFixed(4))}٪`}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-xs text-slate-500 font-bold">دلار محاسباتی (از گرم ۱۸)</div>
                  <div className="font-black text-slate-800 mt-1">
                    {board.implied_calculation_dollar.rial_from_gram_18k === null
                      ? '—'
                      : formatToman(Math.round(board.implied_calculation_dollar.rial_from_gram_18k / 10))}
                    {' '}
                    <span className="text-xs font-normal text-slate-400">تومان</span>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                مبنای درصدهای بالا: {board.fx_premium_percent.baseline}. این عدد حباب نیست؛ اختلاف نرخ دلار
                مؤثر در محاسبه با نرخ آزاد است.
              </p>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
              <h2 className="font-black text-slate-800 mb-3">منابع و تازگی داده</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { key: 'ounce', label: 'انس جهانی' },
                  { key: 'fx', label: 'نرخ دلار' },
                  { key: 'coins', label: 'سکه‌ها' },
                ].map((row) => {
                  const source = board.sources[row.key as 'ounce' | 'fx' | 'coins'];
                  const unavailable = source.available === false;
                  return (
                    <div key={row.key} className="rounded-xl border border-slate-100 p-3">
                      <div className="font-bold text-slate-700">{row.label}</div>
                      <div className="text-slate-500 mt-1" title={source.stale_reason ?? undefined}>
                        {unavailable ? 'در دسترس نیست' : source.name} —{' '}
                        {unavailable ? 'خوانش ناموفق' : source.stale ? 'از آخرین خوانش موفق' : 'خوانش موفق'} —{' '}
                        {ageLabel(source.age_seconds, source.recorded_at)}
                      </div>
                      {source.stale && source.stale_reason && (
                        <div className="text-[10px] text-amber-700 mt-1" dir="ltr">
                          {source.stale_reason}
                        </div>
                      )}
                      {(isFutureTimestamp(source.recorded_at) || isFutureTimestamp(source.fetched_at)) && (
                        <div className="text-[10px] text-amber-700 mt-1">
                          زمان ثبت این منبع جلوتر از ساعت فعلی است؛ سن داده به صفر محدود شده و مقدار زمانی بازنویسی نشده است.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400 mt-3">{board.unit_note}</p>
              <p className="text-[11px] text-slate-400 mt-1">
                نمایش قیمت‌ها به تومان است؛ داده‌ی خام tgju به ریال منتشر می‌شود و در پاسخ API با واحد مشخص آمده است.
              </p>
            </div>
          </>
        )}

        <GoldBoardHistoryChart />
      </div>
    </div>
  );
}