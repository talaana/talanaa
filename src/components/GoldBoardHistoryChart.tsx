import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BarChart3, RefreshCw } from 'lucide-react';
import { prices } from '../api';
import { goldBoardErrorMessage } from '../goldBoardErrors';
import { toPersianDigits } from '../utils';

type RangeKey = '24h' | '7d' | '30d';

interface HistoryPoint {
  t: string;
  first: number | null;
  last: number | null;
  avg: number | null;
  samples: number;
}

interface HistorySeries {
  key: string;
  label: string;
  unit: 'rial' | 'usd';
  points: HistoryPoint[];
}

interface GoldBoardHistory {
  range: RangeKey;
  bucket_seconds: number;
  from: string;
  to: string;
  count: number;
  source_count: number;
  stale: boolean;
  unit_note: string;
  series: HistorySeries[];
}

const RANGE_OPTIONS: Array<{ key: RangeKey; label: string }> = [
  { key: '24h', label: '۲۴ ساعت' },
  { key: '7d', label: '۷ روز' },
  { key: '30d', label: '۳۰ روز' },
];

const SERIES_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'gram_18k', label: 'گرم ۱۸ عیار' },
  { key: 'mesghal_17k', label: 'مثقال ۱۷' },
  { key: 'usd_rate_rial', label: 'دلار' },
  { key: 'ounce_usd', label: 'انس جهانی' },
  { key: 'sekeb', label: 'سکه تمام' },
];

const WIDTH = 760;
const HEIGHT = 300;
const PAD = { top: 18, right: 18, bottom: 38, left: 64 };
const INNER_W = WIDTH - PAD.left - PAD.right;
const INNER_H = HEIGHT - PAD.top - PAD.bottom;

function compactNumber(value: number): string {
  const abs = Math.abs(value);

  if (abs >= 1_000_000_000) {
    return `${toPersianDigits((value / 1_000_000_000).toFixed(2))} میلیارد`;
  }
  if (abs >= 1_000_000) {
    return `${toPersianDigits((value / 1_000_000).toFixed(2))} میلیون`;
  }
  if (abs >= 10_000) {
    return `${toPersianDigits(Math.round(value / 1000).toLocaleString('en-US'))} هزار`;
  }

  return toPersianDigits(Math.round(value).toLocaleString('en-US'));
}

function tehranDateTime(iso: string): string {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('fa-IR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Tehran',
  });
}

function axisLabel(ms: number, range: RangeKey): string {
  const date = new Date(ms);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  if (range === '24h') {
    return date.toLocaleTimeString('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Tehran',
    });
  }

  return date.toLocaleDateString('fa-IR', {
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Tehran',
  });
}

function bucketLabel(seconds: number): string {
  if (seconds < 3600) {
    return `هر نقطه میانگین ${toPersianDigits(Math.round(seconds / 60))} دقیقه است`;
  }
  if (seconds < 86_400) {
    return `هر نقطه میانگین ${toPersianDigits(Math.round(seconds / 3600))} ساعت است`;
  }

  return `هر نقطه میانگین ${toPersianDigits(Math.round(seconds / 86_400))} روز است`;
}

