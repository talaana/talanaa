import React, { useState, useEffect, lazy, Suspense, useCallback, useRef } from 'react';
import { UserWallet, Transaction } from './types';
import Header from './components/Header';
import InstallerPage from './components/InstallerPage';
import LoginPage from './components/LoginPage';
import SerialVerifyPage from './components/SerialVerifyPage';
import StyleguidePage from './components/StyleguidePage';
import MainJewelryExperienceLanding from './features/cinematic-experience/pages/MainJewelryExperienceLanding';
import DynamicCampaignExperiencePage from './features/cinematic-experience/pages/DynamicCampaignExperiencePage';
import { detectExperienceRoute } from './features/cinematic-experience/lib/routes';
import { Home, Store, ArrowLeftRight, LayoutGrid, LogOut, Bell, User, Shield, ShoppingBag } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth, wallet, prices, transactions, setToken, getToken, setTenantContext, getAuthContext, setAuthContext } from './api';
import { formatToman, formatGram, toPersianDigits, apiAssetUrl } from './utils';
import { useTenant, detectTenantFromURL, getTenantUrl } from './tenant';
import {
  currentHost, superadminRedirectTarget, platformEntryHash, adminHomeHash, type HostInfo,
} from './host';
import AdminPanel from './admin/AdminPanel';
import { admin as adminApi } from './admin/api';
import { toUserError } from './lib/errors';
import { Button, ButtonLink, LoadingState, Spinner } from './components/ui';

const HomeDashboard = lazy(() => import('./components/HomeDashboard'));
const MarketplaceTab = lazy(() => import('./components/MarketplaceTab'));
const InvestmentTab = lazy(() => import('./components/InvestmentTab'));
const ServicesTab = lazy(() => import('./components/ServicesTab'));
const OrdersTab = lazy(() => import('./components/OrdersTab'));
const ProfileTab = lazy(() => import('./components/ProfileTab'));
const NotificationsTab = lazy(() => import('./components/NotificationsTab'));

const TabFallback = () => <LoadingState className="py-12" />;

const marketplaceNavItems = [
  { id: 'home', label: 'خانه', icon: Home },
  { id: 'vitrine', label: 'ویترین', icon: Store },
  { id: 'trade', label: 'خرید و فروش', icon: ArrowLeftRight },
  { id: 'services', label: 'خدمات', icon: LayoutGrid },
];

const storeNavItems = [
  { id: 'home', label: 'خانه', icon: Home },
  { id: 'vitrine', label: 'محصولات', icon: Store },
  { id: 'trade', label: 'خرید و فروش', icon: ArrowLeftRight },
  { id: 'services', label: 'خدمات', icon: LayoutGrid },
];

// Captured at module load time — tells us if URL had a tenant identifier (store vs landing)
const urlTenant = typeof window !== 'undefined' ? detectTenantFromURL() : null;

// Tenant branding cache — store name/logo/brand_color in localStorage for instant display on revisit
const TENANT_CACHE_KEY = 'talana_tenant_cache';
function cacheTenantBranding(tenant: { slug: string; name: string; logo: string | null; brand_color: string | null }) {
  try {
    const cache = JSON.parse(localStorage.getItem(TENANT_CACHE_KEY) || '{}');
    cache[tenant.slug] = { name: tenant.name, logo: tenant.logo, brand_color: tenant.brand_color };
    localStorage.setItem(TENANT_CACHE_KEY, JSON.stringify(cache));
  } catch {}
}
function getCachedTenant(slug: string): { name: string; logo: string | null; brand_color: string | null } | null {
  try {
    const cache = JSON.parse(localStorage.getItem(TENANT_CACHE_KEY) || '{}');
    return cache[slug] || null;
  } catch { return null; }
}

/**
 * `#/superadmin/*` renders the panel only where this host is allowed to show it.
 * Elsewhere the hash is not an admin route: it is a redirect, and mounting the
 * panel for one tick would fetch platform data before the browser leaves.
 */
function isAdminHash(host: HostInfo, hash = window.location.hash): boolean {
  if (superadminRedirectTarget(host, hash)) return false;
  return hash.startsWith('#/admin') || hash.startsWith('#/superadmin') || hash.startsWith('#/tenant');
}

