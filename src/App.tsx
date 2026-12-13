import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  LifeBuoy,
  LogOut,
  Mail,
  Package,
  Settings,
  ShoppingBag,
  Users,
} from 'lucide-react';
import {
  auth,
  getRedirectResult,
  onAuthStateChanged,
  signOut,
} from './firebase';
import { type PluginListenerHandle } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { DEMO_TOTAL_COUNT } from './utils/ggDemoPool';
import { AdminLockView } from './components/AdminLockView';
import { ApkUpdateModal } from './components/ApkUpdateModal';
import { AppBackground } from './components/AppBackground';
import { BangladeshControlView } from './components/BangladeshControlView';
import { BoostControllerView } from './components/BoostControllerView';
import { ADMIN_CREST_PATH, BrandLogo } from './components/BrandLogo';
import { ClientBillView } from './components/ClientBillView';
import { ClientListView } from './components/ClientListView';
import { CustomerSellerContactsView } from './components/CustomerSellerContactsView';
import { DashboardView } from './components/DashboardView';
import { DeliveryTrackingView } from './components/DeliveryTrackingView';
import { HelpChatAdminView } from './components/HelpChatAdminView';
import { NewClientView } from './components/NewClientView';
import { OrderExchangesAdminView } from './components/OrderExchangesAdminView';
import { OrdersView } from './components/OrdersView';
import { PaymentHistoryView } from './components/PaymentHistoryView';
import { ProductsView } from './components/ProductsView';
import { ProfitLossView } from './components/ProfitLossView';
import { SalesReportView } from './components/SalesReportView';
import { SellerHubManageView } from './components/SellerHubManageView';
import { SettingsView } from './components/SettingsView';
import { SmartOffersMailView } from './components/SmartOffersMailView';
import { StartPortal } from './components/StartPortal';
import { SubscriptionsAdminView } from './components/SubscriptionsAdminView';
import { ViewPanelControlView } from './components/ViewPanelControlView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import {
  AdminAccountPermissions,
  AdminPanelControlConfig,
  AdminPaymentSettings,
  AppRoute,
  BangladeshConfig,
  BoostRequestStatus,
  BusinessSettings,
  Client,
  CustomerOrder,
  DeliveryStatus,
  DeliverySubscription,
  ExpenseRecord,
  HighlightConfig,
  HighlightRequestStatus,
  Invoice,
  OrderExchangeRequestStatus,
  OrderTrackingStatus,
  PaymentMethod,
  Product,
  ProductReview,
  SellerAccountStatus,
  SellerApprovalStatus,
  SellerFollowRecord,
  SellerPublicPaymentProfile,
  ViewPanelConfig,
  WorkspaceData,
} from './types/business';
import {
  getCachedCustomerProfile,
  getCustomerSessionId,
  getSellerSessionId,
  hydrateCustomerSessionStorage,
  hydrateDeviceGuestStorage,
  setAdminUnlockedStored,
  setCachedCustomerProfile,
  setCustomerSessionId,
} from './utils/adminAuth';
import {
  getAppMode,
  isAdminOnlyAppMode,
  isNativeCapacitorApp,
  isStandaloneGgMessageHost,
} from './utils/appMode';
import { api } from './utils/api';
import {
  checkForNativeApkUpdate,
  clearNativeUserSession,
  initCapacitorBackButtonListener,
  initCapacitorResumeOtaCheck,
  type NativeApkUpdateInfo,
  registerNativeBackHandler,
  requestStartupAppPermissions,
} from './utils/nativeAndroidBridge';
import {
  ALL_PRESET_PRODUCT_CATEGORIES,
  DEFAULT_ADMIN_PAYMENT_SETTINGS,
  DEFAULT_HIGHLIGHT_CONFIG,
  DEFAULT_VIEW_PANEL_CONFIG,
  createEmptyWorkspace,
  mergeAdminPaymentSettings,
  mergeBusinessSettings,
  resolveAdminAccountAccess,
} from './utils/calculations';
import { parseStorefrontUrl } from './utils/seo';

interface HistoryEntry {
  route: AppRoute;
  clientId: string | null;
}

