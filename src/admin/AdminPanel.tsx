import React, { useState, useEffect, useCallback } from 'react';
import { LayoutDashboard, Shield, Users, Store, ArrowRight, ShoppingBag, Package, Menu, ChevronDown, FolderTree, Sparkles, FileText, Receipt, CreditCard, TrendingUp, Palette, Wallet, ShieldCheck, Search } from 'lucide-react';
import { admin, setAdminToken, setAdminTenant } from './api';
import { sellers as sellersApi } from '../api';
import AdminDashboard from './pages/Dashboard';
import AdminRoles from './pages/Roles';
import AdminUsers from './pages/Users';
import AdminTenants from './pages/Tenants';
import AdminCategories from './pages/Categories';
import AdminProducts from './pages/Products';
import AdminOrders from './pages/Orders';
import AdminInvoices from './pages/Invoices';
import AdminBills from './pages/Bills';
import AdminPaymentAccounts from './pages/PaymentAccounts';
import AdminReports from './pages/Reports';
import AdminInvoiceTemplates from './pages/InvoiceTemplates';
import AdminAiSettings from './pages/AiSettings';
import TenantAiSettings from './pages/TenantAiSettings';
import AdminBranches from './pages/Branches';
import AdminWallet from './pages/Wallet';
import AdminExperienceBuilderPage from '../features/cinematic-experience/pages/AdminExperienceBuilderPage';
import AdminTaxDashboard from './pages/TaxDashboard';
import AdminCompliance from './pages/Compliance';
import { toUserError } from '../lib/errors';
import { apiAssetUrl, toPersianDigits } from '../utils';
import { Badge, Button, ButtonLink, Card, Dialog, EmptyState, ErrorState, Input, LoadingState } from '../components/ui';
import {
  currentHost, superadminChromeAllowed, showsPlatformAccessDenied, adminHomeHash,
  SUPERADMIN_ORIGIN, PLATFORM_APP_ORIGIN,
} from '../host';

interface Props { onBack: () => void; token: string; }

