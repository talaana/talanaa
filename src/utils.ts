export interface ProductPriceBreakdown {
  rawGoldVal: number;
  wageVal: number;
  profitVal: number;
  taxVal: number;
  finalPrice: number;
}

/**
 * The union profit percentage is not exposed by the public product payload
 * (`wage_percentage` and `effective_tax_percentage` are; profit is a tenant/union
 * policy behind `/api/admin/pricing`). Until a public policy endpoint exists, no
 * storefront amount is derived: this factor is null, so calculateGoldProductPrice
 * returns null and every product surface renders «ناموجود» instead of a number
 * that embeds an invented profit.
 */
export const PUBLIC_PRODUCT_PROFIT_PERCENT: number | null = null;

/**
 * Mirrors GoldPricingService::calculateProductPrice() for a display-only preview.
 *
 * Every rate is an argument — wage, VAT and profit. Nothing is defaulted here: an
 * absent input returns null so the caller must render «ناموجود» instead of inventing
 * a number. Wage % and VAT % come from the server's product payload; profit % has no
 * public policy endpoint yet, so callers pass PUBLIC_PRODUCT_PROFIT_PERCENT (null),
 * which keeps the preview unavailable rather than guessed.
 */
export function calculateGoldProductPrice(
  weight: number | null | undefined,
  baseGoldPrice18k: number | null | undefined,
  wagePercentage: number | null | undefined,
  taxPercentage: number | null | undefined,
  profitPercentage: number | null | undefined,
): ProductPriceBreakdown | null {
  if (
    !isRealNumber(weight) ||
    !isRealNumber(baseGoldPrice18k) ||
    !isRealNumber(wagePercentage) ||
    !isRealNumber(taxPercentage) ||
    !isRealNumber(profitPercentage)
  ) {
    return null;
  }

  const rawGoldVal = Number(weight) * Number(baseGoldPrice18k);
  const wageVal = rawGoldVal * (Number(wagePercentage) / 100);
  const profitVal = (rawGoldVal + wageVal) * (Number(profitPercentage) / 100);
  const taxVal = (wageVal + profitVal) * (Number(taxPercentage) / 100);
  const finalPrice = rawGoldVal + wageVal + profitVal + taxVal;

  return {
    rawGoldVal: Math.round(rawGoldVal),
    wageVal: Math.round(wageVal),
    profitVal: Math.round(profitVal),
    taxVal: Math.round(taxVal),
    finalPrice: Math.round(finalPrice),
  };
}

/**
 * Converts English digits to Persian digits
 */
export function toPersianDigits(num: string | number | undefined | null): string {
  if (num === undefined || num === null) return '';
  const str = String(num);
  const latinToPersian: { [key: string]: string } = {
    '0': '۰', '1': '۱', '2': '۲', '3': '۳', '4': '۴',
    '5': '۵', '6': '۶', '7': '۷', '8': '۸', '9': '۹'
  };
  return str.replace(/[0-9]/g, (match) => latinToPersian[match] || match);
}

/**
 * The established label for "no real value". Reused everywhere instead of minting
 * new copy; matches the backend/admin pages and the e2e expectations.
 */
export const UNAVAILABLE_LABEL = 'ناموجود';

function isRealNumber(value: number | string | undefined | null): boolean {
  if (value === undefined || value === null || value === '') return false;
  return Number.isFinite(Number(value));
}

/**
 * Formats a price in Toman with thousand separators and Persian digits.
 *
 * An absent or non-finite price is NOT zero: rendering «۰» would make "we have no
 * rate" indistinguishable from "free". A genuine 0 still renders «۰».
 */
export function formatToman(price: number | string | undefined | null): string {
  if (!isRealNumber(price)) return UNAVAILABLE_LABEL;
  const formatted = Math.round(Number(price)).toLocaleString('en-US');
  return toPersianDigits(formatted);
}

/**
 * Money + unit in one label, so an absent value reads «ناموجود» and never the
 * awkward «ناموجود تومان».
 */
export function formatTomanWithUnit(
  price: number | string | undefined | null,
  unit: string = 'تومان',
): string {
  if (!isRealNumber(price)) return UNAVAILABLE_LABEL;
  return `${formatToman(price)} ${unit}`;
}

/**
 * Formats a weight in grams with 3 decimal places and Persian digits.
 * An absent weight renders as an em dash — not «۰».
 */
export function formatGram(weight: number | string | undefined | null): string {
  if (!isRealNumber(weight)) return '—';
  return toPersianDigits(Number(weight).toFixed(3));
}

/**
 * A weight whose exact figure is part of the price: a coin's legal weight is 8.2504 g, and the checkout
 * divides the board's per-piece quote by it, so a display that rounds to 8.250 shows a weight the shop
 * cannot sell at. Four decimals, with trailing zeros dropped so an ordinary 5 گرم ring reads «۵» rather
 * than «۵٫۰۰۰۰». An absent weight is an em dash, never «۰».
 *
 * The separator is «٫», the same glyph the weight hint and the server's rejection message quote, so the
 * figure a shopkeeper is told to enter is the figure the list then prints. `formatGram` keeps the plain
 * dot it has always rendered: it labels investment balances, and re-styling those numbers is a different
 * change than this one.
 */
export function formatWeight(weight: number | string | undefined | null): string {
  if (!isRealNumber(weight)) return '—';
  const fixed = Number(weight).toFixed(4);
  const trimmed = fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
  return toPersianDigits(trimmed).replace('.', '٫');
}

/**
 * Formats standard Persian percentages. An absent rate is a dash, not «۰».
 */
export function formatPercent(percentage: number | string | undefined | null): string {
  if (!isRealNumber(percentage)) return '—';
  return toPersianDigits(Number(percentage));
}

/**
 * Human age label ("۴ ساعت پیش") for a quote timestamp. Callers pass the gap in
 * seconds computed from the server's timestamps — never a naive string slice.
 */
export function formatAgeFa(seconds: number | null | undefined): string | null {
  if (!isRealNumber(seconds)) return null;
  const s = Math.max(0, Math.round(Number(seconds)));
  if (s < 60) return `${toPersianDigits(s)} ثانیه پیش`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${toPersianDigits(m)} دقیقه پیش`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${toPersianDigits(h)} ساعت پیش`;
  return `${toPersianDigits(Math.floor(h / 24))} روز پیش`;
}

// Vite injects `import.meta.env` at build time. Under a plain Node loader — the price-truth unit specs
// import these formatters directly — it is absent rather than empty, so the optional chain keeps the
// fallback instead of throwing on the way in.
const API_BASE = import.meta.env?.VITE_API_URL || 'http://localhost:8000';

/**
 * Resolve an asset path against the API base URL.
 * Relative paths like /storage/logos/foo.png become http://localhost:8000/storage/logos/foo.png.
 * Absolute URLs pass through unchanged.
 */
export function apiAssetUrl(path: string | null | undefined): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return API_BASE + path;
}

