import React, { useCallback, useEffect, useState } from 'react';
import { admin } from '../api';
import type { MarketMetal, MarketPriceMetalVerdict, MarketPriceState, MarketPriceSyncResult } from '../api';
import { Coins, Info, RefreshCw, Save, TrendingUp } from 'lucide-react';
import { toPersianDigits } from '../../utils';

/**
 * The only place a market rate can be promoted or entered by hand.
 *
 * `gold_prices` is what every invoice, installment and receipt is priced from. Its automatic writer
 * is the scheduled `prices:sync-from-board`, which promotes only a fresh observation of a real feed
 * and refuses everything else — it never extrapolates and never fills a gap. This page is the
 * operator's view of the same two paths: what the rate is now, what the real feeds can offer right
 * now, and the two deliberate acts that change it (promote one fresh observation, or record a
 * figure by hand).
 *
 * An absent rate is rendered as «ناموجود» on purpose. There is no demo number to fall back to,
 * and inventing one here would price real invoices with fiction.
 */

const METALS: { id: MarketMetal; label: string; unit: string }[] = [
  { id: 'gold_18k', label: 'طلای ۱۸ عیار', unit: 'تومان / گرم' },
  { id: 'silver_999', label: 'نقره ۹۹۹', unit: 'تومان / گرم' },
];

/** Server reason codes → what an operator can act on. Kept in one map so a new code is visible. */
const REASON_FA: Record<string, string> = {
  no_non_stale_board_snapshot: 'تابلوی مشتق هیچ ردیف سالم و تازه‌ای ندارد.',
  snapshot_has_no_observation_time: 'ردیف تابلو زمان مشاهده ندارد.',
  board_observation_older_than_max_age: 'مشاهدهٔ تابلو قدیمی‌تر از پنجرهٔ مجازِ نرخ است.',
  board_rate_is_not_positive: 'نرخ تابلو صفر یا منفی است.',
  no_direct_gram_18k_quote: 'منبع، نرخ گرم ۱۸ عیار منتشر نکرده است.',
  direct_quote_older_than_max_age: 'نرخ اعلامیِ منبع قدیمی‌تر از پنجرهٔ مجاز است.',
  direct_quote_is_not_positive: 'نرخ اعلامی صفر است؛ یعنی بازار بسته است، نه اینکه قیمت صفر باشد.',
  direct_quote_has_unparsable_time: 'زمانِ نرخ اعلامی قابل خواندن نیست.',
  // Silver's own path: tgju's ounce row through the dollar rate the board already prices gold with.
  tgju_source_unavailable: 'منبع tgju در دسترس نبود؛ هیچ عددی جایش را نمی‌گیرد.',
  no_silver_observation: 'منبع، نرخ اونس نقره را منتشر نکرده است.',
  board_fx_has_no_observation_time: 'ردیف تابلو برای نرخ دلار زمان مشاهده ندارد.',
  silver_rate_not_positive: 'اونس نقره یا نرخ دلار صفر یا منفی است.',
  silver_observation_older_than_max_age: 'مشاهدهٔ نقره قدیمی‌تر از پنجرهٔ مجاز است.',
  silver_published_gram_scale_mismatch: 'عدد به‌دست‌آمده با نرخ گرمِ منتشرشده در مقیاس نمی‌خواند؛ واحدها عوض شده‌اند.',
  silver_gold_ratio_out_of_band: 'نسبت نقره به طلا خارج از بازهٔ منطقی است؛ محاسبه رد شد.',
};

const SOURCE_FA: Record<string, string> = {
  board_snapshot: 'تابلوی مشتق (اونس × دلار، کنترل‌شده)',
  tala_direct: 'نرخ اعلامیِ مستقیم منبع',
  tgju_direct: 'اونس نقره از tgju، نرخ دلار از تابلو',
};

function reasonText(code: string | null | undefined): string | null {
  if (!code) return null;
  if (code.startsWith('tala_feed_failed:')) {
    return `منبع نرخ در دسترس نبود (${code.slice('tala_feed_failed:'.length)}).`;
  }
  return REASON_FA[code] ?? code;
}