export default function AdminPanel({ onBack, token }: Props) {
  // Redirect to login if no token
  if (!token) {
    window.location.hash = '#/login';
    return null;
  }

  const [page, setPage] = useState('dashboard');
  const [perms, setPerms] = useState<string[]>([]);
  const [isSuperadmin, setIsSuperadmin] = useState(false);
  const [tenant, setTenant] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);
  const [financialOpen, setFinancialOpen] = useState(false);

  // Impersonation state
  const [impersonatedTenant, setImpersonatedTenant] = useState<any>(null);
  const [impersonatedToken, setImpersonatedToken] = useState<string>('');
  const [impersonating, setImpersonating] = useState(false);
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  const host = currentHost();
  /**
   * Chrome, not permission. On a host that does not show the platform panel a
   * platform role behaves as a tenant admin; `can()` below still reads the role
   * because the API is the real boundary for data access.
   */
  const superadminView = superadminChromeAllowed(host, isSuperadmin) && !impersonatedTenant;

  // tenant_id is only sent from handleImpersonate: the backend treats it as an impersonation request.
  const loadPermissions = () => {
    setLoading(true); setError('');
    admin.permissions().then(d => {
      setPerms(d.permissions);
      setIsSuperadmin(d.is_superadmin);
      setTenant(d.tenant || null);
      // Set admin tenant context based on user type:
      // - If superadmin (no tenant), set to null
      // - If tenant user, set to their tenant ID
      // - If impersonating, keep the impersonated tenant ID (already set by handleImpersonate)
      if (!impersonating) {
        setAdminTenant(d.tenant?.id || null);
      }
      setLoading(false);
    }).catch((e) => {
      setError(toUserError(e, 'خطا در دریافت دسترسی'));
      setLoading(false);
    });
  };

  useEffect(() => {
      setAdminToken(token);
      // Don't set tenant to null here - let loadPermissions determine it based on user type
      // This ensures tenant users get their tenant_id set correctly
      loadPermissions();
    }, [token]);

  // Handle browser back/forward buttons and direct URL access
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      // Support both #/superadmin/... and #/tenant/... routes
      const match = hash.match(/^#\/(?:superadmin|tenant|admin)\/([^/]+)/);
      if (match && match[1]) {
        const pageId = match[1];
        // Only update if different from current page
        setPage(prev => prev !== pageId ? pageId : prev);
      }
    };

    // Listen to hash changes
    window.addEventListener('hashchange', handleHashChange);
    
    // Handle initial load
    handleHashChange();

    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (!loading) (window as any).__tlBootReady?.();
  }, [loading]);

  const handleImpersonate = async (tenantId: number) => {
    setImpersonating(true);
    try {
      const result = await admin.tenants.impersonate(tenantId);
      setImpersonatedToken(result.token);
      setImpersonatedTenant(result.tenant);
      setAdminToken(result.token);
      setAdminTenant(tenantId);
      setLoading(true); setError('');
      admin.permissions(`?tenant_id=${tenantId}`).then(d => {
        setPerms(d.permissions);
        setIsSuperadmin(d.is_superadmin);
        if (d.tenant) setTenant(d.tenant);
        setPage('dashboard');
        window.location.hash = '#/tenant/dashboard';
        setLoading(false);
        setImpersonating(false);
        setMobileMenuOpen(false);
      }).catch((e) => {
        setError(toUserError(e, 'خطا در ورود به فروشگاه'));
        setLoading(false);
        setImpersonating(false);
      });
    } catch (e: any) {
      setError(toUserError(e, 'خطا در ورود به فروشگاه'));
      setImpersonating(false);
    }
  };

  const exitImpersonation = () => {
    setAdminToken(token);
    setAdminTenant(null);
    setImpersonatedTenant(null);
    setImpersonatedToken('');
    setPage('dashboard');
    // Host-aware home, same helper goToAdmin uses; on sa.zaraasan.ir this is
    // still '#/superadmin/dashboard', so the behaviour is unchanged today.
    window.location.hash = adminHomeHash(host, true);
    loadPermissions();
    setMobileMenuOpen(false);
  };

  const navigateTo = (id: string) => {
    setPage(id);
    // Use #/superadmin in the platform view (host-aware flag, not the raw role), #/tenant otherwise (including impersonation)
    const prefix = superadminView ? 'superadmin' : 'tenant';
    // Update URL hash for proper navigation (bookmarking, back/forward, sharing)
    window.location.hash = `#/${prefix}/${id}`;
    setMobileMenuOpen(false);
    if (id === 'products' || id === 'categories') setProductsOpen(true);
    if (id === 'invoices' || id === 'bills' || id === 'pos' || id === 'reports' || id === 'invoice-templates' || id === 'tenant-ai-settings' || id === 'wallet' || id === 'payment-accounts' || id === 'tax-dashboard') setFinancialOpen(true);
  };

  const can = (slug: string) => isSuperadmin || perms.includes(slug);

  type NavItem = { id: string; label: string; icon: React.FC<any>; sub?: NavItem[] };

  const superNav: NavItem[] = [
      { id: 'dashboard', label: 'داشبورد', icon: LayoutDashboard },
      { id: 'tenants', label: 'فروشگاه‌ها', icon: Store },
      { id: 'financial', label: 'مالی', icon: CreditCard, sub: [
        { id: 'invoice-templates', label: 'قالب فاکتور', icon: Palette },
        { id: 'ai-settings', label: 'تنظیمات AI', icon: Sparkles },
      ]},
      { id: 'experience-builder', label: 'سازنده تجربه', icon: Sparkles },
      { id: 'compliance', label: 'انطباق و احراز هویت', icon: ShieldCheck },
      { id: 'users', label: 'کاربران', icon: Users },
      { id: 'roles', label: 'نقش‌ها و دسترسی‌ها', icon: Shield },
    ];

  const isMarketplaceAdmin = !superadminView && tenant?.type === 'marketplace';
  const tenantNav: NavItem[] = isMarketplaceAdmin ? [
    { id: 'dashboard', label: 'داشبورد بازارچه', icon: LayoutDashboard },
    { id: 'orders', label: 'سفارشات', icon: ShoppingBag },
    { id: 'financial', label: 'مالی', icon: CreditCard, sub: [
      { id: 'invoices', label: 'فاکتورها', icon: FileText },
      { id: 'invoice-templates', label: 'قالب فاکتور', icon: Palette },
      { id: 'payment-accounts', label: 'حساب‌های پرداخت', icon: CreditCard },
      { id: 'wallet', label: 'کیف پول', icon: Wallet },
      { id: 'bills', label: 'اسناد مالی', icon: Receipt },
      { id: 'tax-dashboard', label: 'مالیات و مؤدیان', icon: TrendingUp },
      { id: 'reports', label: 'گزارشات', icon: TrendingUp },
      { id: 'tenant-ai-settings', label: 'تنظیمات AI', icon: Sparkles },
    ]},
    { id: 'products', label: 'محصولات', icon: Package, sub: [
      { id: 'products', label: 'همه محصولات', icon: Package },
      { id: 'categories', label: 'دسته‌بندی‌ها', icon: FolderTree },
    ]},
    { id: 'experience-builder', label: 'سازنده تجربه', icon: Sparkles },
    { id: 'compliance', label: 'انطباق و احراز هویت', icon: ShieldCheck },
    { id: 'sellers', label: 'فروشندگان', icon: Users },
    { id: 'users', label: 'کاربران', icon: Shield },
    { id: 'roles', label: 'نقش‌ها و دسترسی‌ها', icon: Shield },
  ] : [
    { id: 'dashboard', label: 'داشبورد فروشگاه', icon: LayoutDashboard },
    { id: 'orders', label: 'سفارشات', icon: ShoppingBag },
    { id: 'financial', label: 'مالی', icon: CreditCard, sub: [
      { id: 'invoices', label: 'فاکتورها', icon: FileText },
      { id: 'invoice-templates', label: 'قالب فاکتور', icon: Palette },
      { id: 'payment-accounts', label: 'حساب‌های پرداخت', icon: CreditCard },
      { id: 'wallet', label: 'کیف پول', icon: Wallet },
      { id: 'bills', label: 'اسناد مالی', icon: Receipt },
      { id: 'tax-dashboard', label: 'مالیات و مؤدیان', icon: TrendingUp },
      { id: 'reports', label: 'گزارشات', icon: TrendingUp },
      { id: 'tenant-ai-settings', label: 'تنظیمات AI', icon: Sparkles },
    ]},
    { id: 'products', label: 'محصولات', icon: Package, sub: [
      { id: 'products', label: 'همه محصولات', icon: Package },
      { id: 'categories', label: 'دسته‌بندی‌ها', icon: FolderTree },
    ]},
    { id: 'branches', label: 'شعب', icon: Store },
    { id: 'experience-builder', label: 'سازنده تجربه', icon: Sparkles },
    { id: 'compliance', label: 'انطباق و احراز هویت', icon: ShieldCheck },
    { id: 'roles', label: 'نقش‌ها و دسترسی‌ها', icon: Shield },
  ];

  const nav = superadminView ? superNav : tenantNav;

  // ============ LOADING / ERROR ============
  if (loading) return (
    <LoadingState label="در حال بارگذاری پنل مدیریت…" className="min-h-screen bg-surface-subtle" />
  );

  if (error) return (
    <div className="flex min-h-screen items-center justify-center bg-surface-subtle p-4">
      <ErrorState
        className="w-full max-w-md"
        title="بارگذاری پنل ممکن نشد"
        message={error}
        onRetry={loadPermissions}
        secondaryAction={<Button variant="ghost" size="sm" onClick={onBack}>بازگشت به سایت</Button>}
      />
    </div>
  );

  if (host.surface === 'platform-app' && !tenant) return (
    <div className="flex min-h-screen items-center justify-center bg-surface-subtle p-4">
      <Card elevation="raised" padding="none" className="w-full max-w-md overflow-hidden">
        <EmptyState
          icon={<Store className="h-6 w-6" aria-hidden="true" />}
          title="فروشگاهی برای این حساب پیدا نشد"
          description="این حساب به فروشگاه متصل نیست. برای ادامه به مدیر پلتفرم اطلاع دهید تا حساب شما را به یک فروشگاه وصل کند."
          action={<Button variant="secondary" size="sm" onClick={onBack}>بازگشت به سایت</Button>}
        />
      </Card>
    </div>
  );

  if (showsPlatformAccessDenied(host, isSuperadmin)) return (
    <div className="flex min-h-screen items-center justify-center bg-surface-subtle p-4">
      <Card elevation="raised" padding="none" className="w-full max-w-md overflow-hidden">
        <EmptyState
          icon={<Shield className="h-6 w-6" aria-hidden="true" />}
          title="این نشانی فقط برای مدیران پلتفرم زرآسان است"
          description="حساب شما به این پنل دسترسی ندارد. برای مدیریت فروشگاه خود وارد نشانی اپلیکیشن پلتفرم شوید."
          action={
            <ButtonLink href={`${PLATFORM_APP_ORIGIN}/#/login`} variant="secondary" size="sm">
              ورود به فروشگاه من
            </ButtonLink>
          }
        />
      </Card>
    </div>
  );

  const sidebarBg = superadminView
    ? 'bg-surface-ink text-white'
    : 'bg-surface text-text border-l border-line';
  const sidebarBorder = superadminView ? 'border-line-ink' : 'border-line';
  const navActive = superadminView
    ? 'bg-white/10 text-white'
    : 'bg-accent-softer text-accent-ink';
  const navInactive = superadminView
    ? 'text-slate-400 hover:bg-white/5 hover:text-white'
    : 'text-text-muted hover:bg-surface-subtle hover:text-text';

  // ============ SIDEBAR CONTENT (shared between desktop + mobile) ============
  const sidebarContent = (
    <>
      <div className={`border-b p-5 ${sidebarBorder}`}>
        {superadminView ? (
          <>
            <p className="text-2xs font-bold text-accent">ZarAsan Platform</p>
            <h1 className="mt-1 text-lg font-black text-white">پنل مدیریت پلتفرم</h1>
            <p className="mt-1 text-2xs text-slate-400">مدیریت فروشگاه‌ها و دسترسی‌ها</p>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-card bg-accent text-base font-black text-white">
              {tenant?.name?.[0] || 'ط'}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-black text-text-strong">{tenant?.name || 'فروشگاه'}</h1>
              <p className="mt-0.5 text-2xs font-bold text-accent-ink">پنل مدیریت {isMarketplaceAdmin ? 'بازارچه' : 'فروشگاه'}</p>
            </div>
          </div>
        )}
      </div>

      {impersonatedTenant && (
        <div className="mx-3 mt-3 rounded-card border border-info-line bg-info-soft p-3">
          <p className="text-2xs font-black text-info-ink">حالت مدیریت پلتفرم</p>
          <p className="mt-1 truncate text-2xs text-info-ink">در حال مشاهده: {impersonatedTenant.name}</p>
          <Button variant="secondary" size="sm" block className="mt-2" onClick={exitImpersonation}>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            خروج و بازگشت
          </Button>
        </div>
      )}

      <nav aria-label="منوی مدیریت" className="custom-scrollbar flex-1 space-y-1 overflow-y-auto p-3">
        {nav.map((item) => {
          const isOpen = item.id === 'financial' ? financialOpen : productsOpen;
          const toggleAccordion = item.id === 'financial'
            ? () => setFinancialOpen(!financialOpen)
            : () => setProductsOpen(!productsOpen);
          const active = page === item.id || item.sub?.some((sub) => sub.id === page);
          return (
            <React.Fragment key={item.id}>
              <Button
                type="button"
                variant="ghost"
                block
                aria-current={!item.sub && page === item.id ? 'page' : undefined}
                aria-expanded={item.sub ? isOpen : undefined}
                aria-controls={item.sub ? `nav-group-${item.id}` : undefined}
                onClick={() => {
                  if (item.sub) toggleAccordion();
                  else navigateTo(item.id);
                }}
                className={`h-10 justify-start gap-3 rounded-card px-3 text-sm ${active ? navActive : navInactive}`}
              >
                <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="flex-1 text-start">{item.label}</span>
                {item.sub && (
                  <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                )}
              </Button>
              {item.sub && isOpen && (
                <div id={`nav-group-${item.id}`} className="ms-4 space-y-1 border-s-2 border-line ps-2">
                  {item.sub.map((sub) => (
                    <Button
                      key={sub.id}
                      type="button"
                      variant="ghost"
                      block
                      aria-current={page === sub.id ? 'page' : undefined}
                      onClick={() => navigateTo(sub.id)}
                      className={`h-9 justify-start gap-2 rounded-control px-3 text-2xs ${page === sub.id ? 'bg-accent-softer text-accent-ink' : 'text-text-muted hover:bg-surface-subtle hover:text-text'}`}
                    >
                      <sub.icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="text-start">{sub.label}</span>
                    </Button>
                  ))}
                </div>
              )}
            </React.Fragment>
          );
        })}
      </nav>

      <div className={`space-y-1 border-t p-3 ${sidebarBorder}`}>
        <Button
          type="button"
          variant={superadminView ? 'ink' : 'ghost'}
          block
          onClick={onBack}
          className="justify-start gap-2"
        >
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          {superadminView ? 'بازگشت به سایت' : 'بازگشت به ویترین'}
        </Button>
        {isSuperadmin && !superadminView && (
          <ButtonLink href={`${SUPERADMIN_ORIGIN}/#/superadmin/dashboard`} variant="ghost" size="sm" block className="text-accent-ink">
            پنل پلتفرم زرآسان
          </ButtonLink>
        )}
      </div>
    </>
  );

  // ============ RENDER ============
  return (
    <div dir="rtl" className={`flex min-h-screen bg-surface-subtle ${superadminView ? 'text-text' : ''}`}>
      <aside className={`sticky top-0 hidden h-screen w-64 shrink-0 flex-col lg:flex ${sidebarBg}`}>
        {sidebarContent}
      </aside>

      <header className="fixed inset-x-0 top-0 z-40 border-b border-line bg-surface/95 shadow-raised backdrop-blur lg:hidden">
        <div className="flex h-15 items-center justify-between px-4">
          <Button variant="ghost" size="md" aria-label="باز کردن منو" onClick={() => setMobileMenuOpen(true)}>
            <Menu className="h-5 w-5" aria-hidden="true" />
          </Button>
          <div className="flex min-w-0 items-center gap-2">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-control bg-accent text-2xs font-black text-white">
              {tenant?.name?.[0] || 'ط'}
            </div>
            <span className="truncate text-sm font-black text-text-strong">
              {superadminView ? 'پنل مدیریت پلتفرم' : tenant?.name || 'فروشگاه'}
            </span>
          </div>
          <Button
            variant="ghost"
            size="md"
            aria-label={superadminView ? 'بازگشت به سایت' : 'بازگشت به ویترین'}
            onClick={onBack}
          >
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      </header>

      <Dialog
        open={mobileMenuOpen}
        onClose={closeMobileMenu}
        title="منو مدیریت"
        description={tenant?.name || 'پنل مدیریت پلتفرم'}
        presentation="sheet"
        size="sm"
      >
        <div className="flex min-h-[60vh] flex-col overflow-hidden rounded-card border border-line">
          {sidebarContent}
        </div>
      </Dialog>

      <main className="min-w-0 flex-1 overflow-y-auto pt-15 lg:pt-0">
        <div className="p-3 sm:p-4 lg:p-6">
          {impersonatedTenant && (
            <div className="mb-5 hidden items-center justify-between gap-4 rounded-card border border-info-line bg-info-soft p-4 lg:flex">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-control bg-surface text-info shadow-raised">
                  <Shield className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-black text-info-ink">حالت مدیریت پلتفرم</p>
                  <p className="mt-0.5 text-2xs leading-6 text-info-ink">
                    شما در حال مشاهده و مدیریت فروشگاه «{impersonatedTenant.name}» با دسترسی کامل هستید.
                  </p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={exitImpersonation}>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                خروج و بازگشت به پلتفرم
              </Button>
            </div>
          )}

          {/* Page content */}
          {page === 'dashboard' && <AdminDashboard />}
          {page === 'roles' && <AdminRoles isSuperadmin={superadminView} can={can} />}
          {page === 'users' && <AdminUsers can={can} isSuperadmin={superadminView} />}
          {page === 'tenants' && <AdminTenants onImpersonate={handleImpersonate} />}
          {page === 'categories' && <AdminCategories />}
          {page === 'products' && <AdminProducts />}
          {page === 'orders' && <AdminOrders />}
          {page === 'invoices' && <AdminInvoices />}
          {page === 'bills' && <AdminBills />}
          {page === 'payment-accounts' && <AdminPaymentAccounts />}
          {page === 'wallet' && <AdminWallet />}
          {page === 'reports' && <AdminReports />}
          {page === 'invoice-templates' && <AdminInvoiceTemplates isSuperadmin={superadminView} can={can} />}
          {page === 'ai-settings' && <AdminAiSettings isSuperadmin={superadminView} />}
          {page === 'tenant-ai-settings' && <TenantAiSettings />}
          {page === 'sellers' && <AdminSellers />}
          {page === 'branches' && <AdminBranches />}
          {page === 'experience-builder' && <AdminExperienceBuilderPage />}
          {page === 'tax-dashboard' && <AdminTaxDashboard />}
          {page === 'compliance' && <AdminCompliance can={can} />}
        </div>
      </main>
    </div>
  );
}