export default function App() {
  const adminOnlyMode = isAdminOnlyAppMode();
  const standaloneMessageMode = isStandaloneGgMessageHost();
  const [loading, setLoading] = useState(true);
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceData>(createEmptyWorkspace);
  const [customerSettings, setCustomerSettings] = useState<BusinessSettings>(
    () => createEmptyWorkspace().settings
  );
  const [customerPaymentSettings, setCustomerPaymentSettings] =
    useState<AdminPaymentSettings>(() => ({ ...DEFAULT_ADMIN_PAYMENT_SETTINGS }));
  const [customerProducts, setCustomerProducts] = useState<Product[]>([]);
  const [approvedSellerIds, setApprovedSellerIds] = useState<string[]>([]);
  const [blockedSellerIds, setBlockedSellerIds] = useState<string[]>([]);
  const [sellersLoaded, setSellersLoaded] = useState<boolean>(false);
  const [storefrontCatalogSynced, setStorefrontCatalogSynced] = useState<boolean>(false);
  const [storefrontLoadError, setStorefrontLoadError] = useState<boolean>(false);
  const [storefrontRetryNonce, setStorefrontRetryNonce] = useState<number>(0);
  const [sellerPaymentProfiles, setSellerPaymentProfiles] = useState<
    Record<string, SellerPublicPaymentProfile>
  >({});
  const [highlightSeatUsage, setHighlightSeatUsage] = useState<
    Record<string, number>
  >({});
  const [customerSellerFollows, setCustomerSellerFollows] = useState<
    SellerFollowRecord[]
  >([]);
  const [customerProductReviews, setCustomerProductReviews] = useState<
    ProductReview[]
  >([]);
  const [isolatedCustomer, setIsolatedCustomer] = useState<Client | null>(() => {
    if (adminOnlyMode) return null;
    const initialId = getCustomerSessionId();
    return initialId ? getCachedCustomerProfile(initialId) : null;
  });
  const [customerSessionHydrated, setCustomerSessionHydrated] = useState<boolean>(
    () => adminOnlyMode
  );
  const [customerSessionVerified, setCustomerSessionVerified] = useState<boolean>(
    () => adminOnlyMode
  );
  const [isolatedCustomerOrders, setIsolatedCustomerOrders] = useState<CustomerOrder[]>([]);
  const [isolatedCustomerBills, setIsolatedCustomerBills] = useState<Invoice[]>([]);
  const [isolatedCustomerSubscriptions, setIsolatedCustomerSubscriptions] = useState<
    DeliverySubscription[]
  >([]);

  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(false);
  const [adminAuthChecked, setAdminAuthChecked] = useState<boolean>(() => !adminOnlyMode);
  const [adminDeniedMessage, setAdminDeniedMessage] = useState<string>('');

  // Enforce dynamic Firestore Admin Panel Control allowlist on mount & auth state changes
  useEffect(() => {
    if (!adminOnlyMode) return;
    let active = true;

    void getRedirectResult(auth).catch(() => undefined);

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (user) {
        try {
          const latestSettings = await api
            .fetchPublicSettingsOnly()
            .catch(() => mergeBusinessSettings());
          if (!active) return;
          const access = resolveAdminAccountAccess(
            user.email,
            latestSettings.adminPanelControl
          );
          if (access.allowed) {
            setWorkspace((prev) => ({
              ...prev,
              settings: latestSettings,
            }));
            setAdminDeniedMessage('');
            setAdminUnlockedStored(true);
            setAdminUnlocked(true);
            setAdminAuthChecked(true);
          } else {
            await signOut(auth).catch(() => undefined);
            if (!active) return;
            setAdminUnlockedStored(false);
            setAdminUnlocked(false);
            setWorkspace(createEmptyWorkspace());
            setWorkspaceLoaded(false);
            setAdminDeniedMessage(
              access.reason === 'disabled'
                ? 'Access Disabled: Your Gmail access is currently turned OFF by Master Admin.'
                : 'Access Denied: This Gmail is not in the authorized Admin Panel list.'
            );
            setAdminAuthChecked(true);
          }
        } catch {
          await signOut(auth).catch(() => undefined);
          if (!active) return;
          setAdminUnlockedStored(false);
          setAdminUnlocked(false);
          setWorkspace(createEmptyWorkspace());
          setWorkspaceLoaded(false);
          setAdminDeniedMessage('Access Denied: Could not verify Admin access.');
          setAdminAuthChecked(true);
        }
      } else {
        setAdminUnlockedStored(false);
        setAdminUnlocked(false);
        setWorkspace(createEmptyWorkspace());
        setWorkspaceLoaded(false);
        setAdminAuthChecked(true);
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, [adminOnlyMode]);

  // Real-time access revocation if Master Admin disables or deletes the signed-in Gmail
  useEffect(() => {
    if (!adminOnlyMode || !adminUnlocked || !workspaceLoaded) return;
    const access = resolveAdminAccountAccess(
      auth.currentUser?.email,
      workspace.settings.adminPanelControl
    );
    if (!access.allowed) {
      void signOut(auth).catch(() => undefined);
      setAdminUnlockedStored(false);
      setAdminUnlocked(false);
      setWorkspace(createEmptyWorkspace());
      setWorkspaceLoaded(false);
      setAdminDeniedMessage(
        access.reason === 'disabled'
          ? 'Access Disabled: Your Gmail access was turned OFF by Master Admin.'
          : 'Access Revoked: Your Gmail was removed from the Admin Panel list.'
      );
    }
  }, [
    adminOnlyMode,
    adminUnlocked,
    workspaceLoaded,
    workspace.settings.adminPanelControl,
  ]);

  const [customerSessionId, setCustomerSessionIdState] = useState<string | null>(() =>
    getCustomerSessionId()
  );
  const [sellerSessionId, setSellerSessionIdState] = useState<string | null>(() =>
    getSellerSessionId()
  );

  useEffect(() => {
    const syncSellerSession = () => {
      setSellerSessionIdState(getSellerSessionId());
    };
    window.addEventListener('gg-seller-session-changed', syncSellerSession);
    window.addEventListener('storage', syncSellerSession);
    return () => {
      window.removeEventListener('gg-seller-session-changed', syncSellerSession);
      window.removeEventListener('storage', syncSellerSession);
    };
  }, []);

  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const routeRef = useRef<AppRoute>('dashboard');
  const selectedClientIdRef = useRef<string | null>(null);
  const adminDepthRef = useRef(0);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [billClientId, setBillClientId] = useState<string | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [directMailTarget, setDirectMailTarget] = useState<{
    email: string;
    name: string;
    clientId?: string;
    nonce: number;
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [demoEnabled, setDemoEnabled] = useState<boolean>(() =>
    api.getCachedDemoModeConfig().demoEnabled
  );
  const [demoUpdating, setDemoUpdating] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [exitPromptToast, setExitPromptToast] = useState<string | null>(null);
  const [apkUpdateInfo, setApkUpdateInfo] = useState<NativeApkUpdateInfo | null>(null);
  const [showEntrySplash, setShowEntrySplash] = useState<boolean>(() => {
    if (!standaloneMessageMode || typeof window === 'undefined') return false;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('ggCallId') || params.get('accept_call')) return false;
    } catch {
      // ignore URL parse error
    }
    return true;
  });
  const [entrySplashFading, setEntrySplashFading] = useState(false);

  const customerSessionChecking =
    !adminOnlyMode && (!customerSessionHydrated || !customerSessionVerified);

  useEffect(() => {
    if (!showEntrySplash) return undefined;
    const dismissNow = () => {
      setEntrySplashFading(true);
      setShowEntrySplash(false);
    };
    window.addEventListener('gg-native-call-intent', dismissNow, { once: true });
    if (loading || customerSessionChecking) {
      return () => {
        window.removeEventListener('gg-native-call-intent', dismissNow);
      };
    }
    const fadeTimer = window.setTimeout(() => {
      setEntrySplashFading(true);
    }, 360);
    const hideTimer = window.setTimeout(() => {
      setShowEntrySplash(false);
    }, 560);
    return () => {
      window.removeEventListener('gg-native-call-intent', dismissNow);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [showEntrySplash, loading, customerSessionChecking]);

  useEffect(() => {
    if (adminOnlyMode) {
      void hydrateDeviceGuestStorage();
      return;
    }

    let active = true;
    const restorePersistedSession = async () => {
      try {
        const { sessionId: restoredId, profile: restoredProfile } =
          await hydrateCustomerSessionStorage();
        if (!active) return;

        if (restoredId) {
          if (restoredProfile) {
            setIsolatedCustomer((prev) => prev || restoredProfile);
          }
          setCustomerSessionIdState((prev) => prev || restoredId);
          setCustomerSessionHydrated(true);
          return;
        }

        await getRedirectResult(auth).catch(() => null);
        if (!active) return;

        const currentUser = await new Promise<import('./firebase').FirebaseAuthUser | null>(
          (resolve) => {
            if (auth.currentUser) {
              resolve(auth.currentUser);
              return;
            }
            let done = false;
            let unsub: (() => void) | undefined;
            const finish = (u: import('./firebase').FirebaseAuthUser | null) => {
              if (done) return;
              done = true;
              window.clearTimeout(timer);
              unsub?.();
              resolve(u);
            };
            const timer = window.setTimeout(() => finish(auth.currentUser), 1200);
            unsub = onAuthStateChanged(auth, (u) => finish(u));
          }
        );
        if (!active) return;

        if (currentUser?.uid) {
          try {
            const resolved = await api.resolveGoogleCustomerAccount({
              uid: currentUser.uid,
              email: currentUser.email,
              displayName: currentUser.displayName,
              photoURL: currentUser.photoURL,
            });
            if (!active) return;
            if (!resolved.needsOnboarding && resolved.client) {
              setIsolatedCustomer(resolved.client);
              setCustomerSessionId(resolved.client.id);
              setCachedCustomerProfile(resolved.client);
              setCustomerSessionIdState(resolved.client.id);
              setCustomerSessionVerified(true);
              setCustomerSessionHydrated(true);
              return;
            }
          } catch {
            // ignore transient Google lookup error during startup restore
          }
        }

        if (active) {
          setCustomerSessionVerified(true);
          setCustomerSessionHydrated(true);
        }
      } catch {
        if (active) {
          setCustomerSessionVerified(true);
          setCustomerSessionHydrated(true);
        }
      }
    };

    void restorePersistedSession();
    return () => {
      active = false;
    };
  }, [adminOnlyMode]);

  useEffect(() => {
    const cleanupBack = initCapacitorBackButtonListener((msg) => {
      setExitPromptToast(msg);
      window.setTimeout(() => {
        setExitPromptToast((prev) => (prev === msg ? null : prev));
      }, 2000);
    });
    const cleanupOta = initCapacitorResumeOtaCheck();
    return () => {
      cleanupBack();
      cleanupOta();
    };
  }, []);

  // Native GG MESSAGE APK update notification (strictly native Capacitor only, never false-positives offline or on latest)
  useEffect(() => {
    if (adminOnlyMode || !isNativeCapacitorApp()) return;
    if (!standaloneMessageMode && getAppMode() !== 'message') return;

    const DISMISSED_APK_VERSION_KEY = 'gg_dismissed_apk_update_version';
    let cancelled = false;
    let lastCheckMs = 0;
    let resumeListener: PluginListenerHandle | null = null;

    const runApkUpdateCheck = async () => {
      if (cancelled) return;
      const now = Date.now();
      if (lastCheckMs > 0 && now - lastCheckMs < 60_000) return;
      lastCheckMs = now;

      const info = await checkForNativeApkUpdate();
      if (cancelled || !info) return;

      if (!info.forceUpdate) {
        try {
          const dismissedCode = Number.parseInt(
            window.localStorage.getItem(DISMISSED_APK_VERSION_KEY) || '0',
            10
          );
          if (dismissedCode >= info.latestVersionCode) {
            return;
          }
        } catch {
          // ignore storage restriction
        }
      }

      setApkUpdateInfo(info);
    };

    const initialTimer = window.setTimeout(() => {
      void runApkUpdateCheck();
    }, 1800);

    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void runApkUpdateCheck();
      }
    })
      .then((handle) => {
        if (cancelled) {
          void handle.remove();
        } else {
          resumeListener = handle;
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      if (resumeListener) {
        void resumeListener.remove().catch(() => undefined);
      }
    };
  }, [adminOnlyMode, standaloneMessageMode]);

  // Upfront startup permissions: request Notifications & Contacts ONLY (never Camera/Mic on startup)
  useEffect(() => {
    if (adminOnlyMode) return;
    if (!isNativeCapacitorApp() && !standaloneMessageMode) return;

    const STARTUP_PERM_KEY = 'gg_startup_perms_requested_v1';
    try {
      if (window.localStorage.getItem(STARTUP_PERM_KEY) === '1') {
        return;
      }
      window.localStorage.setItem(STARTUP_PERM_KEY, '1');
    } catch {
      // continue even if storage is restricted
    }

    const timer = window.setTimeout(() => {
      if (isNativeCapacitorApp()) {
        void requestStartupAppPermissions();
      } else if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'default'
      ) {
        void Notification.requestPermission().catch(() => undefined);
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [adminOnlyMode, standaloneMessageMode]);

  useEffect(() => {
    routeRef.current = route;
    selectedClientIdRef.current = selectedClientId;
  }, [route, selectedClientId]);

  // Ensure Admin Mode or Standalone GG MESSAGE host sets appropriate document metadata
  useEffect(() => {
    if (adminOnlyMode) {
      document.title = 'GG Admin Panel - Glamour Galleria';
      let robotsMeta = document.head.querySelector<HTMLMetaElement>(
        'meta[name="robots"]'
      );
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.setAttribute('name', 'robots');
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.setAttribute('content', 'noindex, nofollow');
      return;
    }

    if (standaloneMessageMode) {
      document.title = 'GG MESSAGE - Glamour Galleria';
      const manifestLink = document.head.querySelector<HTMLLinkElement>('link[rel="manifest"]');
      if (manifestLink) {
        manifestLink.href = '/manifest-message.json';
      }
      const iconLinks = document.head.querySelectorAll<HTMLLinkElement>('link[rel="icon"]');
      iconLinks.forEach((link) => {
        link.href = '/gg-message-192x192.png';
        link.type = 'image/png';
      });
      const appleIcon = document.head.querySelector<HTMLLinkElement>(
        'link[rel="apple-touch-icon"]'
      );
      if (appleIcon) {
        appleIcon.href = '/gg-message-apple-touch-icon.png';
      }
      const themeMeta = document.head.querySelector<HTMLMetaElement>(
        'meta[name="theme-color"]'
      );
      if (themeMeta) {
        themeMeta.setAttribute('content', '#0F4C5C');
      }
      const appleTitleMeta = document.head.querySelector<HTMLMetaElement>(
        'meta[name="apple-mobile-web-app-title"]'
      );
      if (appleTitleMeta) {
        appleTitleMeta.setAttribute('content', 'GG MESSAGE');
      }
    }
  }, [adminOnlyMode, standaloneMessageMode]);

  // Seed { view: 'home', path: '/' } before { view: 'product', productId } immediately on direct shared link entry
  useEffect(() => {
    if (adminOnlyMode || standaloneMessageMode) return;
    try {
      const existing = window.history.state as { ggType?: string } | null;
      if (
        existing?.ggType === 'customer-state' ||
        existing?.ggType === 'seller-sub' ||
        existing?.ggType === 'products-sub'
      ) {
        return;
      }
      const parsedEntry = parseStorefrontUrl(
        window.location.href,
        ALL_PRESET_PRODUCT_CATEGORIES
      );
      const productId = parsedEntry.extractedId || parsedEntry.productKey;
      if (!productId) return;

      const currUrl =
        window.location.pathname + window.location.search + window.location.hash;
      const baseHomeSnap = {
        ggType: 'customer-state',
        view: 'home',
        path: '/',
        portalView: 'shop',
        viewingSellerId: null,
        accountTab: 'cart',
        selectedProductId: null,
        modalStep: 'detail',
        authModalOpen: false,
        activeSheet: null,
      };
      const productSnap = {
        ggType: 'customer-state',
        view: 'product',
        productId,
        portalView: 'shop',
        viewingSellerId: null,
        accountTab: 'cart',
        selectedProductId: productId,
        modalStep: 'detail',
        authModalOpen: false,
        activeSheet: null,
      };
      window.history.replaceState(baseHomeSnap, '', '/');
      window.history.pushState(productSnap, '', currUrl);
    } catch {
      // ignore history errors
    }
  }, [adminOnlyMode, standaloneMessageMode]);

  // Mobile hardware / browser Back button navigation across Admin Panel routes
  useEffect(() => {
    if (!adminOnlyMode || !adminUnlocked) return;

    try {
      const curr = window.history.state as { ggType?: string } | null;
      if (curr?.ggType !== 'admin-route' && curr?.ggType !== 'products-sub' && curr?.ggType !== 'contacts-sub') {
        window.history.replaceState(
          {
            ggType: 'admin-route',
            route: routeRef.current,
            clientId: selectedClientIdRef.current,
          },
          ''
        );
      }
    } catch {
      // ignore history errors
    }

    const handlePopState = (e: PopStateEvent) => {
      const state = e.state as {
        ggType?: string;
        route?: AppRoute;
        clientId?: string | null;
      } | null;

      if (state?.ggType === 'products-sub' || state?.ggType === 'contacts-sub') {
        return;
      }

      if (state?.ggType === 'admin-route') {
        const targetRoute = state.route || 'dashboard';
        const targetClientId = state.clientId ?? null;
        if (
          targetRoute === routeRef.current &&
          targetClientId === selectedClientIdRef.current
        ) {
          // Returning from a child sub-view (e.g. ProductsView Detail/Edit) onto this same admin route
          return;
        }
        adminDepthRef.current = Math.max(0, adminDepthRef.current - 1);
        setDirectMailTarget(null);
        setSelectedClientId(targetClientId);
        setRoute(targetRoute);
        setHistory((h) => (h.length > 0 ? h.slice(0, -1) : h));
        return;
      }

      if (routeRef.current !== 'dashboard' || selectedClientIdRef.current !== null) {
        adminDepthRef.current = 0;
        setDirectMailTarget(null);
        setSelectedClientId(null);
        setRoute('dashboard');
        setHistory([]);
        try {
          window.history.replaceState(
            { ggType: 'admin-route', route: 'dashboard', clientId: null },
            ''
          );
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    const unregisterNativeBack = registerNativeBackHandler(() => {
      if (adminDepthRef.current > 0) {
        window.history.back();
        return true;
      }
      if (routeRef.current !== 'dashboard' || selectedClientIdRef.current !== null) {
        adminDepthRef.current = 0;
        setDirectMailTarget(null);
        setSelectedClientId(null);
        setRoute('dashboard');
        setHistory([]);
        return true;
      }
      return false;
    });
    return () => {
      unregisterNativeBack();
      window.removeEventListener('popstate', handlePopState);
    };
  }, [adminOnlyMode, adminUnlocked]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  }, []);

  // Load from Cloud Firestore and keep synced in real time
  // Admin Mode loads full workspace ONLY after verified Google Admin unlock; otherwise only lightweight public branding for the lock screen
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    if (adminOnlyMode) {
      if (!adminAuthChecked) return;

      if (!adminUnlocked) {
        api
          .fetchPublicSettingsOnly()
          .then((settings) => {
            if (!active) return;
            setWorkspace((prev) => ({
              ...createEmptyWorkspace(),
              settings,
              paymentSettings: prev.paymentSettings,
            }));
          })
          .finally(() => {
            if (active) setLoading(false);
          });
        return () => {
          active = false;
        };
      }

      setLoading(true);
      const unsubDemoConfig = api.subscribeDemoModeConfig(
        (cfg) => {
          if (!active) return;
          setDemoEnabled(cfg.demoEnabled);
          setDemoError(null);
        },
        () => {
          if (active) {
            setDemoError('Could not sync Demo Mode status.');
          }
        }
      );
      api
        .fetchWorkspace()
        .then((data) => {
          if (!active) return;
          setWorkspace(data);
          setWorkspaceLoaded(true);
          unsubscribe = api.subscribeWorkspace(
            (updater) => {
              if (active) setWorkspace(updater);
            },
            (err) => {
              const msg = err.message || '';
              if (
                msg.includes('permission-denied') ||
                msg.includes('Missing or insufficient permissions')
              ) {
                showToast('Firestore permission denied. Check Firestore Rules in Firebase Console.');
              }
            }
          );
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : '';
          if (
            msg.includes('permission-denied') ||
            msg.includes('Missing or insufficient permissions')
          ) {
            showToast('Firestore permission denied. Update Firestore Rules in Firebase Console.');
          } else {
            showToast('Could not connect to Cloud Firestore. Please refresh.');
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
        unsubDemoConfig();
        if (unsubscribe) unsubscribe();
      };
    } else if (standaloneMessageMode) {
      // Standalone GG MESSAGE host (message.glamourgalleria.top): load lightweight branding without blocking on storefront catalog
      setLoading(false);
      api
        .fetchPublicSettingsOnly()
        .then((nextSettings) => {
          if (active) setCustomerSettings(nextSettings);
        })
        .catch(() => undefined);
    } else {
      let realtimeProductsArrived = false;
      let realtimeSettingsArrived = false;
      setStorefrontLoadError(false);

      unsubscribe = api.subscribeCustomerStorefront(
        (nextSettings) => {
          if (!active) return;
          realtimeSettingsArrived = true;
          setCustomerSettings(nextSettings);
        },
        (nextPaymentSettings) => {
          if (active) setCustomerPaymentSettings(nextPaymentSettings);
        },
        (nextProducts) => {
          if (!active) return;
          realtimeProductsArrived = true;
          setCustomerProducts(nextProducts);
          setStorefrontCatalogSynced(true);
          setStorefrontLoadError(false);
          setWorkspaceLoaded(true);
          setLoading(false);
        },
        (nextApprovedIds) => {
          if (active) setApprovedSellerIds(nextApprovedIds);
        },
        (nextProfiles) => {
          if (active) setSellerPaymentProfiles(nextProfiles);
        },
        (nextSeatUsage) => {
          if (active) setHighlightSeatUsage(nextSeatUsage);
        },
        (err) => {
          if (!active) return;
          const msg = err.message || '';
          if (
            msg.includes('permission-denied') ||
            msg.includes('Missing or insufficient permissions')
          ) {
            showToast('Firestore permission denied. Check Firestore Rules in Firebase Console.');
          }
          setStorefrontLoadError(true);
          setLoading(false);
        },
        (nextFollows) => {
          if (active) setCustomerSellerFollows(nextFollows);
        },
        (nextReviews) => {
          if (active) setCustomerProductReviews(nextReviews);
        },
        (sellerState) => {
          if (!active) return;
          setApprovedSellerIds(sellerState.approvedSellerIds);
          setBlockedSellerIds(sellerState.blockedSellerIds);
          setSellerPaymentProfiles(sellerState.sellerPaymentProfiles);
          setSellersLoaded(sellerState.loaded);
        }
      );

      api
        .fetchCustomerStorefront()
        .then((data) => {
          if (!active) return;
          if (!realtimeSettingsArrived) {
            setCustomerSettings(data.settings);
            setCustomerPaymentSettings(data.paymentSettings);
          }
          if (!realtimeProductsArrived && data.productsLoaded) {
            setCustomerProducts(data.products);
            setStorefrontCatalogSynced(true);
            setStorefrontLoadError(false);
            setWorkspaceLoaded(true);
          } else if (!realtimeProductsArrived && !data.productsLoaded) {
            setStorefrontLoadError(true);
          }
          if (data.sellersLoaded) {
            setApprovedSellerIds(data.approvedSellerIds);
            setBlockedSellerIds(data.blockedSellerIds);
            setSellerPaymentProfiles(data.sellerPaymentProfiles);
            setSellersLoaded(true);
          }
          setHighlightSeatUsage(data.highlightSeatUsage);
          setCustomerSellerFollows(data.sellerFollows);
          setCustomerProductReviews(data.productReviews);
        })
        .catch((err) => {
          if (!active) return;
          const msg = err instanceof Error ? err.message : '';
          if (
            msg.includes('permission-denied') ||
            msg.includes('Missing or insufficient permissions')
          ) {
            showToast('Firestore permission denied. Update Firestore Rules in Firebase Console.');
          }
          if (!realtimeProductsArrived) {
            setStorefrontLoadError(true);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      const handleOnlineReconnect = () => {
        if (active && !realtimeProductsArrived) {
          setStorefrontRetryNonce((n) => n + 1);
        }
      };
      window.addEventListener('online', handleOnlineReconnect);

      return () => {
        active = false;
        window.removeEventListener('online', handleOnlineReconnect);
        if (unsubscribe) unsubscribe();
      };
    }

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, [adminOnlyMode, standaloneMessageMode, adminAuthChecked, adminUnlocked, showToast, storefrontRetryNonce]);

  // In Customer Mode, subscribe ONLY to the logged-in customer's own client record, orders, and bills
  useEffect(() => {
    if (adminOnlyMode || !customerSessionHydrated) return;
    if (!customerSessionId) {
      setIsolatedCustomer(null);
      setIsolatedCustomerOrders([]);
      setIsolatedCustomerBills([]);
      setIsolatedCustomerSubscriptions([]);
      setCustomerSessionVerified(true);
      return;
    }

    let active = true;
    let firstEmissionDone = false;
    const hasCachedSnapshot = Boolean(getCachedCustomerProfile(customerSessionId));
    const fallbackMs =
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? 150
        : hasCachedSnapshot
          ? 1800
          : 5000;
    const verifyTimeout = window.setTimeout(() => {
      if (active && !firstEmissionDone) {
        setCustomerSessionVerified(true);
      }
    }, fallbackMs);

    const unsubscribe = api.subscribeCustomerAccount(
      customerSessionId,
      (client) => {
        if (!active) return;
        firstEmissionDone = true;
        window.clearTimeout(verifyTimeout);
        if (!client) {
          setIsolatedCustomer(null);
          setIsolatedCustomerOrders([]);
          setIsolatedCustomerBills([]);
          setIsolatedCustomerSubscriptions([]);
          setCustomerSessionId(null);
          setCustomerSessionIdState(null);
          setCustomerSessionVerified(true);
          return;
        }
        setIsolatedCustomer(client);
        setCachedCustomerProfile(client);
        setCustomerSessionVerified(true);
      },
      (orders) => {
        if (active) setIsolatedCustomerOrders(orders);
      },
      (bills) => {
        if (active) setIsolatedCustomerBills(bills);
      },
      () => {
        // Preserve cached session if offline/transient error prevents Firestore snapshot
        if (active) {
          firstEmissionDone = true;
          window.clearTimeout(verifyTimeout);
          setCustomerSessionVerified(true);
        }
      }
    );

    const unsubSubscriptions = api.subscribeCustomerSubscriptions(
      customerSessionId,
      (subs) => {
        if (active) setIsolatedCustomerSubscriptions(subs);
      },
      () => {
        // ignore transient snapshot errors
      }
    );

    return () => {
      active = false;
      window.clearTimeout(verifyTimeout);
      unsubscribe();
      unsubSubscriptions();
    };
  }, [adminOnlyMode, customerSessionId, customerSessionHydrated]);

  const navigateTo = useCallback(
    (
      nextRoute: AppRoute,
      options?: {
        clientId?: string | null;
        editClient?: Client | null;
        forBillClientId?: string | null;
        editInvoice?: Invoice | null;
      }
    ) => {
      const nextClientId =
        options?.clientId !== undefined ? options.clientId : null;

      if (route !== nextRoute || selectedClientId !== nextClientId) {
        setHistory((prev) => [
          ...prev.slice(-24),
          { route, clientId: selectedClientId },
        ]);
        if (adminOnlyMode && adminUnlocked) {
          try {
            window.history.pushState(
              {
                ggType: 'admin-route',
                route: nextRoute,
                clientId: nextClientId,
              },
              ''
            );
            adminDepthRef.current += 1;
          } catch {
            // ignore history errors
          }
        }
      }

      if (options?.editClient !== undefined) {
        setEditingClient(options.editClient);
      } else if (nextRoute === 'new-client') {
        setEditingClient(null);
      }

      if (options?.forBillClientId !== undefined) {
        setBillClientId(options.forBillClientId);
      } else if (nextRoute === 'client-bill' && options?.editInvoice === undefined) {
        setBillClientId(null);
      }

      if (options?.editInvoice !== undefined) {
        setEditingInvoice(options.editInvoice);
      } else if (nextRoute === 'client-bill') {
        setEditingInvoice(null);
      }

      if (nextRoute !== 'smart-offers-mail') {
        setDirectMailTarget(null);
      }

      setSelectedClientId(nextClientId);
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [route, selectedClientId, adminOnlyMode, adminUnlocked]
  );

  const goBack = useCallback(() => {
    setDirectMailTarget(null);
    if (adminOnlyMode && adminUnlocked && adminDepthRef.current > 0) {
      window.history.back();
      return;
    }
    if (history.length > 0) {
      const prev = history[history.length - 1];
      setHistory((h) => h.slice(0, -1));
      setSelectedClientId(prev.clientId);
      setRoute(prev.route);
      return;
    }
    setSelectedClientId(null);
    setRoute('dashboard');
  }, [history, adminOnlyMode, adminUnlocked]);

  const currentAdminEmail = auth.currentUser?.email || '';
  const currentAdminAccess = useMemo(
    () =>
      resolveAdminAccountAccess(
        currentAdminEmail,
        workspace.settings.adminPanelControl
      ),
    [currentAdminEmail, workspace.settings.adminPanelControl]
  );
  const isMasterAdmin = currentAdminAccess.isMaster;
  const isViewOnlyAdmin =
    !isMasterAdmin && Boolean(currentAdminAccess.permissions.viewOnly);

  const assertAdminPermission = useCallback(
    (
      permKey?: Exclude<keyof AdminAccountPermissions, 'viewOnly'>,
      opts?: { requireDelete?: boolean; requireMaster?: boolean; label?: string }
    ) => {
      if (!adminOnlyMode) return;
      if (opts?.requireMaster && !isMasterAdmin) {
        const msg =
          'Only Master Admin (Rahulhaldar.in@gmail.com) can modify Admin Panel Control.';
        showToast(msg);
        throw new Error(msg);
      }
      if (isViewOnlyAdmin) {
        const msg =
          'View-Only Mode: Your account can browse but cannot make changes.';
        showToast(msg);
        throw new Error(msg);
      }
      if (
        !isMasterAdmin &&
        opts?.requireDelete &&
        !currentAdminAccess.permissions.allowDelete
      ) {
        const msg = 'Delete permission is not enabled for your Admin account.';
        showToast(msg);
        throw new Error(msg);
      }
      if (!isMasterAdmin && permKey && !currentAdminAccess.permissions[permKey]) {
        const msg = `Permission denied${opts?.label ? ` for ${opts.label}` : ''}. Contact Master Admin.`;
        showToast(msg);
        throw new Error(msg);
      }
    },
    [
      adminOnlyMode,
      isMasterAdmin,
      isViewOnlyAdmin,
      currentAdminAccess,
      showToast,
    ]
  );

  // CRUD HANDLERS
  const handleSaveClient = async (
    payload: Omit<Client, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
    andCreateBill?: boolean
  ) => {
    assertAdminPermission('manageClientsAndBilling', { label: 'Clients' });
    if (existingId) {
      const updated = await api.updateClient(existingId, payload);
      setWorkspace((prev) => ({
        ...prev,
        clients: prev.clients.map((c) => (c.id === updated.id ? updated : c)),
      }));
      showToast('Customer details updated.');
      navigateTo('client-list', { clientId: updated.id });
      return;
    }

    const created = await api.createClient(payload);
    setWorkspace((prev) => ({
      ...prev,
      clients: [created, ...prev.clients],
    }));
    showToast('New customer saved.');
    if (andCreateBill) {
      navigateTo('client-bill', { forBillClientId: created.id, editInvoice: null });
    } else {
      navigateTo('client-list', { clientId: created.id });
    }
  };

  const handleDeleteClient = async (id: string) => {
    assertAdminPermission('manageClientsAndBilling', {
      requireDelete: true,
      label: 'Delete Client',
    });
    await api.deleteClient(id);
    setWorkspace((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== id),
    }));
    showToast('Customer deleted.');
  };

  const handleSaveClientPassword = async (clientId: string, newPassword: string) => {
    assertAdminPermission('manageClientsAndBilling', { label: 'Client Password' });
    const updated = await api.setClientPassword(clientId, newPassword);
    setWorkspace((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === updated.id ? updated : c)),
    }));
    showToast(`Password updated for ${updated.name}.`);
  };

  const handleSaveProduct = async (
    payload: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
    expectedSellerId?: string
  ) => {
    assertAdminPermission(
      routeRef.current === 'seller-hub-manage' ||
        routeRef.current === 'seller-products'
        ? 'manageSellerHub'
        : 'manageProducts',
      { label: 'Products' }
    );
    if (existingId) {
      const updated = await api.updateProduct(existingId, payload, expectedSellerId);
      if (adminOnlyMode) {
        setWorkspace((prev) => ({
          ...prev,
          products: prev.products.map((p) => (p.id === updated.id ? updated : p)),
        }));
      } else {
        setCustomerProducts((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p))
        );
      }
      showToast('Product updated.');
      return;
    }
    const created = await api.createProduct(payload);
    if (adminOnlyMode) {
      setWorkspace((prev) => ({
        ...prev,
        products: [created, ...prev.products],
      }));
    } else {
      setCustomerProducts((prev) => [created, ...prev]);
    }
    showToast('Product added to catalog.');
  };

  const handleDeleteProduct = async (id: string, expectedSellerId?: string) => {
    assertAdminPermission(
      routeRef.current === 'seller-hub-manage' ||
        routeRef.current === 'seller-products'
        ? 'manageSellerHub'
        : 'manageProducts',
      { requireDelete: true, label: 'Delete Product' }
    );
    await api.deleteProduct(id, expectedSellerId);
    if (adminOnlyMode) {
      setWorkspace((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== id),
      }));
    } else {
      setCustomerProducts((prev) => prev.filter((p) => p.id !== id));
    }
    showToast('Product removed.');
  };

  const handleUpdateProductBoost = async (
    productId: string,
    payload: {
      boosted: boolean;
      boostPercentage?: number;
      boostLevel?: number;
      boostExpiresAt?: string;
      boostSource?: 'admin' | 'seller';
    }
  ) => {
    assertAdminPermission('manageSellerHub', { label: 'Product Boost' });
    const updated = await api.updateProductBoost(productId, payload);
    setWorkspace((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === updated.id ? updated : p)),
    }));
    showToast(
      updated.boosted
        ? `Boost activated for ${updated.name} (${updated.boostPercentage || 50}%).`
        : `Boost turned off for ${updated.name}.`
    );
  };

  const handleSaveInvoice = async (
    payload: Partial<Invoice>,
    existingId?: string
  ): Promise<Invoice> => {
    assertAdminPermission('manageClientsAndBilling', { label: 'Billing / Invoice' });
    if (existingId) {
      const res = await api.updateInvoice(existingId, payload);
      setWorkspace((prev) => ({
        ...prev,
        invoices: prev.invoices.map((i) =>
          i.id === res.invoice.id ? res.invoice : i
        ),
        products: res.products,
        payments: res.payments,
      }));
      showToast(`Invoice ${res.invoice.invoiceNumber} updated.`);
      return res.invoice;
    }

    const res = await api.createInvoice(payload);
    setWorkspace((prev) => ({
      ...prev,
      invoices: [res.invoice, ...prev.invoices],
      products: res.products,
      payments: res.payment ? [res.payment, ...prev.payments] : prev.payments,
    }));
    showToast(`Invoice ${res.invoice.invoiceNumber} saved.`);
    return res.invoice;
  };

  const handleDeleteInvoice = async (id: string) => {
    assertAdminPermission('manageClientsAndBilling', {
      requireDelete: true,
      label: 'Delete Invoice',
    });
    const res = await api.deleteInvoice(id);
    setWorkspace((prev) => ({
      ...prev,
      invoices: prev.invoices.filter((i) => i.id !== id),
      payments: prev.payments.filter((p) => p.invoiceId !== id),
      products: res.products,
    }));
    showToast('Invoice deleted and stock restored.');
  };

  const handleRecordPayment = async (payload: {
    invoiceId: string;
    amountPaid: number;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    note: string;
  }) => {
    assertAdminPermission('manageClientsAndBilling', { label: 'Payment Record' });
    const res = await api.createPayment(payload);
    setWorkspace((prev) => ({
      ...prev,
      payments: [res.payment, ...prev.payments],
      invoices: prev.invoices.map((i) =>
        i.id === res.invoice.id ? res.invoice : i
      ),
    }));
    showToast('Payment recorded.');
  };

  const handleDeletePayment = async (id: string) => {
    assertAdminPermission('manageClientsAndBilling', {
      requireDelete: true,
      label: 'Delete Payment',
    });
    const res = await api.deletePayment(id);
    setWorkspace((prev) => ({
      ...prev,
      payments: prev.payments.filter((p) => p.id !== id),
      invoices: res.invoice
        ? prev.invoices.map((i) => (i.id === res.invoice!.id ? res.invoice! : i))
        : prev.invoices,
    }));
    showToast('Payment entry removed.');
  };

  const handleUpdateDelivery = async (
    invoiceId: string,
    payload: {
      courierName: string;
      trackingNumber: string;
      deliveryStatus: DeliveryStatus;
    }
  ) => {
    assertAdminPermission('manageOrders', { label: 'Delivery Tracking' });
    const updated = await api.updateDelivery(invoiceId, payload);
    setWorkspace((prev) => ({
      ...prev,
      invoices: prev.invoices.map((i) => (i.id === updated.id ? updated : i)),
    }));
    showToast(`Delivery status set to ${updated.deliveryStatus}.`);
  };

  const handleAddExpense = async (
    payload: Omit<ExpenseRecord, 'id' | 'createdAt'>
  ) => {
    assertAdminPermission('manageClientsAndBilling', { label: 'Expenses' });
    const created = await api.createExpense(payload);
    setWorkspace((prev) => ({
      ...prev,
      expenses: [created, ...prev.expenses],
    }));
    showToast('Expense added.');
  };

  const handleDeleteExpense = async (id: string) => {
    assertAdminPermission('manageClientsAndBilling', {
      requireDelete: true,
      label: 'Delete Expense',
    });
    await api.deleteExpense(id);
    setWorkspace((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
    showToast('Expense deleted.');
  };

  const handleSaveSettings = async (next: BusinessSettings) => {
    assertAdminPermission('manageStoreControls', { label: 'Settings' });
    const merged: BusinessSettings = {
      ...next,
      viewPanel: next.viewPanel ?? workspace.settings.viewPanel,
      highlightConfig: next.highlightConfig ?? workspace.settings.highlightConfig,
      bangladeshConfig: next.bangladeshConfig ?? workspace.settings.bangladeshConfig,
      sellerHubEnabled:
        next.sellerHubEnabled ?? workspace.settings.sellerHubEnabled,
      adminPanelControl: workspace.settings.adminPanelControl,
      googleSheetsWebhookUrl:
        next.googleSheetsWebhookUrl ?? workspace.settings.googleSheetsWebhookUrl,
      lastAdminOtpVerifiedAt:
        next.lastAdminOtpVerifiedAt ?? workspace.settings.lastAdminOtpVerifiedAt,
    };
    const saved = await api.updateSettings(merged);
    setWorkspace((prev) => ({
      ...prev,
      settings: saved,
      paymentSettings: mergeAdminPaymentSettings(prev.paymentSettings, saved),
    }));
    showToast('Settings saved.');
  };

  const handleSaveAdminPanelControl = async (
    nextControl: AdminPanelControlConfig
  ) => {
    assertAdminPermission(undefined, {
      requireMaster: true,
      label: 'Admin Panel Control',
    });
    const saved = await api.updateAdminPanelControl(
      nextControl,
      auth.currentUser?.email
    );
    setWorkspace((prev) => ({ ...prev, settings: saved }));
    showToast('Admin Panel Control updated.');
  };

  const handleToggleSellerHub = async (enabled: boolean) => {
    assertAdminPermission('manageSellerHub', { label: 'Seller Hub Toggle' });
    const saved = await api.updateSellerHubEnabled(enabled);
    setWorkspace((prev) => ({ ...prev, settings: saved }));
    showToast(
      enabled
        ? 'Seller Hub enabled for customers.'
        : 'Seller Hub disabled (customers see Not Available).'
    );
  };

  const handleSavePaymentSettings = async (next: AdminPaymentSettings) => {
    assertAdminPermission('manageStoreControls', { label: 'Payment System' });
    const res = await api.updatePaymentSettings(next);
    setWorkspace((prev) => ({
      ...prev,
      paymentSettings: res.paymentSettings,
      settings: res.settings,
    }));
    showToast('Payment System updated & synced live across Admin, Seller Hub & Checkout.');
  };

  const handleSaveViewPanel = async (nextViewPanel: ViewPanelConfig) => {
    assertAdminPermission('manageStoreControls', { label: 'View Panel' });
    const merged: BusinessSettings = {
      ...workspace.settings,
      viewPanel: nextViewPanel,
    };
    const saved = await api.updateSettings(merged);
    setWorkspace((prev) => ({ ...prev, settings: saved }));
    showToast('View Panel updated & synced.');
  };

  const handleSaveBangladeshConfig = async (nextConfig: BangladeshConfig) => {
    assertAdminPermission('manageStoreControls', { label: 'Bangladesh Control' });
    const merged = mergeBusinessSettings({
      ...workspace.settings,
      bangladeshConfig: {
        ...nextConfig,
        updatedAt: new Date().toISOString(),
      },
    });
    const saved = await api.updateSettings(merged);
    setWorkspace((prev) => ({ ...prev, settings: saved }));
    showToast('Bangladesh Converter & WhatsApp settings saved & synced live.');
  };

  const handleSaveHighlightConfig = async (nextConfig: HighlightConfig) => {
    assertAdminPermission('manageSellerHub', { label: 'Highlight Plans' });
    const merged = mergeBusinessSettings({
      ...workspace.settings,
      upiId: nextConfig.upiId || workspace.settings.upiId,
      highlightConfig: {
        ...nextConfig,
        updatedAt: new Date().toISOString(),
      },
    });
    const saved = await api.updateSettings(merged);
    setWorkspace((prev) => ({
      ...prev,
      settings: saved,
      paymentSettings: mergeAdminPaymentSettings(prev.paymentSettings, saved),
    }));
    showToast('Highlight plans & placement rules saved.');
  };

  const handleUpdateHighlightRequestStatus = async (
    requestId: string,
    status: HighlightRequestStatus,
    adminRemarks?: string
  ) => {
    assertAdminPermission('manageSellerHub', { label: 'Highlight Request' });
    const res = await api.updateHighlightRequestStatus(
      requestId,
      status,
      adminRemarks
    );
    setWorkspace((prev) => ({
      ...prev,
      highlightRequests: (prev.highlightRequests || []).map((r) =>
        r.id === res.request.id ? res.request : r
      ),
      products: res.product
        ? prev.products.map((p) => (p.id === res.product!.id ? res.product! : p))
        : prev.products,
    }));
    showToast(
      status === 'approved'
        ? `Highlight activated for ${res.request.productName}!`
        : `Highlight request marked as ${status}.`
    );
  };

  const handleDeleteHighlightRequest = async (requestId: string) => {
    assertAdminPermission('manageSellerHub', {
      requireDelete: true,
      label: 'Delete Highlight Request',
    });
    await api.deleteHighlightRequest(requestId);
    setWorkspace((prev) => ({
      ...prev,
      highlightRequests: (prev.highlightRequests || []).filter(
        (r) => r.id !== requestId
      ),
    }));
    showToast('Highlight request deleted.');
  };

  const handleUpdateBoostRequestStatus = async (
    requestId: string,
    status: BoostRequestStatus,
    adminRemarks?: string
  ) => {
    assertAdminPermission('manageSellerHub', { label: 'Boost Request' });
    const res = await api.updateBoostRequestStatus(
      requestId,
      status,
      adminRemarks
    );
    setWorkspace((prev) => ({
      ...prev,
      boostRequests: (prev.boostRequests || []).map((r) =>
        r.id === res.request.id ? res.request : r
      ),
      products: res.product
        ? prev.products.map((p) => (p.id === res.product!.id ? res.product! : p))
        : prev.products,
    }));
    showToast(
      status === 'approved'
        ? `Boost (${res.request.boostPercentage}%) activated for ${res.request.productName}!`
        : `Boost request marked as ${status}.`
    );
  };

  const handleDeleteBoostRequest = async (requestId: string) => {
    assertAdminPermission('manageSellerHub', {
      requireDelete: true,
      label: 'Delete Boost Request',
    });
    await api.deleteBoostRequest(requestId);
    setWorkspace((prev) => ({
      ...prev,
      boostRequests: (prev.boostRequests || []).filter(
        (r) => r.id !== requestId
      ),
    }));
    showToast('Boost request deleted.');
  };

  const handleRestoreBackup = async (backup: WorkspaceData) => {
    assertAdminPermission('manageStoreControls', {
      requireDelete: true,
      label: 'Restore Backup',
    });
    const restored = await api.restoreBackup(backup);
    setWorkspace(restored);
    showToast('Backup restored successfully.');
  };

  const handleConfirmCustomerOrder = async (orderId: string) => {
    assertAdminPermission('manageOrders', { label: 'Confirm Order' });
    const res = await api.confirmCustomerOrder(orderId);
    setWorkspace((prev) => {
      const hasClient = prev.clients.some((c) => c.id === res.client.id);
      const hasInvoice = prev.invoices.some((i) => i.id === res.invoice.id);
      const hasPayment = res.payment
        ? prev.payments.some((p) => p.id === res.payment!.id)
        : false;
      return {
        ...prev,
        orders: prev.orders.map((o) => (o.id === res.order.id ? res.order : o)),
        clients: hasClient
          ? prev.clients.map((c) => (c.id === res.client.id ? res.client : c))
          : [res.client, ...prev.clients],
        invoices: hasInvoice ? prev.invoices : [res.invoice, ...prev.invoices],
        payments:
          res.payment && !hasPayment ? [res.payment, ...prev.payments] : prev.payments,
        products: res.products,
      };
    });
    showToast(
      `Order ${res.order.orderNumber} confirmed! Bill ${res.invoice.invoiceNumber} generated.`
    );
  };

  const handleCancelCustomerOrder = async (orderId: string) => {
    assertAdminPermission('manageOrders', { label: 'Cancel Order' });
    const updated = await api.cancelCustomerOrder(orderId);
    setWorkspace((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === updated.id ? updated : o)),
    }));
    showToast(`Order ${updated.orderNumber} cancelled.`);
  };

  const handleUpdateOrderTracking = async (
    orderId: string,
    payload: {
      trackingStatus: OrderTrackingStatus;
      trackingId?: string;
      courierPartner?: string;
      dispatchNote?: string;
      trackingUpdatedDate?: string;
    }
  ) => {
    assertAdminPermission('manageOrders', { label: 'Order Tracking' });
    const updated = await api.updateCustomerOrderTracking(orderId, payload);
    setWorkspace((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === updated.id ? updated : o)),
    }));
    showToast(
      `Order ${updated.orderNumber} updated to ${updated.trackingStatus || 'Updated'}.`
    );
  };

  const handleDeleteCustomerOrder = async (orderId: string) => {
    assertAdminPermission('manageOrders', {
      requireDelete: true,
      label: 'Delete Order',
    });
    await api.deleteCustomerOrder(orderId);
    setWorkspace((prev) => ({
      ...prev,
      orders: prev.orders.filter((o) => o.id !== orderId),
    }));
    showToast('Order deleted.');
  };

  const handleUpdateOrderExchangeStatus = async (
    requestId: string,
    status: OrderExchangeRequestStatus,
    resolutionNote?: string
  ) => {
    assertAdminPermission('manageOrders', { label: 'Order Exchange / Help' });
    const updated = await api.updateOrderExchangeRequestStatus(
      requestId,
      status,
      resolutionNote,
      auth.currentUser?.email || 'Admin'
    );
    setWorkspace((prev) => ({
      ...prev,
      orderExchanges: (prev.orderExchanges || []).map((r) =>
        r.id === updated.id ? updated : r
      ),
    }));
    showToast(
      `${updated.type === 'exchange' ? 'Exchange' : 'Help'} request for ${updated.orderNumber} marked as ${status.replace('_', ' ')}.`
    );
  };

  const handleDeleteOrderExchange = async (requestId: string) => {
    assertAdminPermission('manageOrders', {
      requireDelete: true,
      label: 'Delete Exchange Request',
    });
    await api.deleteOrderExchangeRequest(requestId);
    setWorkspace((prev) => ({
      ...prev,
      orderExchanges: (prev.orderExchanges || []).filter(
        (r) => r.id !== requestId
      ),
    }));
    showToast('Request deleted.');
  };

  const handleToggleDemoMode = async (nextEnabled: boolean) => {
    assertAdminPermission('manageStoreControls', { label: 'GG MESSAGE Demo Mode' });
    setDemoError(null);
    setDemoUpdating(true);
    try {
      const updated = await api.updateDemoModeEnabled(
        nextEnabled,
        auth.currentUser?.email || 'Admin'
      );
      setDemoEnabled(updated.demoEnabled);
      showToast(
        updated.demoEnabled
          ? `GG MESSAGE Demo Mode turned ON (${DEMO_TOTAL_COUNT.toLocaleString()} Indian profiles active in Feed).`
          : 'GG MESSAGE Demo Mode turned OFF (demo profiles hidden).'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to update Demo Mode.';
      setDemoError(msg);
      showToast(msg);
    } finally {
      setDemoUpdating(false);
    }
  };

  const handleUpdateSellerStatus = async (
    applicationId: string,
    status: SellerAccountStatus,
    adminRemarks?: string,
    credentials?: {
      sellerCode?: string;
      email?: string;
      password?: string;
    }
  ) => {
    assertAdminPermission('manageSellerHub', { label: 'Seller Status' });
    const updated = await api.updateSellerApplicationStatus(
      applicationId,
      status,
      adminRemarks,
      credentials
    );
    setWorkspace((prev) => ({
      ...prev,
      sellerApplications: (prev.sellerApplications || []).map((a) =>
        a.id === updated.id ? updated : a
      ),
    }));
    showToast(
      status === 'approved'
        ? `Seller approved (${updated.sellerCode || updated.name}) — account activated.`
        : `Seller status updated to ${status}.`
    );
  };

  const handleSetSellerPassword = async (
    applicationId: string,
    newPassword: string
  ) => {
    assertAdminPermission('manageSellerHub', { label: 'Seller Password' });
    const updated = await api.setSellerPassword(applicationId, newPassword);
    setWorkspace((prev) => ({
      ...prev,
      sellerApplications: (prev.sellerApplications || []).map((a) =>
        a.id === updated.id ? updated : a
      ),
    }));
    showToast(`Seller login password updated for ${updated.name}.`);
  };

  const handleDeleteSellerApplication = async (applicationId: string) => {
    assertAdminPermission('manageSellerHub', {
      requireDelete: true,
      label: 'Delete Seller',
    });
    await api.deleteSellerApplication(applicationId);
    setWorkspace((prev) => ({
      ...prev,
      sellerApplications: (prev.sellerApplications || []).filter(
        (a) => a.id !== applicationId
      ),
    }));
    showToast('Seller application deleted.');
  };

  const handleUpdateProductApproval = async (
    productId: string,
    sellerApprovalStatus: SellerApprovalStatus
  ) => {
    assertAdminPermission('manageSellerHub', { label: 'Product Approval' });
    const updated = await api.updateProductApproval(
      productId,
      sellerApprovalStatus
    );
    setWorkspace((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === updated.id ? updated : p)),
    }));
    showToast(`Seller product marked as ${sellerApprovalStatus}.`);
  };

  const handleUnlockAdmin = async () => {
    const email = auth.currentUser?.email;
    const latestSettings = await api
      .fetchPublicSettingsOnly()
      .catch(() => workspace.settings);
    const access = resolveAdminAccountAccess(
      email,
      latestSettings.adminPanelControl
    );
    if (!access.allowed) {
      await signOut(auth).catch(() => undefined);
      setAdminUnlockedStored(false);
      setAdminUnlocked(false);
      setAdminDeniedMessage(
        access.reason === 'disabled'
          ? 'Access Disabled: Your Gmail access is currently turned OFF by Master Admin.'
          : 'Access Denied: This Gmail is not in the authorized Admin Panel list.'
      );
      return;
    }
    setWorkspace((prev) => ({ ...prev, settings: latestSettings }));
    setAdminDeniedMessage('');
    setAdminUnlockedStored(true);
    setAdminUnlocked(true);
    setRoute('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLockAdmin = async () => {
    await signOut(auth).catch(() => undefined);
    setAdminUnlockedStored(false);
    setAdminUnlocked(false);
    setWorkspace(createEmptyWorkspace());
    setWorkspaceLoaded(false);
    adminDepthRef.current = 0;
    setHistory([]);
    setSelectedClientId(null);
    setRoute('dashboard');
    showToast('Logged out of Admin Panel.');
  };

  const handleCustomerLogin = useCallback(
    (client: Client) => {
      setIsolatedCustomer(client);
      setCustomerSessionId(client.id);
      setCachedCustomerProfile(client);
      setCustomerSessionIdState(client.id);
      setCustomerSessionHydrated(true);
      setCustomerSessionVerified(true);
    },
    []
  );

  const handleCustomerLogout = useCallback(() => {
    void signOut(auth).catch(() => undefined);
    clearNativeUserSession();
    setCustomerSessionId(null);
    setCustomerSessionIdState(null);
    setIsolatedCustomer(null);
    setIsolatedCustomerOrders([]);
    setIsolatedCustomerBills([]);
    setIsolatedCustomerSubscriptions([]);
    setCustomerSessionHydrated(true);
    setCustomerSessionVerified(true);
  }, []);

  const handleCustomerUpdated = useCallback((client: Client) => {
    setIsolatedCustomer(client);
    setCachedCustomerProfile(client);
  }, []);

  const handleSubscriptionCreated = useCallback((sub: DeliverySubscription) => {
    setIsolatedCustomerSubscriptions((prev) => [
      sub,
      ...prev.filter((s) => s.id !== sub.id),
    ]);
  }, []);

  const handleToggleFollowSeller = useCallback(
    async (sellerId: string, client: Client) => {
      const res = await api.toggleSellerFollow({
        sellerId,
        clientId: client.id,
        customerName: client.name,
      });
      setCustomerSellerFollows((prev) => {
        const filtered = prev.filter(
          (f) => !(f.sellerId === sellerId && f.clientId === client.id)
        );
        return res.following && res.follow ? [res.follow, ...filtered] : filtered;
      });
      setSellerPaymentProfiles((prev) => {
        const current = prev[sellerId];
        if (!current) return prev;
        return {
          ...prev,
          [sellerId]: {
            ...current,
            followersCount: res.followersCount,
          },
        };
      });
      return res;
    },
    []
  );

  const handleSubmitProductReview = useCallback(
    async (payload: {
      productId: string;
      sellerId?: string;
      client: Client;
      rating: number;
      comment: string;
      mediaUrl?: string;
      mediaType?: 'image' | 'video';
      mediaRecord?: import('./types/business').CloudinaryMediaRecord;
    }) => {
      const saved = await api.submitProductReview({
        productId: payload.productId,
        sellerId: payload.sellerId,
        clientId: payload.client.id,
        customerName: payload.client.name,
        rating: payload.rating,
        comment: payload.comment,
        mediaUrl: payload.mediaUrl,
        mediaType: payload.mediaType,
        mediaRecord: payload.mediaRecord,
      });
      setCustomerProductReviews((prev) => [
        saved,
        ...prev.filter((r) => r.id !== saved.id),
      ]);
      return saved;
    },
    []
  );

  const sanitizedCustomerProducts = useMemo(() => {
    return customerProducts.map((p) =>
      sellerSessionId && p.sellerId === sellerSessionId
        ? p
        : { ...p, purchasePrice: 0 }
    );
  }, [customerProducts, sellerSessionId]);

  // Keep workspaceLoaded read cleanly for admin-mode sanity checks
  void workspaceLoaded;

  if (loading || (standaloneMessageMode && customerSessionChecking)) {
    return (
      <div
        className={`min-h-screen flex flex-col items-center justify-center px-6 text-center ${
          standaloneMessageMode ? 'bg-[#F0F7F8]' : 'bg-[#FDF9FC]'
        }`}
      >
        {standaloneMessageMode && (
          <img
            src="/gg-message-logo.png"
            alt="GG MESSAGE"
            width={72}
            height={72}
            className="w-[72px] h-[72px] rounded-[20px] object-cover mb-4 shadow-lg"
          />
        )}
        <div
          className={`w-10 h-10 rounded-full border-[3px] animate-spin mb-3.5 ${
            standaloneMessageMode
              ? 'border-[#0F4C5C]/20 border-t-[#0F4C5C]'
              : 'border-[#7E22CE]/20 border-t-[#7E22CE]'
          }`}
        />
        <div
          className={`text-sm font-bold ${
            standaloneMessageMode ? 'text-[#0F4C5C]' : 'text-[#7E22CE]'
          }`}
        >
          {standaloneMessageMode
            ? 'GG MESSAGE'
            : 'Loading Glamour Galleria...'}
        </div>
      </div>
    );
  }

  if (!adminOnlyMode) {
    return (
      <>
        <StartPortal
          standaloneMessengerOnly={standaloneMessageMode}
          settings={customerSettings}
          paymentSettings={customerPaymentSettings}
          products={sanitizedCustomerProducts}
          approvedSellerIds={approvedSellerIds}
          blockedSellerIds={blockedSellerIds}
          sellersLoaded={sellersLoaded}
          isCatalogLoading={loading || (!storefrontCatalogSynced && !storefrontLoadError)}
          isRestoringCustomerSession={customerSessionChecking}
          catalogLoadError={storefrontLoadError}
          onRetryCatalog={() => {
            setStorefrontLoadError(false);
            setStorefrontCatalogSynced(false);
            setLoading(true);
            setStorefrontRetryNonce((n) => n + 1);
          }}
          sellerPaymentProfiles={sellerPaymentProfiles}
          highlightSeatUsage={highlightSeatUsage}
          sellerFollows={customerSellerFollows}
          productReviews={customerProductReviews}
          loggedInCustomer={isolatedCustomer}
          customerOrders={isolatedCustomerOrders}
          customerBills={isolatedCustomerBills}
          customerSubscriptions={isolatedCustomerSubscriptions}
          onCustomerLogin={handleCustomerLogin}
          onCustomerLogout={handleCustomerLogout}
          onCustomerUpdated={handleCustomerUpdated}
          onSubscriptionCreated={handleSubscriptionCreated}
          onSaveProduct={handleSaveProduct}
          onDeleteProduct={handleDeleteProduct}
          onToggleFollowSeller={handleToggleFollowSeller}
          onSubmitProductReview={handleSubmitProductReview}
        />
        {apkUpdateInfo && (
          <ApkUpdateModal
            updateInfo={apkUpdateInfo}
            onDismiss={() => {
              if (apkUpdateInfo.forceUpdate) return;
              try {
                window.localStorage.setItem(
                  'gg_dismissed_apk_update_version',
                  String(apkUpdateInfo.latestVersionCode)
                );
              } catch {
                // ignore storage errors
              }
              setApkUpdateInfo(null);
            }}
          />
        )}
        {showEntrySplash && standaloneMessageMode && (
          <div
            aria-hidden="true"
            className={`no-print fixed inset-0 z-[10070] flex flex-col items-center justify-center bg-[#F0F7F8] px-6 text-center pointer-events-none transition-opacity duration-200 ${
              entrySplashFading ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <img
              src="/gg-message-logo.png"
              alt="GG MESSAGE"
              width={84}
              height={84}
              className="w-[84px] h-[84px] rounded-[24px] object-cover shadow-xl mb-3"
            />
            <div className="text-base font-extrabold tracking-tight text-[#0F4C5C]">
              GG MESSAGE
            </div>
          </div>
        )}
        {exitPromptToast && (
          <div className="no-print fixed bottom-20 left-1/2 -translate-x-1/2 z-[10060] rounded-full bg-[#111b21]/95 text-white px-4 py-2 text-xs font-semibold shadow-xl border border-white/15 pointer-events-none">
            {exitPromptToast}
          </div>
        )}
      </>
    );
  }

  if (!adminUnlocked) {
    return (
      <>
        <AdminLockView
          settings={workspace.settings}
          deniedMessage={adminDeniedMessage}
          onClearDeniedMessage={() => setAdminDeniedMessage('')}
          onUnlock={handleUnlockAdmin}
        />
        {toast && (
          <div className="no-print fixed bottom-5 right-4 z-50 rounded-xl bg-[#1F122B] text-white px-4 py-2.5 text-xs font-semibold shadow-lg border border-[#A855F7]/40">
            {toast}
          </div>
        )}
      </>
    );
  }

  const currencySymbol = workspace.settings.currencySymbol || '₹';
  const unreadHelpChatCount = (workspace.supportChats || []).reduce(
    (sum, t) => sum + Math.max(0, Number(t.unreadForAdmin) || 0),
    0
  );
  const openOrderExchangesCount = (workspace.orderExchanges || []).filter(
    (r) => r.status === 'pending' || r.status === 'in_review'
  ).length;

  return (
    <div className="relative min-h-screen w-full max-w-full overflow-x-clip flex flex-col text-[#1F122B]">
      <AppBackground backgroundImageDataUrl={workspace.settings.backgroundImageDataUrl} />

      {/* TOP NAVIGATION BAR (Strict 3-zone contract) */}
      <header className="no-print sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#EFE2F5]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand Logo & Wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="flex items-center gap-2 min-w-0 shrink cursor-pointer"
          >
            <BrandLogo
              businessName={workspace.settings.businessName}
              fallbackSrc={ADMIN_CREST_PATH}
              size={32}
            />
            <span className="font-display-serif text-base sm:text-lg font-bold tracking-tight text-[#6D28D9] whitespace-nowrap truncate max-w-[115px] sm:max-w-none">
              {workspace.settings.businessName || 'Glamour Galleria'}
            </span>
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden lg:flex items-center gap-4 xl:gap-5 overflow-x-auto">
            {(
              [
                { id: 'dashboard', label: 'Dashboard' },
                { id: 'orders', label: 'Orders' },
                { id: 'client-list', label: 'Clients' },
                { id: 'products', label: 'Product Listing' },
                { id: 'sales-report', label: 'Reports' },
                { id: 'settings', label: 'Settings' },
              ] as const
            ).map((nav) => {
              const active = route === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => navigateTo(nav.id)}
                  className={`py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    active
                      ? 'text-[#DB2777] border-[#DB2777]'
                      : 'text-[#5B4B6B] border-transparent hover:text-[#7E22CE]'
                  }`}
                >
                  {nav.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: GG Mail, Help Chat & Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto shrink-0">
            <PWAInstallButton variant="header-chip" />
            <button
              type="button"
              onClick={() => {
                setDirectMailTarget(null);
                navigateTo('smart-offers-mail');
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                route === 'smart-offers-mail'
                  ? 'border-[#DB2777] bg-[#FDF2F8] text-[#9D174D]'
                  : 'border-[#E6D9EE] bg-white text-[#4A3B59] hover:border-[#9333EA] hover:text-[#7E22CE]'
              }`}
            >
              <Mail className="w-3.5 h-3.5 text-[#DB2777] shrink-0" />
              <span>GG Mail</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('help-chat')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                route === 'help-chat'
                  ? 'border-[#7E22CE] bg-[#FAF5FF] text-[#6D28D9]'
                  : 'border-[#E6D9EE] bg-white text-[#4A3B59] hover:border-[#9333EA] hover:text-[#7E22CE]'
              }`}
            >
              <LifeBuoy className="w-3.5 h-3.5 text-[#7E22CE] shrink-0" />
              <span>Help Chat</span>
              {unreadHelpChatCount > 0 && (
                <span className="rounded-md bg-[#7E22CE] px-1.5 py-0.5 text-[10px] font-bold text-white font-mono-num leading-none">
                  {unreadHelpChatCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleLockAdmin}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Logout Admin Session"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* ACTIVE VIEW */}
      <main className="relative z-10 flex-1 w-full max-w-full pb-20">
        <OfflineIndicator />
        {isViewOnlyAdmin && (
          <div className="no-print max-w-7xl mx-auto px-3 sm:px-6 pt-3">
            <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs font-semibold text-[#B45309]">
              Browse / View Only Mode — You can browse the Admin Panel, while editing, adding, deleting, sending mail/chat, or changing settings is disabled.
            </div>
          </div>
        )}
        {route === 'dashboard' && (
          <DashboardView
            workspace={workspace}
            onNavigate={(nextRoute) => navigateTo(nextRoute)}
            demoEnabled={demoEnabled}
            demoUpdating={demoUpdating}
            demoError={demoError}
            isViewOnlyAdmin={isViewOnlyAdmin}
            onToggleDemoMode={handleToggleDemoMode}
          />
        )}

        {route === 'new-client' && (
          <NewClientView
            editingClient={editingClient}
            onBack={goBack}
            onSaveClient={handleSaveClient}
          />
        )}

        {route === 'client-list' && (
          <ClientListView
            clients={workspace.clients}
            invoices={workspace.invoices}
            supportChats={workspace.supportChats || []}
            readOnlySupport={
              isViewOnlyAdmin ||
              (!isMasterAdmin && !currentAdminAccess.permissions.manageSupportAndMail)
            }
            currencySymbol={currencySymbol}
            selectedClientId={selectedClientId}
            onSelectClient={(id) => navigateTo('client-list', { clientId: id })}
            onBack={goBack}
            onAddNew={() => navigateTo('new-client', { editClient: null })}
            onEditClient={(client) =>
              navigateTo('new-client', { editClient: client })
            }
            onDeleteClient={handleDeleteClient}
            onCreateBillForClient={(client) =>
              navigateTo('client-bill', {
                forBillClientId: client.id,
                editInvoice: null,
              })
            }
            onMailClient={(client) => {
              setDirectMailTarget({
                email: String(client.email || '').trim().toLowerCase(),
                name: client.name,
                clientId: client.id,
                nonce: Date.now(),
              });
              navigateTo('smart-offers-mail');
            }}
            onOpenInvoice={(inv) =>
              navigateTo('client-bill', { editInvoice: inv })
            }
            onSaveClientPassword={handleSaveClientPassword}
          />
        )}

        {route === 'client-bill' && (
          <ClientBillView
            settings={workspace.settings}
            clients={workspace.clients}
            products={workspace.products}
            invoices={workspace.invoices}
            initialClientId={billClientId}
            editingInvoice={editingInvoice}
            onBack={goBack}
            onAddNewClient={() => navigateTo('new-client', { editClient: null })}
            onSaveInvoice={handleSaveInvoice}
            onDeleteInvoice={handleDeleteInvoice}
          />
        )}

        {route === 'products' && (
          <ProductsView
            products={workspace.products}
            currencySymbol={currencySymbol}
            defaultLowStock={workspace.settings.lowStockThreshold || 5}
            onBack={goBack}
            onUpdateProductBoost={handleUpdateProductBoost}
            onSaveProduct={handleSaveProduct}
            onDeleteProduct={handleDeleteProduct}
          />
        )}

        {route === 'sales-report' && (
          <SalesReportView
            invoices={workspace.invoices}
            currencySymbol={currencySymbol}
            onBack={goBack}
          />
        )}

        {route === 'payment-history' && (
          <PaymentHistoryView
            invoices={workspace.invoices}
            payments={workspace.payments}
            currencySymbol={currencySymbol}
            onBack={goBack}
            onRecordPayment={handleRecordPayment}
            onDeletePayment={handleDeletePayment}
          />
        )}

        {route === 'delivery-tracking' && (
          <DeliveryTrackingView
            invoices={workspace.invoices}
            onBack={goBack}
            onUpdateDelivery={handleUpdateDelivery}
          />
        )}

        {route === 'profit-loss' && (
          <ProfitLossView
            invoices={workspace.invoices}
            expenses={workspace.expenses}
            currencySymbol={currencySymbol}
            onBack={goBack}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        )}

        {route === 'settings' && (
          <SettingsView
            workspace={workspace}
            paymentSettings={workspace.paymentSettings}
            adminEmail={auth.currentUser?.email || ''}
            isMasterAdmin={isMasterAdmin}
            readOnly={
              isViewOnlyAdmin ||
              (!isMasterAdmin && !currentAdminAccess.permissions.manageStoreControls)
            }
            onBack={goBack}
            onSaveSettings={handleSaveSettings}
            onSavePaymentSettings={handleSavePaymentSettings}
            onSaveAdminPanelControl={handleSaveAdminPanelControl}
            onRestoreBackup={handleRestoreBackup}
            onSignOut={handleLockAdmin}
          />
        )}

        {route === 'view-panel-control' && (
          <ViewPanelControlView
            viewPanel={workspace.settings.viewPanel || DEFAULT_VIEW_PANEL_CONFIG}
            products={workspace.products}
            currencySymbol={currencySymbol}
            onBack={goBack}
            onSaveViewPanel={handleSaveViewPanel}
          />
        )}
        {route === 'orders' && (
          <OrdersView
            orders={workspace.orders || []}
            invoices={workspace.invoices}
            products={workspace.products}
            currencySymbol={currencySymbol}
            pendingExchangeHelpCount={openOrderExchangesCount}
            onOpenExchangeHelp={() => navigateTo('order-exchanges')}
            onBack={goBack}
            onConfirmOrder={handleConfirmCustomerOrder}
            onCancelOrder={handleCancelCustomerOrder}
            onUpdateOrderTracking={handleUpdateOrderTracking}
            onDeleteOrder={handleDeleteCustomerOrder}
            onOpenInvoice={(inv) => navigateTo('client-bill', { editInvoice: inv })}
          />
        )}

        {route === 'order-exchanges' && (
          <OrderExchangesAdminView
            requests={workspace.orderExchanges || []}
            orders={workspace.orders || []}
            currencySymbol={currencySymbol}
            onBack={goBack}
            onUpdateStatus={handleUpdateOrderExchangeStatus}
            onDelete={handleDeleteOrderExchange}
          />
        )}

        {(route === 'seller-hub-manage' || route === 'seller-products') && (
          <SellerHubManageView
            initialTab={route === 'seller-products' ? 'products' : 'applications'}
            sellerApplications={workspace.sellerApplications || []}
            products={workspace.products}
            highlightRequests={workspace.highlightRequests || []}
            highlightConfig={
              workspace.settings.highlightConfig || DEFAULT_HIGHLIGHT_CONFIG
            }
            sellerHubEnabled={workspace.settings.sellerHubEnabled !== false}
            onToggleSellerHub={handleToggleSellerHub}
            currencySymbol={currencySymbol}
            defaultLowStock={workspace.settings.lowStockThreshold || 5}
            onBack={goBack}
            onUpdateSellerStatus={handleUpdateSellerStatus}
            onSetSellerPassword={handleSetSellerPassword}
            onDeleteSellerApplication={handleDeleteSellerApplication}
            onUpdateProductApproval={handleUpdateProductApproval}
            onSaveProduct={handleSaveProduct}
            onDeleteProduct={handleDeleteProduct}
            onSaveHighlightConfig={handleSaveHighlightConfig}
            onUpdateHighlightRequestStatus={handleUpdateHighlightRequestStatus}
            onDeleteHighlightRequest={handleDeleteHighlightRequest}
          />
        )}

        {route === 'customer-seller-contacts' && (
          <CustomerSellerContactsView
            clients={workspace.clients}
            sellerApplications={workspace.sellerApplications || []}
            invoices={workspace.invoices}
            orders={workspace.orders || []}
            products={workspace.products}
            currencySymbol={currencySymbol}
            onBack={goBack}
            onMailContact={(target) => {
              setDirectMailTarget({
                email: String(target.email || '').trim().toLowerCase(),
                name: target.name,
                clientId: target.clientId,
                nonce: Date.now(),
              });
              navigateTo('smart-offers-mail');
            }}
          />
        )}

        {route === 'help-chat' && (
          <HelpChatAdminView
            supportChats={workspace.supportChats || []}
            clients={workspace.clients}
            readOnly={
              isViewOnlyAdmin ||
              (!isMasterAdmin && !currentAdminAccess.permissions.manageSupportAndMail)
            }
            onBack={goBack}
            onOpenCustomerProfile={(clientId) =>
              navigateTo('client-list', { clientId })
            }
          />
        )}

        {route === 'smart-offers-mail' && (
          <SmartOffersMailView
            clients={workspace.clients}
            orders={workspace.orders || []}
            invoices={workspace.invoices}
            products={workspace.products}
            businessName={workspace.settings.businessName || 'Glamour Galleria'}
            readOnly={
              isViewOnlyAdmin ||
              (!isMasterAdmin && !currentAdminAccess.permissions.manageSupportAndMail)
            }
            directTarget={directMailTarget}
            onClearDirectTarget={() => setDirectMailTarget(null)}
            onBack={goBack}
          />
        )}

        {route === 'bangladesh-control' && (
          <BangladeshControlView
            settings={workspace.settings}
            clients={workspace.clients}
            products={workspace.products}
            approvedSellerIds={(workspace.sellerApplications || [])
              .filter((a) => a.status === 'approved' && a.accountActivated !== false)
              .map((a) => a.id)}
            onBack={goBack}
            onSaveBangladeshConfig={handleSaveBangladeshConfig}
            onMailCustomer={(client) => {
              setDirectMailTarget({
                email: String(client.email || '').trim().toLowerCase(),
                name: client.name,
                clientId: client.id,
                nonce: Date.now(),
              });
              navigateTo('smart-offers-mail');
            }}
          />
        )}

        {route === 'subscriptions' && (
          <SubscriptionsAdminView
            subscriptions={workspace.subscriptions || []}
            currencySymbol={currencySymbol}
            onBack={goBack}
            onUpdateStatus={async (subscriptionId, action, adminRemarks) => {
              assertAdminPermission('manageOrders', { label: 'Subscriptions' });
              const updated = await api.updateDeliverySubscriptionStatus(
                subscriptionId,
                action,
                adminRemarks
              );
              setWorkspace((prev) => ({
                ...prev,
                subscriptions: (prev.subscriptions || []).map((s) =>
                  s.id === updated.id ? updated : s
                ),
              }));
              showToast(
                action === 'approve'
                  ? 'Subscription approved — 28-day Free Delivery timer started!'
                  : action === 'extend'
                    ? 'Subscription extended by +28 days.'
                    : action === 'reject'
                      ? 'Subscription request rejected.'
                      : 'Subscription cancelled.'
              );
            }}
            onDelete={async (subscriptionId) => {
              assertAdminPermission('manageOrders', {
                requireDelete: true,
                label: 'Delete Subscription',
              });
              await api.deleteDeliverySubscription(subscriptionId);
              setWorkspace((prev) => ({
                ...prev,
                subscriptions: (prev.subscriptions || []).filter(
                  (s) => s.id !== subscriptionId
                ),
              }));
              showToast('Subscription record deleted.');
            }}
          />
        )}

        {route === 'boost-controller' && (
          <BoostControllerView
            products={workspace.products}
            boostRequests={workspace.boostRequests || []}
            currencySymbol={currencySymbol}
            onBack={goBack}
            onUpdateProductBoost={handleUpdateProductBoost}
            onUpdateBoostRequestStatus={handleUpdateBoostRequestStatus}
            onDeleteBoostRequest={handleDeleteBoostRequest}
          />
        )}
      </main>

      {/* MOBILE BOTTOM NAVIGATION DOCK */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-50 w-full max-w-full overflow-hidden overscroll-none bg-white/95 backdrop-blur-md border-t border-[#EFE2F5] shadow-[0_-4px_20px_rgba(31,18,43,0.06)] grid grid-cols-5 items-center min-h-14 px-1 pb-[env(safe-area-inset-bottom)]">
        {(
          [
            { id: 'dashboard', label: 'Home', icon: Home },
            { id: 'orders', label: 'Orders', icon: ShoppingBag },
            { id: 'client-list', label: 'Clients', icon: Users },
            { id: 'products', label: 'Products', icon: Package },
            { id: 'settings', label: 'Settings', icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = route === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigateTo(tab.id)}
              className={`min-w-0 w-full flex flex-col items-center justify-center py-1.5 text-[10px] font-semibold cursor-pointer touch-manipulation select-none ${
                active ? 'text-[#DB2777]' : 'text-[#6B5B7B]'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5 shrink-0" />
              <span className="truncate max-w-full px-0.5">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-20 lg:bottom-5 right-4 z-[60] rounded-xl bg-[#1F122B] text-white px-4 py-2.5 text-xs font-semibold shadow-lg border border-[#A855F7]/40">
          {toast}
        </div>
      )}
      {exitPromptToast && (
        <div className="no-print fixed bottom-20 left-1/2 -translate-x-1/2 z-[10060] rounded-full bg-[#111b21]/95 text-white px-4 py-2 text-xs font-semibold shadow-xl border border-white/15 pointer-events-none">
          {exitPromptToast}
        </div>
      )}
    </div>
  );
}
