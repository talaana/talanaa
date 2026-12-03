const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

/**
 * The single place the envelope opt-in is spelled out. The backend (`App\Http\Middleware\EnvelopeApiErrors`)
 * only republishes a failure as `200` + `error_envelope` when the request carries this exact header, because
 * `200` is the only status the CDN edge forwards with its CORS headers intact.
 *
 * Sharing the constant is a safety property, not tidiness: a caller that sends this header and then decides
 * success from `res.ok` would read a refused registration as a completed one. Every module that spreads this
 * must also branch on `errorEnvelope()` below, and `e2e/error-envelope.spec.ts` pins that list.
 */
export const ERROR_ENVELOPE_HEADERS: Record<string, string> = { 'X-Error-Envelope': '1' };

// ========== COOKIE HELPERS ==========

function setCookie(name: string, value: string, days: number = 30) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/([.$?*|{}()\[\]\\\/+^])/g, '\\$1') + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

function removeCookie(name: string) {
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax`;
}

// ========== TOKEN STORAGE (cookie-based, keyed by tenant slug + type) ==========

let authToken: string | null = null;
let tenantId: number | null = null;
let tenantSlug: string = '';
let tenantType: string = '';

function tokenCookieName(): string {
  if (!tenantSlug) return 'talana_token';
  return tenantType === 'supplier' ? `talana_supplier_token_${tenantSlug}` : `talana_token_${tenantSlug}`;
}

// Init from cookie on module load (try fallback key first, tenant context set later)
authToken = getCookie('talana_token');

export function setToken(token: string | null) {
  authToken = token;
  if (token) {
    setCookie(tokenCookieName(), token, 30);
  } else {
    removeCookie(tokenCookieName());
    removeCookie('talana_token');
    removeCookie('talana_supplier_token');
  }
}

export function getToken(): string | null {
  return authToken;
}

export function setTenantContext(id: number | null, slug: string = '', type: string = '') {
  // Clear old tenant cookies before switching
  if (slug && tenantSlug && slug !== tenantSlug) {
    const oldToken = tenantType === 'supplier' ? `talana_supplier_token_${tenantSlug}` : `talana_token_${tenantSlug}`;
    const oldAuth = tenantType === 'supplier' ? `talana_supplier_auth_${tenantSlug}` : `talana_auth_${tenantSlug}`;
    removeCookie(oldToken);
    removeCookie(oldAuth);
  }
  tenantId = id;
  tenantSlug = slug;
  tenantType = type;
  // Reload token and auth context from cookies for this tenant
  if (slug) {
    const tk = getCookie(tokenCookieName());
    authToken = tk || null;
    authContext = null; // force re-read from cookie
    getAuthContext();    // reload
  } else {
    authToken = getCookie('talana_token');
    authContext = null;
  }
}

export function getTenantId(): number | null {
  return tenantId;
}

export function getTenantSlug(): string {
  return tenantSlug;
}

// ========== AUTH CONTEXT (role, permissions — cached in cookie per tenant) ==========

export interface AuthContext {
  type: string;
  role: string | null;
  permissions: string[];
  is_superadmin: boolean;
  roles: string[];
}

let authContext: AuthContext | null = null;

function authCookieName(): string {
  if (!tenantSlug) return 'talana_auth';
  return tenantType === 'supplier' ? `talana_supplier_auth_${tenantSlug}` : `talana_auth_${tenantSlug}`;
}

export function setAuthContext(ctx: AuthContext | null) {
  authContext = ctx;
  if (ctx) {
    setCookie(authCookieName(), JSON.stringify(ctx), 30);
  } else {
    removeCookie(authCookieName());
    removeCookie('talana_auth');
    removeCookie('talana_supplier_auth');
  }
}

export function getAuthContext(): AuthContext | null {
  if (authContext) return authContext;
  // Try loading from cookie (keyed by current tenant slug+type, then fallback)
  let raw = tenantSlug ? getCookie(authCookieName()) : null;
  if (!raw) raw = getCookie('talana_auth') || getCookie('talana_supplier_auth');
  if (raw) {
    try { authContext = JSON.parse(raw); } catch { authContext = null; }
  }
  return authContext;
}

type ApiErrorKind = 'network' | 'server' | 'payload';

/**
 * An API failure, always carrying a message the user can act on plus enough structure
 * for a caller to branch on it. `kind` is additive: existing callers keep reading
 * `error.message` and nothing in the app depends on the old wording.
 */
function apiError(
  message: string,
  kind: ApiErrorKind,
  status?: number,
): Error & { kind: ApiErrorKind; status?: number } {
  const err = new Error(message) as Error & { kind: ApiErrorKind; status?: number };
  err.kind = kind;
  err.status = status;
  return err;
}

async function apiFetch(path: string, options: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    // Opt in to the error envelope (backend: App\Http\Middleware\EnvelopeApiErrors). The API answers a
    // failure at `200` with `error_envelope: true` and the real code in `error_status`, because a `200` is
    // the only response the CDN edge forwards with its CORS headers — and `errors`/`message` from the
    // server are exactly what the forms below need. `admin/api.ts` plus the two public pages that use
    // `ERROR_ENVELOPE_HEADERS` are the only other callers allowed to send it; all of them branch on the
    // marker through `errorEnvelope()`, so a failure can never be read as data.
    ...ERROR_ENVELOPE_HEADERS,
    ...(options.headers as Record<string, string> || {}),
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  if (tenantId) {
    headers['X-Tenant'] = String(tenantId);
  }

  // Why this is classified instead of propagated: the CDN edge in front of the API
  // replaces every non-2xx origin response with its own HTML error page and drops the
  // CORS headers. Origin answers a rejected login with `422` +
  // `{"message":"شماره موبایل یا رمز عبور اشتباه است."}` and `access-control-allow-origin`;
  // the edge relays `422` + `text/html` and no CORS header, so the browser hands us either
  // a `TypeError: Failed to fetch` or an unparseable body. The previous code forwarded
  // `res.statusText`, so users read English browser internals — `Failed to fetch`,
  // `Unprocessable Entity` — where the server had actually said something in Persian.
  // Fixing the edge is a separate infrastructure change; this only stops the leak of the
  // transport error into the UI. The origin's own message still wins whenever it survives.
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    // No Response object exists: offline, DNS/TLS, or the missing CORS header. Nothing
    // more specific is observable from here, and guessing would be a false claim.
    throw apiError('اتصال به سرور برقرار نشد. لطفاً دوباره تلاش کنید.', 'network');
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null) as { message?: string } | null;
    if (body?.message) {
      // Survived the edge intact: keep the server's wording verbatim, as before.
      throw apiError(body.message, 'server', res.status);
    }
    throw apiError(
      `خطای سرور (HTTP ${res.status}). لطفاً بعداً دوباره تلاش کنید.`,
      'server',
      res.status,
    );
  }

  try {
    const data = await res.json();

    // The transport said 200 but the contract says failure. Returning this body as data is how a refused
    // withdrawal would end up rendered as a completed one, so the marker is checked before anything else.
    const envelope = errorEnvelope(data);
    if (envelope) {
      throw apiError(envelope.message, 'server', envelope.status);
    }

    return data;
  } catch (err) {
    if (err instanceof Error && 'kind' in err) throw err;
    throw apiError('پاسخ سرور قابل خواندن نیست.', 'payload', res.status);
  }
}

/**
 * The server's own wording wins — that is the entire reason the envelope exists — but a rejected form
 * request also carries Laravel's stock English summary (`The given data was invalid.`), and this is a
 * Persian interface. When the summary has no Persian in it, the per-field messages are the better copy:
 * they are either the validator's Persian strings or, at worst, field-level English that is more specific
 * than the boilerplate. Only when neither side speaks Persian do we fall back to our own sentence.
 */
function envelopeText(data: any, status?: number): string {
  const saysPersian = (value: unknown): value is string =>
    typeof value === 'string' && /[\u0600-\u06FF]/.test(value);

  // `ValidationException` builds the top-level `message` from the first error plus an English tail
  // («… (and 1 more error)»), measured on production. A Persian sentence carrying that tail is still
  // boilerplate the user should not read, so the per-field lines — which are the same sentences without the
  // tail — win whenever the summary has it.
  const summarised = typeof data.message === 'string' && /\(\s*and\s+\d+\s+more\s+errors?\s*\)/i.test(data.message);

  if (saysPersian(data.message) && !summarised) return data.message;

  const fieldLines = Object.values(data.errors ?? {})
    .flatMap((value: any) => (Array.isArray(value) ? value : [value]))
    .filter(saysPersian);

  if (fieldLines.length) return fieldLines.join(' | ');
  if (saysPersian(data.message)) return data.message;
  if (saysPersian(data.code as unknown)) return String(data.code);

  return `خطای سرور (HTTP ${status ?? 500}). لطفاً بعداً دوباره تلاش کنید.`;
}

/**
 * The one reader of the envelope marker. Non-null means "the server refused this request", whatever the
 * transport status said, together with the copy to show the user and the real status code.
 *
 * Every caller that spreads `ERROR_ENVELOPE_HEADERS` has to funnel through here before it touches a success
 * path — the marker arrives on a `200`, so `res.ok` is the wrong question to ask first.
 */
export function errorEnvelope(data: unknown): { message: string; status?: number } | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const body = data as Record<string, any>;
  if (body.error_envelope !== true) return null;
  const status = typeof body.error_status === 'number' ? body.error_status : undefined;
  return { message: envelopeText(body, status), status };
}

// Auth
export const auth = {
  login: async (phone: string, password: string, tenantSlug?: string) => {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password, tenant_slug: tenantSlug || undefined }),
    });
    setToken(data.token);
    setAuthContext({
      type: data.type || 'user',
      role: data.role || null,
      permissions: data.permissions || [],
      is_superadmin: data.is_superadmin || false,
      roles: data.roles || [],
    });
    return data;
  },
  register: async (name: string, phone: string, password: string, referralCode?: string, tenantSlug?: string) => {
    const data = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, phone, password, referral_code: referralCode, tenant_slug: tenantSlug || undefined }),
    });
    setToken(data.token);
    setAuthContext({
      type: data.type || 'user',
      role: data.role || null,
      permissions: data.permissions || [],
      is_superadmin: data.is_superadmin || false,
      roles: data.roles || [],
    });
    return data;
  },
  requestOtp: (phone: string) => apiFetch('/auth/otp/request', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  }),
  verifyOtp: async (phone: string, code: string, tenantSlug?: string) => {
    const data = await apiFetch('/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ phone, code, tenant_slug: tenantSlug || undefined }),
    });
    setToken(data.token);
    setAuthContext({
      type: data.type || 'user',
      role: data.role || null,
      permissions: data.permissions || [],
      is_superadmin: data.is_superadmin || false,
      roles: data.roles || [],
    });
    return data;
  },
  logout: async () => {
    await apiFetch('/auth/logout', { method: 'POST' });
    setToken(null);
    setAuthContext(null);
  },
  profile: () => apiFetch('/auth/profile'),
  updateProfile: (name: string) => apiFetch('/auth/profile', {
    method: 'PUT',
    body: JSON.stringify({ name }),
  }),
  updatePassword: (currentPassword: string, newPassword: string) => apiFetch('/auth/password', {
    method: 'PUT',
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword, new_password_confirmation: newPassword }),
  }),
  permissions: () => apiFetch('/auth/permissions'),
};

// Contact auth (customers/suppliers/investors)
export const contactAuth = {
  login: async (phone: string, password: string, tenantSlug: string) => {
    const data = await apiFetch('/auth/contact/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password, tenant_slug: tenantSlug }),
    });
    setToken(data.token);
    setAuthContext({
      type: data.kind || 'contact',
      role: data.role || null,
      permissions: [],
      is_superadmin: false,
      roles: [data.role || 'customer'],
    });
    return data;
  },
  register: async (name: string, phone: string, password: string, type: string, tenantSlug: string) => {
    const data = await apiFetch('/auth/contact/register', {
      method: 'POST',
      body: JSON.stringify({ name, phone, password, type, tenant_slug: tenantSlug }),
    });
    setToken(data.token);
    setAuthContext({
      type: data.kind || 'contact',
      role: data.role || null,
      permissions: [],
      is_superadmin: false,
      roles: [data.role || 'customer'],
    });
    return data;
  },
  requestOtp: (phone: string, tenantSlug: string) => apiFetch('/auth/contact/otp/request', {
    method: 'POST',
    body: JSON.stringify({ phone, tenant_slug: tenantSlug }),
  }),
  verifyOtp: async (phone: string, code: string, tenantSlug: string) => {
    const data = await apiFetch('/auth/contact/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ phone, code, tenant_slug: tenantSlug }),
    });
    setToken(data.token);
    setAuthContext({
      type: data.kind || 'contact',
      role: data.role || null,
      permissions: [],
      is_superadmin: false,
      roles: [data.role || 'customer'],
    });
    return data;
  },
  logout: async () => {
    try { await apiFetch('/auth/contact/logout', { method: 'POST' }); } catch {}
    setToken(null);
    setAuthContext(null);
  },
  profile: () => apiFetch('/auth/contact/profile'),
  updatePassword: (currentPassword: string, newPassword: string) => apiFetch('/auth/contact/password', {
    method: 'PUT',
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  }),
};

// Wallet
export const wallet = {
  get: () => apiFetch('/wallet'),
};

// Prices
export const prices = {
  current: () => apiFetch('/prices/current'),
  history: (metal: 'gold_18k' | 'silver_999', interval: string) =>
    apiFetch(`/prices/history?metal=${metal}&interval=${interval}`),
  // Public Iranian gold board (ounce, USD rate, computed gram 18 / mesghal 17, coins + bubbles).
  goldBoard: () => apiFetch('/gold-board'),
  // Thinned, cached history for the board chart. `range` is one of 24h|7d|30d.
  goldBoardHistory: (range: '24h' | '7d' | '30d') =>
    apiFetch(`/gold-board/history?range=${range}`),
};

// Categories
export const categories = {
  list: () => apiFetch('/categories'),
};

// Products
export const products = {
  list: (params?: Record<string, string | boolean>) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      });
    }
    return apiFetch(`/products?${qs.toString()}`);
  },
  show: (id: number) => apiFetch(`/products/${id}`),
};

// Sellers
export const sellers = {
  list: () => apiFetch('/sellers'),
  show: (id: number) => apiFetch(`/sellers/${id}`),
};

// Transactions
export const transactions = {
  list: (type?: string) => {
    const qs = type ? `?type=${type}` : '';
    return apiFetch(`/transactions${qs}`);
  },
  create: (data: {
    type: string;
    title: string;
    amount_toman: number;
    weight_grams?: number;
    metal: 'gold' | 'silver';
    details?: string;
    image?: string;
    product_id?: number;
  }) => apiFetch('/transactions', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
};

// Notifications
export const notifications = {
  list: () => apiFetch('/notifications'),
  markRead: (id: number) => apiFetch(`/notifications/${id}/read`, { method: 'PUT' }),
  markAllRead: () => apiFetch('/notifications/read-all', { method: 'PUT' }),
};

// Banners
export const banners = {
  list: () => apiFetch('/banners'),
};

// Bank Accounts
export const bankAccounts = {
  list: () => apiFetch('/bank-accounts'),
  create: (data: { card_number: string; bank_name: string; owner_name: string; sheba_number?: string; is_default?: boolean }) =>
    apiFetch('/bank-accounts', { method: 'POST', body: JSON.stringify(data) }),
  remove: (id: number) => apiFetch(`/bank-accounts/${id}`, { method: 'DELETE' }),
};

// Branches
export const branches = {
  list: () => apiFetch('/branches'),
};

// Services
export const loans = {
  calculate: (data: { collateral_grams: number; metal: string; duration_months?: number }) =>
    apiFetch('/loans/calculate', { method: 'POST', body: JSON.stringify(data) }),
  create: (data: { collateral_grams: number; metal: string; duration_months: number }) =>
    apiFetch('/loans', { method: 'POST', body: JSON.stringify(data) }),
  list: () => apiFetch('/loans'),
};

export const installments = {
  calculate: (data: { product_id: number; total_months: number; down_payment_percent?: number }) =>
    apiFetch('/installments/calculate', { method: 'POST', body: JSON.stringify(data) }),
  create: (data: { product_id: number; total_months: number; down_payment_percent?: number }) =>
    apiFetch('/installments', { method: 'POST', body: JSON.stringify(data) }),
  list: () => apiFetch('/installments'),
};

export const autoOrders = {
  create: (data: { metal: string; grams: number; max_spend_toman?: number; interval: string }) =>
    apiFetch('/auto-orders', { method: 'POST', body: JSON.stringify(data) }),
  list: () => apiFetch('/auto-orders'),
  toggle: (id: number) => apiFetch(`/auto-orders/${id}/toggle`, { method: 'PUT' }),
  remove: (id: number) => apiFetch(`/auto-orders/${id}`, { method: 'DELETE' }),
};

export const deliveryRequests = {
  create: (data: { metal: string; grams: number; recipient_name: string; address: string; phone: string; postal_code: string; insurance?: boolean }) =>
    apiFetch('/deliveries', { method: 'POST', body: JSON.stringify(data) }),
  list: () => apiFetch('/deliveries'),
};

export const giftCards = {
  create: (data: { recipient_name: string; recipient_phone: string; amount_toman: number; message?: string }) =>
    apiFetch('/gift-cards', { method: 'POST', body: JSON.stringify(data) }),
  list: () => apiFetch('/gift-cards'),
};
