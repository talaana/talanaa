/**
 * Age arithmetic for a market rate, kept free of React and of the API module so it can be
 * exercised directly by a test. A rate's age is only ever derived from the server's own
 * timestamps: `recorded_at` (when the observation was stored) and `generated_at` (the
 * server clock at the moment of the response). The browser clock is used solely as an
 * elapsed-delta after a failed poll, never as a stand-in for the server clock.
 */

/** Board provenance for one metal. Mirrors the `/api/prices/current` `meta.<metal>` block. */
export interface MetalPriceMeta {
  recorded_at: string | null;
  source: string | null;
  stale: boolean;
}

/**
 * Seconds between the server's clock (`generated_at`) and when the observation was recorded.
 *
 * `recorded_at` and `generated_at` come from separate `now()` calls, so a fresh row can be
 * up to a second "in the future" relative to the response; the result is clamped at 0 so a
 * UI never renders «−۱ ثانیه». When the last polls have failed, the elapsed client time
 * since the last success is added so a kept-but-aging number cannot present itself as
 * fresh. ISO-8601 strings with an explicit offset (`+00:00`) parse through `new Date()`;
 * no string slicing or `Z`-only assumption is used here.
 */
export function priceAgeSeconds(
  meta: MetalPriceMeta,
  generatedAt: string | null,
  pollFailed: boolean,
  lastSuccessAt: number | null,
  nowMs: number,
): number | null {
  if (!meta.recorded_at) return null;
  const recorded = new Date(meta.recorded_at).getTime();
  if (!Number.isFinite(recorded)) return null;
  const serverNow = generatedAt ? new Date(generatedAt).getTime() : recorded;
  let age = Number.isFinite(serverNow) ? Math.max(0, Math.round((serverNow - recorded) / 1000)) : 0;
  if (pollFailed && lastSuccessAt !== null) {
    age += Math.max(0, Math.round((nowMs - lastSuccessAt) / 1000));
  }
  return age;
}
