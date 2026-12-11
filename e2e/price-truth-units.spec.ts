import { test, expect } from '@playwright/test';
import { priceAgeSeconds } from '../src/priceAge';
import { goldBoardErrorMessage } from '../src/goldBoardErrors';
import { formatWeight, toPersianDigits } from '../src/utils';
import {
  boardTimeText,
  formatBubble,
  formatPiecePrice,
  type InventoryBoardForm,
} from '../src/admin/inventoryPriceLabels';

const meta = (recorded_at: string | null) => ({ recorded_at, source: null, stale: false });

/**
 * Pure arithmetic behind the five-state price UI. It is exercised directly (no page, no
 * API module) because this is the formula that silently rots: a 30 s poll interval makes a
 * browser-level test for poll-failure aging impractically slow, and the ±1 s skew between
 * `recorded_at` and `generated_at` only shows up in the arithmetic.
 */
test.describe('price age arithmetic', () => {
  test('measures age against the server clock, never the client clock', () => {
    const age = priceAgeSeconds(
      meta('2026-12-05T19:02:49+00:00'),
      '2026-12-05T19:12:49+00:00',
      false,
      null,
      Date.now(), // deliberately irrelevant: the client clock is not the server clock
    );
    expect(age).toBe(600);
  });

  test('clamps a recorded_at one second ahead of generated_at to zero', () => {
    // Separate now() calls can put the observation 1 s "in the future"; -1 must never reach
    // the UI as «−۱ ثانیه».
    const age = priceAgeSeconds(
      meta('2026-12-05T19:12:50+00:00'),
      '2026-12-05T19:12:49+00:00',
      false,
      null,
      Date.now(),
    );
    expect(age).toBe(0);
  });

  test('counts down from the server clock even when it is behind the browser', () => {
    const age = priceAgeSeconds(meta('2026-12-05T18:00:00+00:00'), '2026-12-05T18:30:00+00:00', false, null, 0);
    expect(age).toBe(1800);
  });

  test('adds the elapsed client time only after a failed poll', () => {
    const now = 1_800_000_000_000;
    // 120 s of server-side age + 60 s since the last successful poll.
    const failed = priceAgeSeconds(meta('2026-12-05T19:00:00+00:00'), '2026-12-05T19:02:00+00:00', true, now - 60_000, now);
    expect(failed).toBe(180);

    // Same response, healthy poll: the client delta is not added.
    const healthy = priceAgeSeconds(meta('2026-12-05T19:00:00+00:00'), '2026-12-05T19:02:00+00:00', false, now - 60_000, now);
    expect(healthy).toBe(120);
  });

  test('reports an unknown age without a recorded_at or with an unparseable one', () => {
    expect(priceAgeSeconds(meta(null), '2026-12-05T19:12:49+00:00', false, null, 0)).toBeNull();
    expect(priceAgeSeconds(meta('not-a-date'), '2026-12-05T19:12:49+00:00', false, null, 0)).toBeNull();
  });

  test('parses the +00:00 offset the server emits (no Z-only assumption)', () => {
    // The backend formats with toIso8601String(); this pins the parse path against a
    // string-slicing or `Z`-only implementation that would silently return 0.
    expect(priceAgeSeconds(meta('2026-12-05T19:12:49+00:00'), '2026-12-05T19:22:49+00:00', false, null, 0)).toBe(600);
  });
});

/**
 * Product weight is the divisor the till turns a board's per-piece quote through, so the exact legal
 * figure has to survive the display: 8.2504 g, not the 8.25 a two-decimal label printed while the
 * column still held two decimals (roughly 13,000 تومان settled under the price of the same coin).
 */
test.describe('product weight formatting', () => {
  test('keeps four decimals, whether the payload carries a decimal string or a number', () => {
    expect(formatWeight('8.2504')).toBe('۸٫۲۵۰۴');
    expect(formatWeight(8.2504)).toBe('۸٫۲۵۰۴');
  });

  test('drops the padding a decimal column adds, so an ordinary ring still reads ۵', () => {
    expect(formatWeight('5.0000')).toBe('۵');
    expect(formatWeight('8.2500')).toBe('۸٫۲۵');
  });

  test('prints no weight it was not given, and never a zero for one', () => {
    expect(formatWeight(null)).toBe('—');
    expect(formatWeight(undefined)).toBe('—');
    expect(formatWeight('')).toBe('—');
    expect(formatWeight(Number.NaN)).toBe('—');
    expect(formatWeight(0)).toBe('۰');
  });
});

