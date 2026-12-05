import { test, expect } from '@playwright/test';
import { priceAgeSeconds } from '../src/priceAge';
import { goldBoardErrorMessage } from '../src/goldBoardErrors';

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