function money(value: number): string {
  return toPersianDigits(value.toLocaleString('en-US'));
}

/**
 * One metal's outcome, in the words an operator reads. A refusal is never softened into silence:
 * it names the stage that refused, and a recorded rate names the feed it came from.
 */
function verdictLine(label: string, verdict: MarketPriceMetalVerdict | null | undefined): string | null {
  if (!verdict || !verdict.status) return null;

  const source = verdict.source ? (SOURCE_FA[verdict.source] ?? verdict.source) : null;
  const observed = verdict.recorded_at ? ` · زمان مشاهده: ${instantText(verdict.recorded_at)}` : '';

  if (verdict.status === 'recorded') {
    // «ثبت شد — تومان» is not a report: a row that came back without its number has to say so, or the
    // operator reads a recorded price out of an empty slot.
    if (typeof verdict.price !== 'number' || !Number.isFinite(verdict.price)) {
      return `${label}: ردیف ثبت شد اما عدد نرخ از منبع بازنگشت${source ? ` · منبع: ${source}` : ''}${observed}`;
    }

    return `${label}: ثبت شد ${money(verdict.price)} تومان`
      + `${source ? ` · منبع: ${source}` : ''}${observed}`;
  }

  if (verdict.status === 'already_recorded') {
    return `${label}: این مشاهده پیش‌تر ثبت شده بود؛ ردیف تازه‌ای اضافه نشد${observed}`;
  }

  const asGold = verdict as Partial<MarketPriceSyncResult>;
  const reason = reasonText(verdict.reason) ?? reasonText(asGold.board_reason) ?? reasonText(asGold.direct_reason);

  return `${label}: ثبت نشد — ${reason ?? 'دلیل نامشخص'}`;
}