// ============ TENANT SUB-PAGES ============

interface MarketplaceSeller {
  id: number;
  name: string;
  rating: number | string;
  city: string | null;
  logo: string | null;
  description: string | null;
  products_count: number;
}

function AdminSellers() {
  const [sellers, setSellers] = useState<MarketplaceSeller[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      setSellers(await sellersApi.list());
    } catch (error) {
      setLoadError(toUserError(error, 'بارگذاری فروشندگان بازارچه انجام نشد.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = sellers.filter(seller =>
    seller.name.includes(search) || seller.city?.includes(search) || seller.description?.includes(search),
  );

  return (
    <div className="space-y-4 lg:space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-text-strong">فروشندگان بازارچه</h2>
        <p className="mt-1 text-sm text-text-muted">مشاهده فروشندگان فعال و تعداد محصولات هر غرفه</p>
      </div>

      <Card padding="md">
        <Input
          label="جستجوی فروشنده"
          type="search"
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder="نام، شهر یا توضیحات"
          startIcon={<Search className="h-4 w-4" aria-hidden="true" />}
        />
      </Card>

      {loading ? (
        <LoadingState label="در حال بارگذاری فروشندگان بازارچه…" />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users className="h-6 w-6" aria-hidden="true" />}
            title={search ? 'فروشندگی پیدا نشد' : 'فروشنده‌ای فعال ثبت نشده'}
            description={search ? 'عبارت جستجو را تغییر دهید.' : 'فروشندگان فعال بازارچه پس از ثبت در این بخش نمایش داده می‌شوند.'}
          />
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="فهرست فروشندگان بازارچه">
          {filtered.map(seller => (
            <li key={seller.id} className="min-w-0">
              <Card as="article" padding="md" className="h-full space-y-4">
                <div className="flex items-start gap-3">
                  {seller.logo ? (
                    <img
                      src={apiAssetUrl(seller.logo)}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded-card border border-line-soft object-cover"
                    />
                  ) : (
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-card bg-accent-soft text-sm font-extrabold text-accent-ink" aria-hidden="true">
                      {toPersianDigits(seller.name.slice(0, 2))}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words text-base font-extrabold text-text-strong">{toPersianDigits(seller.name)}</h3>
                    <p className="mt-1 text-xs text-text-muted">{seller.city ? toPersianDigits(seller.city) : 'شهر ثبت نشده'}</p>
                  </div>
                  <Badge tone="success" size="sm">فعال</Badge>
                </div>
                {seller.description && <p className="line-clamp-2 text-xs leading-relaxed text-text-muted">{toPersianDigits(seller.description)}</p>}
                <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line-soft pt-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <dt className="text-text-muted">امتیاز</dt>
                    <dd className="font-bold text-text-strong tnum">{toPersianDigits(Number(seller.rating || 0).toFixed(1))}</dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <dt className="text-text-muted">محصولات</dt>
                    <dd className="font-bold text-text-strong tnum">{toPersianDigits(seller.products_count || 0)} محصول</dd>
                  </div>
                </dl>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
