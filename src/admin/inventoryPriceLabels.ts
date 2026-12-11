import { formatToman } from '../utils';

/**
 * The label rules for one stock line in the inventory report.
 *
 * Kept out of the page component, and out of anything that touches the network, so the words a shop
 * reads for a missing rate can be exercised directly: the distinction between "no such number exists",
 * "the board did not publish it" and "we could not read it" is exactly the kind of thing that rots
 * quietly when it lives inside JSX.
 */

/** One `metal_forms` row of `/api/admin/reports/inventory`, as the backend reports it. */
export interface InventoryBoardForm {
  id: number;
  slug: string;
  name: string;
  metal: string;
  purity: number;
  estimated_grams: number;
  price_per_gram: number | null;
  estimated_value_toman: number | null;
  /** Whether the market quotes this form as a product of its own (a coin, a bar) rather than per gram. */
  board_priced?: boolean;
  /** Whether their board row was actually readable for this report run. */
  quoted_from_board_row?: boolean;
  price_per_piece_toman?: number | null;
  bubble_toman?: number | null;
  rate_recorded_at?: string | null;
  rate_stale?: boolean | null;
}

/** A missing market rate is unknown, never zero. Keep that distinction visible in reports. */
export function formatReportToman(value: number | null | undefined, suffix = ''): string {
  return value === null || value === undefined ? 'ناموجود' : `${formatToman(value)}${suffix}`;
}

/**
 * The piece price for one stock line.
 *
 * Only a form the market quotes as a product of its own has a piece price, so an alloy line reads «—»:
 * nothing is missing, the number simply does not apply. For a coin or a bar the absence is a refusal and
 * the shop sees that word — never a gram figure standing in for a piece.
 */
export function formatPiecePrice(form: InventoryBoardForm): string {
  if (!form.board_priced) return '—';
  return formatReportToman(form.price_per_piece_toman);
}

/**
 * The حباب published for this form's own board row.
 *
 * A source that publishes a price but no bubble is a different fact from a row that could not be read,
 * and the two get different words; folding them together would hide which feed is silent.
 */
export function formatBubble(form: InventoryBoardForm): string {
  if (!form.board_priced) return '—';
  if (!form.quoted_from_board_row) return 'ناموجود';
  return form.bubble_toman === null || form.bubble_toman === undefined
    ? 'منتشر نشده'
    : formatReportToman(form.bubble_toman);
}

/**
 * When the board row behind a price was observed, in Tehran time.
 *
 * Deliberately an absolute clock rather than «۴ ساعت پیش»: the inventory response carries no server time
 * to measure an age against, and subtracting a board timestamp from the browser's own clock would print a
 * confident age built on a clock nobody guarantees. Whether that reading is too old to trust is the
 * backend's judgement, so the «قدیمی» badge follows `rate_stale` rather than a client-side threshold.
 */
export function boardTimeText(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (!Number.isFinite(at.getTime())) return null;
  return at.toLocaleTimeString('fa-IR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Tehran',
  });
}
