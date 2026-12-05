/**
 * Honest copy for a board/history failure.
 *
 * `/api/gold-board` answers 503 when it has no usable feed and 500 when building the board
 * itself threw. `/api/prices/current` never produces the 500, so the UI must not collapse
 * the two into "temporarily unavailable": an internal error is our fault and says so, while
 * 503 is the upstream being down. When the edge strips the origin body, `apiFetch` still
 * attaches the HTTP status to the error, so the status — not the message text — decides.
 */
export function goldBoardErrorMessage(error: unknown, surface: 'board' | 'history'): string {
  const status = (error as { status?: unknown } | null)?.status;
  const fallback = error instanceof Error && error.message ? error.message : '';

  if (status === 503) {
    return surface === 'board'
      ? 'تابلوی قیمت در حال حاضر در دسترس نیست.'
      : 'تاریخچه تابلوی قیمت در حال حاضر در دسترس نیست.';
  }

  if (typeof status === 'number' && status >= 500) {
    return surface === 'board'
      ? 'خطای داخلی در ساخت تابلوی قیمت. لطفاً بعداً دوباره تلاش کنید.'
      : 'خطای داخلی در ساخت تاریخچه تابلوی قیمت. لطفاً بعداً دوباره تلاش کنید.';
  }

  return fallback || (surface === 'board' ? 'خطا در دریافت تابلوی قیمت' : 'خطا در دریافت تاریخچه تابلو');
}
