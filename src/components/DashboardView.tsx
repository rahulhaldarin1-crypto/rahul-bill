import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  CreditCard,
  Eye,
  FilePlus2,
  Globe,
  LifeBuoy,
  Mail,
  Megaphone,
  Package,
  RefreshCw,
  Rocket,
  Settings,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppRoute, WorkspaceData } from '../types/business';
import {
  formatCurrency,
  getTodayAnalyticsDateParts,
  parseAnalyticsDateToIso,
  resolveSubscriptionEffectiveStatus,
  todayIsoDate,
} from '../utils/calculations';
import { isProductBoostActive } from '../utils/smartDiscovery';
import {
  DEMO_FEMALE_COUNT,
  DEMO_MALE_COUNT,
  DEMO_TOTAL_COUNT,
} from '../utils/ggDemoPool';
import { ADMIN_CREST_PATH, BrandLogo } from './BrandLogo';

interface DashboardViewProps {
  workspace: WorkspaceData;
  onNavigate: (route: AppRoute) => void;
  demoEnabled?: boolean;
  demoUpdating?: boolean;
  demoError?: string | null;
  isViewOnlyAdmin?: boolean;
  onToggleDemoMode?: (nextEnabled: boolean) => Promise<void> | void;
}

interface MenuCard {
  route: AppRoute;
  title: string;
  subtitle: string;
  metric: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  accentText: string;
  borderHover: string;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  workspace,
  onNavigate,
  demoEnabled = true,
  demoUpdating = false,
  demoError = null,
  isViewOnlyAdmin = false,
  onToggleDemoMode,
}) => {
  const {
    settings,
    clients,
    products,
    invoices,
    expenses,
    orders = [],
    sellerApplications = [],
    supportChats = [],
    subscriptions = [],
    boostRequests = [],
    orderExchanges = [],
    siteAnalyticsDaily = [],
    productViewStats = [],
  } = workspace;
  const sym = settings.currencySymbol || '₹';
  const sellerHubEnabled = settings.sellerHubEnabled !== false;
  const pendingOrdersCount = orders.filter((o) => o.status === 'Pending').length;
  const openOrderExchangesCount = orderExchanges.filter(
    (r) => r.status === 'pending' || r.status === 'in_review'
  ).length;
  const pendingSubscriptionsCount = subscriptions.filter(
    (s) => resolveSubscriptionEffectiveStatus(s) === 'pending'
  ).length;
  const activeSubscriptionsCount = subscriptions.filter(
    (s) => resolveSubscriptionEffectiveStatus(s) === 'active'
  ).length;
  const pendingSellerAppsCount = sellerApplications.filter(
    (a) => a.status === 'pending'
  ).length;
  const pendingSellerProductsCount = products.filter(
    (p) =>
      Boolean(p.sellerId) &&
      p.sellerApprovalStatus !== 'approved' &&
      p.sellerApprovalStatus !== 'rejected'
  ).length;
  const pendingSellerTotal = pendingSellerAppsCount + pendingSellerProductsCount;
  const unreadSupportCount = supportChats.reduce(
    (sum, t) => sum + Math.max(0, Number(t.unreadForAdmin) || 0),
    0
  );
  const activeBoostedCount = products.filter((p) =>
    isProductBoostActive(p)
  ).length;
  const pendingBoostRequestsCount = boostRequests.filter(
    (r) => r.status === 'pending_approval'
  ).length;

  const summary = useMemo(() => {
    const today = todayIsoDate();
    const todaySales = invoices
      .filter((i) => i.invoiceDate === today)
      .reduce((s, i) => s + i.totalAmount, 0);
    const totalRevenue = invoices.reduce((s, i) => s + i.totalAmount, 0);
    const pendingDues = invoices.reduce((s, i) => s + i.dueAmount, 0);
    const grossProductProfit = invoices.reduce((s, i) => s + i.profitAmount, 0);
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const deliveryChargesBilled = invoices.reduce((s, i) => s + i.deliveryCharge, 0);
    const netProfit = grossProductProfit + deliveryChargesBilled - totalExpenses;
    const lowStockProducts = products.filter(
      (p) => p.stockQty <= (p.lowStockAlert || settings.lowStockThreshold || 5)
    );
    const pendingDeliveries = invoices.filter(
      (i) => i.deliveryStatus === 'Pending' || i.deliveryStatus === 'Processing'
    ).length;

    return {
      todaySales,
      totalRevenue,
      pendingDues,
      netProfit,
      lowStockCount: lowStockProducts.length,
      pendingDeliveries,
    };
  }, [invoices, products, expenses, settings.lowStockThreshold]);

  const visitorAnalytics = useMemo(() => {
    const todayParts = getTodayAnalyticsDateParts();
    const sortedDaily = [...siteAnalyticsDaily].sort((a, b) => {
      const isoA = parseAnalyticsDateToIso(a.dateKey, a.isoDate, a.id);
      const isoB = parseAnalyticsDateToIso(b.dateKey, b.isoDate, b.id);
      return isoB.localeCompare(isoA);
    });
    const todayRecord = sortedDaily.find(
      (row) => row.dateKey === todayParts.dateKey || row.id === todayParts.docId
    );
    const todayGuestVisitors = Math.max(0, Number(todayRecord?.guestVisitors) || 0);
    const todayTotalVisitors = Math.max(0, Number(todayRecord?.totalVisitors) || 0);
    const todayProductViews = Math.max(0, Number(todayRecord?.productViews) || 0);
    const allTimeTotalVisitors = sortedDaily.reduce(
      (sum, row) => sum + Math.max(0, Number(row.totalVisitors) || 0),
      0
    );

    const productLookup = new Map<string, (typeof products)[number]>();
    for (const prod of products) {
      productLookup.set(prod.id, prod);
    }

    const mostViewedProducts = [...productViewStats]
      .sort((a, b) => {
        const diff = (Number(b.viewCount) || 0) - (Number(a.viewCount) || 0);
        if (diff !== 0) return diff;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      })
      .map((stat) => {
        const matchedProd = productLookup.get(stat.productId);
        const fallbackThumb =
          matchedProd?.imageDataUrls?.[0] || matchedProd?.imageDataUrl || '';
        return {
          ...stat,
          displayTitle: stat.title || matchedProd?.name || 'Product',
          displayCategory: stat.category || matchedProd?.category || 'Other',
          displayThumb: stat.thumbnailUrl || fallbackThumb,
          safeViews: Math.max(0, Number(stat.viewCount) || 0),
        };
      });

    return {
      todayDateKey: todayParts.dateKey,
      todayGuestVisitors,
      todayTotalVisitors,
      todayProductViews,
      allTimeTotalVisitors,
      dailyRows: sortedDaily,
      mostViewedProducts,
    };
  }, [siteAnalyticsDaily, productViewStats, products]);

  const menuCards: MenuCard[] = [
    {
      route: 'new-client',
      title: 'New Client',
      subtitle: 'Add customer profile, WhatsApp & delivery address',
      metric: 'Quick Entry',
      icon: UserPlus,
      accentBg: 'from-[#EC4899] to-[#DB2777]',
      accentText: 'text-[#BE185D]',
      borderHover: 'hover:border-[#F472B6]',
    },
    {
      route: 'client-list',
      title: 'Client List & Support',
      subtitle: 'Search customers, order history & live Help Center Support Chat Reply',
      metric:
        unreadSupportCount > 0
          ? `${unreadSupportCount} Chat Unread`
          : `${clients.length} Saved`,
      icon: Users,
      accentBg: 'from-[#9333EA] to-[#7E22CE]',
      accentText: unreadSupportCount > 0 ? 'text-[#DB2777]' : 'text-[#7E22CE]',
      borderHover: 'hover:border-[#C084FC]',
    },
    {
      route: 'seller-hub-manage',
      title: 'Seller Hub Manage',
      subtitle: 'Approve/reject/suspend sellers, manage credentials, KYC/bank docs & seller products',
      metric:
        pendingSellerTotal > 0
          ? `${pendingSellerTotal} Pending`
          : `${sellerApplications.length} Sellers`,
      icon: Store,
      accentBg: 'from-[#DB2777] to-[#9333EA]',
      accentText: pendingSellerTotal > 0 ? 'text-[#BE123C]' : 'text-[#7E22CE]',
      borderHover: 'hover:border-[#F472B6]',
    },
    {
      route: 'help-chat',
      title: 'Help Chat',
      subtitle: 'Live customer support chat inbox synced with Help Center',
      metric:
        unreadSupportCount > 0
          ? `${unreadSupportCount} Unread`
          : `${supportChats.length} Chats`,
      icon: LifeBuoy,
      accentBg: 'from-[#7E22CE] to-[#DB2777]',
      accentText: unreadSupportCount > 0 ? 'text-[#DB2777]' : 'text-[#7E22CE]',
      borderHover: 'hover:border-[#C084FC]',
    },
    {
      route: 'client-bill',
      title: 'Client Bill',
      subtitle: 'Auto invoices, PDF download & WhatsApp share',
      metric: `${invoices.length} Bills`,
      icon: FilePlus2,
      accentBg: 'from-[#D946EF] to-[#A21CAF]',
      accentText: 'text-[#A21CAF]',
      borderHover: 'hover:border-[#E879F9]',
    },
    {
      route: 'sales-report',
      title: 'Sales Report',
      subtitle: 'Daily, weekly, monthly & yearly analytics charts',
      metric: formatCurrency(summary.totalRevenue, sym),
      icon: BarChart3,
      accentBg: 'from-[#8B5CF6] to-[#6D28D9]',
      accentText: 'text-[#6D28D9]',
      borderHover: 'hover:border-[#A78BFA]',
    },
    {
      route: 'orders',
      title: 'Orders',
      subtitle: 'Review COD & UPI orders, payment screenshots & confirm to generate bills',
      metric:
        pendingOrdersCount > 0
          ? `${pendingOrdersCount} Pending`
          : `${orders.length} Orders`,
      icon: ShoppingBag,
      accentBg: 'from-[#DB2777] to-[#E11D48]',
      accentText: pendingOrdersCount > 0 ? 'text-[#BE123C]' : 'text-[#7E22CE]',
      borderHover: 'hover:border-[#FB7185]',
    },
    {
      route: 'order-exchanges',
      title: 'Order Exchange & Help',
      subtitle: 'Review 8-day exchange photos, customer WhatsApp numbers & help tickets',
      metric:
        openOrderExchangesCount > 0
          ? `${openOrderExchangesCount} Open`
          : `${orderExchanges.length} Requests`,
      icon: RefreshCw,
      accentBg: 'from-[#9333EA] to-[#DB2777]',
      accentText:
        openOrderExchangesCount > 0 ? 'text-[#BE123C]' : 'text-[#7E22CE]',
      borderHover: 'hover:border-[#F472B6]',
    },
    {
      route: 'products',
      title: 'Product Listing',
      subtitle: 'Add & edit listed products with multiple compressed photos & categories',
      metric: `${products.length} Items`,
      icon: Package,
      accentBg: 'from-[#F43F5E] to-[#E11D48]',
      accentText: 'text-[#BE123C]',
      borderHover: 'hover:border-[#FB7185]',
    },
    {
      route: 'payment-history',
      title: 'Payment History',
      subtitle: 'Track paid bills, pending dues & UPI/Cash logs',
      metric:
        summary.pendingDues > 0
          ? `${formatCurrency(summary.pendingDues, sym)} Due`
          : 'All Settled',
      icon: CreditCard,
      accentBg: 'from-[#A855F7] to-[#7E22CE]',
      accentText: 'text-[#7E22CE]',
      borderHover: 'hover:border-[#C084FC]',
    },
    {
      route: 'delivery-tracking',
      title: 'Delivery Tracking',
      subtitle: 'Manage courier AWB & update order statuses',
      metric: `${summary.pendingDeliveries} In Progress`,
      icon: Truck,
      accentBg: 'from-[#EC4899] to-[#9333EA]',
      accentText: 'text-[#9D174D]',
      borderHover: 'hover:border-[#F472B6]',
    },
    {
      route: 'profit-loss',
      title: 'Profit & Loss',
      subtitle: 'Product margins, expenses & monthly net profit',
      metric: formatCurrency(summary.netProfit, sym),
      icon: TrendingUp,
      accentBg: 'from-[#7E22CE] to-[#581C87]',
      accentText: 'text-[#6B21A8]',
      borderHover: 'hover:border-[#A855F7]',
    },
    {
      route: 'settings',
      title: 'Settings',
      subtitle: 'Logo, background photo, business details & backup',
      metric: settings.currencyCode,
      icon: Settings,
      accentBg: 'from-[#6B5B7B] to-[#4A3B59]',
      accentText: 'text-[#4A3B59]',
      borderHover: 'hover:border-[#A78BFA]',
    },
    {
      route: 'view-panel-control',
      title: 'View Panel Control',
      subtitle: 'Manage top advertisement banner, discount offers & shopping showcase',
      metric: `${
        [
          settings.viewPanel?.advertisement?.enabled &&
            Boolean(
              settings.viewPanel?.advertisement?.imageDataUrl ||
                settings.viewPanel?.advertisement?.videoUrl ||
                settings.viewPanel?.advertisement?.title ||
                settings.viewPanel?.advertisement?.subscriptionAdMode ||
                settings.viewPanel?.advertisement?.autoCycleSubscriptionAd
            ),
          settings.viewPanel?.discount?.enabled,
          settings.viewPanel?.shopping?.enabled,
        ].filter(Boolean).length
      } Active`,
      icon: Megaphone,
      accentBg: 'from-[#DB2777] to-[#7E22CE]',
      accentText: 'text-[#9D174D]',
      borderHover: 'hover:border-[#F472B6]',
    },
    {
      route: 'subscriptions',
      title: 'Subscriptions (₹99 Pass)',
      subtitle: 'Verify online ₹99 payment proofs & manage 28-day Free Delivery subscribers',
      metric:
        pendingSubscriptionsCount > 0
          ? `${pendingSubscriptionsCount} Pending`
          : `${activeSubscriptionsCount} Active`,
      icon: Sparkles,
      accentBg: 'from-[#9333EA] to-[#DB2777]',
      accentText:
        pendingSubscriptionsCount > 0 ? 'text-[#BE123C]' : 'text-[#7E22CE]',
      borderHover: 'hover:border-[#C084FC]',
    },
    {
      route: 'smart-offers-mail',
      title: 'Smart Offers Mail',
      subtitle: 'Target top-ordering & interested category shoppers with custom offer emails',
      metric: 'Top 20 Mail',
      icon: Mail,
      accentBg: 'from-[#EC4899] to-[#7E22CE]',
      accentText: 'text-[#7E22CE]',
      borderHover: 'hover:border-[#F472B6]',
    },
    {
      route: 'boost-controller',
      title: 'Boost Controller',
      subtitle: 'Control 1%–100% product boost power, review seller boost payments & durations',
      metric:
        pendingBoostRequestsCount > 0
          ? `${pendingBoostRequestsCount} Pending · ${activeBoostedCount} Active`
          : activeBoostedCount > 0
            ? `${activeBoostedCount} Boosted`
            : 'Standard Feed',
      icon: Rocket,
      accentBg: 'from-[#DB2777] to-[#7E22CE]',
      accentText:
        pendingBoostRequestsCount > 0
          ? 'text-[#BE123C]'
          : activeBoostedCount > 0
            ? 'text-[#DB2777]'
            : 'text-[#7E22CE]',
      borderHover: 'hover:border-[#F472B6]',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-7 pb-24 md:pb-10">
      {/* Brand Hero Banner */}
      <section className="rounded-3xl border border-[#EFE2F5] bg-gradient-to-br from-[#FFF5FA] via-[#FFFFFF] to-[#F6F0FF] p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-center sm:items-center gap-5 text-center sm:text-left">
          <BrandLogo
            businessName={settings.businessName}
            fallbackSrc={ADMIN_CREST_PATH}
            size={84}
          />
          <div>
            <h1 className="font-display-serif text-3xl sm:text-4xl font-bold tracking-tight text-[#1F122B]">
              {settings.businessName || 'Glamour Galleria'}
            </h1>
            <p className="text-sm sm:text-base font-medium text-[#9D174D] mt-1">
              {settings.tagline || 'Your Style, Our Priority'}
            </p>
            {(settings.address || settings.mobile) && (
              <p className="text-xs text-[#6B5B7B] mt-2">
                {[settings.address, settings.mobile].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
          <div className="flex flex-col items-stretch gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('seller-hub-manage')}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#F3D5E8] bg-white px-5 py-2.5 text-sm font-semibold text-[#1F122B] hover:border-[#DB2777] hover:text-[#9D174D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Store className="w-4 h-4 text-[#DB2777]" />
              <span>
                Seller Hub Manage
                {pendingSellerTotal > 0 ? ` (${pendingSellerTotal})` : ''}
              </span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  sellerHubEnabled
                    ? 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
                    : 'bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]'
                }`}
              >
                {sellerHubEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('seller-products')}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-5 py-3 text-sm font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Package className="w-4 h-4" />
              <span>
                Seller Products
                {pendingSellerProductsCount > 0
                  ? ` (${pendingSellerProductsCount})`
                  : ''}
              </span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('view-panel-control')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#F3D5E8] bg-[#FFF5FA] px-4 py-3 text-sm font-semibold text-[#9D174D] hover:border-[#DB2777] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Megaphone className="w-4 h-4 text-[#DB2777]" />
            <span>ADD Panel Control</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('customer-seller-contacts')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E6D9EE] bg-white px-4 py-3 text-sm font-semibold text-[#1F122B] hover:border-[#7E22CE] hover:text-[#7E22CE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="w-4 h-4 text-[#7E22CE]" />
            <span>Customer Seller Contact</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('bangladesh-control')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-4 py-3 text-sm font-semibold text-[#0F766E] hover:border-[#0F766E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-4 h-4 text-[#0F766E]" />
            <span>Bangladesh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('subscriptions')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E9D5FF] bg-[#FAF5FF] px-4 py-3 text-sm font-semibold text-[#6D28D9] hover:border-[#7E22CE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#7E22CE]" />
            <span>
              Subscriptions
              {pendingSubscriptionsCount > 0
                ? ` (${pendingSubscriptionsCount})`
                : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('boost-controller')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#F3D5E8] bg-gradient-to-r from-[#FFF5FA] to-[#FAF5FF] px-4 py-3 text-sm font-semibold text-[#9D174D] hover:border-[#DB2777] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Rocket className="w-4 h-4 text-[#DB2777]" />
            <span>
              Boost Controller
              {pendingBoostRequestsCount > 0
                ? ` (${pendingBoostRequestsCount} Pending)`
                : activeBoostedCount > 0
                  ? ` (${activeBoostedCount})`
                  : ''}
            </span>
          </button>
        </div>
      </section>

      {/* GG MESSAGE Feed Demo Mode (ON / OFF) Toggle Card */}
      <section className="rounded-2xl border border-[#E9D5FF] bg-gradient-to-r from-[#FFF7FB] via-white to-[#F7F2FF] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#DB2777] to-[#7E22CE] flex items-center justify-center text-white shrink-0 shadow-sm">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-[#1F122B]">
                GG MESSAGE Feed · Demo Mode
              </h2>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-bold leading-none ${
                  demoEnabled
                    ? 'bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]'
                    : 'bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]'
                }`}
              >
                {demoEnabled ? 'ON' : 'OFF'}
              </span>
            </div>
            <p className="text-xs text-[#6B5B7B] mt-1 leading-relaxed">
              Controls {DEMO_TOTAL_COUNT.toLocaleString()} curated Indian demo profiles ({DEMO_MALE_COUNT} Male · {DEMO_FEMALE_COUNT} Female with unique photos), Feed posts, Stories &amp; friend suggestions without affecting real user accounts.
            </p>
            {demoError && (
              <p className="text-xs font-semibold text-[#BE123C] mt-1.5">
                {demoError}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          <span className="text-xs font-mono-num font-semibold text-[#5B4B6B]">
            {DEMO_TOTAL_COUNT.toLocaleString()} Profiles
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={demoEnabled}
            aria-label="Toggle GG MESSAGE Demo Mode"
            disabled={demoUpdating || isViewOnlyAdmin || !onToggleDemoMode}
            onClick={() => {
              if (!onToggleDemoMode) return;
              void onToggleDemoMode(!demoEnabled);
            }}
            className={`relative inline-flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
              demoEnabled
                ? 'bg-[#15803D] text-white hover:bg-[#166534] shadow-sm'
                : 'bg-[#1F122B] text-white hover:bg-[#3B264E] shadow-sm'
            }`}
          >
            <span
              className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                demoEnabled ? 'bg-white/30' : 'bg-white/20'
              }`}
            >
              <span
                className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
                  demoEnabled ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </span>
            <span>
              {demoUpdating
                ? 'Saving...'
                : demoEnabled
                  ? 'Demo ON'
                  : 'Demo OFF'}
            </span>
          </button>
        </div>
      </section>

      {/* Low Stock Alert Strip (only if real products are low) */}
      {summary.lowStockCount > 0 && (
        <div className="rounded-2xl border border-[#FBCFE8] bg-[#FFF1F6] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#9D174D] font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Low stock alert: <strong className="font-mono-num">{summary.lowStockCount}</strong>{' '}
              {summary.lowStockCount === 1 ? 'product needs' : 'products need'} restocking.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="text-xs font-semibold text-[#7E22CE] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
          >
            View Product Listing
          </button>
        </div>
      )}

      {/* 4 Live KPI Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#EFE2F5] bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-[#6B5B7B]">Today&apos;s Sales</div>
          <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#1F122B] mt-1">
            {formatCurrency(summary.todaySales, sym)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#EFE2F5] bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-[#6B5B7B]">Total Revenue</div>
          <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#7E22CE] mt-1">
            {formatCurrency(summary.totalRevenue, sym)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#EFE2F5] bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-[#6B5B7B]">Pending Payments</div>
          <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#DB2777] mt-1">
            {formatCurrency(summary.pendingDues, sym)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#EFE2F5] bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-[#6B5B7B]">Net Profit</div>
          <div
            className={`font-mono-num text-xl sm:text-2xl font-bold mt-1 ${
              summary.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#BE123C]'
            }`}
          >
            {formatCurrency(summary.netProfit, sym)}
          </div>
        </div>
      </section>

      {/* Visitor & Product Views Analytics Dashboard */}
      <section className="rounded-3xl border border-[#EFE2F5] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7E22CE] to-[#DB2777] flex items-center justify-center text-white shrink-0">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#1F122B]">
                Visitor &amp; Product Views
              </h2>
              <p className="text-xs text-[#6B5B7B]">
                Live storefront traffic &amp; product engagement ({visitorAnalytics.todayDateKey})
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-[#7E22CE] bg-[#FAF5FF] border border-[#E9D5FF] rounded-lg px-2.5 py-1 font-mono-num">
            {visitorAnalytics.dailyRows.length}{' '}
            {visitorAnalytics.dailyRows.length === 1 ? 'Day Tracked' : 'Days Tracked'}
          </span>
        </div>

        {/* a) Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FE] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#6B5B7B]">
              <span>Today&apos;s Guest Visitors</span>
              <Users className="w-3.5 h-3.5 text-[#DB2777] shrink-0" />
            </div>
            <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#1F122B] mt-1">
              {visitorAnalytics.todayGuestVisitors.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FE] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#6B5B7B]">
              <span>Today&apos;s Total Visitors</span>
              <UserCheck className="w-3.5 h-3.5 text-[#7E22CE] shrink-0" />
            </div>
            <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#7E22CE] mt-1">
              {visitorAnalytics.todayTotalVisitors.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FE] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#6B5B7B]">
              <span>Today&apos;s Product Views</span>
              <Eye className="w-3.5 h-3.5 text-[#DB2777] shrink-0" />
            </div>
            <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#DB2777] mt-1">
              {visitorAnalytics.todayProductViews.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FE] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#6B5B7B]">
              <span>All-Time Total Visitors</span>
              <Globe className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
            </div>
            <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#15803D] mt-1">
              {visitorAnalytics.allTimeTotalVisitors.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* b) Total Daily View List & c) Most Viewed Products List */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Daily View List (DD/MM/YYYY, newest first) */}
          <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FE]/70 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-[#EFE2F5] bg-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#7E22CE]" />
                <h3 className="text-sm font-bold text-[#1F122B]">
                  Total Daily View List
                </h3>
              </div>
              <span className="text-[11px] text-[#6B5B7B]">Newest First</span>
            </div>

            {visitorAnalytics.dailyRows.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6B5B7B]">
                No daily storefront visits recorded yet. Visits will appear here automatically.
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-[#F2E6F7]">
                <div className="grid grid-cols-4 gap-2 px-4 py-2 text-[11px] font-semibold text-[#6B5B7B] bg-[#FAF5FF] sticky top-0">
                  <span>Date</span>
                  <span className="text-right">Guest</span>
                  <span className="text-right">Total Visitors</span>
                  <span className="text-right">Product Views</span>
                </div>
                {visitorAnalytics.dailyRows.map((row) => {
                  const isToday = row.dateKey === visitorAnalytics.todayDateKey;
                  return (
                    <div
                      key={row.id || row.dateKey}
                      className={`grid grid-cols-4 gap-2 px-4 py-2.5 text-xs items-center ${
                        isToday ? 'bg-[#FFF5FA]' : 'bg-white'
                      }`}
                    >
                      <div className="font-mono-num font-semibold text-[#1F122B] flex items-center gap-1.5 min-w-0">
                        <span className="truncate">{row.dateKey}</span>
                        {isToday && (
                          <span className="text-[9px] font-bold uppercase text-[#DB2777] bg-[#FCE7F3] px-1.5 py-0.5 rounded shrink-0">
                            Today
                          </span>
                        )}
                      </div>
                      <span className="font-mono-num text-right font-semibold text-[#4A3B59]">
                        {Math.max(0, Number(row.guestVisitors) || 0).toLocaleString('en-IN')}
                      </span>
                      <span className="font-mono-num text-right font-bold text-[#7E22CE]">
                        {Math.max(0, Number(row.totalVisitors) || 0).toLocaleString('en-IN')}
                      </span>
                      <span className="font-mono-num text-right font-bold text-[#DB2777]">
                        {Math.max(0, Number(row.productViews) || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Most Viewed Products List */}
          <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FE]/70 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-[#EFE2F5] bg-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#DB2777]" />
                <h3 className="text-sm font-bold text-[#1F122B]">
                  Most Viewed Products
                </h3>
              </div>
              <span className="text-[11px] text-[#6B5B7B] font-mono-num">
                {visitorAnalytics.mostViewedProducts.length} Products
              </span>
            </div>

            {visitorAnalytics.mostViewedProducts.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6B5B7B]">
                No product views recorded yet. Product modal views will rank here automatically.
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-[#F2E6F7] bg-white">
                {visitorAnalytics.mostViewedProducts.map((item, idx) => (
                  <div
                    key={item.id || item.productId}
                    className="px-4 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="font-mono-num text-[11px] font-bold text-[#7E22CE] w-6 shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="w-10 h-10 rounded-lg border border-[#EFE2F5] bg-[#FAF5FF] overflow-hidden shrink-0 flex items-center justify-center">
                        {item.displayThumb ? (
                          <img
                            src={item.displayThumb}
                            alt={item.displayTitle}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-4 h-4 text-[#9D8BAE]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-[#1F122B] truncate">
                          {item.displayTitle}
                        </div>
                        <div className="text-[11px] text-[#6B5B7B] truncate">
                          {item.displayCategory}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-sm font-bold text-[#DB2777]">
                        {item.safeViews.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[10px] text-[#6B5B7B]">views</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 9 Colorful Feature Cards */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-[#1F122B]">Business Menu</h2>
          <span className="text-xs text-[#6B5B7B] font-mono-num">
            {clients.length} Clients · {products.length} Products · {invoices.length} Orders
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {menuCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.route}
                type="button"
                onClick={() => onNavigate(card.route)}
                className={`group text-left rounded-2xl border border-[#EFE2F5] bg-white p-5 transition-all hover:shadow-md ${card.borderHover} cursor-pointer flex flex-col justify-between gap-4 min-h-[144px]`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`w-11 h-11 rounded-xl bg-gradient-to-br ${card.accentBg} flex items-center justify-center text-white shrink-0`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className={`font-mono-num text-xs font-semibold ${card.accentText}`}>
                    {card.metric}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#1F122B] group-hover:text-[#7E22CE] transition-colors">
                      {card.title}
                    </h3>
                    <ArrowRight className="w-4 h-4 text-[#9D8BAE] group-hover:text-[#DB2777] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>
                  <p className="text-xs text-[#6B5B7B] mt-1 leading-relaxed">
                    {card.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
