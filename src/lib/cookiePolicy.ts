export interface CookieTarget {
  cookie: string;
}

export function writeCookie(
  target: CookieTarget,
  name: string,
  value: string,
  days: number,
  protocol: string,
): void {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  const secure = protocol === 'https:' ? '; Secure' : '';
  target.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${secure}`;
}

export function clearCookie(target: CookieTarget, name: string, protocol: string): void {
  const secure = protocol === 'https:' ? '; Secure' : '';
  target.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax${secure}`;
}