export default function GoldBoardHistoryChart() {
  const [range, setRange] = useState<RangeKey>('24h');
  const [seriesKey, setSeriesKey] = useState<string>('gram_18k');
  const [history, setHistory] = useState<GoldBoardHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const mounted = useRef(true);
  const requestId = useRef(0);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);

    try {
      const data: GoldBoardHistory = await prices.goldBoardHistory(range);

      if (!mounted.current || id !== requestId.current) {
        return;
      }

      setHistory(data);
      setError(null);
      setActiveIndex(null);
    } catch (err) {
      if (!mounted.current || id !== requestId.current) {
        return;
      }

      setError(goldBoardErrorMessage(err, 'history'));
    } finally {
      if (mounted.current && id === requestId.current) {
        setLoading(false);
      }
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const current = history && history.range === range ? history : null;
  const series = current?.series.find((item) => item.key === seriesKey) ?? null;
  const divisor = series?.unit === 'rial' ? 0.1 : 1;
  const displayUnit = series?.unit === 'rial' ? 'تومان' : 'دلار';

  const chart = useMemo(() => {
    if (!current || !series) {
      return null;
    }

    const fromMs = Date.parse(current.from);
    const toMs = Date.parse(current.to);
    const points = series.points;

    if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs || points.length === 0) {
      return null;
    }

    const values = points.map((point) => (point.avg === null ? null : point.avg * divisor));
    const validValues = values.filter((value): value is number => value !== null);

    if (validValues.length === 0) {
      return null;
    }

    let min = Math.min(...validValues);
    let max = Math.max(...validValues);

    if (min === max) {
      const pad = Math.abs(min) * 0.02 || 1;
      min -= pad;
      max += pad;
    } else {
      const pad = (max - min) * 0.06;
      min -= pad;
      max += pad;
    }

    const xOf = (iso: string): number => {
      const ts = Date.parse(iso);
      const clamped = Number.isFinite(ts) ? Math.min(Math.max(ts, fromMs), toMs) : fromMs;

      return PAD.left + ((clamped - fromMs) / (toMs - fromMs)) * INNER_W;
    };

    const yOf = (value: number): number => PAD.top + (1 - (value - min) / (max - min)) * INNER_H;

    const segments: string[] = [];
    const dots: Array<{ x: number; y: number }> = [];
    let segment: string[] = [];

    points.forEach((point, index) => {
      const value = values[index];

      if (value === null) {
        if (segment.length > 1) {
          segments.push(segment.join(' '));
        }
        segment = [];

        return;
      }

      const x = xOf(point.t);
      const y = yOf(value);
      segment.push(`${x.toFixed(2)},${y.toFixed(2)}`);

      if (points.length === 1 || segment.length === 1) {
        dots.push({ x, y });
      }
    });

    if (segment.length > 1) {
      segments.push(segment.join(' '));
    }

    const grid = Array.from({ length: 5 }, (_, index) => {
      const value = min + ((max - min) * index) / 4;

      return { value, y: yOf(value) };
    });

    const ticks = Array.from({ length: 4 }, (_, index) => {
      // Stop short of the right edge: for the 24h range the exact end shares the
      // start's wall-clock time, and two identical labels read as a bug.
      const ms = fromMs + ((toMs - fromMs) * index) / 4;

      return { ms, x: PAD.left + (INNER_W * index) / 4 };
    });

    const interactive = values
      .map((value, index) => ({ value, index }))
      .filter((entry): entry is { value: number; index: number } => entry.value !== null);

    return {
      min,
      max,
      values,
      segments,
      dots,
      grid,
      ticks,
      fromMs,
      toMs,
      xOf,
      yOf,
      interactive,
      points,
    };
  }, [current, series, divisor]);

  const activePoint = chart && activeIndex !== null ? chart.points[activeIndex] : null;
  const activeValue = chart && activeIndex !== null ? chart.values[activeIndex] : null;

  const seriesLabel = series?.label ?? SERIES_OPTIONS.find((item) => item.key === seriesKey)?.label ?? '';

  const pickNearest = (clientX: number) => {
    if (!chart || !svgRef.current) {
      return;
    }

    const bounds = svgRef.current.getBoundingClientRect();
    const pixel = ((clientX - bounds.left) / Math.max(bounds.width, 1)) * WIDTH;
    let nearest: number | null = null;
    let distance = Number.POSITIVE_INFINITY;

    chart.interactive.forEach((entry) => {
      const x = chart.xOf(chart.points[entry.index].t);
      const delta = Math.abs(x - pixel);

      if (delta < distance) {
        distance = delta;
        nearest = entry.index;
      }
    });

    setActiveIndex(nearest);
  };

  const moveActive = (direction: 1 | -1) => {
    if (!chart || chart.interactive.length === 0) {
      return;
    }

    if (activeIndex === null) {
      setActiveIndex(chart.interactive[direction === 1 ? 0 : chart.interactive.length - 1].index);

      return;
    }

    const position = chart.interactive.findIndex((entry) => entry.index === activeIndex);

    if (position === -1) {
      setActiveIndex(chart.interactive[0].index);

      return;
    }

    const next = Math.min(Math.max(position + direction, 0), chart.interactive.length - 1);
    setActiveIndex(chart.interactive[next].index);
  };

  const isEmpty = !loading && !error && (!current || current.count === 0 || !chart);

  const summary = current && series
    ? `نمودار ${seriesLabel} در بازه ${RANGE_OPTIONS.find((item) => item.key === range)?.label}`
    : 'نمودار تاریخچه تابلوی طلا';

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5" aria-labelledby="gold-history-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-amber-600" />
          <div>
            <h2 id="gold-history-title" className="font-black text-slate-800">نمودار تاریخچه</h2>
            <p className="text-xs text-slate-500 mt-1">
              هر سری جدا و با مقیاس خودش؛ سری‌های ریالی به تومان نمایش داده می‌شوند.
            </p>
          </div>
        </div>
        {current?.stale && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold px-3 py-1">
            <AlertTriangle className="w-4 h-4" />
            آخرین ثبت از خوانش موفق قبلی است
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="انتخاب بازه زمانی">
        {RANGE_OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={range === option.key}
            onClick={() => setRange(option.key)}
            className={`rounded-xl px-3 py-1.5 text-xs font-black transition-colors ${
              range === option.key
                ? 'bg-amber-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="انتخاب سری نمودار">
        {SERIES_OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={seriesKey === option.key}
            onClick={() => {
              setSeriesKey(option.key);
              setActiveIndex(null);
            }}
            className={`rounded-xl px-3 py-1.5 text-xs font-black transition-colors ${
              seriesKey === option.key
                ? 'bg-slate-800 text-white'
                : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {loading && !current && (
        <div className="flex justify-center py-14">
          <div className="w-8 h-8 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {error && (
        <div className="py-10 text-center">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-600">{error}</p>
          <button
            type="button"
            onClick={() => load()}
            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-600 text-white text-xs font-bold px-4 py-2 hover:bg-amber-700"
          >
            <RefreshCw className="w-4 h-4" />
            تلاش دوباره
          </button>
        </div>
      )}

      {isEmpty && (
        <div className="py-12 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200 mt-4">
          <BarChart3 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-600">
            {current && current.count > 0
              ? 'برای این قلم، داده‌ای در بازه انتخابی ثبت نشده است.'
              : 'داده‌ای برای نمودار ثبت نشده است.'}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            تا زمانی که ثبت‌های دقیقه‌ای در جدول تاریخچه جمع شوند، نمودار خالی می‌ماند و خط صفر رسم نمی‌شود.
          </p>
        </div>
      )}

      {/* A failed refresh must not leave the previous line drawn under an error as if it
          were current; the error block above carries the honest copy and the retry. */}
      {chart && current && series && !error && (
        <>
          <div className="mt-4 relative" dir="ltr">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              className="w-full h-auto select-none"
              role="img"
              tabIndex={0}
              aria-label={`${summary}؛ با کلیدهای جهت‌دار نقطه‌ها را جابه‌جا کنید`}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  moveActive(1);
                } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
                  event.preventDefault();
                  moveActive(-1);
                } else if (event.key === 'Home' && chart.interactive.length > 0) {
                  event.preventDefault();
                  setActiveIndex(chart.interactive[0].index);
                } else if (event.key === 'End' && chart.interactive.length > 0) {
                  event.preventDefault();
                  setActiveIndex(chart.interactive[chart.interactive.length - 1].index);
                } else if (event.key === 'Escape') {
                  setActiveIndex(null);
                }
              }}
              onBlur={() => setActiveIndex(null)}
            >
              {/* The axis carries its own currency so a rial-vs-USD series can never be
                  misread from the shape alone; the numbers stay compact beside it. */}
              <text
                x={PAD.left}
                y={12}
                textAnchor="start"
                fontSize="10"
                fontWeight="bold"
                fill="#64748b"
              >
                {displayUnit}
              </text>

              {chart.grid.map((line, index) => (
                <g key={`grid-${index}`}>
                  <line
                    x1={PAD.left}
                    x2={WIDTH - PAD.right}
                    y1={line.y}
                    y2={line.y}
                    stroke={index === 0 ? '#cbd5e1' : '#e2e8f0'}
                    strokeDasharray={index === 0 ? undefined : '3 5'}
                  />
                  <text
                    x={PAD.left - 8}
                    y={line.y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {compactNumber(line.value)}
                  </text>
                </g>
              ))}

              {chart.ticks.map((tick, index) => (
                <g key={`tick-${index}`}>
                  <line
                    x1={tick.x}
                    x2={tick.x}
                    y1={PAD.top}
                    y2={HEIGHT - PAD.bottom}
                    stroke="#eef2f7"
                  />
                  <text
                    x={tick.x}
                    y={HEIGHT - PAD.bottom + 18}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {axisLabel(tick.ms, range)}
                  </text>
                </g>
              ))}

              {chart.segments.map((points, index) => (
                <polyline
                  key={`line-${index}`}
                  points={points}
                  fill="none"
                  stroke="#b45309"
                  strokeWidth="2.25"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}

              {chart.dots.map((dot, index) => (
                <circle key={`dot-${index}`} cx={dot.x} cy={dot.y} r="3" fill="#b45309" />
              ))}

              {activePoint && activeValue !== null && (
                <g>
                  <line
                    x1={chart.xOf(activePoint.t)}
                    x2={chart.xOf(activePoint.t)}
                    y1={PAD.top}
                    y2={HEIGHT - PAD.bottom}
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                  />
                  <circle
                    cx={chart.xOf(activePoint.t)}
                    cy={chart.yOf(activeValue)}
                    r="5"
                    fill="#fff"
                    stroke="#b45309"
                    strokeWidth="2.5"
                  />
                </g>
              )}

              <rect
                x={PAD.left}
                y={PAD.top}
                width={INNER_W}
                height={INNER_H}
                fill="transparent"
                onMouseMove={(event) => pickNearest(event.clientX)}
                onMouseLeave={() => setActiveIndex(null)}
              />
            </svg>

            <div className="flex flex-wrap items-center justify-between gap-2 mt-1 text-[11px] text-slate-400">
              <span>{bucketLabel(current.bucket_seconds)}</span>
              <span>{toPersianDigits(current.source_count)} ثبت خام در این بازه</span>
            </div>
          </div>

          <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-sm min-h-[52px]" aria-live="polite">
            {activePoint && activeValue !== null ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-slate-500 font-bold">زمان:</span>
                <span className="font-black text-slate-700">{tehranDateTime(activePoint.t)}</span>
                <span className="text-slate-500 font-bold">مقدار:</span>
                <span className="font-black text-slate-800">
                  {compactNumber(activeValue)} <span className="text-xs font-normal text-slate-400">{displayUnit}</span>
                </span>
                {Date.parse(activePoint.t) > Date.now() && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    زمان ثبت جلوتر از ساعت فعلی است
                  </span>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                برای دیدن مقدار و زمان، روی نمودار حرکت کنید یا با کلیدهای جهت‌دار جابه‌جا شوید.
              </p>
            )}
          </div>
        </>
      )}

      {current && series && (
        <p className="text-[11px] text-slate-400 mt-3">
          {series.unit === 'rial'
            ? 'اعداد این نمودار به تومان نمایش داده می‌شوند؛ برچسب‌های محور عمودی برای خوانایی به هزار، میلیون یا میلیارد تومان خلاصه شده‌اند.'
            : 'اعداد این نمودار به دلار بر اونس تروی نمایش داده می‌شوند.'}
        </p>
      )}
    </section>
  );
}