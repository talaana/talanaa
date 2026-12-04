import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Shield, Users, Store, ArrowRight, ShoppingBag, Package, Menu, X, ChevronDown, FolderTree, Sparkles, FileText, Receipt, CreditCard, TrendingUp, Palette, Wallet, ShieldCheck, Bot, Coins } from 'lucide-react';
import { admin, setAdminToken, setAdminTenant } from './api';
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
import AdminMarketPrices from './pages/MarketPrices';
import {
  currentHost, superadminChromeAllowed, showsPlatformAccessDenied, adminHomeHash,
  SUPERADMIN_ORIGIN, PLATFORM_APP_ORIGIN,
} from '../host';
import AdminAgentTemplates from './pages/AgentTemplates';
import AdminAgentProvisioning from './pages/AgentProvisioning';

interface Props { onBack: () => void; token: string; }

const sidebarWidth = 'w-64';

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
  const [agentsOpen, setAgentsOpen] = useState(false);

  // Impersonation state
  const [impersonatedTenant, setImpersonatedTenant] = useState<any>(null);
  const [impersonatedToken, setImpersonatedToken] = useState<string>('');
  const [impersonating, setImpersonating] = useState(false);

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
      setError(e.message || 'خطا در دریافت دسترسی');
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
        setError(e.message || 'خطا در ورود به فروشگاه');
        setLoading(false);
        setImpersonating(false);
      });
    } catch (e: any) {
      setError(e.message || 'خطا در ورود به فروشگاه');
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
    if (id === 'invoices' || id === 'bills' || id === 'pos' || id === 'reports' || id === 'invoice-templates' || id === 'tenant-ai-settings' || id === 'wallet' || id === 'payment-accounts' || id === 'tax-dashboard' || id === 'market-prices') setFinancialOpen(true);
    if (id === 'agent-templates' || id === 'agent-provisioning') setAgentsOpen(true);
  };

  const can = (slug: string) => isSuperadmin || perms.includes(slug);

  type NavItem = { id: string; label: string; icon: React.FC<any>; sub?: NavItem[] };

  const superNav: NavItem[] = [
      { id: 'dashboard', label: 'داشبورد', icon: LayoutDashboard },
      { id: 'tenants', label: 'فروشگاه‌ها', icon: Store },
      { id: 'financial', label: 'مالی', icon: CreditCard, sub: [
        // Platform-wide rate: superadmin-only in the nav and 403 on the server.
        { id: 'market-prices', label: 'نرخ بازار', icon: Coins },
        { id: 'invoice-templates', label: 'قالب فاکتور', icon: Palette },
        { id: 'ai-settings', label: 'تنظیمات AI', icon: Sparkles },
      ]},
      { id: 'agents', label: 'تیم هوش مصنوعی', icon: Bot, sub: [
        { id: 'agent-templates', label: 'قالب تیم ایجنت', icon: Sparkles },
        { id: 'agent-provisioning', label: 'تیم فروشگاه‌ها', icon: Store },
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
    <div dir="rtl" className="min-h-screen bg-slate-100 flex items-center justify-center font-sans">
      <div className="text-center">
        <div className="w-10 h-10 border-3 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm font-black text-slate-600">در حال بارگذاری پنل مدیریت...</p>
      </div>
    </div>
  );

  if (error) return (
    <div dir="rtl" className="min-h-screen bg-slate-100 flex items-center justify-center font-sans p-4">
      <div className="text-center bg-white rounded-2xl p-8 shadow-sm border border-slate-100 max-w-sm w-full">
        <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4 text-2xl">!</div>
        <p className="text-sm font-black text-slate-800 mb-2">خطا در بارگذاری</p>
        <p className="text-xs text-slate-500 mb-5">{error}</p>
        <button onClick={onBack} className="bg-amber-600 text-white px-6 py-2.5 rounded-xl text-sm font-black">بازگشت به سایت</button>
      </div>
    </div>
  );

  if (host.surface === 'platform-app' && !tenant) return (
    <div dir="rtl" className="min-h-screen bg-slate-100 flex items-center justify-center font-sans p-4">
      <div className="text-center bg-white rounded-2xl p-8 shadow-sm border border-slate-100 max-w-sm w-full">
        <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4 text-2xl">؟</div>
        <p className="text-sm font-black text-slate-800 mb-2">فروشگاهی برای این حساب پیدا نشد</p>
        <p className="text-xs text-slate-500 mb-5 leading-6">
          این حساب به فروشگاه متصل نیست. برای ادامه به مدیر پلتفرم اطلاع دهید تا حساب شما را به یک فروشگاه وصل کند.
        </p>
        <button onClick={onBack} className="bg-amber-600 text-white px-6 py-2.5 rounded-xl text-sm font-black">بازگشت به سایت</button>
      </div>
    </div>
  );

  if (showsPlatformAccessDenied(host, isSuperadmin)) return (
    <div dir="rtl" className="min-h-screen bg-slate-100 flex items-center justify-center font-sans p-4">
      <div className="max-w-md w-full bg-white rounded-2xl p-8 shadow-sm border border-slate-100 text-center">
        <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4 text-2xl">!</div>
        <p className="text-sm font-black text-slate-800 mb-2">این نشانی فقط برای مدیران پلتفرم زرآسان است</p>
        <p className="text-xs text-slate-500 mb-6 leading-6">
          حساب شما به این پنل دسترسی ندارد. برای مدیریت فروشگاه خود وارد نشانی اپلیکیشن پلتفرم شوید.
        </p>
        <a href={`${PLATFORM_APP_ORIGIN}/#/login`} className="bg-amber-600 text-white px-6 py-2.5 rounded-xl text-sm font-black">
          ورود به فروشگاه من
        </a>
      </div>
    </div>
  );

  const sidebarBg = superadminView ? 'bg-slate-900 text-white' : 'bg-white border-l border-amber-100 shadow-sm';
  const sidebarBorder = superadminView ? 'border-slate-700' : 'border-amber-100';
  const navActive = superadminView ? 'bg-slate-700 text-white' : 'bg-amber-100 text-amber-800';
  const navInactive = superadminView ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-500 hover:bg-amber-50 hover:text-amber-700';
  const backBtnHover = superadminView ? 'hover:bg-slate-800 hover:text-white' : 'hover:bg-amber-50 hover:text-amber-600';

  // ============ SIDEBAR CONTENT (shared between desktop + mobile) ============
  const sidebarContent = (
    <>
      {/* Header */}
      <div className={`p-5 border-b ${sidebarBorder}`}>
        {superadminView ? (
          <>
            <h1 className="text-lg font-black">طلانا سوپر ادمین</h1>
            <p className="text-[10px] text-slate-400 mt-1">مدیریت کل پلتفرم</p>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center text-white font-black text-sm flex-shrink-0">
              {tenant?.name?.[0] || 'ط'}
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-black text-slate-800 truncate">{tenant?.name || 'فروشگاه'}</h1>
              <p className="text-[9px] text-amber-600 font-extrabold mt-0.5">پنل مدیریت {isMarketplaceAdmin ? 'بازارچه' : 'فروشگاه'}</p>
            </div>
          </div>
        )}
      </div>

      {/* Impersonation banner */}
      {impersonatedTenant && (
        <div className="p-3 mx-3 mt-3 bg-purple-50 border border-purple-200 rounded-xl">
          <p className="text-[9px] font-black text-purple-700 mb-1">حالت سوپر ادمین</p>
          <p className="text-[8px] text-purple-500 truncate">در حال مشاهده: {impersonatedTenant.name}</p>
          <button onClick={exitImpersonation}
            className="w-full mt-2 flex items-center justify-center gap-1.5 bg-purple-600 hover:bg-purple-500 text-white py-2 rounded-lg text-[10px] font-black transition-all">
            <ArrowRight className="w-3 h-3" /> خروج و بازگشت
          </button>
        </div>
      )}

      {/* Quick stats (tenant only) */}
      {!superadminView && (
        <div className={`${impersonatedTenant ? 'pt-2' : 'pt-0'} p-4 grid grid-cols-2 gap-2 border-b ${sidebarBorder}`}>
          <div className="bg-amber-50 rounded-xl p-2.5 text-center">
            <div className="text-lg font-black text-amber-600">۰</div>
            <div className="text-[8px] text-amber-500 font-bold">سفارش امروز</div>
          </div>
          <div className="bg-emerald-50 rounded-xl p-2.5 text-center">
            <div className="text-lg font-black text-emerald-600">۰</div>
            <div className="text-[8px] text-emerald-500 font-bold">درآمد امروز</div>
          </div>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {nav.map(item => {
          const isOpen = item.id === 'financial' ? financialOpen : item.id === 'agents' ? agentsOpen : productsOpen;
          const toggleAccordion = item.id === 'financial'
            ? () => setFinancialOpen(!financialOpen)
            : item.id === 'agents'
              ? () => setAgentsOpen(!agentsOpen)
              : () => setProductsOpen(!productsOpen);
          return (
          <React.Fragment key={item.id}>
            <button
              onClick={() => {
                if (item.sub) toggleAccordion();
                else navigateTo(item.id);
              }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-bold text-right transition-all ${page === item.id ? navActive : navInactive}`}>
              <item.icon className="w-4.5 h-4.5" /><span className="flex-1">{item.label}</span>
              {item.sub && (
                <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              )}
            </button>
            {item.sub && isOpen && (
              <div className="mr-4 space-y-1 border-r-2 border-slate-100 pr-2">
                {item.sub.map(sub => (
                  <button key={sub.id} onClick={() => navigateTo(sub.id)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold text-right transition-all ${page === sub.id ? 'text-amber-600 bg-amber-50' : 'text-slate-400 hover:text-slate-600'}`}>
                    <sub.icon className="w-3.5 h-3.5" /><span>{sub.label}</span>
                  </button>
                ))}
              </div>
            )}
          </React.Fragment>
          );
        })}
      </nav>

      {/* Back button */}
      <div className={`p-3 border-t ${sidebarBorder}`}>
        <button onClick={onBack}
          className={`w-full flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-400 transition-all ${backBtnHover}`}>
          <ArrowRight className="w-4 h-4" /><span>{superadminView ? 'بازگشت به سایت' : 'بازگشت به ویترین'}</span>
        </button>
        {isSuperadmin && !superadminView && (
          <a href={`${SUPERADMIN_ORIGIN}/#/superadmin/dashboard`}
             className="block w-full px-4 py-2.5 rounded-xl text-sm font-bold text-amber-300 hover:bg-slate-800">
            پنل پلتفرم زرآسان
          </a>
        )}
      </div>
    </>
  );

  // ============ RENDER ============
  return (
    <div dir="rtl" className={`flex min-h-screen font-sans ${superadminView ? 'bg-slate-100' : 'bg-amber-50/30'}`}>

      {/* DESKTOP SIDEBAR */}
      <aside className={`hidden lg:flex lg:flex-col ${sidebarWidth} lg:min-h-screen lg:flex-shrink-0 lg:sticky lg:top-0 ${sidebarBg}`}>
        {sidebarContent}
      </aside>

      {/* MOBILE HEADER + DRAWER */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-white border-b border-slate-100 shadow-sm">
        <div className="flex items-center justify-between px-4 py-3">
          <button onClick={() => setMobileMenuOpen(true)} className="text-slate-600 p-1">
            <Menu className="w-6 h-6" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center text-white font-black text-[10px]">
              {tenant?.name?.[0] || 'ط'}
            </div>
            <span className="text-sm font-black text-slate-800 truncate max-w-[140px]">{superadminView ? 'سوپر ادمین' : tenant?.name || 'فروشگاه'}</span>
          </div>
          <button onClick={onBack} className="text-slate-400 hover:text-slate-600 p-1">
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* MOBILE DRAWER OVERLAY */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
          <div className={`absolute top-0 right-0 bottom-0 ${sidebarWidth} max-w-[85vw] ${sidebarBg} flex flex-col shadow-2xl`}>
            {/* Close button */}
            <div className="flex items-center justify-between p-4 border-b border-slate-200/20">
              <span className="text-sm font-black">{superadminView ? 'منو مدیریت' : 'پنل مدیریت'}</span>
              <button onClick={() => setMobileMenuOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="flex-1 w-full min-w-0 overflow-y-auto pt-[52px] lg:pt-0">
        <div className="p-3 lg:p-6">
          {/* Impersonation banner (desktop only — mobile shows in drawer) */}
          {impersonatedTenant && (
            <div className="hidden lg:flex mb-6 bg-purple-50 border border-purple-200 rounded-2xl p-4 items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-200 flex items-center justify-center">
                  <Shield className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <p className="text-sm font-black text-purple-800">حالت مدیریت سوپر ادمین</p>
                  <p className="text-xs text-purple-500">شما در حال مشاهده و مدیریت فروشگاه «{impersonatedTenant.name}» با دسترسی کامل هستید.</p>
                </div>
              </div>
              <button onClick={exitImpersonation}
                className="flex items-center gap-1.5 bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded-xl text-xs font-black transition-all">
                <ArrowRight className="w-3.5 h-3.5" /> خروج و بازگشت به سوپر ادمین
              </button>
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
          {page === 'agent-templates' && <AdminAgentTemplates isSuperadmin={superadminView} can={can} />}
          {page === 'agent-provisioning' && <AdminAgentProvisioning isSuperadmin={superadminView} can={can} />}
          {page === 'tenant-ai-settings' && <TenantAiSettings />}
          {page === 'sellers' && <AdminSellers />}
          {page === 'branches' && <AdminBranches />}
          {page === 'experience-builder' && <AdminExperienceBuilderPage />}
          {page === 'tax-dashboard' && <AdminTaxDashboard />}
          {page === 'compliance' && <AdminCompliance can={can} />}
          {page === 'market-prices' && superadminView && <AdminMarketPrices />}
        </div>
      </main>
    </div>
  );
}

// ============ TENANT SUB-PAGES ============

function AdminSellers() {
  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg lg:text-xl font-black text-slate-800">فروشندگان بازارچه</h2>
          <p className="text-xs text-slate-400 mt-1">مدیریت فروشندگان فعال در بازارچه</p>
        </div>
      </div>
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 text-center">
        <Users className="w-12 h-12 text-slate-200 mx-auto mb-3" />
        <h3 className="text-sm font-black text-slate-600">مدیریت فروشندگان</h3>
        <p className="text-xs text-slate-400 mt-2">فروشندگان فعال در بازارچه را مدیریت کنید.</p>
      </div>
    </div>
  );
}
