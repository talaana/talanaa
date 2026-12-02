/**
 * Minimal class joiner. Deliberately not a dependency: the only behaviour the
 * UI layer needs is "drop falsy, join with spaces".
 */
export type ClassValue = string | number | false | null | undefined;

export function cx(...values: ClassValue[]): string {
  let out = '';
  for (const value of values) {
    if (!value) continue;
    out = out ? `${out} ${value}` : String(value);
  }
  return out;
}
