/**
 * Every user-visible failure string in the product goes through here.
 *
 * The API layer rejects with `err.message`, which in the browser is an English
 * `TypeError: Failed to fetch` and in Laravel is often an English validation
 * message. Rendering that verbatim inside a Persian screen is the single most
 * common quality defect in this codebase (13 unguarded call sites).
 */

const NETWORK_PATTERNS: Array<[RegExp, string]> = [
  [/failed to fetch|load failed|networkerror|err_connection|econnrefused|timeout|timed out/i,
    'ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.'],
  [/unexpected end of json|json\.parse|not valid json|< !doctype|<!doctype/i,
    'پاسخ سرور قابل خواندن نبود.'],
  [/\b401\b|unauthorized|token .*expired|token has expired|invalid token|auth/i,
    'نشست شما پایان یافته است. دوباره وارد شوید.'],
  [/forbidden|permission/i, 'اجازه‌ی انجام این کار را ندارید.'],
  [/not found|404/i, 'مورد مورد نظر پیدا نشد.'],
  [/419|page expired|token mismatch/i, 'صفحه منقضی شده است. دوباره تلاش کنید.'],
  [/500|502|503|server error|internal server/i, 'سرور دچار خطا شد. کمی بعد دوباره تلاش کنید.'],
  [/429|too many|throttl|slow down/i, 'تعداد درخواست‌ها زیاد است. چند لحظه صبر کنید.'],
];

/** Laravel validation payloads arrive as `the mobile field is required`. */
const VALIDATION_PATTERNS: Array<[RegExp, string]> = [
  [/mobile|phone/i, 'شماره موبایل را درست وارد کنید.'],
  [/password/i, 'رمز عبور را درست وارد کنید.'],
  [/email/i, 'پست الکترونیک را درست وارد کنید.'],
  [/national.?code|code.?melli/i, 'کد ملی را درست وارد کنید.'],
  [/amount|price|cost/i, 'مبلغ را درست وارد کنید.'],
  [/weight/i, 'وزن را درست وارد کنید.'],
  [/required/i, 'این فیلد الزامی است.'],
];

const GENERIC = 'خطایی رخ داد. دوباره تلاش کنید.';

export function toUserError(error: unknown, fallback: string = GENERIC): string {
  const raw =
    error instanceof Error ? error.message
    : typeof error === 'string' ? error
    : (error as { message?: unknown } | null)?.message != null
      ? String((error as { message: unknown }).message)
      : '';

  const text = raw.trim();
  if (!text) return fallback;

  // Already Persian — leave the server's own wording intact.
  if (/[\u0600-\u06FF]/.test(text)) return text;

  for (const [pattern, fa] of NETWORK_PATTERNS) if (pattern.test(text)) return fa;
  for (const [pattern, fa] of VALIDATION_PATTERNS) if (pattern.test(text)) return fa;

  return fallback;
}

/**
 * A fetch that never resolved is the commonest cause of a red console on an
 * otherwise blank screen; give callers one place to log it.
 */
export function describeError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