test.describe('gold board failure copy', () => {
  const errorWithStatus = (status: number, message = '') => Object.assign(new Error(message), { status });

  test('a 500 is an internal error, not "temporarily unavailable"', () => {
    expect(goldBoardErrorMessage(errorWithStatus(500), 'board')).toContain('خطای داخلی');
    expect(goldBoardErrorMessage(errorWithStatus(500), 'board')).not.toContain('در دسترس نیست');
    expect(goldBoardErrorMessage(errorWithStatus(500), 'history')).toContain('خطای داخلی');
  });

  test('a 503 is the outage message and the server copy still wins for other failures', () => {
    expect(goldBoardErrorMessage(errorWithStatus(503), 'board')).toBe('تابلوی قیمت در حال حاضر در دسترس نیست.');
    expect(goldBoardErrorMessage(errorWithStatus(503), 'history')).toBe('تاریخچه تابلوی قیمت در حال حاضر در دسترس نیست.');
    expect(goldBoardErrorMessage(errorWithStatus(422, 'بازه زمانی نامعتبر است.'), 'history')).toBe('بازه زمانی نامعتبر است.');
  });

  test('an edge-stripped body still classifies by status, and a network error keeps its copy', () => {
    // A CORS-stripped response has no body, only the status attached by apiFetch.
    expect(goldBoardErrorMessage(errorWithStatus(500), 'board')).toContain('خطای داخلی');
    expect(goldBoardErrorMessage(new Error('اتصال به سرور برقرار نشد.'), 'board')).toBe('اتصال به سرور برقرار نشد.');
  });
});

const stockForm = (overrides: Partial<InventoryBoardForm>): InventoryBoardForm => ({
  id: 1,
  slug: 'coin',
  name: 'سکه امامی',
  metal: 'gold',
  purity: 0.75,
  estimated_grams: 8.25,
  price_per_gram: 11_340_000,
  estimated_value_toman: 93_559_536,
  ...overrides,
});

test.describe('inventory report: board-row columns', () => {
  test('a coin line shows the piece price and the bubble the board published', () => {
    const coin = stockForm({
      board_priced: true,
      quoted_from_board_row: true,
      price_per_piece_toman: 93_559_536,
      bubble_toman: 4_455_216,
    });

    expect(formatPiecePrice(coin)).toBe(toPersianDigits('93,559,536'));
    expect(formatBubble(coin)).toBe(toPersianDigits('4,455,216'));
  });

  test('an alloy form has no piece price, which is not the same as a missing one', () => {
    // A dash here is information: پر‌کردن این خانه با «ناموجود» would send the shop looking for a board
    // row for a product the market never quotes per piece.
    const alloy = stockForm({
      slug: '18k',
      name: 'طلای ۱۸ عیار',
      board_priced: false,
      quoted_from_board_row: false,
      price_per_piece_toman: null,
      bubble_toman: null,
    });

    expect(formatPiecePrice(alloy)).toBe('—');
    expect(formatBubble(alloy)).toBe('—');
  });

  test('a board-priced form with no readable row refuses instead of showing a gram figure', () => {
    const refused = stockForm({
      board_priced: true,
      quoted_from_board_row: false,
      price_per_gram: null,
      estimated_value_toman: null,
      price_per_piece_toman: null,
      bubble_toman: null,
    });

    expect(formatPiecePrice(refused)).toBe('ناموجود');
    expect(formatBubble(refused)).toBe('ناموجود');
  });

  test('a published price without a published bubble names the silent number', () => {
    // «ناموجود» would read as though the whole row failed, when only the حباب is unpublished.
    const coin = stockForm({
      board_priced: true,
      quoted_from_board_row: true,
      price_per_piece_toman: 93_559_536,
      bubble_toman: null,
    });

    expect(formatBubble(coin)).toBe('منتشر نشده');
    expect(formatPiecePrice(coin)).toBe(toPersianDigits('93,559,536'));
  });

  test('the rate stamp is an absolute Tehran time and never an age built on the browser clock', () => {
    const iso = '2026-12-11T06:30:00+00:00';
    const tehran = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Tehran',
    }).format(new Date(iso));

    expect(boardTimeText(iso)).toBe(toPersianDigits(tehran));
    expect(boardTimeText(null)).toBeNull();
    expect(boardTimeText('')).toBeNull();
    expect(boardTimeText('دیروز')).toBeNull();
  });
});