function agoText(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${toPersianDigits(s)} ثانیه پیش`;
  const m = Math.round(s / 60);
  if (m < 60) return `${toPersianDigits(m)} دقیقه پیش`;
  const h = Math.round(m / 60);
  if (h < 48) return `${toPersianDigits(h)} ساعت پیش`;
  return `${toPersianDigits(Math.round(h / 24))} روز پیش`;
}

function instantText(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return toPersianDigits(
      new Date(iso).toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'medium' }),
    );
  } catch {
    return iso;
  }
}

type Notice = { kind: 'ok' | 'err'; text: string; detail?: string[] } | null;

export default function MarketPrices() {
  const [state, setState] = useState<MarketPriceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'sync' | 'save' | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const [metal, setMetal] = useState<MarketMetal>('gold_18k');
  const [price, setPrice] = useState('');
  const [recordedAt, setRecordedAt] = useState('');

  const load = useCallback(async () => {
    try {
      setState(await admin.marketPrices.state());
    } catch (e: any) {
      setNotice({ kind: 'err', text: 'خواندن نرخ بازار ناموفق بود.', detail: [e?.message] });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /** A refusal arrives as a thrown error whose body carries the same verdict fields. */
  const readVerdict = (e: any): Partial<MarketPriceSyncResult> => {
    const body = e?.body ?? {};
    return typeof body === 'object' ? body : {};
  };

  const handleSync = async () => {
    setBusy('sync');
    setNotice(null);

    /**
     * The endpoint promotes both metals and the HTTP status is gold's verdict, so a thrown error
     * still carries silver's outcome in its body. Reporting only the resolved branch would hide a
     * silver rate that was recorded; reporting only the refusal would hide the same rate. The
     * banner follows gold, because gold is the rate an invoice cannot be issued without.
     */
    const report = (verdict: Partial<MarketPriceSyncResult>) => {
      const silver = verdict.silver ?? null;
      const taken = (v?: MarketPriceMetalVerdict | null) =>
        !!v && (v.status === 'recorded' || v.status === 'already_recorded');
      const goldTaken = taken(verdict as MarketPriceMetalVerdict);

      const text = goldTaken
        ? (taken(silver)
          ? 'نرخ هر دو فلز از منبع واقعی ثبت شد.'
          : 'نرخ طلای ۱۸ عیار ثبت شد؛ نقره تا یک مشاهدهٔ واقعی «ناموجود» می‌ماند.')
        : (taken(silver)
          ? 'نرخ نقره ثبت شد، اما نرخ طلای ۱۸ عیار نه. فاکتورها تا ثبت نرخ طلا «ناموجود» می‌مانند.'
          : 'هیچ نرخی ثبت نشد. سطوح قیمت‌گذاری تا وجود یک نرخ واقعی «ناموجود» می‌مانند.');

      setNotice({
        kind: goldTaken ? 'ok' : 'err',
        text,
        detail: [
          verdictLine('طلای ۱۸ عیار', verdict as MarketPriceMetalVerdict),
          verdictLine('نقره ۹۹۹', silver),
        ].filter(Boolean) as string[],
      });
    };

    try {
      report(await admin.marketPrices.sync());
    } catch (e: any) {
      report(readVerdict(e));
    } finally {
      setBusy(null);
      load();
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = Number(String(price).replace(/[^\d]/g, ''));
    if (!Number.isFinite(value) || value <= 0) {
      setNotice({ kind: 'err', text: 'قیمت هر گرم باید عددی بزرگ‌تر از صفر باشد (تومان).' });
      return;
    }

    setBusy('save');
    setNotice(null);
    try {
      const row = await admin.marketPrices.record({
        metal,
        price_per_gram: value,
        recorded_at: recordedAt ? new Date(recordedAt).toISOString() : null,
      });
      setNotice({
        kind: 'ok',
        text: `نرخ دستی ثبت شد: ${money(row.price_per_gram)} تومان / گرم (${instantText(row.recorded_at)}).`,
      });
      setPrice('');
      setRecordedAt('');
    } catch (e: any) {
      const fields = e?.body?.errors ? Object.values(e.body.errors).flat() as string[] : [];
      setNotice({
        kind: 'err',
        text: e?.message || 'ثبت نرخ ناموفق بود.',
        detail: fields.length ? fields : undefined,
      });
    } finally {
      setBusy(null);
      load();
    }
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl lg:text-2xl font-black text-slate-800 flex items-center gap-2">
            <Coins className="w-6 h-6 text-amber-600" />
            نرخ بازار
          </h1>
          <p className="text-xs lg:text-sm text-slate-500 mt-1 max-w-3xl leading-6">
            این نرخ مبنای قیمت‌گذاری همهٔ فاکتورها، اقساط و رسیدهای کل پلتفرم است. عددی از خود این
            صفحه ساخته نمی‌شود: نرخ یا از مشاهدهٔ تازهٔ منبع واقعی ارتقا پیدا می‌کند (کار زمان‌بندی
            خودکار همین است، و دکمهٔ پایین همان کار را همین حالا انجام می‌دهد)، یا سوپرادمین نرخ
            واقعی را دستی وارد می‌کند. نبودِ نرخ یعنی «ناموجود» در همهٔ سطوح — نه یک عدد ساختگی.
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          تازه‌سازی
        </button>
      </div>

      {notice && (
        <div
          data-testid="market-price-notice"
          className={`rounded-2xl border p-4 text-sm leading-7 ${
            notice.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}>
          <div className="font-bold flex items-center gap-2">
            {notice.kind === 'ok' ? <TrendingUp className="w-4 h-4" /> : <Info className="w-4 h-4" />}
            {notice.text}
          </div>
          {notice.detail && notice.detail.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-slate-600 list-disc pr-5">
              {notice.detail.map((line, i) => <li key={i}>{line}</li>)}
            </ul>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {METALS.map((m) => {
          const row = state?.prices?.[m.id] ?? null;
          return (
            <div key={m.id} data-testid={`rate-card-${m.id}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-500">{m.label}</span>
                <span className="text-[11px] text-slate-400">{m.unit}</span>
              </div>
              {row && Number(row.price_per_gram) > 0 ? (
                <>
                  <div className="mt-3 text-2xl lg:text-3xl font-black text-slate-800 tabular-nums">
                    {money(row.price_per_gram)}
                  </div>
                  <div className="mt-2 text-xs text-slate-500 leading-6">
                    زمان مشاهده: {instantText(row.recorded_at)} · {agoText(row.age_seconds)}
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-3 text-2xl lg:text-3xl font-black text-amber-600">ناموجود</div>
                  <div className="mt-2 text-xs text-slate-500 leading-6">
                    تا ثبت یک نرخ واقعی، قیمت‌گذاری انجام نمی‌شود.
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center gap-4 justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-black text-slate-700">ارتقای نرخ از منبع واقعی</h2>
            <p className="text-xs text-slate-500 mt-1 leading-6 max-w-2xl">
              هر دو فلز همگام می‌شوند و نتیجهٔ هر کدام جدا نوشته می‌شود. طلای ۱۸ عیار: تازه‌ترین
              مشاهدهٔ سالم تابلوی مشتق، و اگر تابلو به دلیل نبودِ نرخ دلار ساخته نشده باشد نرخ
              اعلامیِ مستقیمِ گرم ۱۸ عیار. نقره ۹۹۹: اونسِ زندهٔ tgju از راه نرخ دلاریِ همان تابلو،
              با کنترلِ مقیاس در برابر نرخ گرم طلا. مشاهدهٔ قدیمی‌تر از پنجرهٔ مجاز رد می‌شود و
              چیزی ثبت نمی‌گردد.
            </p>
            {state?.board ? (
              <p className="text-xs text-slate-600 mt-2" data-testid="board-state">
                آخرین ردیف تابلو: {money(state.board.gram_18k_toman)} تومان / گرم ·{' '}
                {agoText(state.board.age_seconds)}
              </p>
            ) : (
              <p className="text-xs text-amber-700 mt-2" data-testid="board-state">
                تابلوی مشتق در حال حاضر ردیف سالمی ندارد؛ همگام‌سازی از نرخ اعلامیِ مستقیم تلاش می‌کند.
              </p>
            )}
          </div>
          <button
            onClick={handleSync}
            disabled={busy !== null}
            data-testid="sync-from-board"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-600 text-white text-sm font-black hover:bg-amber-700 disabled:opacity-50 shrink-0">
            <RefreshCw className={`w-4 h-4 ${busy === 'sync' ? 'animate-spin' : ''}`} />
            همگام‌سازی از منبع
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-black text-slate-700">ثبت دستی نرخ</h2>
        <p className="text-xs text-slate-500 mt-1 leading-6 max-w-2xl">
          وقتی بازار بسته است یا منبع عدد قابل‌اتکا منتشر نکرده، نرخ واقعی را از تابلوی صنف وارد کنید.
          این عدد مستقیم مبنای فاکتورها می‌شود، پس مسئولیت آن با ثبت‌کننده است.
        </p>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <label className="text-xs font-bold text-slate-600">
            فلز
            <select
              value={metal}
              onChange={(e) => setMetal(e.target.value as MarketMetal)}
              data-testid="metal-select"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700">
              {METALS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>

          <label className="text-xs font-bold text-slate-600">
            قیمت هر گرم (تومان)
            <input
              type="text"
              inputMode="numeric"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="مثلاً ۹۰۰۰۰۰۰"
              data-testid="price-input"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 tabular-nums"
            />
          </label>

          <label className="text-xs font-bold text-slate-600">
            زمان مشاهده (اختیاری)
            <input
              type="datetime-local"
              value={recordedAt}
              onChange={(e) => setRecordedAt(e.target.value)}
              data-testid="recorded-at-input"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"
            />
          </label>

          <button
            type="submit"
            disabled={busy !== null}
            data-testid="save-rate"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 text-white text-sm font-black hover:bg-slate-900 disabled:opacity-50">
            <Save className="w-4 h-4" />
            ثبت نرخ
          </button>
        </div>
      </form>
    </div>
  );
}