export default function App() {
  const { tenant, loading: tenantLoading } = useTenant();
  const host = currentHost();

  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => !!getToken());
  const [isLoading, setIsLoading] = useState<boolean>(!!getToken());
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginMode, setLoginMode] = useState<'password' | 'otp'>('password');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);

  const [walletData, setWalletData] = useState<UserWallet>({ goldGrams: 0, silverGrams: 0, cashToman: 0 });
  const [userName, setUserName] = useState<string>('');
  const [userPhone, setUserPhone] = useState<string>('');
  const [txList, setTxList] = useState<Transaction[]>([]);
  const [activeTab, setActiveTab] = useState<string>('home');
  const [goldPrice18k, setGoldPrice18k] = useState<number>(8650000);
  const [silverPrice999, setSilverPrice999] = useState<number>(125000);
  const [priceTrend, setPriceTrend] = useState<'up' | 'down' | 'stable'>('stable');
  const [prevGoldPrice, setPrevGoldPrice] = useState<number>(8650000);
  const [showBalances, setShowBalances] = useState<boolean>(() => localStorage.getItem('talana_show_balances') !== 'false');
  const [activeMetal, setActiveMetal] = useState<'gold' | 'silver'>('gold');
  const [isMutationPending, setIsMutationPending] = useState(false);
  const mutationPendingRef = useRef(false);
  const handleMutationPendingChange = useCallback((pending: boolean) => {
    mutationPendingRef.current = pending;
    setIsMutationPending(pending);
  }, []);
  const [isProductDetailOpen, setIsProductDetailOpen] = useState(false);
  const [isServicePageOpen, setIsServicePageOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showAdmin, setShowAdmin] = useState(() => isAdminHash(host));
    const [showInstaller, setShowInstaller] = useState(false);
    const [installerPreselectedType, setInstallerPreselectedType] = useState<'marketplace' | 'store' | 'supplier' | undefined>();
    const [userPerms, setUserPerms] = useState<string[]>([]);
    const [isSuperadmin, setIsSuperadmin] = useState(false);
    const [showLoginPage, setShowLoginPage] = useState(() => window.location.hash === '#/login');
    const [loginRedirect, setLoginRedirect] = useState<'admin' | 'landing'>(() => isAdminHash(host) ? 'admin' : 'landing');
    const [verifyHash, setVerifyHash] = useState<string | null>(() => {
      const match = window.location.hash.match(/^#\/verify\/(.+)$/);
      return match ? match[1] : null;
    });

    const can = (perm: string) => isSuperadmin || userPerms.includes(perm);

  // Sync tenant ID with API client — and reload auth state when tenant changes
  const [syncedTenantSlug, setSyncedTenantSlug] = useState<string | null>(null);

  useEffect(() => {
    setSyncedTenantSlug(tenant?.slug ?? '');
    if (tenant) {
      setTenantContext(tenant.id, tenant.slug, tenant.type);
      cacheTenantBranding({ slug: tenant.slug, name: tenant.name, logo: tenant.logo, brand_color: tenant.brand_color });
      const tk = getToken();
      if (tk) {
        setIsLoggedIn(true);
        setIsLoading(true);
        const ctx = getAuthContext();
        if (ctx) {
          setUserPerms(ctx.permissions);
          setIsSuperadmin(ctx.is_superadmin);
        }
        loadUserData();
      } else {
        setIsLoggedIn(false);
        setIsLoading(false);
      }
    } else {
      setTenantContext(null, '');
      setIsLoggedIn(false);
      setIsLoading(false);
    }
  }, [tenant]);

  // The preload splash in index.html doubles as the boot loader: keep it visible
  // until the app has real content to show, so no secondary spinner flashes.
  // When showAdmin is set, AdminPanel emits the readiness signal instead.
  useEffect(() => {
    if (showAdmin) return;
    const tenantSyncPending = !!urlTenant && (tenantLoading || (!!tenant && syncedTenantSlug !== tenant.slug));
    const booting = tenantLoading || (!!tenant && isLoading) || tenantSyncPending;
    if (!booting) (window as any).__tlBootReady?.();
  }, [showAdmin, tenantLoading, isLoading, tenant, syncedTenantSlug]);

  const isMarketplace = !tenant || tenant?.type === 'marketplace' || tenant?.type === 'platform';
  const isStore = tenant?.type === 'store';
  const navItems = isStore ? storeNavItems : marketplaceNavItems;
  const platformName = tenant?.name || 'طلانا';
  const platformLogo = tenant?.logo ? apiAssetUrl(tenant.logo) : '/talana_logo.png';
  const platformSubtitle = isMarketplace
    ? 'بازارچه آنلاین طلا و نقره'
    : isStore
    ? 'فروشگاه آنلاین طلا و نقره'
    : 'سامانه هوشمند معاملات طلا و نقره';

  // Apply brand color as CSS custom properties
  const brandColor = tenant?.brand_color || 'var(--color-accent)';
  const brandColorLight = `color-mix(in srgb, ${brandColor} 9%, transparent)`;
  const brandColorLighter = `color-mix(in srgb, ${brandColor} 4%, transparent)`;
  const silverColor = tenant?.silver_tab_color || 'var(--color-line-ink)';
  const silverColorLight = `color-mix(in srgb, ${silverColor} 9%, transparent)`;
  const silverColorLighter = `color-mix(in srgb, ${silverColor} 4%, transparent)`;

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--brand-color', brandColor);
    root.style.setProperty('--brand-color-light', brandColorLight);
    root.style.setProperty('--brand-color-lighter', brandColorLighter);
    root.style.setProperty('--silver-color', silverColor);
    root.style.setProperty('--silver-color-light', silverColorLight);
    root.style.setProperty('--silver-color-lighter', silverColorLighter);
    // Update browser theme color for PWA/mobile title bar
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme && !brandColor.startsWith('var(')) metaTheme.setAttribute('content', brandColor);
  }, [brandColor, brandColorLight, brandColorLighter, silverColor]);

  useEffect(() => {
      const onHashChange = () => {
        // Check if hash starts with #/admin, #/superadmin, or #/tenant
        const isAdminRoute = isAdminHash(host);
        setShowAdmin(isAdminRoute);
        setShowLoginPage(window.location.hash === '#/login');
        const verifyMatch = window.location.hash.match(/^#\/verify\/(.+)$/);
        setVerifyHash(verifyMatch ? verifyMatch[1] : null);
        if (window.location.hash !== '#/login') setLoginRedirect(isAdminRoute ? 'admin' : 'landing');
      };
      window.addEventListener('hashchange', onHashChange);
      return () => window.removeEventListener('hashchange', onHashChange);
    }, []);

  useEffect(() => {
    const applyHostRouting = () => {
      const hash = window.location.hash;
      const target = superadminRedirectTarget(host, hash);
      if (target) { window.location.href = target; return; }
      const entry = platformEntryHash(host, hash);
      if (entry) window.location.hash = entry;
    };
    applyHostRouting();
    window.addEventListener('hashchange', applyHostRouting);
    return () => window.removeEventListener('hashchange', applyHostRouting);
  }, [host.hostname]);

    const goToAdmin = () => {
      if (!mutationPendingRef.current) window.location.hash = adminHomeHash(host, isSuperadmin);
    };
    const goToApp = () => { window.location.hash = '#/'; };
    const goToLogin = () => { window.location.hash = '#/login'; };

  const loadUserData = async () => {
    try {
      const profile = await auth.profile();
      const u = profile.user;
      setUserName(u.name);
      setUserPhone(u.phone || '');
      if (u.wallet) setWalletData({ goldGrams: u.wallet.gold_grams, silverGrams: u.wallet.silver_grams || 0, cashToman: u.wallet.cash_toman });
      setIsLoggedIn(true);
      try {
        const perms = await auth.permissions();
        setUserPerms(perms.permissions || []);
        setIsSuperadmin(perms.is_superadmin || false);
        // Login response carries no role/permissions — persist them for the admin guard
        const newCtx = {
          type: 'user' as const,
          role: perms.roles?.[0] || null,
          permissions: perms.permissions || [],
          is_superadmin: perms.is_superadmin || false,
          roles: perms.roles || [],
        };
        setAuthContext(newCtx);
      } catch { /* non-admin users get empty perms */ }
    } catch { setToken(null); setIsLoggedIn(false); }
    finally { setIsLoading(false); }
  };

  const loadTransactions = async () => {
    try {
      const data = await transactions.list();
      setTxList(data.data.map((t: any) => ({
        id: String(t.id), type: t.type, title: t.title,
        date: new Date(t.date).toLocaleDateString('fa-IR') + ' ' + new Date(t.date).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
        amountToman: t.amount_toman, weightGrams: t.weight_grams, status: t.status, details: t.details, image: t.image,
      })));
    } catch {}
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    const fetchPrices = async () => {
      try {
        const data = await prices.current();
        if (data.gold_18k) {
          setPrevGoldPrice(gp => { setPriceTrend(data.gold_18k > gp ? 'up' : data.gold_18k < gp ? 'down' : 'stable'); return gp; });
          setGoldPrice18k(data.gold_18k);
        }
        if (data.silver_999) setSilverPrice999(data.silver_999);
      } catch {}
    };
    fetchPrices();
    const i = setInterval(fetchPrices, 30000);
    return () => clearInterval(i);
  }, [isLoggedIn]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setLoginError('');
    try {
      const data = await auth.login(loginPhone, loginPassword, tenant?.slug);
      setUserName(data.user.name); setUserPhone(data.user.phone || '');
      if (data.user.wallet) setWalletData({ goldGrams: data.user.wallet.gold_grams, silverGrams: data.user.wallet.silver_grams || 0, cashToman: data.user.wallet.cash_toman });
      setIsLoggedIn(true);
      await loadUserData();
      loadTransactions();
    } catch (err: unknown) { setLoginError(toUserError(err, 'خطا در ورود')); }
  };

  const handleRequestOtp = async () => {
    if (loginPhone.length !== 11) { setLoginError('شماره موبایل باید ۱۱ رقم باشد'); return; }
    setLoginError(''); setOtpLoading(true);
    try {
      await auth.requestOtp(loginPhone);
      setOtpSent(true);
    } catch (err: any) { setLoginError(err.message || 'خطا در ارسال کد'); }
    finally { setOtpLoading(false); }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setLoginError('');
    try {
      const data = await auth.verifyOtp(loginPhone, otpCode, tenant?.slug);
      setUserName(data.user.name); setUserPhone(data.user.phone || '');
      if (data.user.wallet) setWalletData({ goldGrams: data.user.wallet.gold_grams, silverGrams: data.user.wallet.silver_grams || 0, cashToman: data.user.wallet.cash_toman });
      setIsLoggedIn(true);
      await loadUserData();
      loadTransactions();
    } catch (err: any) { setLoginError(err.message || 'خطا در تأیید کد'); }
  };

  const handleLogout = async () => {
    try { await auth.logout(); } catch {}
    setToken(null); setAuthContext(null); setIsLoggedIn(false); setWalletData({ goldGrams: 0, silverGrams: 0, cashToman: 0 }); setTxList([]); setUserName(''); setUserPhone(''); setUserPerms([]); setIsSuperadmin(false);
  };

  const handleUpdateName = async (newName: string) => { try { await auth.updateProfile(newName); setUserName(newName); } catch {} };

  const handleNewTransaction = useCallback(async (tx: Transaction) => {
    if (mutationPendingRef.current) {
      throw new Error('یک عملیات دیگر در حال ثبت است. لطفاً تا پایان آن صبر کنید.');
    }
    if (!tx.metal) {
      throw new Error('فلز این معامله مشخص نشده است.');
    }

    mutationPendingRef.current = true;
    setIsMutationPending(true);
    try {
      const result = await transactions.create({
        type: tx.type,
        title: tx.title,
        amount_toman: tx.amountToman,
        weight_grams: tx.weightGrams,
        metal: tx.metal,
        product_id: tx.productId,
        payment_method: tx.paymentMethod,
        details: tx.details,
        image: tx.image,
      }, tx.id);
      if (result.wallet) setWalletData({
        goldGrams: result.wallet.gold_grams,
        silverGrams: result.wallet.silver_grams || 0,
        cashToman: result.wallet.cash_toman,
      });
      void loadTransactions();
    } finally {
      mutationPendingRef.current = false;
      setIsMutationPending(false);
    }
  }, []);

  const handleNavigateToTab = useCallback((tabId: string, categoryFilter: string | null = null) => {
    if (mutationPendingRef.current) return;
    setIsProductDetailOpen(false);
    setActiveTab(tabId);
    if (tabId === 'vitrine') setSelectedCategory(categoryFilter);
    if (tabId === 'orders') void loadTransactions();
  }, []);

  const handleMetalChange = useCallback((metal: 'gold' | 'silver') => {
    if (!mutationPendingRef.current) setActiveMetal(metal);
  }, []);

  const handleServicePageToggle = useCallback((open: boolean) => {
    if (!mutationPendingRef.current) setIsServicePageOpen(open);
  }, []);

  const toggleBalances = useCallback(() => setShowBalances(p => !p), []);

    // ===== CINEMATIC EXPERIENCE ROUTES (/experience and /experience/:slug) =====
    const experienceRoute = typeof window !== 'undefined' ? detectExperienceRoute() : null;
    const handleExperienceDirectPurchase = useCallback((_product: { id: string }) => {
      window.location.href = getTenantUrl('talana');
    }, []);

    if (experienceRoute?.kind === 'campaign') {
      return (
        <DynamicCampaignExperiencePage
          slug={experienceRoute.slug}
          rawGoldPerGramToman={goldPrice18k}
          onDirectPurchase={handleExperienceDirectPurchase}
        />
      );
    }
    if (experienceRoute?.kind === 'landing') {
      const enterMarketplace = () => { window.location.href = getTenantUrl('talana'); };
      const enterStore = (slug: string) => { window.location.href = getTenantUrl(slug); };
      const startBuilding = (type?: 'marketplace' | 'store' | 'supplier') => {
        setInstallerPreselectedType(type);
        setShowInstaller(true);
      };
      return (
        <MainJewelryExperienceLanding
          rawGoldPerGramToman={goldPrice18k}
          onEnterMarketplace={enterMarketplace}
          onEnterStore={enterStore}
          onStartBuilding={startBuilding}
          onDirectPurchase={handleExperienceDirectPurchase}
        />
      );
    }

    if (window.location.hash === '#/styleguide') {
      return <StyleguidePage />;
    }

    // ===== LOGIN PAGE ROUTE =====
        if (showLoginPage) {
          const handleLogin = async (phone: string, password: string) => {
            setLoginError('');
            try {
              const data = await auth.login(phone, password, tenant?.slug);
              setUserName(data.user.name); setUserPhone(data.user.phone || '');
              if (data.user.wallet) setWalletData({ goldGrams: data.user.wallet.gold_grams, silverGrams: data.user.wallet.silver_grams || 0, cashToman: data.user.wallet.cash_toman });
              setIsLoggedIn(true);
              const ctx = getAuthContext();
              if (ctx) { setUserPerms(ctx.permissions); setIsSuperadmin(ctx.is_superadmin); }
              setShowLoginPage(false);
              // Route to appropriate admin panel based on user role
              if (loginRedirect === 'admin') {
                // Fetch permissions to determine if user is superadmin
                try {
                  const perms = await adminApi.permissions();
                  window.location.hash = adminHomeHash(host, perms.is_superadmin);
                } catch {
                  // Fallback to tenant dashboard if permissions fetch fails
                  window.location.hash = '#/tenant/dashboard';
                }
              } else {
                window.location.hash = '#/';
              }
              loadTransactions();
            } catch (err: unknown) { setLoginError(toUserError(err, 'خطا در ورود')); }
          };

          const handleRequestOtp = async (phone: string) => {
            if (phone.length !== 11) { setLoginError('شماره موبایل باید ۱۱ رقم باشد'); return; }
            setLoginError(''); setOtpLoading(true);
            try {
              await auth.requestOtp(phone);
              setOtpSent(true);
            } catch (err: unknown) { setLoginError(toUserError(err, 'خطا در ارسال کد')); }
            finally { setOtpLoading(false); }
          };

          const handleVerifyOtp = async (phone: string, code: string) => {
            setLoginError('');
            try {
              const data = await auth.verifyOtp(phone, code, tenant?.slug);
              setUserName(data.user.name); setUserPhone(data.user.phone || '');
              if (data.user.wallet) setWalletData({ goldGrams: data.user.wallet.gold_grams, silverGrams: data.user.wallet.silver_grams || 0, cashToman: data.user.wallet.cash_toman });
              setIsLoggedIn(true);
              const ctx = getAuthContext();
              if (ctx) { setUserPerms(ctx.permissions); setIsSuperadmin(ctx.is_superadmin); }
              setShowLoginPage(false);
              // Route to appropriate admin panel based on user role
              if (loginRedirect === 'admin') {
                // Fetch permissions to determine if user is superadmin
                try {
                  const perms = await adminApi.permissions();
                  window.location.hash = adminHomeHash(host, perms.is_superadmin);
                } catch {
                  // Fallback to tenant dashboard if permissions fetch fails
                  window.location.hash = '#/tenant/dashboard';
                }
              } else {
                window.location.hash = '#/';
              }
              loadTransactions();
            } catch (err: unknown) { setLoginError(toUserError(err, 'خطا در تأیید کد')); }
          };

      return (
        <LoginPage
          platformName={platformName}
          platformLogo={platformLogo}
          platformSubtitle={platformSubtitle}
          brandColor={brandColor}
          silverColor={silverColor}
          onLogin={handleLogin}
          onRequestOtp={handleRequestOtp}
          onVerifyOtp={handleVerifyOtp}
          loginMode={loginMode}
          setLoginMode={setLoginMode}
          loginPhone={loginPhone}
          setLoginPhone={setLoginPhone}
          loginPassword={loginPassword}
          setLoginPassword={setLoginPassword}
          loginError={loginError}
          setLoginError={setLoginError}
          otpCode={otpCode}
          setOtpCode={setOtpCode}
          otpSent={otpSent}
          setOtpSent={setOtpSent}
          otpLoading={otpLoading}
          setOtpLoading={setOtpLoading}
        />
      );
    }

    // ===== ADMIN PANEL =====
    // The tenant token cookie is only readable once the tenant effect has synced the API context.
    const tenantSyncPending = !!urlTenant && (tenantLoading || (!!tenant && syncedTenantSlug !== tenant.slug));
    if (showAdmin && !tenantSyncPending && !getToken()) {
      setShowAdmin(false);
      setShowLoginPage(true);
      setLoginRedirect('admin');
      // Replace the guarded admin entry so Back returns to the previous site, not the guard again.
      window.history.replaceState(null, '', '#/login');
      return null;
    }
    if (showAdmin && !tenantSyncPending) return <AdminPanel onBack={() => { window.location.hash = '#/'; }} token={getToken() || ''} />;

    // ===== SERIAL VERIFICATION PAGE (public, no auth required) =====
    if (verifyHash) {
      return <SerialVerifyPage hash={verifyHash} onBack={() => { window.location.hash = '#/'; }} />;
    }

    // ===== STORE / MARKETPLACE LOADING (URL has tenant, or tenant resolved but auth loading) =====
  if ((tenantLoading && urlTenant) || (isLoading && tenant) || tenantSyncPending) {
    const cached = getCachedTenant(tenant?.slug || urlTenant?.slug || '');
    const displayName = tenant?.name || cached?.name || urlTenant?.slug || 'فروشگاه';
    const displayLogo = tenant?.logo ? apiAssetUrl(tenant.logo) : (cached?.logo ? apiAssetUrl(cached.logo) : null);
    const displayBrand = tenant?.brand_color || cached?.brand_color || 'var(--color-accent)';

    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-surface-subtle p-4 font-sans" role="status" aria-live="polite">
        <div className="text-center">
          {displayLogo ? (
            <img src={displayLogo} alt={displayName} className="mx-auto mb-4 h-14 w-14 rounded-card object-cover shadow-raised" />
          ) : (
            <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-card shadow-raised" style={{ backgroundColor: displayBrand }}>
              <ShoppingBag className="h-7 w-7 text-text-inverse" aria-hidden="true" />
            </div>
          )}
          <p className="mb-3 text-base font-bold text-text-strong">{displayName}</p>
          <span className="sr-only">در حال بارگذاری</span>
          <div className="mx-auto h-1.5 w-28 overflow-hidden rounded-full bg-line">
            <div className="h-full w-1/2 animate-loading-bar rounded-full" style={{ backgroundColor: displayBrand }} />
          </div>
        </div>
      </div>
    );
  }

  // ===== LANDING PAGE LOADING (no tenant in URL) =====
  if (tenantLoading) return (
    <div dir="rtl" className="min-h-screen bg-surface font-sans">
      <LoadingState label="در حال آماده‌سازی طلانا…" className="min-h-screen" />
    </div>
  );

  // ===== INSTALLER PAGE =====
  if (showInstaller) {
    return <InstallerPage
      onBack={() => setShowInstaller(false)}
      preselectedType={installerPreselectedType}
    />;
  };

    // ===== LANDING PAGE (no tenant) — cinematic showcase experience =====
    if (!tenant && !tenantLoading) {
      const enterMarketplace = () => { window.location.href = getTenantUrl('talana'); };
      const enterStore = (slug: string) => { window.location.href = getTenantUrl(slug); };
      const startBuilding = (type?: 'marketplace' | 'store' | 'supplier') => {
        setInstallerPreselectedType(type);
        setShowInstaller(true);
      };
      return (
        <MainJewelryExperienceLanding
          rawGoldPerGramToman={goldPrice18k}
          onEnterMarketplace={enterMarketplace}
          onEnterStore={enterStore}
          onStartBuilding={startBuilding}
          onDirectPurchase={handleExperienceDirectPurchase}
        />
      );
    }

    // ===== SUPPLIER PUBLIC PAGE — no public storefront (only when NOT trying to access admin) =====
    if (tenant?.type === 'supplier' && !isLoggedIn && !showAdmin) {
      return (
        <div dir="rtl" className="flex min-h-screen items-center justify-center bg-surface-subtle p-4 font-sans">
          <div className="text-center">
            <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full border border-line bg-surface-sunken text-text-muted">
              <ShoppingBag className="h-7 w-7" aria-hidden="true" />
            </div>
            <h1 className="mb-2 text-lg font-bold text-text-strong">پنل تأمین‌کننده</h1>
            <p className="mb-6 text-sm text-text-muted">این یک پنل مدیریت خصوصی است و فروشگاه عمومی ندارد.</p>
            <ButtonLink
              href={getTenantUrl(tenant.slug, '#/login', undefined, tenant.domain)}
              size="lg"
              className="rounded-card"
              style={{ backgroundColor: brandColor }}
            >
              ورود به پنل مدیریت
            </ButtonLink>
          </div>
        </div>
      );
    }

    // ===== LOGIN SCREEN (fallback for logged out users without tenant) =====
    if (!isLoggedIn) {
      setShowLoginPage(true);
      // Keep tenant entry as a single history entry so Back can leave the storefront.
      window.history.replaceState(null, '', '#/login');
      return <div dir="rtl" className="min-h-screen bg-surface-subtle font-sans"><Spinner className="mx-auto mt-24 h-8 w-8" /></div>;
    }

  if (showAdmin) return <AdminPanel onBack={goToApp} token={getToken() || ''} />;

  const sidebarHidden = false;

  // ===== MOBILE BOTTOM NAV =====
  const showMobileNav = ['home', 'vitrine', 'trade', 'services'].includes(activeTab) && !isProductDetailOpen && !isServicePageOpen;

  return (
    <div dir="rtl" className="flex min-h-screen bg-surface-subtle font-sans text-text" style={{ '--selection-bg': brandColor } as React.CSSProperties}>
      <style>{`::selection{background-color:${brandColor};color:var(--color-text-inverse)}`}</style>
      {/* SIDEBAR — desktop only */}
      {!sidebarHidden && (
        <aside className="sticky top-0 hidden w-72 flex-shrink-0 flex-col border-e border-line bg-surface shadow-raised lg:flex lg:min-h-screen">
          <div className="border-b border-line-soft p-5">
            <div className="flex items-center gap-3">
              <img src={platformLogo} alt={platformName} className="h-10 w-10 rounded-card object-cover" />
              <div className="min-w-0">
                <span className="block truncate text-sm font-bold text-text-strong">{platformName}</span>
                {userName && <span className="block text-2xs text-text-muted">{toPersianDigits(userName)}</span>}
              </div>
            </div>
          </div>
          <div className="space-y-2 border-b border-line-soft p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-2xs font-bold text-text-muted">طلای ۱۸ عیار</span>
              <span className="tnum text-xs font-bold" style={{ color: brandColor }} data-numeric="true">{showBalances ? `${formatGram(walletData.goldGrams)} گرم` : '****'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-2xs font-bold text-text-muted">نقره ۹۹۹</span>
              <span className="tnum text-xs font-bold" style={{ color: silverColor }} data-numeric="true">{showBalances ? `${formatGram(walletData.silverGrams)} گرم` : '****'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-2xs font-bold text-text-muted">کیف پول</span>
              <span className="tnum text-xs font-bold text-text-strong" data-numeric="true">{showBalances ? `${formatToman(walletData.cashToman)} تومان` : '****'}</span>
            </div>
          </div>
          <div className="border-b border-line-soft px-4 py-3">
            <div className="flex gap-0.5 rounded-control bg-surface-sunken p-0.5" role="group" aria-label="انتخاب فلز">
              <Button
                variant={activeMetal === 'gold' ? 'soft' : 'secondary'}
                size="sm"
                aria-pressed={activeMetal === 'gold'}
                onClick={() => handleMetalChange('gold')}
                disabled={isMutationPending}
                className="min-h-11 flex-1"
                style={activeMetal === 'gold' ? { backgroundColor: brandColor, color: 'var(--color-text-inverse)' } : undefined}
              >
                <img src="/assets/gold.png" alt="" className={`h-5 w-5 object-contain ${activeMetal === 'gold' ? 'brightness-0 invert' : ''}`} />
                طلا
              </Button>
              <Button
                variant={activeMetal === 'silver' ? 'soft' : 'secondary'}
                size="sm"
                aria-pressed={activeMetal === 'silver'}
                onClick={() => handleMetalChange('silver')}
                disabled={isMutationPending}
                className="min-h-11 flex-1"
                style={activeMetal === 'silver' ? { backgroundColor: silverColor, color: 'var(--color-text-inverse)' } : undefined}
              >
                <img src="/assets/silver.png" alt="" className="h-5 w-5 object-contain" />
                نقره
              </Button>
            </div>
            <div
              className="mt-2 rounded-control border border-line py-2 text-center text-2xs font-bold"
              style={{
                backgroundColor: activeMetal === 'gold' ? `color-mix(in srgb, ${brandColor} 9%, transparent)` : `color-mix(in srgb, ${silverColor} 9%, transparent)`,
                color: activeMetal === 'gold' ? brandColor : silverColor,
              }}
              data-numeric="true"
            >
              {formatToman(activeMetal === 'gold' ? goldPrice18k : silverPrice999)} تومان / گرم
            </div>
          </div>
          <nav className="flex-1 space-y-1 p-3" aria-label="ناوبری اصلی">
            {navItems.map(item => {
              const isActive = activeTab === item.id;
              return (
                <Button
                  key={item.id}
                  variant={isActive ? 'soft' : 'ghost'}
                  size="md"
                  disabled={isMutationPending}
                  onClick={() => handleNavigateToTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className="min-h-11 w-full justify-start rounded-card px-4"
                  style={isActive ? {
                    backgroundColor: activeMetal === 'gold' ? `color-mix(in srgb, ${brandColor} 9%, transparent)` : `color-mix(in srgb, ${silverColor} 9%, transparent)`,
                    color: activeMetal === 'gold' ? brandColor : silverColor,
                  } : undefined}
                >
                  <item.icon className="h-5 w-5" aria-hidden="true" />
                  {item.label}
                </Button>
              );
            })}
            <div className="my-2 border-t border-line-soft" />
            {can('admin.access') && (
              <Button variant="ghost" size="md" onClick={goToAdmin} disabled={isMutationPending} className="min-h-11 w-full justify-start rounded-card px-4">
                <Shield className="h-5 w-5" aria-hidden="true" />
                پنل مدیریت
              </Button>
            )}
            <Button
              variant={activeTab === 'notifications' ? 'soft' : 'ghost'}
              size="md"
              onClick={() => handleNavigateToTab('notifications')}
              disabled={isMutationPending}
              aria-current={activeTab === 'notifications' ? 'page' : undefined}
              className="min-h-11 w-full justify-start rounded-card px-4"
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              اعلان‌ها
            </Button>
            <Button
              variant={activeTab === 'profile' ? 'soft' : 'ghost'}
              size="md"
              onClick={() => handleNavigateToTab('profile')}
              disabled={isMutationPending}
              aria-current={activeTab === 'profile' ? 'page' : undefined}
              className="min-h-11 w-full justify-start rounded-card px-4"
            >
              <User className="h-5 w-5" aria-hidden="true" />
              پروفایل
            </Button>
            <Button variant="ghost" size="md" onClick={handleLogout} disabled={isMutationPending} className="mt-4 min-h-11 w-full justify-start rounded-card px-4 text-danger hover:bg-danger-soft">
              <LogOut className="h-5 w-5" aria-hidden="true" />
              خروج
            </Button>
          </nav>
        </aside>
      )}

      {/* MAIN CONTENT */}
      <main className={`min-w-0 flex-1 w-full ${showMobileNav ? 'pb-28' : ''}`}>
        {/* Mobile Header — hidden on desktop */}
        {showMobileNav && (
          <div className="lg:hidden">
            <Header
              userName={userName}
              platformName={platformName}
              platformLogo={platformLogo}
              onNavigateToTab={handleNavigateToTab}
              activeMetal={activeMetal}
              onMetalChange={handleMetalChange}
              goldPrice18k={goldPrice18k}
              silverPrice999={silverPrice999}
              isMarketplace={isMarketplace}
              showAdminButton={can('admin.access')}
              onGoToAdmin={goToAdmin}
              silverTabColor={silverColor}
              brandColor={brandColor}
              disabled={isMutationPending}
            />
          </div>
        )}

        <div className="lg:py-4">
          <AnimatePresence mode="wait">
            <motion.div key={activeTab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.08 }}>
              <Suspense fallback={<TabFallback />}>
                {activeTab === 'home' && <HomeDashboard wallet={walletData} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} priceTrend={priceTrend} activeMetal={activeMetal} showBalances={showBalances} onToggleBalances={toggleBalances} onNavigateToTab={handleNavigateToTab} onTransaction={handleNewTransaction} onServicePageToggle={handleServicePageToggle} onMutationPendingChange={handleMutationPendingChange} isMarketplace={isMarketplace} />}
                {activeTab === 'vitrine' && <MarketplaceTab wallet={walletData} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} activeMetal={activeMetal} onTransaction={handleNewTransaction} onMutationPendingChange={handleMutationPendingChange} onProductDetailToggle={setIsProductDetailOpen} selectedCategory={selectedCategory} onSelectCategory={setSelectedCategory} isStandaloneStore={isStore} platformName={platformName} platformLogo={platformLogo} />}
                {activeTab === 'trade' && <InvestmentTab wallet={walletData} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} priceTrend={priceTrend} activeMetal={activeMetal} onTransaction={handleNewTransaction} />}
                {activeTab === 'services' && <ServicesTab onNavigateToTab={handleNavigateToTab} activeMetal={activeMetal} wallet={walletData} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} onServicePageToggle={handleServicePageToggle} onMutationPendingChange={handleMutationPendingChange} onToast={() => {}} />}
                {activeTab === 'orders' && <OrdersTab transactions={txList} onBack={() => setActiveTab('home')} />}
                {activeTab === 'profile' && <ProfileTab wallet={walletData} userName={userName} userPhone={userPhone} onUpdateName={handleUpdateName} onUpdateWallet={setWalletData} onResetData={handleLogout} goldPrice18k={goldPrice18k} activeMetal={activeMetal} onBack={() => setActiveTab('home')} />}
                {activeTab === 'notifications' && <NotificationsTab onBack={() => setActiveTab('home')} />}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Mobile Bottom Nav — hidden on desktop */}
      {showMobileNav && (
        <nav className="fixed bottom-0 z-50 border-t border-line bg-surface pb-safe pt-2 shadow-float lg:hidden" aria-label="ناوبری اصلی موبایل" style={{ insetInline: 0 }}>
          <div className="mx-auto grid min-h-14 max-w-md grid-cols-4 text-center">
            {navItems.map(item => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isMutationPending}
                  onClick={() => handleNavigateToTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={item.label}
                  className={`relative flex min-h-14 flex-col items-center justify-center gap-1 text-2xs font-bold transition-colors ${isActive ? '' : 'text-text-muted hover:text-text'}`}
                  style={isActive ? { color: activeMetal === 'gold' ? brandColor : silverColor } : undefined}
                >
                  {isActive && <span className="absolute inset-x-0 top-0 mx-auto h-0.5 w-6 rounded-full" style={{ backgroundColor: activeMetal === 'gold' ? brandColor : silverColor }} aria-hidden="true" />}
                  <item.icon className="h-6 w-6" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
