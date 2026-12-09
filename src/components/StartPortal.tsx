import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowUpDown,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Crown,
  Download,
  Gift,
  Heart,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  LifeBuoy,
  Loader2,
  MapPin,
  Menu,
  MessageCircle,
  MessageSquare,
  Minus,
  Package,
  PackageSearch,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Plus,
  QrCode,
  Search,
  Share2,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Tag,
  Truck,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AdminPaymentSettings,
  BusinessSettings,
  Client,
  CloudinaryMediaRecord,
  CustomerCartItem,
  CustomerOrder,
  CustomerOrderPaymentMethod,
  DeliverySubscription,
  GgCallSession,
  Invoice,
  MediaResourceType,
  Product,
  ProductReview,
  SellerFollowRecord,
  SellerPublicPaymentProfile,
  ViewPanelConfig,
} from '../types/business';
import { api, formatApiError } from '../utils/api';
import {
  ALL_PRESET_PRODUCT_CATEGORIES,
  COD_DELIVERY_CHARGE_PER_ITEM,
  DEFAULT_ADMIN_UPI_ID,
  DEFAULT_VIEW_PANEL_CONFIG,
  PRODUCT_CATEGORIES,
  SUBSCRIPTION_DURATION_DAYS,
  SUBSCRIPTION_PLAN_PRICE,
  buildUpiDeepLink,
  formatCurrency,
  getSubCategoriesForCategory,
  getSubscriptionRemainingDays,
  getTodayAnalyticsDateParts,
  hasActiveDeliverySubscription,
  isProductHighlightActive,
  matchesProductSubCategory,
  normalizeAsianPhone,
  pickPrimaryCustomerSubscription,
  resolveEffectivePaymentDetails,
  resolveSubscriptionEffectiveStatus,
  stripPlus91Prefix,
  validateEnglishName,
} from '../utils/calculations';
import { resolveApiUrl } from '../utils/appMode';
import {
  StorefrontGenderFilter,
  buildBrowsePath,
  buildCategorySeoMeta,
  buildHomeSeoMeta,
  buildProductPath,
  buildProductSeoMeta,
  getStorefrontImageProps,
  matchCategoryBySlugOrName,
  parseStorefrontUrl,
  slugifySeoSegment,
} from '../utils/seo';
import {
  getOptimizedMediaUrl,
  isVideoUrl,
  uploadMediaToCloudinary,
} from '../utils/cloudinary';
import { sanitizeNumericInput } from '../utils/numberInput';
import {
  computeCompositeSmartScore,
  getComplementaryCrossSellProducts,
  getSimilarProducts,
  getSmartRotationSeed,
  isProductBoostActive,
  mergeSmartProfiles,
  ProductPopularitySignals,
  rankSmartShoppingFeed,
  readImpressionCounts,
  readLocalSmartProfile,
  readRecentlyViewedIds,
  recordFeedImpressions,
  recordRecentlyViewedProduct,
  recordSmartInteraction,
  scoreProductSearchMatch,
  SmartInteractionType,
} from '../utils/smartDiscovery';
import {
  VISUAL_SIMILARITY_FALLBACK_THRESHOLD,
  VisualCategoryTier,
  VisualSignature,
  areCategoriesEquivalent,
  classifyHueColorBin,
  computeVisualSimilarityMatch,
  extractVisualSignatureFromCanvas,
  isVisualCategoryCandidate,
  loadCatalogVisualSignatures,
} from '../utils/visualSimilarity';
import {
  BANGLADESH_CHARGE_NOTICE,
  buildBangladeshWhatsAppOrderUrl,
  convertInrToBdt,
  displayCustomerPhone,
  fetchGeoRegion,
  formatBdt,
  isBangladeshClient,
  normalizeWhatsappDigits,
  parseProductVariantOptions,
  resolveBangladeshConfig,
  useBangladeshDetection,
} from '../utils/region';
import {
  auth,
  getRedirectResult,
  signInWithGoogleWithFallback,
} from '../firebase';
import { AppBackground } from './AppBackground';
import { BrandLogo } from './BrandLogo';
import { CustomerAuthModal, GoogleOnboardingSeed } from './CustomerAuthModal';
import { CustomerAvatar } from './CustomerAvatar';
import {
  CustomerDashboardTab,
  CustomerDashboardView,
} from './CustomerDashboardView';
import {
  GgScreenContext,
  GgScreenContextProduct,
} from '../utils/ggVoiceAssistant';
import {
  closeGgIncomingCallNotification,
  closeGgIncomingMessageNotification,
  getGgNotificationPermission,
  initGgAudioUnlock,
  isGgAudioUnlocked,
  isGgSoundsMuted,
  isGgWindowInBackground,
  playGgIncomingMessageSound,
  requestGgNotificationPermission,
  setGgSoundsMuted,
  showGgIncomingCallNotification,
  showGgIncomingMessageNotification,
  startGgIncomingRingtone,
  stopGgIncomingRingtone,
  unlockGgAudio,
} from '../utils/ggRingtone';
import {
  clearNativeUserSession,
  consumePendingNativeLaunchIntent,
  isAndroidNativeBridgeAvailable,
  NativeLaunchAction,
  registerNativeBackHandler,
  syncNativeUserSession,
} from '../utils/nativeAndroidBridge';
import { GgAiAssistantModal } from './GgAiAssistantModal';
import { readGgUserPrefs } from './GgMessageSettingsAndProfile';
import { GgMessageView } from './GgMessageView';
import { HelpCenterChatView } from './HelpCenterChatView';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';
import { ReferEarnView } from './ReferEarnView';
import { SellerHubView } from './SellerHubView';
import { SubscriptionPurchaseModal } from './SubscriptionPurchaseModal';
import { TrackOrderModal } from './TrackOrderModal';
import {
  MAIN_STOREFRONT_ORIGIN,
  isStandaloneGgMessageHost,
} from '../utils/appMode';

interface StartPortalProps {
  standaloneMessengerOnly?: boolean;
  settings?: BusinessSettings;
  paymentSettings?: AdminPaymentSettings;
  products?: Product[];
  approvedSellerIds?: string[];
  blockedSellerIds?: string[];
  sellersLoaded?: boolean;
  isCatalogLoading?: boolean;
  isRestoringCustomerSession?: boolean;
  catalogLoadError?: boolean;
  onRetryCatalog?: () => void;
  sellerPaymentProfiles?: Record<string, SellerPublicPaymentProfile>;
  highlightSeatUsage?: Record<string, number>;
  sellerFollows?: SellerFollowRecord[];
  productReviews?: ProductReview[];
  loggedInCustomer?: Client | null;
  customerOrders?: CustomerOrder[];
  customerBills?: Invoice[];
  customerSubscriptions?: DeliverySubscription[];
  onCustomerLogin?: (client: Client) => void;
  onCustomerLogout?: () => void;
  onCustomerUpdated?: (client: Client) => void;
  onSubscriptionCreated?: (subscription: DeliverySubscription) => void;
  onSaveProduct?: (
    payload: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
    expectedSellerId?: string
  ) => Promise<void>;
  onDeleteProduct?: (id: string, expectedSellerId?: string) => Promise<void>;
  onToggleFollowSeller?: (
    sellerId: string,
    client: Client
  ) => Promise<{ following: boolean; followersCount: number }>;
  onSubmitProductReview?: (payload: {
    productId: string;
    sellerId?: string;
    client: Client;
    rating: number;
    comment: string;
    mediaUrl?: string;
    mediaType?: MediaResourceType;
    mediaRecord?: CloudinaryMediaRecord;
  }) => Promise<ProductReview>;
}

interface PublicShopProduct {
  id: string;
  catalogProductId?: string;
  productNumber?: string;
  name: string;
  audience?: Product['audience'];
  category: string;
  subCategory?: string;
  price: number;
  originalPrice?: number;
  highlighted?: boolean;
  highlightPlacement?: Product['highlightPlacement'];
  boosted?: boolean;
  boostPercentage?: number;
  boostLevel?: number;
  boostExpiresAt?: string;
  size?: string;
  color?: string;
  isGold?: boolean;
  stockQty?: number;
  imageDataUrl?: string;
  imageDataUrls: string[];
  videoUrl?: string;
  description?: string;
  sellerId?: string;
  sellerName?: string;
  sourceUrl?: string;
  sourcePlatform?: Product['sourcePlatform'];
  viewCount?: number;
  wishlistCount?: number;
  orderCount?: number;
  createdAt?: string;
  sellerPaymentUpiId?: string;
  sellerPaymentBankAccountName?: string;
  sellerPaymentBankName?: string;
  sellerPaymentBankAccountNo?: string;
  sellerPaymentBankIfscBranch?: string;
  sellerPaymentQrDataUrl?: string;
}

type PendingAuthAction =
  | {
      type: 'cart';
      product: PublicShopProduct;
      qty: number;
      selectedSize?: string;
      selectedImageUrl?: string;
      redirectToCart?: boolean;
    }
  | {
      type: 'order';
      product: PublicShopProduct;
      qty: number;
      selectedSize?: string;
      selectedImageUrl?: string;
    }
  | { type: 'account'; tab: CustomerDashboardTab }
  | { type: 'portal'; view: 'seller-hub' | 'help-center' | 'refer-earn' | 'gg-message' }
  | { type: 'subscription' }
  | { type: 'follow'; sellerId: string }
  | {
      type: 'review';
      product: PublicShopProduct;
      rating: number;
      comment: string;
      mediaUrl?: string;
      mediaType?: MediaResourceType;
      mediaRecord?: CloudinaryMediaRecord;
    }
  | null;

const FAVORITES_STORAGE_KEY = 'gg_customer_favorites_v1';

function isSafeHttpUrl(url?: string): boolean {
  const trimmed = (url || '').trim();
  return /^https?:\/\//i.test(trimmed);
}

function readStoredFavoriteIds(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((id) => String(id || '').trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

interface VisualSearchState {
  previewUrl: string;
  loading: boolean;
  category: string;
  subCategory: string;
  productType?: string;
  audience?: string;
  primaryColor?: string;
  secondaryColors?: string[];
  colors: string[];
  material?: string;
  keywords: string[];
  pattern?: string;
  style?: string;
  brightness?: string;
  isGold: boolean;
  confidence?: 'high' | 'medium' | 'low';
  summary: string;
  aiError?: string;
  signature?: VisualSignature | null;
}

async function prepareVisualSearchPayload(file: File): Promise<{
  imageBase64: string;
  mimeType: string;
  dominantColors: string[];
  signature: VisualSignature | null;
}> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read uploaded image.'));
    reader.readAsDataURL(file);
  });

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 512;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round((img.width || 320) * scale));
        const targetH = Math.max(1, Math.round((img.height || 320) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            imageBase64: dataUrl,
            mimeType: 'image/jpeg',
            dominantColors: [],
            signature: null,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        // Compute compact perceptual signature at 48px scale for fast image-to-image comparison
        let signature: VisualSignature | null = null;
        try {
          const sigScale = Math.min(1, 48 / Math.max(targetW, targetH));
          const sigW = Math.max(8, Math.round(targetW * sigScale));
          const sigH = Math.max(8, Math.round(targetH * sigScale));
          const sigCanvas = document.createElement('canvas');
          sigCanvas.width = sigW;
          sigCanvas.height = sigH;
          const sigCtx = sigCanvas.getContext('2d');
          if (sigCtx) {
            sigCtx.drawImage(canvas, 0, 0, sigW, sigH);
            signature = extractVisualSignatureFromCanvas(sigCtx, sigW, sigH);
          }
        } catch {
          signature = null;
        }

        // Tight central foreground crop to minimize cluttered background pixels
        const colorCounts = new Map<string, number>();
        try {
          const sx = Math.floor(targetW * 0.22);
          const sy = Math.floor(targetH * 0.2);
          const sw = Math.max(1, Math.floor(targetW * 0.56));
          const sh = Math.max(1, Math.floor(targetH * 0.6));
          const pixels = ctx.getImageData(sx, sy, sw, sh).data;
          for (let i = 0; i < pixels.length; i += 16) {
            if (pixels[i + 3] < 128) continue;
            const label = classifyHueColorBin(pixels[i], pixels[i + 1], pixels[i + 2]);
            colorCounts.set(label, (colorCounts.get(label) || 0) + 1);
          }
        } catch {
          // ignore pixel sampling errors
        }

        const dominantColors =
          signature?.dominantColors && signature.dominantColors.length > 0
            ? signature.dominantColors.slice(0, 3)
            : Array.from(colorCounts.entries())
                .sort((a, b) => b[1] - a[1])
                .map(([c]) => c)
                .slice(0, 3);

        const compressedUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve({
          imageBase64: compressedUrl,
          mimeType: 'image/jpeg',
          dominantColors,
          signature,
        });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Unsupported image format.'));
    img.src = dataUrl;
  });
}

export const StartPortal: React.FC<StartPortalProps> = ({
  standaloneMessengerOnly = isStandaloneGgMessageHost(),
  settings,
  paymentSettings,
  products = [],
  approvedSellerIds = [],
  blockedSellerIds = [],
  sellersLoaded = false,
  isCatalogLoading = false,
  isRestoringCustomerSession = false,
  catalogLoadError = false,
  onRetryCatalog,
  sellerPaymentProfiles = {},
  highlightSeatUsage = {},
  sellerFollows = [],
  productReviews = [],
  loggedInCustomer = null,
  customerOrders = [],
  customerBills = [],
  customerSubscriptions = [],
  onCustomerLogin,
  onCustomerLogout,
  onCustomerUpdated,
  onSubscriptionCreated,
  onSaveProduct,
  onDeleteProduct,
  onToggleFollowSeller,
  onSubmitProductReview,
}) => {
  // Active View inside Storefront ('shop' | 'account' | 'seller-hub' | 'help-center' | 'refer-earn' | 'gg-message' | 'seller-profile' | 'favorites')
  const [portalView, setPortalView] = useState<
    | 'shop'
    | 'account'
    | 'seller-hub'
    | 'help-center'
    | 'refer-earn'
    | 'gg-message'
    | 'seller-profile'
    | 'favorites'
  >(() => (standaloneMessengerOnly ? 'gg-message' : 'shop'));
  const portalViewRef = useRef(portalView);
  portalViewRef.current = portalView;
  const isSellerHubEnabled = settings?.sellerHubEnabled !== false;
  const [viewingSellerId, setViewingSellerId] = useState<string | null>(null);
  const [accountTab, setAccountTab] = useState<CustomerDashboardTab>('cart');
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const [categoriesSheetOpen, setCategoriesSheetOpen] = useState(false);
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [genderSheetOpen, setGenderSheetOpen] = useState(false);
  const [filtersSheetOpen, setFiltersSheetOpen] = useState(false);
  const categoriesSectionRef = useRef<HTMLDivElement | null>(null);
  const [favoriteProductIds, setFavoriteProductIds] = useState<string[]>(
    readStoredFavoriteIds
  );
  const [localSmartProfile, setLocalSmartProfile] = useState(
    readLocalSmartProfile
  );
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(
    readRecentlyViewedIds
  );
  const [rotationSeed] = useState(getSmartRotationSeed);
  const [impressionCounts] = useState(() => readImpressionCounts());
  const viewedThisSessionRef = useRef<Set<string>>(new Set());
  const viewedProductStatsRef = useRef<Set<string>>(new Set());
  const siteVisitInitializedRef = useRef(false);
  const loggedInVisitTrackedDateRef = useRef<string>('');
  const recordedFeedImpressionsRef = useRef<string>('');
  const engagementSyncTimerRef = useRef<number | null>(null);

  // Follow & Product Review UI state
  const [followBusySellerId, setFollowBusySellerId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMediaUrl, setReviewMediaUrl] = useState('');
  const [reviewMediaType, setReviewMediaType] = useState<MediaResourceType | undefined>(
    undefined
  );
  const [reviewMediaRecord, setReviewMediaRecord] = useState<
    CloudinaryMediaRecord | undefined
  >(undefined);
  const [uploadingReviewMedia, setUploadingReviewMedia] = useState(false);
  const [reviewMediaProgress, setReviewMediaProgress] = useState<number | null>(null);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');

  // Customer Auth Modal & pending action after login
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [authNotice, setAuthNotice] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAuthAction>(null);
  const [pendingOnboardingUser, setPendingOnboardingUser] =
    useState<GoogleOnboardingSeed | null>(null);
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [trackOrderOpen, setTrackOrderOpen] = useState(false);
  const [ggAiModalOpen, setGgAiModalOpen] = useState(false);
  const [ggAiMinimized, setGgAiMinimized] = useState(false);
  const ggAiMinimizedRef = useRef(ggAiMinimized);
  ggAiMinimizedRef.current = ggAiMinimized;
  const [incomingGgCalls, setIncomingGgCalls] = useState<GgCallSession[]>([]);
  const [dismissedIncomingCallIds, setDismissedIncomingCallIds] = useState<
    string[]
  >([]);
  const [pendingAcceptCallId, setPendingAcceptCallId] = useState<string | null>(null);
  const [pendingOpenThreadId, setPendingOpenThreadId] = useState<string | null>(null);
  const [ggStoreAudioUnlocked, setGgStoreAudioUnlocked] = useState<boolean>(() =>
    isGgAudioUnlocked()
  );
  const [ggStoreSoundsMuted, setGgStoreSoundsMuted] = useState<boolean>(() =>
    isGgSoundsMuted()
  );
  const [autoCycleShowSubscription, setAutoCycleShowSubscription] =
    useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Store Toast
  const [storeNotice, setStoreNotice] = useState('');

  useEffect(() => {
    initGgAudioUnlock();
    const syncUnlock = () => setGgStoreAudioUnlocked(isGgAudioUnlocked());
    window.addEventListener('pointerdown', syncUnlock, { passive: true });
    const preloadLogo = new window.Image();
    preloadLogo.src = '/gg-message-logo.png';
    return () => window.removeEventListener('pointerdown', syncUnlock);
  }, []);

  useEffect(() => {
    if (!loggedInCustomer?.id) {
      setIncomingGgCalls([]);
      setDismissedIncomingCallIds([]);
      setPendingAcceptCallId(null);
      closeGgIncomingCallNotification();
      return;
    }
    const unsubscribe = api.subscribeIncomingGgCalls(
      loggedInCustomer.id,
      (calls) => {
        const now = Date.now();
        const fresh = calls.filter((call) => {
          const ts = new Date(call.createdAt).getTime();
          return (
            !Number.isNaN(ts) &&
            now - ts < 5 * 60_000 &&
            ts - now < 5 * 60_000
          );
        });
        setIncomingGgCalls(fresh);
      },
      () => {
        setIncomingGgCalls([]);
      }
    );
    return () => unsubscribe();
  }, [loggedInCustomer?.id]);

  const activeGlobalIncomingCall = useMemo(
    () =>
      incomingGgCalls.find(
        (c) => c.status === 'ringing' && !dismissedIncomingCallIds.includes(c.id)
      ) || null,
    [incomingGgCalls, dismissedIncomingCallIds]
  );

  // Audible incoming ringtone when browsing anywhere outside GG MESSAGE
  useEffect(() => {
    if (portalView === 'gg-message' || !activeGlobalIncomingCall) {
      return undefined;
    }
    setGgStoreSoundsMuted(isGgSoundsMuted());
    startGgIncomingRingtone(activeGlobalIncomingCall.id);
    return () => {
      stopGgIncomingRingtone(activeGlobalIncomingCall.id);
    };
  }, [portalView, activeGlobalIncomingCall]);

  // Global Browser Notification alert when an incoming call arrives while minimized or in background
  const notifiedCallIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const activeIds = new Set(
      incomingGgCalls
        .filter(
          (c) =>
            c.status === 'ringing' && !dismissedIncomingCallIds.includes(c.id)
        )
        .map((c) => c.id)
    );

    for (const prevId of Array.from(notifiedCallIdsRef.current)) {
      if (!activeIds.has(prevId)) {
        closeGgIncomingCallNotification(prevId);
        notifiedCallIdsRef.current.delete(prevId);
      }
    }

    if (!activeGlobalIncomingCall) return;
    if (notifiedCallIdsRef.current.has(activeGlobalIncomingCall.id)) return;

    if (
      isGgWindowInBackground() &&
      (getGgNotificationPermission() === 'granted' ||
        isAndroidNativeBridgeAvailable())
    ) {
      notifiedCallIdsRef.current.add(activeGlobalIncomingCall.id);
      showGgIncomingCallNotification(
        {
          id: activeGlobalIncomingCall.id,
          callerName: activeGlobalIncomingCall.callerName,
          callerAvatar: activeGlobalIncomingCall.callerAvatar,
          mode: activeGlobalIncomingCall.mode,
        },
        () => {
          setMenuSheetOpen(false);
          setCategoriesSheetOpen(false);
          setSortSheetOpen(false);
          setGenderSheetOpen(false);
          setFiltersSheetOpen(false);
          setSelectedProduct(null);
        }
      );
    }
  }, [incomingGgCalls, dismissedIncomingCallIds, activeGlobalIncomingCall]);

  // Sync signed-in user ID with Android native background call & message monitor
  useEffect(() => {
    if (loggedInCustomer?.id) {
      syncNativeUserSession(loggedInCustomer.id, loggedInCustomer.name);
    } else {
      clearNativeUserSession();
    }
  }, [loggedInCustomer?.id, loggedInCustomer?.name]);

  // Handle Android notification tap / Accept action for both cold start and warm start
  useEffect(() => {
    const handleNativeLaunchAction = (payload: NativeLaunchAction | null) => {
      if (!payload?.action) return;
      void unlockGgAudio();
      setMenuSheetOpen(false);
      setCategoriesSheetOpen(false);
      setSortSheetOpen(false);
      setGenderSheetOpen(false);
      setFiltersSheetOpen(false);
      setSelectedProduct(null);

      if (payload.action === 'accept_call' && payload.callId) {
        stopGgIncomingRingtone(payload.callId);
        closeGgIncomingCallNotification(payload.callId);
        setPendingAcceptCallId(payload.callId);
        setPortalView('gg-message');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (payload.action === 'open_thread' && payload.threadId) {
        closeGgIncomingMessageNotification(payload.threadId);
        setPendingOpenThreadId(payload.threadId);
        setPortalView('gg-message');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (
        payload.action === 'open_call' ||
        payload.action === 'open_messages'
      ) {
        setPortalView('gg-message');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    const initialIntent = consumePendingNativeLaunchIntent();
    if (initialIntent) {
      handleNativeLaunchAction(initialIntent);
    }

    const onNativeIntentEvent = (event: Event) => {
      const detail = (event as CustomEvent<NativeLaunchAction>).detail;
      handleNativeLaunchAction(detail || consumePendingNativeLaunchIntent());
    };

    window.addEventListener('gg-native-call-intent', onNativeIntentEvent);
    return () => {
      window.removeEventListener('gg-native-call-intent', onNativeIntentEvent);
    };
  }, [loggedInCustomer?.id]);

  // Global Messenger-style message notifications while user is outside GG MESSAGE or app is backgrounded
  const storefrontSeenThreadStateRef = useRef<Map<string, string>>(new Map());
  const storefrontMsgInitRef = useRef(false);
  useEffect(() => {
    if (!loggedInCustomer?.id || portalView === 'gg-message') {
      storefrontSeenThreadStateRef.current.clear();
      storefrontMsgInitRef.current = false;
      return;
    }
    const myId = loggedInCustomer.id;
    const unsubscribe = api.subscribeGgChatThreads(
      myId,
      (threads) => {
        if (!storefrontMsgInitRef.current) {
          for (const t of threads) {
            const unread = Number(t.unreadCountByUser?.[myId] || 0);
            storefrontSeenThreadStateRef.current.set(
              t.id,
              `${unread}:${t.updatedAt}`
            );
          }
          storefrontMsgInitRef.current = true;
          return;
        }

        const prefs = readGgUserPrefs(myId);
        const canNotify =
          getGgNotificationPermission() === 'granted' ||
          isAndroidNativeBridgeAvailable();

        for (const t of threads) {
          const unread = Number(t.unreadCountByUser?.[myId] || 0);
          const stateKey = `${unread}:${t.updatedAt}`;
          const prevKey = storefrontSeenThreadStateRef.current.get(t.id);
          storefrontSeenThreadStateRef.current.set(t.id, stateKey);

          if (
            unread > 0 &&
            prevKey !== stateKey &&
            t.lastSenderId &&
            t.lastSenderId !== myId
          ) {
            const peerId =
              t.participantAId === myId ? t.participantBId : t.participantAId;
            if (
              prefs.blockedPeerIds.includes(peerId) ||
              prefs.mutedPeerIds.includes(peerId)
            ) {
              continue;
            }
            const senderName =
              (t.participantAId === myId
                ? t.participantBName
                : t.participantAName) || 'Customer';
            const senderAvatar =
              t.participantAId === myId
                ? t.participantBAvatar
                : t.participantAAvatar;

            playGgIncomingMessageSound();
            if (canNotify) {
              showGgIncomingMessageNotification(
                {
                  threadId: t.id,
                  senderName,
                  senderAvatar,
                  previewText: t.lastMessageText || 'Sent a message',
                },
                () => {
                  setMenuSheetOpen(false);
                  setCategoriesSheetOpen(false);
                  setSortSheetOpen(false);
                  setGenderSheetOpen(false);
                  setFiltersSheetOpen(false);
                  setSelectedProduct(null);
                  setPendingOpenThreadId(t.id);
                  setPortalView('gg-message');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              );
            }
          }
        }
      },
      () => undefined
    );
    return () => unsubscribe();
  }, [loggedInCustomer?.id, portalView]);

  const handleLaunchGgMessage = () => {
    dismissSearchKeyboard();
    void unlockGgAudio();
    if (getGgNotificationPermission() === 'default') {
      void requestGgNotificationPermission();
    }
    setMenuSheetOpen(false);
    setCategoriesSheetOpen(false);
    setSortSheetOpen(false);
    setGenderSheetOpen(false);
    setFiltersSheetOpen(false);
    setSelectedProduct(null);
    setPortalView('gg-message');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const refresh = () => setNowMs(Date.now());
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuSheetOpen(false);
        setCategoriesSheetOpen(false);
        setSortSheetOpen(false);
        setGenderSheetOpen(false);
        setFiltersSheetOpen(false);
        setSubCategoryMenuOpen(false);
        setTrackOrderOpen(false);
        if (!ggAiMinimizedRef.current) {
          setGgAiModalOpen(false);
        }
        setShareImagesModal(null);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  // Sync favorites from signed-in customer profile (merging any locally saved favorites)
  useEffect(() => {
    if (!loggedInCustomer) return;
    const remoteFavs = Array.isArray(loggedInCustomer.favoriteProductIds)
      ? loggedInCustomer.favoriteProductIds.filter(Boolean)
      : [];
    const localFavs = readStoredFavoriteIds();
    const merged = Array.from(new Set([...remoteFavs, ...localFavs]));
    setFavoriteProductIds(merged);
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // ignore storage errors
    }
    if (merged.length > remoteFavs.length) {
      void api
        .updateCustomerFavorites(loggedInCustomer.id, merged)
        .then((updated) => onCustomerUpdated?.(updated))
        .catch(() => undefined);
    }
  }, [loggedInCustomer?.id]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const refCode = (params.get('ref') || '').trim();
      if (refCode) {
        localStorage.setItem('gg_referred_by_v1', refCode);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const initialParsedUrlRef = useRef<ReturnType<typeof parseStorefrontUrl> | null>(
    null
  );
  if (!initialParsedUrlRef.current) {
    initialParsedUrlRef.current =
      typeof window !== 'undefined'
        ? parseStorefrontUrl(window.location.href, ALL_PRESET_PRODUCT_CATEGORIES)
        : {
            productKey: '',
            extractedId: '',
            extractedSlug: '',
            gender: 'ALL',
            category: 'ALL',
            subCategory: 'ALL',
            categorySlugRaw: '',
          };
  }

  // View Panel section filter ('all' | 'discount' | 'shopping')
  const [sectionTab, setSectionTab] = useState<'all' | 'discount' | 'shopping'>(
    'all'
  );
  const [shoppingCategory, setShoppingCategory] = useState<string>(
    () => initialParsedUrlRef.current?.category || 'ALL'
  );
  const [shoppingSubCategory, setShoppingSubCategory] = useState<string>(
    () => initialParsedUrlRef.current?.subCategory || 'ALL'
  );
  const [subCategoryMenuOpen, setSubCategoryMenuOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visualSearch, setVisualSearch] = useState<VisualSearchState | null>(null);
  const [catalogVisualSignatures, setCatalogVisualSignatures] = useState<
    Map<string, VisualSignature>
  >(() => new Map());
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchBarStickyRef = useRef<HTMLDivElement | null>(null);
  const visualSearchInputRef = useRef<HTMLInputElement | null>(null);
  const visualSearchReqIdRef = useRef(0);
  const visualPreviewUrlRef = useRef<string>('');
  const [isSearchBarSticky, setIsSearchBarSticky] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<
    'featured' | 'price_asc' | 'price_desc' | 'discount_desc' | 'rating_desc'
  >('featured');
  const [genderFilter, setGenderFilter] = useState<StorefrontGenderFilter>(
    () => initialParsedUrlRef.current?.gender || 'ALL'
  );
  const [priceRangeFilter, setPriceRangeFilter] = useState<
    'ALL' | 'under_299' | '300_599' | '600_999' | '1000_plus'
  >('ALL');
  const [minDiscountFilter, setMinDiscountFilter] = useState<number>(0);
  const [minRatingFilter, setMinRatingFilter] = useState<number>(0);
  const [inStockOnlyFilter, setInStockOnlyFilter] = useState<boolean>(false);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [failedAdImage, setFailedAdImage] = useState(false);
  const [shareImagesBusyId, setShareImagesBusyId] = useState<string | null>(null);
  const [shareImagesModal, setShareImagesModal] = useState<{
    productName: string;
    shareUrl: string;
    imageUrls: string[];
    product?: PublicShopProduct;
  } | null>(null);

  // Product Detail & Direct Order Modal
  const [selectedProduct, setSelectedProduct] =
    useState<PublicShopProduct | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedProductImageUrl, setSelectedProductImageUrl] = useState('');
  const [modalStep, setModalStep] = useState<
    'detail' | 'address' | 'checkout' | 'success'
  >('detail');
  const [orderQty, setOrderQty] = useState('1');
  const [selectedVariantSize, setSelectedVariantSize] = useState('');
  const [addingToCart, setAddingToCart] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [customerEmailInput, setCustomerEmailInput] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerCity, setCustomerCity] = useState('');
  const [customerState, setCustomerState] = useState('');
  const [customerPinCode, setCustomerPinCode] = useState('');
  const [selectedAddressOptionId, setSelectedAddressOptionId] = useState('primary');
  const [addingNewAddressMode, setAddingNewAddressMode] = useState(false);
  const [saveNewAddressToAccount, setSaveNewAddressToAccount] = useState(true);
  const [addressStepError, setAddressStepError] = useState('');
  const [savingAddressContinue, setSavingAddressContinue] = useState(false);
  const [customerNote, setCustomerNote] = useState('');
  const [paymentMethod, setPaymentMethod] =
    useState<CustomerOrderPaymentMethod>('COD');
  const [upiScreenshotDataUrl, setUpiScreenshotDataUrl] = useState('');
  const [uploadingScreenshot, setUploadingScreenshot] = useState(false);
  const [uploadingScreenshotProgress, setUploadingScreenshotProgress] = useState<
    number | null
  >(null);
  const [upiCopied, setUpiCopied] = useState(false);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [placedOrder, setPlacedOrder] = useState<CustomerOrder | null>(null);

  const sym = settings?.currencySymbol || '₹';
  const { isBangladesh: geoIsBangladesh } = useBangladeshDetection();
  const bdConfig = resolveBangladeshConfig(settings);
  const bdFeatureEnabled = bdConfig.enabled !== false;
  const isBangladesh =
    bdFeatureEnabled &&
    (geoIsBangladesh ||
      Boolean(loggedInCustomer && isBangladeshClient(loggedInCustomer)));
  const bdtRate = bdConfig.inrToBdtRate;
  const bdFeatureEnabledRef = useRef(bdFeatureEnabled);
  bdFeatureEnabledRef.current = bdFeatureEnabled;

  const triggerStoreNotice = (msg: string) => {
    setStoreNotice(msg);
    setTimeout(() => {
      setStoreNotice((prev) => (prev === msg ? '' : prev));
    }, 2800);
  };

  const viewPanel: ViewPanelConfig = useMemo(() => {
    const vp = settings?.viewPanel;
    return {
      advertisement: {
        ...DEFAULT_VIEW_PANEL_CONFIG.advertisement,
        ...(vp?.advertisement || {}),
        enabled: vp?.advertisement?.enabled !== false,
      },
      discount: {
        ...DEFAULT_VIEW_PANEL_CONFIG.discount,
        ...(vp?.discount || {}),
        offers: Array.isArray(vp?.discount?.offers) ? vp.discount.offers : [],
      },
      shopping: {
        ...DEFAULT_VIEW_PANEL_CONFIG.shopping,
        ...(vp?.shopping || {}),
        enabled: vp?.shopping?.enabled !== false,
        includeCatalogProducts: vp?.shopping?.includeCatalogProducts !== false,
        items: Array.isArray(vp?.shopping?.items) ? vp.shopping.items : [],
      },
      updatedAt: vp?.updatedAt || '',
    };
  }, [settings?.viewPanel]);

  const hasRegularAdContent = Boolean(
    ((viewPanel.advertisement.videoUrl || viewPanel.advertisement.imageDataUrl) &&
      !failedAdImage) ||
      viewPanel.advertisement.title.trim()
  );
  const isSubscriptionAdMode = Boolean(
    viewPanel.advertisement.subscriptionAdMode
  );
  const isAutoCycleAd =
    !isSubscriptionAdMode &&
    Boolean(viewPanel.advertisement.autoCycleSubscriptionAd);
  const showAdvertisement =
    viewPanel.advertisement.enabled &&
    (isSubscriptionAdMode || isAutoCycleAd || hasRegularAdContent);

  useEffect(() => {
    if (!viewPanel.advertisement.enabled || !isAutoCycleAd) {
      setAutoCycleShowSubscription(false);
      return;
    }
    if (!hasRegularAdContent) {
      setAutoCycleShowSubscription(true);
      return;
    }
    setAutoCycleShowSubscription(false);
    const interval = window.setInterval(() => {
      setAutoCycleShowSubscription((prev) => !prev);
    }, 3000);
    return () => window.clearInterval(interval);
  }, [viewPanel.advertisement.enabled, isAutoCycleAd, hasRegularAdContent]);

  const primarySubscription = useMemo(
    () => pickPrimaryCustomerSubscription(customerSubscriptions, nowMs),
    [customerSubscriptions, nowMs]
  );
  const subscriptionStatus = useMemo(
    () => resolveSubscriptionEffectiveStatus(primarySubscription, nowMs),
    [primarySubscription, nowMs]
  );
  const subscriptionRemainingDays = useMemo(
    () => getSubscriptionRemainingDays(primarySubscription, nowMs),
    [primarySubscription, nowMs]
  );
  const hasActiveSubscription = useMemo(
    () =>
      Boolean(loggedInCustomer?.id) &&
      hasActiveDeliverySubscription(
        customerSubscriptions,
        loggedInCustomer?.id,
        nowMs
      ),
    [customerSubscriptions, loggedInCustomer?.id, nowMs]
  );

  const approvedSellerIdsSet = useMemo(
    () => new Set(approvedSellerIds),
    [approvedSellerIds]
  );

  const blockedSellerIdsSet = useMemo(
    () => new Set(blockedSellerIds),
    [blockedSellerIds]
  );

  const placementRule = settings?.highlightConfig?.placementRule || 'top_featured';

  const shoppingItems: PublicShopProduct[] = useMemo(() => {
    const customItems: PublicShopProduct[] = viewPanel.shopping.items.map(
      (item) => {
        const gallery =
          Array.isArray(item.imageDataUrls) && item.imageDataUrls.length > 0
            ? item.imageDataUrls.filter(Boolean)
            : item.imageDataUrl
              ? [item.imageDataUrl]
              : [];
        return {
          id: item.id,
          productNumber: item.productNumber,
          name: String(item.name || 'Product'),
          category: item.category || PRODUCT_CATEGORIES[0],
          subCategory: item.subCategory,
          price: Number(item.price) || 0,
          originalPrice: item.originalPrice,
          highlighted: Boolean(item.highlighted),
          highlightPlacement: item.highlightPlacement,
          size: item.size,
          color: item.color,
          isGold: Boolean(item.isGold),
          imageDataUrl: gallery[0] || '',
          imageDataUrls: gallery,
          videoUrl: item.videoUrl,
          description: item.description,
          sellerId: item.sellerId,
          sellerName: item.sellerName,
          sellerPaymentUpiId: item.sellerPaymentUpiId,
          sellerPaymentBankAccountName: item.sellerPaymentBankAccountName,
          sellerPaymentBankName: item.sellerPaymentBankName,
          sellerPaymentBankAccountNo: item.sellerPaymentBankAccountNo,
          sellerPaymentBankIfscBranch: item.sellerPaymentBankIfscBranch,
          sellerPaymentQrDataUrl: item.sellerPaymentQrDataUrl,
        };
      }
    );

    const eligibleCatalogProducts = products.filter((prod) => {
      const sid = String(prod.sellerId || '').trim();
      if (!sid || sid.toLowerCase() === 'admin') return true;
      if (
        prod.sellerApprovalStatus === 'pending' ||
        prod.sellerApprovalStatus === 'rejected'
      ) {
        return false;
      }
      if (prod.sellerApprovalStatus && prod.sellerApprovalStatus !== 'approved') {
        return false;
      }
      if (blockedSellerIdsSet.has(sid)) return false;
      if (sellersLoaded && approvedSellerIdsSet.size > 0) {
        return (
          approvedSellerIdsSet.has(sid) ||
          prod.sellerApprovalStatus === 'approved' ||
          !prod.sellerApprovalStatus
        );
      }
      return true;
    });

    const catalogItems: PublicShopProduct[] = viewPanel.shopping.includeCatalogProducts
      ? eligibleCatalogProducts.map((prod) => {
          const gallery =
            Array.isArray(prod.imageDataUrls) && prod.imageDataUrls.length > 0
              ? prod.imageDataUrls.filter(Boolean)
              : prod.imageDataUrl
                ? [prod.imageDataUrl]
                : [];
          return {
            id: `cat-${prod.id}`,
            catalogProductId: prod.id,
            productNumber: prod.productNumber,
            name: String(prod.name || 'Product'),
            audience: prod.audience,
            category: prod.category || PRODUCT_CATEGORIES[0],
            subCategory: prod.subCategory,
            price: Number(prod.sellingPrice) || 0,
            originalPrice: prod.originalPrice,
            highlighted: isProductHighlightActive(prod),
            highlightPlacement: prod.highlightPlacement,
            boosted: isProductBoostActive(prod),
            boostPercentage: prod.boostPercentage,
            boostLevel: prod.boostLevel,
            boostExpiresAt: prod.boostExpiresAt,
            size: prod.size,
            color: prod.color,
            isGold: Boolean(prod.isGold),
            stockQty: prod.stockQty,
            imageDataUrl: gallery[0] || '',
            imageDataUrls: gallery,
            videoUrl: prod.videoUrl,
            description: prod.description,
            sellerId: prod.sellerId,
            sellerName: prod.sellerName,
            sourceUrl: prod.sourceUrl,
            sourcePlatform: prod.sourcePlatform,
            viewCount: prod.viewCount,
            wishlistCount: prod.wishlistCount,
            orderCount: prod.orderCount,
            createdAt: prod.createdAt,
            sellerPaymentUpiId: prod.sellerPaymentUpiId,
            sellerPaymentBankAccountName: prod.sellerPaymentBankAccountName,
            sellerPaymentBankName: prod.sellerPaymentBankName,
            sellerPaymentBankAccountNo: prod.sellerPaymentBankAccountNo,
            sellerPaymentBankIfscBranch: prod.sellerPaymentBankIfscBranch,
            sellerPaymentQrDataUrl: prod.sellerPaymentQrDataUrl,
          };
        })
      : [];

    return [...catalogItems, ...customItems];
  }, [
    viewPanel.shopping.items,
    viewPanel.shopping.includeCatalogProducts,
    products,
    approvedSellerIdsSet,
    blockedSellerIdsSet,
    sellersLoaded,
  ]);

  const storefrontCategoryOptions = useMemo(() => {
    const baseSet = new Set<string>(PRODUCT_CATEGORIES);
    const extras: string[] = [];
    for (const item of shoppingItems) {
      const cat = String(item.category || '').trim();
      if (cat && !baseSet.has(cat) && !extras.includes(cat)) {
        extras.push(cat);
      }
    }
    return [...PRODUCT_CATEGORIES, ...extras];
  }, [shoppingItems]);

  const handledCustomUrlCategoryRef = useRef(false);
  useEffect(() => {
    if (handledCustomUrlCategoryRef.current) return;
    const rawSlug = initialParsedUrlRef.current?.categorySlugRaw;
    if (!rawSlug) {
      handledCustomUrlCategoryRef.current = true;
      return;
    }
    if (shoppingCategory !== 'ALL') {
      handledCustomUrlCategoryRef.current = true;
      return;
    }
    const matched = matchCategoryBySlugOrName(rawSlug, storefrontCategoryOptions);
    if (matched !== 'ALL') {
      handledCustomUrlCategoryRef.current = true;
      setShoppingCategory(matched);
    }
  }, [storefrontCategoryOptions, shoppingCategory]);

  const reviewsByProductId = useMemo(() => {
    const map = new Map<string, ProductReview[]>();
    for (const rev of productReviews) {
      if (!rev.productId) continue;
      const list = map.get(rev.productId) || [];
      list.push(rev);
      map.set(rev.productId, list);
    }
    return map;
  }, [productReviews]);

  const ratingSummaryByProductId = useMemo(() => {
    const map = new Map<string, { avg: number; count: number }>();
    for (const [pid, list] of reviewsByProductId.entries()) {
      if (list.length === 0) continue;
      const total = list.reduce((s, r) => s + (Number(r.rating) || 0), 0);
      map.set(pid, {
        avg: Number((total / list.length).toFixed(1)),
        count: list.length,
      });
    }
    return map;
  }, [reviewsByProductId]);

  const activeFiltersCount =
    (priceRangeFilter !== 'ALL' ? 1 : 0) +
    (minDiscountFilter > 0 ? 1 : 0) +
    (minRatingFilter > 0 ? 1 : 0) +
    (inStockOnlyFilter ? 1 : 0);

  const hasActiveCatalogFilter = Boolean(
    searchQuery.trim() ||
      visualSearch ||
      shoppingCategory !== 'ALL' ||
      shoppingSubCategory !== 'ALL' ||
      genderFilter !== 'ALL' ||
      activeFiltersCount > 0
  );

  const clearVisualSearch = () => {
    visualSearchReqIdRef.current += 1;
    if (visualPreviewUrlRef.current) {
      URL.revokeObjectURL(visualPreviewUrlRef.current);
      visualPreviewUrlRef.current = '';
    }
    setVisualSearch(null);
  };

  useEffect(() => {
    return () => {
      if (visualPreviewUrlRef.current) {
        URL.revokeObjectURL(visualPreviewUrlRef.current);
        visualPreviewUrlRef.current = '';
      }
    };
  }, []);

  const resetAllShoppingFilters = () => {
    setSearchQuery('');
    clearVisualSearch();
    setShoppingCategory('ALL');
    setShoppingSubCategory('ALL');
    setSubCategoryMenuOpen(false);
    setSortBy('featured');
    setGenderFilter('ALL');
    setPriceRangeFilter('ALL');
    setMinDiscountFilter(0);
    setMinRatingFilter(0);
    setInStockOnlyFilter(false);
  };

  const smartProfile = useMemo(
    () => mergeSmartProfiles(localSmartProfile, loggedInCustomer),
    [localSmartProfile, loggedInCustomer]
  );

  const popularityByProductId = useMemo(() => {
    const map = new Map<string, ProductPopularitySignals>();
    for (const item of shoppingItems) {
      const canonicalId = (item.catalogProductId || item.id).replace(/^cat-/, '');
      const ratingSummary = ratingSummaryByProductId.get(canonicalId);
      map.set(canonicalId, {
        avgRating: ratingSummary?.avg || 0,
        reviewCount: ratingSummary?.count || 0,
        orderCount: item.orderCount || 0,
        wishlistCount: item.wishlistCount || 0,
        viewCount: item.viewCount || 0,
      });
    }
    for (const ord of customerOrders) {
      const ordItems = Array.isArray(ord.items) && ord.items.length > 0 ? ord.items : [];
      for (const it of ordItems) {
        const cid = String(it.productId || it.id || '').replace(/^cat-/, '');
        if (!cid) continue;
        const curr = map.get(cid) || {};
        map.set(cid, {
          ...curr,
          orderCount: (curr.orderCount || 0) + Math.max(1, Number(it.quantity) || 1),
        });
      }
    }
    return map;
  }, [shoppingItems, ratingSummaryByProductId, customerOrders]);

  const trackSmartEngagement = (
    item: PublicShopProduct,
    type: SmartInteractionType,
    qty = 1
  ) => {
    const canonicalId = (item.catalogProductId || item.id).replace(/^cat-/, '');
    const nextProfile = recordSmartInteraction({
      productId: canonicalId,
      category: item.category,
      price: item.price,
      type,
      quantity: qty,
    });
    setLocalSmartProfile(nextProfile);

    if (loggedInCustomer) {
      if (engagementSyncTimerRef.current !== null) {
        window.clearTimeout(engagementSyncTimerRef.current);
      }
      const customerId = loggedInCustomer.id;
      engagementSyncTimerRef.current = window.setTimeout(() => {
        void api.syncCustomerEngagementProfile(customerId, nextProfile);
      }, 900);
    }

    if (item.catalogProductId) {
      if (type === 'view') {
        if (!viewedThisSessionRef.current.has(item.catalogProductId)) {
          viewedThisSessionRef.current.add(item.catalogProductId);
          void api.incrementProductPopularity(item.catalogProductId, 'viewCount', 1);
        }
      } else if (type === 'wishlist') {
        void api.incrementProductPopularity(item.catalogProductId, 'wishlistCount', 1);
      }
    }
  };

  const smartSearchEvaluation = useMemo(() => {
    const q = searchQuery.trim();
    let list =
      shoppingCategory === 'ALL'
        ? shoppingItems
        : shoppingItems.filter((item) => item.category === shoppingCategory);

    if (shoppingCategory !== 'ALL' && shoppingSubCategory !== 'ALL') {
      list = list.filter((item) =>
        matchesProductSubCategory(item, shoppingSubCategory)
      );
    }

    const searchScores = new Map<string, number>();
    let fuzzyUsed = false;

    if (q) {
      const matchedItems: PublicShopProduct[] = [];
      for (const item of list) {
        const res = scoreProductSearchMatch(item, q);
        if (res.matched) {
          matchedItems.push(item);
          searchScores.set(item.id, res.score);
          if (res.fuzzyUsed) fuzzyUsed = true;
        }
      }
      list = matchedItems;
    }

    const visualScores = new Map<string, number>();
    const visualTiers = new Map<string, VisualCategoryTier>();
    if (visualSearch && !visualSearch.loading) {
      const queryProfile = {
        category: visualSearch.category,
        subCategory: visualSearch.subCategory,
        productType: visualSearch.productType,
        audience: visualSearch.audience,
        primaryColor: visualSearch.primaryColor,
        secondaryColors: visualSearch.secondaryColors,
        colors: visualSearch.colors,
        material: visualSearch.material,
        keywords: visualSearch.keywords,
        pattern: visualSearch.pattern,
        style: visualSearch.style,
        brightness: visualSearch.brightness,
        isGold: visualSearch.isGold,
        confidence: visualSearch.confidence,
        signature: visualSearch.signature,
      };

      const exactMatches: Array<{ item: PublicShopProduct; rankScore: number }> = [];
      const relatedMatches: Array<{
        item: PublicShopProduct;
        similarityPct: number;
        rankScore: number;
      }> = [];
      const fallbackCandidates: Array<{
        item: PublicShopProduct;
        similarityPct: number;
        rankScore: number;
        categoryTier: VisualCategoryTier;
      }> = [];

      for (const item of list) {
        const res = computeVisualSimilarityMatch(
          queryProfile,
          item,
          catalogVisualSignatures.get(item.id)
        );
        visualTiers.set(item.id, res.categoryTier);
        if (res.matched) {
          visualScores.set(item.id, res.rankScore);
          if (res.categoryTier === 'exact') {
            exactMatches.push({ item, rankScore: res.rankScore });
          } else if (res.categoryTier === 'related') {
            relatedMatches.push({
              item,
              similarityPct: res.similarityPct,
              rankScore: res.rankScore,
            });
          }
        } else if (
          res.categoryTier !== 'mismatch' &&
          res.similarityPct >= VISUAL_SIMILARITY_FALLBACK_THRESHOLD
        ) {
          fallbackCandidates.push({
            item,
            similarityPct: res.similarityPct,
            rankScore: res.rankScore,
            categoryTier: res.categoryTier,
          });
        }
      }

      exactMatches.sort((a, b) => b.rankScore - a.rankScore);
      relatedMatches.sort((a, b) => b.rankScore - a.rankScore);

      const finalVisualMatches: PublicShopProduct[] = exactMatches.map((m) => m.item);

      // Show related-category matches below exact-category matches only when helpful
      if (exactMatches.length === 0) {
        for (const rm of relatedMatches) {
          finalVisualMatches.push(rm.item);
        }
      } else if (exactMatches.length < 4 && relatedMatches.length > 0) {
        const extraLimit = Math.max(0, 6 - exactMatches.length);
        for (const rm of relatedMatches.slice(0, extraLimit)) {
          finalVisualMatches.push(rm.item);
        }
      }

      // Close within-category / related fallback ONLY if strict match had fewer than 3
      // (never fills with unrelated-category items)
      if (finalVisualMatches.length < 3 && fallbackCandidates.length > 0) {
        fallbackCandidates.sort((a, b) => {
          const tierDiff =
            (b.categoryTier === 'exact' ? 1 : 0) - (a.categoryTier === 'exact' ? 1 : 0);
          if (tierDiff !== 0) return tierDiff;
          return b.similarityPct - a.similarityPct;
        });
        const needed = Math.max(0, 5 - finalVisualMatches.length);
        for (const extra of fallbackCandidates.slice(0, needed)) {
          finalVisualMatches.push(extra.item);
          visualScores.set(extra.item.id, extra.rankScore);
          visualTiers.set(extra.item.id, extra.categoryTier);
        }
      }

      list = finalVisualMatches;
    }

    if (genderFilter !== 'ALL') {
      list = list.filter((item) => {
        if (item.audience === 'Both / Unisex') {
          return true;
        }
        if (item.audience === 'Men') {
          return genderFilter === 'men';
        }
        if (item.audience === 'Women') {
          return genderFilter === 'women';
        }

        const haystack = `${item.category} ${item.name} ${item.description || ''}`.toLowerCase();
        const isMenExplicit = /\b(men|mens|men's|gents|boy|boys|shirt|trouser|beard|half pant|full pant)\b/.test(
          haystack
        ) && !/\b(women|women's|womens|ladies|girl|girls)\b/.test(haystack);
        const isWomenCategory =
          item.category === "Women's Clothing" ||
          item.category === 'Saree' ||
          item.category === 'Top' ||
          item.category === 'Kurti' ||
          item.category === 'Bottom Wear' ||
          item.category === 'Nightwear & Loungewear' ||
          item.category === 'Maternity & Nursing' ||
          item.category === 'Bridal & Ethnic Wear' ||
          item.category === 'Personal Care & Hygiene' ||
          item.category === 'Fashion & Jewellery' ||
          item.category === 'Cosmetics & Makeup' ||
          item.category === 'Innerwear & Essentials' ||
          item.category === "Women's Jewellery" ||
          item.category === 'Cosmetics' ||
          item.category === 'Cosmetics & Beauty Products' ||
          item.category === "Women's Innerwear" ||
          /\b(women|womens|women's|girl|girls|ladies|saree|kurti|lehenga|blouse|bra|panty|lingerie|bangle|earring|necklace|bridal|lipstick|makeup|handbag|purse|palazzo|sharara|kaftan|nighty|maternity|sanitary|menstrual)\b/.test(
            haystack
          );
        const isUnisex =
          item.category === 'Perfumes & Fragrances' ||
          item.category === 'Watches & Accessories' ||
          item.category === 'Fashion Accessories' ||
          item.category === 'Bags & Handbags' ||
          item.category === 'Bags & Wallets' ||
          item.category === 'Bags & Backpacks' ||
          item.category === 'Sunglasses & Eyewear' ||
          item.category === 'Caps & Hats' ||
          item.category === 'Shoes' ||
          item.category === 'Footwear' ||
          item.category === 'Skincare' ||
          item.category === 'Hair Care & Styling' ||
          item.category === 'Activewear & Sportswear' ||
          item.category === 'Winter Collection' ||
          item.category === 'Gift Hampers & Combos' ||
          item.category === 'Home & Living' ||
          /\b(unisex|watch|perfume|fragrance|sunglass|gift|combo|essential|skincare|shampoo|sunscreen|sneakers|wallet)\b/.test(
            haystack
          );

        if (genderFilter === 'women') return isWomenCategory || (isUnisex && !isMenExplicit);
        if (genderFilter === 'men') return isMenExplicit || (isUnisex && !isWomenCategory);
        return isUnisex || (!isMenExplicit && !isWomenCategory);
      });
    }

    if (priceRangeFilter !== 'ALL') {
      list = list.filter((item) => {
        if (priceRangeFilter === 'under_299') return item.price <= 299;
        if (priceRangeFilter === '300_599') return item.price >= 300 && item.price <= 599;
        if (priceRangeFilter === '600_999') return item.price >= 600 && item.price <= 999;
        return item.price >= 1000;
      });
    }

    if (minDiscountFilter > 0) {
      list = list.filter((item) => {
        if (!item.originalPrice || item.originalPrice <= item.price) return false;
        const pct = Math.round(
          ((item.originalPrice - item.price) / item.originalPrice) * 100
        );
        return pct >= minDiscountFilter;
      });
    }

    if (minRatingFilter > 0) {
      list = list.filter((item) => {
        const canonicalId = item.catalogProductId || item.id;
        const summary = ratingSummaryByProductId.get(canonicalId);
        return Boolean(summary && summary.avg >= minRatingFilter);
      });
    }

    if (inStockOnlyFilter) {
      list = list.filter((item) => item.stockQty === undefined || item.stockQty > 0);
    }

    if (sortBy === 'price_asc') {
      return {
        items: [...list].sort((a, b) => a.price - b.price),
        fuzzyUsed,
      };
    }
    if (sortBy === 'price_desc') {
      return {
        items: [...list].sort((a, b) => b.price - a.price),
        fuzzyUsed,
      };
    }
    if (sortBy === 'discount_desc') {
      const getDisc = (it: PublicShopProduct) =>
        it.originalPrice && it.originalPrice > it.price
          ? ((it.originalPrice - it.price) / it.originalPrice) * 100
          : 0;
      return {
        items: [...list].sort((a, b) => getDisc(b) - getDisc(a)),
        fuzzyUsed,
      };
    }
    if (sortBy === 'rating_desc') {
      const getRating = (it: PublicShopProduct) => {
        const summary = ratingSummaryByProductId.get(it.catalogProductId || it.id);
        return summary ? summary.avg : 0;
      };
      return {
        items: [...list].sort((a, b) => getRating(b) - getRating(a)),
        fuzzyUsed,
      };
    }

    const rankingCtx = {
      profile: smartProfile,
      impressions: impressionCounts,
      popularityByProductId,
      rotationSeed,
      placementRule,
      selectedCategory: shoppingCategory,
    };

    if (visualSearch && !visualSearch.loading && !q) {
      const rankedVisual = [...list].sort((a, b) => {
        const tierRank = (id: string) =>
          visualTiers.get(id) === 'exact' ? 2 : visualTiers.get(id) === 'related' ? 1 : 0;
        const tierDiff = tierRank(b.id) - tierRank(a.id);
        if (tierDiff !== 0) return tierDiff;
        const scoreDiff = (visualScores.get(b.id) || 0) - (visualScores.get(a.id) || 0);
        if (scoreDiff !== 0) return scoreDiff;
        return computeCompositeSmartScore(b, rankingCtx) - computeCompositeSmartScore(a, rankingCtx);
      });
      return { items: rankedVisual, fuzzyUsed };
    }

    if (q || (visualSearch && !visualSearch.loading)) {
      const rankedSearch = [...list].sort((a, b) => {
        const combinedB = (searchScores.get(b.id) || 0) + (visualScores.get(b.id) || 0);
        const combinedA = (searchScores.get(a.id) || 0) + (visualScores.get(a.id) || 0);
        const matchScoreDiff = combinedB - combinedA;
        if (Math.abs(matchScoreDiff) > 45) return matchScoreDiff;
        const smartB = computeCompositeSmartScore(b, rankingCtx);
        const smartA = computeCompositeSmartScore(a, rankingCtx);
        return (
          combinedB * 10 +
          smartB * 0.35 -
          (combinedA * 10 + smartA * 0.35)
        );
      });
      return { items: rankedSearch, fuzzyUsed };
    }

    return {
      items: rankSmartShoppingFeed(list, rankingCtx),
      fuzzyUsed: false,
    };
  }, [
    shoppingItems,
    shoppingCategory,
    shoppingSubCategory,
    searchQuery,
    visualSearch,
    catalogVisualSignatures,
    genderFilter,
    priceRangeFilter,
    minDiscountFilter,
    minRatingFilter,
    inStockOnlyFilter,
    sortBy,
    ratingSummaryByProductId,
    placementRule,
    smartProfile,
    impressionCounts,
    popularityByProductId,
    rotationSeed,
  ]);

  const filteredShoppingItems = smartSearchEvaluation.items;
  const searchRescuedWithFuzzy = smartSearchEvaluation.fuzzyUsed;

  const [feedLoopCycles, setFeedLoopCycles] = useState(1);
  const feedLoopSentinelRef = useRef<HTMLDivElement | null>(null);
  const lastFeedLoopAtRef = useRef(0);

  useEffect(() => {
    setFeedLoopCycles(1);
    lastFeedLoopAtRef.current = 0;
  }, [
    filteredShoppingItems.length,
    shoppingCategory,
    shoppingSubCategory,
    searchQuery,
    visualSearch,
    sortBy,
    genderFilter,
    priceRangeFilter,
    minDiscountFilter,
    minRatingFilter,
    inStockOnlyFilter,
    sectionTab,
  ]);

  const loopedShoppingItems = useMemo(() => {
    if (filteredShoppingItems.length === 0) return [];
    const out: Array<{
      item: PublicShopProduct;
      renderKey: string;
    }> = [];
    for (let cycle = 0; cycle < feedLoopCycles; cycle += 1) {
      for (let idx = 0; idx < filteredShoppingItems.length; idx += 1) {
        const item = filteredShoppingItems[idx];
        out.push({
          item,
          renderKey: cycle === 0 ? item.id : `${item.id}__loop-${cycle}-${idx}`,
        });
      }
    }
    return out;
  }, [filteredShoppingItems, feedLoopCycles]);

  const [visibleProductIds, setVisibleProductIds] = useState<string[]>([]);

  useEffect(() => {
    if (!ggAiModalOpen || portalView !== 'shop' || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const cards = Array.from(
      document.querySelectorAll<HTMLElement>('[data-gg-product-id]')
    );
    if (cards.length === 0) {
      setVisibleProductIds([]);
      return;
    }
    const visibleSet = new Set<string>();
    const syncOrdered = () => {
      const ordered: string[] = [];
      for (const el of cards) {
        const pid = el.getAttribute('data-gg-product-id') || '';
        if (pid && visibleSet.has(pid) && !ordered.includes(pid)) {
          ordered.push(pid);
          if (ordered.length >= 8) break;
        }
      }
      setVisibleProductIds(ordered);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const pid = entry.target.getAttribute('data-gg-product-id') || '';
          if (!pid) continue;
          if (entry.isIntersecting) {
            visibleSet.add(pid);
          } else {
            visibleSet.delete(pid);
          }
        }
        syncOrdered();
      },
      { threshold: 0.15 }
    );

    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [ggAiModalOpen, portalView, sectionTab, loopedShoppingItems.length]);

  const ggScreenContext = useMemo<GgScreenContext>(() => {
    const mapProduct = (p: PublicShopProduct): GgScreenContextProduct => ({
      id: p.id,
      name: p.name,
      category: p.category,
      subCategory: p.subCategory,
      price: p.price,
      originalPrice: p.originalPrice,
      color: p.color,
      size: p.size,
      stockQty: p.stockQty,
      snippet: p.description ? p.description.slice(0, 120) : undefined,
    });

    const itemById = new Map<string, PublicShopProduct>();
    for (const item of shoppingItems) {
      itemById.set(item.id, item);
    }

    const visibleProducts = (
      visibleProductIds.length > 0
        ? visibleProductIds
            .map((id) => itemById.get(id))
            .filter((it): it is PublicShopProduct => Boolean(it))
        : filteredShoppingItems.slice(0, 8)
    )
      .slice(0, 8)
      .map(mapProduct);

    return {
      portalView,
      sectionTab,
      accountTab: portalView === 'account' ? accountTab : undefined,
      activeCategory: shoppingCategory,
      activeSubCategory: shoppingSubCategory,
      activeGender: genderFilter,
      activePriceRange: priceRangeFilter,
      searchQuery: searchQuery.trim() || undefined,
      viewingProduct: selectedProduct ? mapProduct(selectedProduct) : null,
      visibleProducts,
    };
  }, [
    portalView,
    sectionTab,
    accountTab,
    shoppingCategory,
    shoppingSubCategory,
    genderFilter,
    priceRangeFilter,
    searchQuery,
    selectedProduct,
    visibleProductIds,
    shoppingItems,
    filteredShoppingItems,
  ]);

  const recentlyViewedItems = useMemo(() => {
    if (recentlyViewedIds.length === 0 || shoppingItems.length === 0) return [];
    const byCanonical = new Map<string, PublicShopProduct>();
    for (const item of shoppingItems) {
      const cid = (item.catalogProductId || item.id).replace(/^cat-/, '');
      if (!byCanonical.has(cid)) byCanonical.set(cid, item);
    }
    return recentlyViewedIds
      .map((id) => byCanonical.get(id))
      .filter((it): it is PublicShopProduct => Boolean(it));
  }, [recentlyViewedIds, shoppingItems]);

  const trendingFallbackItems = useMemo(() => {
    if (shoppingItems.length === 0) return [];
    const shownIds = new Set(
      filteredShoppingItems.map((it) => (it.catalogProductId || it.id).replace(/^cat-/, ''))
    );
    const rankedAll = rankSmartShoppingFeed(shoppingItems, {
      profile: smartProfile,
      impressions: impressionCounts,
      popularityByProductId,
      rotationSeed,
      placementRule,
      selectedCategory: 'ALL',
    });
    return rankedAll
      .filter((it) => !shownIds.has((it.catalogProductId || it.id).replace(/^cat-/, '')))
      .slice(0, 10);
  }, [
    shoppingItems,
    filteredShoppingItems,
    smartProfile,
    impressionCounts,
    popularityByProductId,
    rotationSeed,
    placementRule,
  ]);

  useEffect(() => {
    if (
      sortBy !== 'featured' ||
      hasActiveCatalogFilter ||
      filteredShoppingItems.length === 0
    ) {
      return;
    }
    const topIds = filteredShoppingItems
      .slice(0, 12)
      .map((item) => (item.catalogProductId || item.id).replace(/^cat-/, ''));
    const sig = `${rotationSeed}:${topIds.join(',')}`;
    if (recordedFeedImpressionsRef.current === sig) return;
    recordedFeedImpressionsRef.current = sig;
    recordFeedImpressions(topIds);
  }, [filteredShoppingItems, sortBy, hasActiveCatalogFilter, rotationSeed]);

  const hasDiscountContent =
    viewPanel.discount.enabled &&
    (viewPanel.discount.offers.length > 0 ||
      Boolean(viewPanel.discount.headline.trim()));

  const hasShoppingContent = viewPanel.shopping.enabled;

  const cartItemCount = useMemo(() => {
    if (!loggedInCustomer || !Array.isArray(loggedInCustomer.cart)) return 0;
    return loggedInCustomer.cart.reduce(
      (sum, item) => sum + Math.max(1, Number(item.quantity) || 1),
      0
    );
  }, [loggedInCustomer]);

  const favoriteIdsSet = useMemo(
    () => new Set(favoriteProductIds),
    [favoriteProductIds]
  );

  const isProductFavorited = (item: PublicShopProduct): boolean => {
    const canonical = item.catalogProductId || item.id;
    return favoriteIdsSet.has(canonical) || favoriteIdsSet.has(item.id);
  };

  const favoriteItems = useMemo(
    () =>
      shoppingItems.filter((item) => {
        const canonical = item.catalogProductId || item.id;
        return favoriteIdsSet.has(canonical) || favoriteIdsSet.has(item.id);
      }),
    [shoppingItems, favoriteIdsSet]
  );

  const toggleFavoriteProduct = async (
    item: PublicShopProduct,
    e?: React.MouseEvent
  ) => {
    e?.stopPropagation();
    const canonical = item.catalogProductId || item.id;
    const currentlyFav =
      favoriteIdsSet.has(canonical) || favoriteIdsSet.has(item.id);
    const nextIds = currentlyFav
      ? favoriteProductIds.filter((id) => id !== canonical && id !== item.id)
      : [canonical, ...favoriteProductIds.filter((id) => id !== canonical && id !== item.id)];

    setFavoriteProductIds(nextIds);
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(nextIds));
    } catch {
      // ignore storage errors
    }

    if (!currentlyFav) {
      trackSmartEngagement(item, 'wishlist', 1);
    } else if (item.catalogProductId) {
      void api.incrementProductPopularity(item.catalogProductId, 'wishlistCount', -1);
    }

    triggerStoreNotice(
      currentlyFav
        ? `Removed "${item.name}" from Favorites.`
        : `Saved "${item.name}" to Favorites!`
    );

    if (loggedInCustomer) {
      try {
        const updated = await api.updateCustomerFavorites(
          loggedInCustomer.id,
          nextIds
        );
        onCustomerUpdated?.(updated);
      } catch {
        // local state already updated
      }
    }
  };

  const followerCountsBySeller = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const [sid, prof] of Object.entries(sellerPaymentProfiles)) {
      counts[sid] = Math.max(0, Number(prof?.followersCount) || 0);
    }
    const followDocsCount: Record<string, number> = {};
    for (const f of sellerFollows) {
      if (f.sellerId) {
        followDocsCount[f.sellerId] = (followDocsCount[f.sellerId] || 0) + 1;
      }
    }
    for (const [sid, cnt] of Object.entries(followDocsCount)) {
      counts[sid] = Math.max(counts[sid] || 0, cnt);
    }
    return counts;
  }, [sellerPaymentProfiles, sellerFollows]);

  const followedSellerIdsSet = useMemo(() => {
    if (!loggedInCustomer) return new Set<string>();
    return new Set(
      sellerFollows
        .filter((f) => f.clientId === loggedInCustomer.id)
        .map((f) => f.sellerId)
    );
  }, [sellerFollows, loggedInCustomer]);

  const viewingSellerProfile = viewingSellerId
    ? sellerPaymentProfiles[viewingSellerId]
    : undefined;

  const viewingSellerProducts = useMemo(() => {
    if (!viewingSellerId) return [];
    return shoppingItems.filter((item) => item.sellerId === viewingSellerId);
  }, [shoppingItems, viewingSellerId]);

  type CustomerPortalView =
    | 'shop'
    | 'account'
    | 'seller-hub'
    | 'help-center'
    | 'refer-earn'
    | 'gg-message'
    | 'seller-profile'
    | 'favorites';
  type CustomerSheetType = 'menu' | 'categories' | 'sort' | 'gender' | 'filters' | null;

  interface CustomerHistorySnapshot {
    ggType: 'customer-state';
    view?: 'home' | 'product';
    path?: string;
    productId?: string | null;
    portalView: CustomerPortalView;
    viewingSellerId: string | null;
    accountTab: CustomerDashboardTab;
    selectedProductId: string | null;
    modalStep: 'detail' | 'address' | 'checkout' | 'success';
    authModalOpen: boolean;
    activeSheet: CustomerSheetType;
    shoppingCategory?: string;
    shoppingSubCategory?: string;
    genderFilter?: StorefrontGenderFilter;
  }

  const activeSheet: CustomerSheetType = menuSheetOpen
    ? 'menu'
    : categoriesSheetOpen
      ? 'categories'
      : sortSheetOpen
        ? 'sort'
        : genderSheetOpen
          ? 'gender'
          : filtersSheetOpen
            ? 'filters'
            : null;

  const buildCustomerSig = (s: CustomerHistorySnapshot) =>
    `${s.portalView}|${s.viewingSellerId || ''}|${s.portalView === 'account' ? s.accountTab : ''}|${s.selectedProductId || ''}|${s.selectedProductId ? s.modalStep : ''}|${s.authModalOpen ? 'auth' : ''}|${s.activeSheet || ''}|${s.portalView === 'shop' && !s.viewingSellerId ? `${s.genderFilter || 'ALL'}:${s.shoppingCategory || 'ALL'}:${s.shoppingSubCategory || 'ALL'}` : ''}`;

  const currentCustomerSnapshot: CustomerHistorySnapshot = useMemo(
    () => ({
      ggType: 'customer-state',
      ...(selectedProduct?.id
        ? { view: 'product' as const, productId: selectedProduct.id }
        : portalView === 'shop' &&
            !viewingSellerId &&
            !authModalOpen &&
            !activeSheet &&
            shoppingCategory === 'ALL' &&
            genderFilter === 'ALL'
          ? { view: 'home' as const, path: '/' }
          : {}),
      portalView,
      viewingSellerId,
      accountTab,
      selectedProductId: selectedProduct?.id || null,
      modalStep: selectedProduct ? modalStep : 'detail',
      authModalOpen,
      activeSheet,
      shoppingCategory,
      shoppingSubCategory,
      genderFilter,
    }),
    [
      portalView,
      viewingSellerId,
      accountTab,
      selectedProduct?.id,
      modalStep,
      authModalOpen,
      activeSheet,
      shoppingCategory,
      shoppingSubCategory,
      genderFilter,
    ]
  );

  const shoppingItemsRef = useRef(shoppingItems);
  shoppingItemsRef.current = shoppingItems;
  const selectedProductRef = useRef(selectedProduct);
  selectedProductRef.current = selectedProduct;
  const prevCustomerSnapRef = useRef<CustomerHistorySnapshot>(currentCustomerSnapshot);
  const customerDepthRef = useRef(0);
  const skipCustomerPushRef = useRef(false);
  const customerInitializedRef = useRef(false);
  const directProductEntryRef = useRef(false);

  // Stamp initial customer-state & synchronize sub-views/modals/sheets/clean URLs with browser history
  useEffect(() => {
    const currUrl = window.location.pathname + window.location.search + window.location.hash;
    if (!customerInitializedRef.current) {
      customerInitializedRef.current = true;
      prevCustomerSnapRef.current = currentCustomerSnapshot;
      try {
        const existing = window.history.state as {
          ggType?: string;
          view?: string;
          productId?: string | null;
        } | null;
        const parsedEntry = standaloneMessengerOnly
          ? null
          : parseStorefrontUrl(
              window.location.href,
              ALL_PRESET_PRODUCT_CATEGORIES
            );
        const entryProductKey = parsedEntry
          ? parsedEntry.extractedId || parsedEntry.productKey
          : null;

        if (
          existing?.ggType === 'customer-state' &&
          existing?.view === 'product' &&
          entryProductKey
        ) {
          customerDepthRef.current = 1;
          directProductEntryRef.current =
            currentCustomerSnapshot.selectedProductId === null;
          return;
        }

        if (
          existing?.ggType !== 'customer-state' &&
          existing?.ggType !== 'seller-sub' &&
          existing?.ggType !== 'products-sub' &&
          existing?.ggType !== 'gg-message-sub'
        ) {
          if (entryProductKey) {
            const baseHomeSnap: CustomerHistorySnapshot = {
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
              shoppingCategory: 'ALL',
              shoppingSubCategory: 'ALL',
              genderFilter: 'ALL',
            };
            const initialProductSnap: CustomerHistorySnapshot = {
              ...currentCustomerSnapshot,
              view: 'product',
              productId: entryProductKey,
              selectedProductId:
                currentCustomerSnapshot.selectedProductId || entryProductKey,
            };
            window.history.replaceState(baseHomeSnap, '', '/');
            window.history.pushState(initialProductSnap, '', currUrl);
            customerDepthRef.current = 1;
            directProductEntryRef.current =
              currentCustomerSnapshot.selectedProductId === null;
          } else {
            window.history.replaceState(currentCustomerSnapshot, '', currUrl);
          }
        }
      } catch {
        // ignore history errors
      }
      return;
    }

    if (skipCustomerPushRef.current) {
      skipCustomerPushRef.current = false;
      prevCustomerSnapRef.current = currentCustomerSnapshot;
      return;
    }

    const prev = prevCustomerSnapRef.current;
    const prevSig = buildCustomerSig(prev);
    const nextSig = buildCustomerSig(currentCustomerSnapshot);
    if (prevSig === nextSig) return;

    const replacingSheet =
      prev.activeSheet !== null &&
      currentCustomerSnapshot.activeSheet === null &&
      (prev.portalView !== currentCustomerSnapshot.portalView ||
        prev.selectedProductId !== currentCustomerSnapshot.selectedProductId ||
        prev.authModalOpen !== currentCustomerSnapshot.authModalOpen ||
        prev.shoppingCategory !== currentCustomerSnapshot.shoppingCategory ||
        prev.shoppingSubCategory !== currentCustomerSnapshot.shoppingSubCategory ||
        prev.genderFilter !== currentCustomerSnapshot.genderFilter);
    const replacingOrderSuccess =
      prev.selectedProductId === currentCustomerSnapshot.selectedProductId &&
      prev.modalStep === 'checkout' &&
      currentCustomerSnapshot.modalStep === 'success';
    const replacingAuthTransition =
      prev.authModalOpen &&
      !currentCustomerSnapshot.authModalOpen &&
      (prev.portalView !== currentCustomerSnapshot.portalView ||
        prev.modalStep !== currentCustomerSnapshot.modalStep ||
        prev.selectedProductId !== currentCustomerSnapshot.selectedProductId);
    const replacingDirectProductLoad =
      directProductEntryRef.current &&
      prev.selectedProductId === null &&
      currentCustomerSnapshot.selectedProductId !== null;
    if (replacingDirectProductLoad) {
      directProductEntryRef.current = false;
    }

    const targetUrlObj = new URL(window.location.href);
    targetUrlObj.searchParams.delete('product');
    targetUrlObj.searchParams.delete('category');
    targetUrlObj.searchParams.delete('gender');
    targetUrlObj.searchParams.delete('sub');

    let nextPath = '/';
    if (selectedProduct) {
      nextPath = buildProductPath(selectedProduct);
    } else if (portalView === 'shop' && !viewingSellerId) {
      nextPath = buildBrowsePath({
        gender: genderFilter,
        category: shoppingCategory,
        subCategory: shoppingSubCategory,
      });
    }
    const [cleanPathname, cleanSearch = ''] = nextPath.split('?');
    targetUrlObj.pathname = cleanPathname || '/';
    if (cleanSearch) {
      const cleanParams = new URLSearchParams(cleanSearch);
      cleanParams.forEach((v, k) => targetUrlObj.searchParams.set(k, v));
    }
    const targetUrl =
      targetUrlObj.pathname + targetUrlObj.search + targetUrlObj.hash;

    try {
      if (
        replacingSheet ||
        replacingOrderSuccess ||
        replacingAuthTransition ||
        replacingDirectProductLoad
      ) {
        window.history.replaceState(currentCustomerSnapshot, '', targetUrl);
      } else {
        window.history.pushState(currentCustomerSnapshot, '', targetUrl);
        customerDepthRef.current += 1;
      }
    } catch {
      // ignore history errors
    }

    prevCustomerSnapRef.current = currentCustomerSnapshot;
  }, [currentCustomerSnapshot, selectedProduct, portalView, viewingSellerId, genderFilter, shoppingCategory, shoppingSubCategory]);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const state = e.state as
        | (Omit<CustomerHistorySnapshot, 'ggType'> & { ggType?: string })
        | null;
      if (
        state?.ggType === 'products-sub' ||
        state?.ggType === 'seller-sub' ||
        (state?.ggType === 'gg-message-sub' && portalViewRef.current === 'gg-message')
      ) {
        return;
      }
      if (state?.ggType === 'gg-message-sub' && portalViewRef.current !== 'gg-message') {
        skipCustomerPushRef.current = true;
        setPortalView('gg-message');
        return;
      }

      if (state?.ggType === 'customer-state') {
        const customerState: CustomerHistorySnapshot = {
          ...state,
          ggType: 'customer-state',
        };
        const incomingSig = buildCustomerSig(customerState);
        const returningToHomeFromProduct =
          (customerState.view === 'home' || !customerState.selectedProductId) &&
          (selectedProductRef.current !== null || directProductEntryRef.current);
        if (
          !returningToHomeFromProduct &&
          incomingSig === buildCustomerSig(prevCustomerSnapRef.current)
        ) {
          // Child overlay (SellerHubView or ProductsView) popped back onto this customer-state level
          return;
        }
        customerDepthRef.current = Math.max(0, customerDepthRef.current - 1);
        if (!customerState.selectedProductId) {
          directProductEntryRef.current = false;
          handledQueryProductRef.current = true;
        }
        skipCustomerPushRef.current = true;
        prevCustomerSnapRef.current = customerState;

        setPortalView(
          standaloneMessengerOnly
            ? customerState.portalView === 'account'
              ? 'account'
              : 'gg-message'
            : customerState.portalView || 'shop'
        );
        setViewingSellerId(customerState.viewingSellerId ?? null);
        if (customerState.accountTab) setAccountTab(customerState.accountTab);
        setAuthModalOpen(Boolean(customerState.authModalOpen));
        setMenuSheetOpen(customerState.activeSheet === 'menu');
        setCategoriesSheetOpen(customerState.activeSheet === 'categories');
        setSortSheetOpen(customerState.activeSheet === 'sort');
        setGenderSheetOpen(customerState.activeSheet === 'gender');
        setFiltersSheetOpen(customerState.activeSheet === 'filters');
        if (customerState.shoppingCategory !== undefined) {
          setShoppingCategory(customerState.shoppingCategory);
        }
        if (customerState.shoppingSubCategory !== undefined) {
          setShoppingSubCategory(customerState.shoppingSubCategory);
        }
        if (customerState.genderFilter !== undefined) {
          setGenderFilter(customerState.genderFilter);
        }

        if (customerState.selectedProductId) {
          const found =
            shoppingItemsRef.current.find((i) => i.id === customerState.selectedProductId) || null;
          setSelectedProduct(found);
          setSelectedVariantSize(
            found
              ? parseProductVariantOptions(found.size, found.category)[0] || ''
              : ''
          );
          setSelectedProductImageUrl(
            found ? found.imageDataUrls[0] || found.imageDataUrl || '' : ''
          );
          setModalStep(customerState.modalStep || 'detail');
          setOrderError('');
          setAddressStepError('');
        } else {
          setSelectedProduct(null);
          setSelectedVariantSize('');
          setSelectedProductImageUrl('');
          setPlacedOrder(null);
          setOrderError('');
          setAddressStepError('');
        }
        return;
      }

      const rootSnap: CustomerHistorySnapshot = {
        ggType: 'customer-state',
        portalView: standaloneMessengerOnly ? 'gg-message' : 'shop',
        viewingSellerId: null,
        accountTab: 'cart',
        selectedProductId: null,
        modalStep: 'detail',
        authModalOpen: false,
        activeSheet: null,
        shoppingCategory: 'ALL',
        shoppingSubCategory: 'ALL',
        genderFilter: 'ALL',
      };
      const rootSig = buildCustomerSig(rootSnap);
      if (buildCustomerSig(prevCustomerSnapRef.current) !== rootSig) {
        customerDepthRef.current = 0;
        skipCustomerPushRef.current = true;
        prevCustomerSnapRef.current = rootSnap;
        setPortalView(standaloneMessengerOnly ? 'gg-message' : 'shop');
        setViewingSellerId(null);
        setSelectedProduct(null);
        setPlacedOrder(null);
        setOrderError('');
        setAuthModalOpen(false);
        setMenuSheetOpen(false);
        setCategoriesSheetOpen(false);
        setSortSheetOpen(false);
        setGenderSheetOpen(false);
        setFiltersSheetOpen(false);
        setShoppingCategory('ALL');
        setShoppingSubCategory('ALL');
        setGenderFilter('ALL');
        try {
          window.history.replaceState(
            rootSnap,
            '',
            window.location.pathname + window.location.search + window.location.hash
          );
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    const unregisterNativeBack = registerNativeBackHandler(() => {
      if (standaloneMessengerOnly && portalViewRef.current === 'gg-message') {
        return false;
      }
      if (customerDepthRef.current > 0) {
        window.history.back();
        return true;
      }
      if (portalViewRef.current !== 'shop') {
        setPortalView('shop');
        return true;
      }
      return false;
    });
    return () => {
      unregisterNativeBack();
      window.removeEventListener('popstate', handlePopState);
    };
  }, [standaloneMessengerOnly]);

  const popCustomerOverlayOrReset = (
    matchCondition: boolean,
    fallback: () => void
  ) => {
    if (matchCondition && customerDepthRef.current > 0) {
      window.history.back();
      return;
    }
    fallback();
  };

  const handleCopyCode = async (id: string, code: string) => {
    const text = String(code || '').trim();
    if (!text) return;
    let copied = false;
    try {
      if (
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.className = 'fixed -top-96 left-0 opacity-0 pointer-events-none';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedCodeId(id);
      setTimeout(() => {
        setCopiedCodeId((curr) => (curr === id ? null : curr));
      }, 2000);
    }
  };

  const handleCopyUpi = async (upiValue: string) => {
    if (!upiValue) return;
    try {
      await navigator.clipboard.writeText(upiValue);
      setUpiCopied(true);
      setTimeout(() => setUpiCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  // --- Customer Cart & Order Helpers (Auth-Gated) ---
  const addItemToClientCart = async (
    client: Client,
    product: PublicShopProduct,
    qtyToAdd: number,
    options?: {
      selectedSize?: string;
      selectedImageUrl?: string;
      redirectToCart?: boolean;
    }
  ) => {
    setAddingToCart(true);
    try {
      const existingCart: CustomerCartItem[] = Array.isArray(client.cart)
        ? [...client.cart]
        : [];
      const chosenSize = String(
        options?.selectedSize ||
          parseProductVariantOptions(product.size, product.category)[0] ||
          product.size ||
          ''
      ).trim();
      const chosenImage = String(
        options?.selectedImageUrl ||
          product.imageDataUrls[0] ||
          product.imageDataUrl ||
          ''
      ).trim();

      const idx = existingCart.findIndex((c) => {
        const sameProduct =
          c.id === product.id ||
          (product.catalogProductId &&
            c.productId === product.catalogProductId);
        if (!sameProduct) return false;
        const itemSize = String(c.size || '').trim();
        const itemImage = String(c.selectedImageUrl || c.imageDataUrl || '').trim();
        return itemSize === chosenSize && itemImage === chosenImage;
      });

      if (idx >= 0) {
        existingCart[idx] = {
          ...existingCart[idx],
          productNumber: product.productNumber || existingCart[idx].productNumber,
          size: chosenSize || existingCart[idx].size,
          imageDataUrl: chosenImage || existingCart[idx].imageDataUrl,
          selectedImageUrl:
            chosenImage || existingCart[idx].selectedImageUrl || existingCart[idx].imageDataUrl,
          quantity: Math.max(1, existingCart[idx].quantity + qtyToAdd),
        };
      } else {
        existingCart.push({
          id: product.id,
          productId: product.catalogProductId,
          productNumber: product.productNumber,
          name: product.name,
          category: product.category,
          size: chosenSize,
          color: product.color,
          price: product.price,
          originalPrice: product.originalPrice,
          quantity: Math.max(1, qtyToAdd),
          imageDataUrl: chosenImage,
          selectedImageUrl: chosenImage || undefined,
          sellerId: product.sellerId,
          sellerName: product.sellerName,
          sourceUrl: product.sourceUrl,
          sourcePlatform: product.sourcePlatform,
        });
      }

      const updated = await api.updateCustomerCart(client.id, existingCart);
      trackSmartEngagement(product, 'cart', qtyToAdd);
      onCustomerUpdated?.(updated);
      triggerStoreNotice(`Added "${product.name}" to your cart.`);
      if (options?.redirectToCart) {
        closeProductModal();
        setAccountTab('cart');
        setPortalView('account');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      setOrderError(formatApiError(err, 'Could not add item to cart.'));
    } finally {
      setAddingToCart(false);
    }
  };

  const buildCustomerSavedAddressList = (client: Client | null | undefined) => {
    if (!client) return [];
    const list: Array<{
      id: string;
      label: string;
      fullName: string;
      phone: string;
      whatsapp: string;
      email: string;
      address: string;
      city: string;
      state: string;
      pinCode: string;
    }> = [];
    const seenKeys = new Set<string>();
    const makeKey = (a: {
      address?: string;
      city?: string;
      pinCode?: string;
      phone?: string;
    }) =>
      `${String(a.address || '').trim().toLowerCase()}|${String(a.city || '')
        .trim()
        .toLowerCase()}|${String(a.pinCode || '').trim()}|${String(a.phone || '').trim()}`;

    if (String(client.address || '').trim()) {
      const primary = {
        id: 'primary',
        label: 'Primary Account Address',
        fullName: client.name || '',
        phone: stripPlus91Prefix(displayCustomerPhone(client.mobile)),
        whatsapp: stripPlus91Prefix(
          displayCustomerPhone(client.whatsapp || client.mobile)
        ),
        email: client.email || '',
        address: client.address || '',
        city: client.city || '',
        state: client.state || '',
        pinCode: client.pinCode || '',
      };
      seenKeys.add(makeKey(primary));
      list.push(primary);
    }

    if (Array.isArray(client.savedAddresses)) {
      for (const entry of client.savedAddresses) {
        if (!entry || !String(entry.address || '').trim()) continue;
        const normalized = {
          id: entry.id,
          label: entry.label || 'Saved Address',
          fullName: entry.fullName || entry.name || client.name || '',
          phone: stripPlus91Prefix(
            displayCustomerPhone(entry.phone || client.mobile)
          ),
          whatsapp: stripPlus91Prefix(
            displayCustomerPhone(entry.whatsapp || entry.phone || client.mobile)
          ),
          email: entry.email || client.email || '',
          address: entry.address || '',
          city: entry.city || '',
          state: entry.state || '',
          pinCode: entry.pinCode || '',
        };
        const k = makeKey(normalized);
        if (!seenKeys.has(k)) {
          seenKeys.add(k);
          list.push(normalized);
        }
      }
    }
    return list;
  };

  const prefillCheckoutFromClient = (client: Client) => {
    const savedList = buildCustomerSavedAddressList(client);
    const first = savedList[0];
    if (first) {
      setSelectedAddressOptionId(first.id);
      setAddingNewAddressMode(false);
      setCustomerName(first.fullName);
      setCustomerPhone(first.phone);
      setCustomerWhatsapp(first.whatsapp);
      setCustomerEmailInput(first.email || client.email || '');
      setCustomerAddress(first.address);
      setCustomerCity(first.city);
      setCustomerState(first.state);
      setCustomerPinCode(first.pinCode);
    } else {
      const cleanMob = displayCustomerPhone(client.mobile);
      const cleanWa = displayCustomerPhone(client.whatsapp || client.mobile);
      setSelectedAddressOptionId('new');
      setAddingNewAddressMode(true);
      setCustomerName(client.name || '');
      setCustomerPhone(stripPlus91Prefix(cleanMob));
      setCustomerWhatsapp(stripPlus91Prefix(cleanWa));
      setCustomerEmailInput(client.email || '');
      setCustomerAddress('');
      setCustomerCity('');
      setCustomerState('');
      setCustomerPinCode('');
    }
    setAddressStepError('');
    setOrderError('');
    setPaymentMethod('COD');
    setUpiScreenshotDataUrl('');
  };

  const openAuthForAction = (
    action: PendingAuthAction,
    notice: string,
    mode?: 'login' | 'register'
  ) => {
    setPendingOnboardingUser(null);
    setPendingAction(action);
    setAuthNotice(notice);
    setAuthModalMode(mode === 'register' ? 'signup' : 'login');
    setAuthModalOpen(true);
  };

  const handleDirectGoogleSignIn = async () => {
    try {
      try {
        sessionStorage.setItem('gg_google_auth_intent', 'customer');
      } catch {
        // ignore storage errors
      }
      const result = await signInWithGoogleWithFallback();
      if (result.redirected || !result.user) {
        return;
      }
      try {
        sessionStorage.removeItem('gg_google_auth_intent');
      } catch {
        // ignore storage errors
      }
      const user = result.user;
      const geo = await fetchGeoRegion().catch(() => ({
        countryCode: null,
        isBangladesh: false,
      }));
      const bdActive = bdFeatureEnabledRef.current && geo.isBangladesh;
      const resolved = await api.resolveGoogleCustomerAccount({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        detectedCountry: bdActive ? 'BD' : undefined,
        isBangladesh: bdActive,
      });
      if (!resolved.needsOnboarding && resolved.client) {
        onCustomerLogin?.(resolved.client);
        triggerStoreNotice(`Signed in as ${resolved.client.name}`);
        return;
      }
      setPendingOnboardingUser({
        uid: user.uid,
        email: String(user.email || '').trim().toLowerCase(),
        displayName: String(resolved.client?.name || user.displayName || ''),
        photoURL: resolved.client?.profilePhotoDataUrl || user.photoURL || '',
        existingMobile: displayCustomerPhone(resolved.client?.mobile),
      });
      setAuthNotice('Complete your 10-second profile setup to continue.');
      setAuthModalOpen(true);
    } catch (err) {
      try {
        sessionStorage.removeItem('gg_google_auth_intent');
      } catch {
        // ignore storage errors
      }
      throw err;
    }
  };

  const handleCustomerAuthSuccess = async (client: Client) => {
    setAuthModalOpen(false);
    setAuthNotice('');
    setPendingOnboardingUser(null);
    onCustomerLogin?.(client);

    const action = pendingAction;
    setPendingAction(null);

    if (!action) {
      triggerStoreNotice(`Signed in as ${client.name}`);
      return;
    }

    if (action.type === 'account') {
      setAccountTab(action.tab);
      setPortalView('account');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (action.type === 'portal') {
      setPortalView(action.view);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (action.type === 'subscription') {
      setSubscriptionModalOpen(true);
      return;
    }

    if (action.type === 'cart') {
      await addItemToClientCart(client, action.product, action.qty, {
        selectedSize: action.selectedSize,
        selectedImageUrl: action.selectedImageUrl,
        redirectToCart: action.redirectToCart,
      });
      return;
    }

    if (action.type === 'order') {
      setSelectedProduct(action.product);
      setActiveImageIndex(0);
      setSelectedVariantSize(
        action.selectedSize ||
          parseProductVariantOptions(
            action.product.size,
            action.product.category
          )[0] ||
          ''
      );
      setSelectedProductImageUrl(
        action.selectedImageUrl ||
          action.product.imageDataUrls[0] ||
          action.product.imageDataUrl ||
          ''
      );
      setOrderQty(String(action.qty));
      setPlacedOrder(null);
      prefillCheckoutFromClient(client);
      setModalStep('address');
      return;
    }

    if (action.type === 'follow') {
      await runFollowSeller(action.sellerId, client);
      return;
    }

    if (action.type === 'review') {
      setSelectedProduct(action.product);
      setActiveImageIndex(0);
      setModalStep('detail');
      await runSubmitReview(
        action.product,
        client,
        action.rating,
        action.comment,
        action.mediaUrl,
        action.mediaType,
        action.mediaRecord
      );
    }
  };

  const runFollowSeller = async (sellerId: string, client: Client) => {
    if (!sellerId) return;
    setFollowBusySellerId(sellerId);
    try {
      const res = onToggleFollowSeller
        ? await onToggleFollowSeller(sellerId, client)
        : await api.toggleSellerFollow({
            sellerId,
            clientId: client.id,
            customerName: client.name,
          });
      triggerStoreNotice(
        res.following ? 'Following seller store!' : 'Unfollowed seller store.'
      );
    } catch (err) {
      triggerStoreNotice(
        formatApiError(err, 'Could not update follow status. Please try again.')
      );
    } finally {
      setFollowBusySellerId(null);
    }
  };

  const handleToggleFollowAction = async (
    sellerId?: string,
    e?: React.MouseEvent
  ) => {
    e?.stopPropagation();
    if (!sellerId) return;
    if (!loggedInCustomer) {
      openAuthForAction(
        { type: 'follow', sellerId },
        'Please sign in or create an account to follow this seller.'
      );
      return;
    }
    await runFollowSeller(sellerId, loggedInCustomer);
  };

  const openSellerProfile = (sellerId?: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!sellerId) return;
    setSelectedProduct(null);
    setViewingSellerId(sellerId);
    setPortalView('seller-profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const runSubmitReview = async (
    product: PublicShopProduct,
    client: Client,
    ratingVal: number,
    commentText: string,
    mediaUrl?: string,
    mediaType?: MediaResourceType,
    mediaRecord?: CloudinaryMediaRecord
  ) => {
    const canonicalProductId = product.catalogProductId || product.id;
    setReviewError('');
    setReviewSubmitting(true);
    try {
      if (onSubmitProductReview) {
        await onSubmitProductReview({
          productId: canonicalProductId,
          sellerId: product.sellerId,
          client,
          rating: ratingVal,
          comment: commentText,
          mediaUrl,
          mediaType,
          mediaRecord,
        });
      } else {
        await api.submitProductReview({
          productId: canonicalProductId,
          sellerId: product.sellerId,
          clientId: client.id,
          customerName: client.name,
          rating: ratingVal,
          comment: commentText,
          mediaUrl,
          mediaType,
          mediaRecord,
        });
      }
      setReviewComment('');
      setReviewRating(5);
      setReviewMediaUrl('');
      setReviewMediaType(undefined);
      setReviewMediaRecord(undefined);
      triggerStoreNotice('Your rating and review have been posted!');
    } catch (err) {
      setReviewError(
        formatApiError(err, 'Could not submit review. Please try again.')
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleUploadReviewMedia = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedProduct) return;
    setReviewError('');
    setUploadingReviewMedia(true);
    setReviewMediaProgress(1);
    try {
      const record = await uploadMediaToCloudinary(file, {
        role: 'customer',
        appSource: 'glamour-galleria',
        folder: 'glamour-galleria/customer/reviews',
        relatedEntityType: 'review',
        relatedEntityId: selectedProduct.catalogProductId || selectedProduct.id,
        uploadedByUid: loggedInCustomer?.id,
        allowedTypes: ['image', 'video'],
        onProgress: (pct) => setReviewMediaProgress(pct),
      });
      setReviewMediaUrl(record.secureUrl);
      setReviewMediaType(record.resourceType);
      setReviewMediaRecord(record);
    } catch (err) {
      setReviewError(
        err instanceof Error
          ? err.message
          : 'Failed to upload review photo/video to Cloudinary.'
      );
    } finally {
      setUploadingReviewMedia(false);
      setReviewMediaProgress(null);
    }
  };

  const handleSubmitReviewForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setReviewError('');
    const cleanComment = reviewComment.trim();
    if (cleanComment.length < 2) {
      setReviewError('Please write a review comment (minimum 2 characters).');
      return;
    }
    if (!loggedInCustomer) {
      openAuthForAction(
        {
          type: 'review',
          product: selectedProduct,
          rating: reviewRating,
          comment: cleanComment,
          mediaUrl: reviewMediaUrl || undefined,
          mediaType: reviewMediaType,
          mediaRecord: reviewMediaRecord,
        },
        'Please sign in or create an account to post your rating and review.'
      );
      return;
    }
    await runSubmitReview(
      selectedProduct,
      loggedInCustomer,
      reviewRating,
      cleanComment,
      reviewMediaUrl || undefined,
      reviewMediaType,
      reviewMediaRecord
    );
  };

  const handleOpenAccount = (tab: CustomerDashboardTab = 'cart') => {
    if (!loggedInCustomer) {
      openAuthForAction(
        { type: 'account', tab },
        'Sign in or create an account to view your cart, orders, and bills.'
      );
      return;
    }
    setAccountTab(tab);
    setPortalView('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSubscriptionPurchase = () => {
    if (!loggedInCustomer) {
      openAuthForAction(
        { type: 'subscription' },
        `Sign in or create an account to activate the ₹${SUBSCRIPTION_PLAN_PRICE} / ${SUBSCRIPTION_DURATION_DAYS} Days Free Delivery Pass.`
      );
      return;
    }
    if (hasActiveSubscription) {
      handleOpenAccount('orders');
      triggerStoreNotice(
        `Your ₹${SUBSCRIPTION_PLAN_PRICE} Free Delivery Pass is active (${subscriptionRemainingDays} ${subscriptionRemainingDays === 1 ? 'day' : 'days'} left)!`
      );
      return;
    }
    if (subscriptionStatus === 'pending') {
      handleOpenAccount('orders');
      triggerStoreNotice(
        'Your ₹99 subscription screenshot is under Admin verification.'
      );
      return;
    }
    setSubscriptionModalOpen(true);
  };

  // Recover mobile browser Google Sign-In redirect result automatically (routing seller intent to Seller Hub)
  useEffect(() => {
    let active = true;
    const intent = (() => {
      try {
        return sessionStorage.getItem('gg_google_auth_intent');
      } catch {
        return null;
      }
    })();
    if (intent === 'seller') {
      setPortalView('seller-hub');
      return () => {
        active = false;
      };
    }

    getRedirectResult(auth)
      .then(async (result) => {
        try {
          sessionStorage.removeItem('gg_google_auth_intent');
        } catch {
          // ignore storage errors
        }
        if (!active || !result?.user) return;
        const user = result.user;
        const geo = await fetchGeoRegion().catch(() => ({
          countryCode: null,
          isBangladesh: false,
        }));
        const bdActive = bdFeatureEnabledRef.current && geo.isBangladesh;
        const resolved = await api.resolveGoogleCustomerAccount({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
          detectedCountry: bdActive ? 'BD' : undefined,
          isBangladesh: bdActive,
        });
        if (!active) return;
        if (!resolved.needsOnboarding && resolved.client) {
          onCustomerLogin?.(resolved.client);
          triggerStoreNotice(`Signed in as ${resolved.client.name}`);
          return;
        }
        setPendingOnboardingUser({
          uid: user.uid,
          email: String(user.email || '').trim().toLowerCase(),
          displayName: String(resolved.client?.name || user.displayName || ''),
          photoURL: resolved.client?.profilePhotoDataUrl || user.photoURL || '',
          existingMobile: displayCustomerPhone(resolved.client?.mobile),
        });
        setAuthNotice('Complete your 10-second profile setup to continue.');
        setAuthModalOpen(true);
      })
      .catch(() => {
        try {
          sessionStorage.removeItem('gg_google_auth_intent');
        } catch {
          // ignore storage errors
        }
      });

    return () => {
      active = false;
    };
  }, [onCustomerLogin]);

  // Debounced search tracking per category for logged-in customer
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!loggedInCustomer || q.length < 2) return;
    const timer = setTimeout(() => {
      const matchedCats = new Set<string>();
      for (const cat of PRODUCT_CATEGORIES) {
        if (cat.toLowerCase().includes(q)) matchedCats.add(cat);
      }
      for (const item of shoppingItems) {
        if (
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q)
        ) {
          if (item.category) matchedCats.add(item.category);
        }
        if (matchedCats.size >= 3) break;
      }
      if (shoppingCategory !== 'ALL') matchedCats.add(shoppingCategory);
      for (const cat of Array.from(matchedCats).slice(0, 3)) {
        void api.trackCustomerCategoryActivity(loggedInCustomer.id, {
          category: cat,
          type: 'search',
        });
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [searchQuery, loggedInCustomer, shoppingItems, shoppingCategory]);

  const handleSelectShoppingCategory = (
    category: string,
    subCategory = 'ALL',
    openDropdown?: boolean
  ) => {
    if (category === 'ALL') {
      setShoppingCategory('ALL');
      setShoppingSubCategory('ALL');
      setSubCategoryMenuOpen(false);
      return;
    }
    const subOptions = getSubCategoriesForCategory(category);
    if (
      shoppingCategory === category &&
      subCategory === 'ALL' &&
      openDropdown === undefined
    ) {
      setShoppingSubCategory('ALL');
      if (subOptions.length > 0) {
        setSubCategoryMenuOpen((prev) => !prev);
      }
    } else {
      setShoppingCategory(category);
      setShoppingSubCategory(subCategory);
      setSubCategoryMenuOpen(
        openDropdown !== undefined ? openDropdown && subOptions.length > 0 : subOptions.length > 0
      );
    }
    if (loggedInCustomer) {
      void api.trackCustomerCategoryActivity(loggedInCustomer.id, {
        category,
        type: 'search',
      });
    }
  };

  useEffect(() => {
    if (portalView !== 'shop' || !hasShoppingContent) {
      setIsSearchBarSticky(false);
      return;
    }

    const updateSticky = () => {
      const stickyEl = searchBarStickyRef.current;
      const isDesktop = window.innerWidth >= 640;
      const headerBottom = isDesktop ? 65 : 57;
      const scrollTop =
        window.scrollY ??
        window.pageYOffset ??
        document.documentElement.scrollTop ??
        0;
      const stuck = stickyEl
        ? scrollTop > 2 && stickyEl.getBoundingClientRect().top <= headerBottom + 2
        : scrollTop > 10;
      setIsSearchBarSticky((prev) => (prev === stuck ? prev : stuck));
    };

    updateSticky();
    window.addEventListener('scroll', updateSticky, { passive: true });
    window.addEventListener('resize', updateSticky, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateSticky);
      window.removeEventListener('resize', updateSticky);
    };
  }, [portalView, hasShoppingContent]);

  const dismissSearchKeyboard = () => {
    searchInputRef.current?.blur();
    const active = document.activeElement as HTMLElement | null;
    if (active && typeof active.blur === 'function') {
      active.blur();
    }
  };

  const handleCustomerSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (sectionTab === 'discount') {
      setSectionTab('all');
    }
    dismissSearchKeyboard();
  };

  const handleVisualSearchFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    dismissSearchKeyboard();
    if (sectionTab === 'discount') {
      setSectionTab('all');
    }
    setShoppingCategory('ALL');
    setShoppingSubCategory('ALL');
    setSubCategoryMenuOpen(false);
    setSearchQuery('');
    setPortalView('shop');

    const reqId = ++visualSearchReqIdRef.current;
    if (visualPreviewUrlRef.current) {
      URL.revokeObjectURL(visualPreviewUrlRef.current);
      visualPreviewUrlRef.current = '';
    }
    const previewUrl = URL.createObjectURL(file);
    visualPreviewUrlRef.current = previewUrl;

    const cleanFileTokens = file.name
      .replace(/\.[a-z0-9]+$/i, '')
      .split(/[^a-zA-Z0-9]+/)
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length >= 3 && !/^(img|dsc|pxl|screenshot|photo|image|\d+)$/.test(t));

    setVisualSearch({
      previewUrl,
      loading: true,
      category: '',
      subCategory: '',
      colors: [],
      keywords: cleanFileTokens,
      isGold: false,
      summary: 'Detecting product category & visual details...',
    });

    try {
      const cancellation = { cancelled: false };
      const { imageBase64, mimeType, dominantColors, signature } =
        await prepareVisualSearchPayload(file);
      if (visualSearchReqIdRef.current !== reqId) {
        cancellation.cancelled = true;
        return;
      }

      setVisualSearch((prev) =>
        prev
          ? {
              ...prev,
              colors: dominantColors,
              keywords: Array.from(new Set([...dominantColors, ...cleanFileTokens])),
              signature,
            }
          : prev
      );

      let aiData: {
        category?: string;
        subCategory?: string;
        productType?: string;
        audience?: string;
        primaryColor?: string;
        secondaryColors?: string[];
        colors?: string[];
        material?: string;
        pattern?: string;
        style?: string;
        brightness?: string;
        keywords?: string[];
        isGold?: boolean;
        confidence?: 'high' | 'medium' | 'low';
        summary?: string;
      } | null = null;
      let aiErrorMsg = '';

      try {
        const res = await fetch(resolveApiUrl('/api/ai?action=visual-search'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'visual-search',
            imageBase64,
            mimeType,
            filename: file.name,
          }),
        });
        if (res.ok) {
          aiData = (await res.json()) as {
            category?: string;
            subCategory?: string;
            productType?: string;
            audience?: string;
            primaryColor?: string;
            secondaryColors?: string[];
            colors?: string[];
            material?: string;
            pattern?: string;
            style?: string;
            brightness?: string;
            keywords?: string[];
            isGold?: boolean;
            confidence?: 'high' | 'medium' | 'low';
            summary?: string;
          };
        } else {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          aiErrorMsg = String(errBody.error || 'Smart photo analysis was unavailable.').trim();
        }
      } catch {
        aiErrorMsg = 'Smart photo analysis was unavailable offline.';
      }

      if (visualSearchReqIdRef.current !== reqId) {
        cancellation.cancelled = true;
        return;
      }

      const detectedCategory = String(aiData?.category || '').trim();
      const detectedSubCategory = String(aiData?.subCategory || '').trim();
      const detectedProductType = String(aiData?.productType || '').trim();
      const detectedAudience = String(aiData?.audience || '').trim();
      const aiPrimaryColor = String(aiData?.primaryColor || '').trim().toLowerCase();
      const aiSecondaryColors = Array.isArray(aiData?.secondaryColors)
        ? aiData.secondaryColors
            .map((c) => String(c || '').trim().toLowerCase())
            .filter((c) => Boolean(c) && c !== aiPrimaryColor)
        : [];
      const aiAllColors = Array.from(
        new Set(
          [
            aiPrimaryColor,
            ...aiSecondaryColors,
            ...(Array.isArray(aiData?.colors)
              ? aiData.colors.map((c) => String(c || '').trim().toLowerCase())
              : []),
          ].filter(Boolean)
        )
      );

      // Do not dilute AI-detected foreground product colors with cluttered canvas background colors
      const finalColors = aiAllColors.length > 0 ? aiAllColors : dominantColors;
      const resolvedPrimaryColor = aiPrimaryColor || finalColors[0] || '';
      const resolvedSecondaryColors =
        aiSecondaryColors.length > 0
          ? aiSecondaryColors
          : finalColors.filter((c) => c !== resolvedPrimaryColor).slice(0, 3);

      const finalKeywords = Array.from(
        new Set([
          ...(Array.isArray(aiData?.keywords) ? aiData.keywords : []),
          ...(aiData?.material ? [aiData.material] : []),
          ...(aiData?.pattern ? [aiData.pattern] : []),
          ...(aiData?.style ? [aiData.style] : []),
          ...(detectedProductType ? [detectedProductType.toLowerCase()] : []),
          ...finalColors,
          ...cleanFileTokens,
        ])
      ).filter(Boolean);

      // Prioritize loading product thumbnail visual signatures for matching/related category candidates first
      const candidatePool = detectedCategory
        ? [
            ...shoppingItems.filter((it) => areCategoriesEquivalent(detectedCategory, it.category)),
            ...shoppingItems.filter(
              (it) =>
                !areCategoriesEquivalent(detectedCategory, it.category) &&
                isVisualCategoryCandidate(detectedCategory, it.category)
            ),
          ]
        : shoppingItems;

      const sigLoadPromise = loadCatalogVisualSignatures(candidatePool, cancellation, {
        maxItems: 42,
        timeoutMs: 2000,
        concurrency: 8,
      });

      // Wait briefly (up to 650ms) so fast/cached thumbnails rank right away without blocking mobile UX
      const initialSigs = await Promise.race<Map<string, VisualSignature> | null>([
        sigLoadPromise,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 650)),
      ]);

      if (visualSearchReqIdRef.current !== reqId) {
        cancellation.cancelled = true;
        return;
      }

      if (initialSigs && initialSigs.size > 0) {
        setCatalogVisualSignatures((prev) => {
          const merged = new Map(prev);
          initialSigs.forEach((v, k) => merged.set(k, v));
          return merged;
        });
      } else {
        void sigLoadPromise.then((loadedSigs) => {
          if (visualSearchReqIdRef.current !== reqId || loadedSigs.size === 0) return;
          setCatalogVisualSignatures((prev) => {
            const merged = new Map(prev);
            loadedSigs.forEach((v, k) => merged.set(k, v));
            return merged;
          });
        });
      }

      setVisualSearch({
        previewUrl,
        loading: false,
        category: detectedCategory,
        subCategory: detectedSubCategory,
        productType: detectedProductType,
        audience: detectedAudience,
        primaryColor: resolvedPrimaryColor,
        secondaryColors: resolvedSecondaryColors,
        colors: finalColors,
        material: String(aiData?.material || '').trim().toLowerCase(),
        pattern: String(aiData?.pattern || '').trim().toLowerCase(),
        style: String(aiData?.style || '').trim().toLowerCase(),
        brightness: String(aiData?.brightness || '').trim().toLowerCase(),
        keywords: finalKeywords,
        isGold: Boolean(aiData?.isGold),
        confidence: aiData?.confidence,
        aiError: !aiData && aiErrorMsg ? aiErrorMsg : undefined,
        signature,
        summary:
          String(aiData?.summary || '').trim() ||
          detectedProductType ||
          (finalColors.length > 0
            ? `Similar ${finalColors.slice(0, 2).join(' & ')} styles`
            : 'Visual matches'),
      });
    } catch {
      if (visualSearchReqIdRef.current !== reqId) return;
      setVisualSearch({
        previewUrl,
        loading: false,
        category: '',
        subCategory: '',
        colors: [],
        keywords: cleanFileTokens,
        isGold: false,
        signature: null,
        summary: 'Visual search',
      });
    }
  };

  const scrollToCategoriesSection = () => {
    if (sectionTab === 'discount') {
      setSectionTab('all');
    }
    setPortalView('shop');
    setTimeout(() => {
      const el =
        categoriesSectionRef.current ||
        document.getElementById('shop-categories-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
  };

  // --- Product Detail & Checkout Modal ---
  const handledQueryProductRef = useRef(false);

  const openProductDetail = (item: PublicShopProduct) => {
    trackSmartEngagement(item, 'view', 1);
    setRecentlyViewedIds(
      recordRecentlyViewedProduct(item.catalogProductId || item.id)
    );
    if (loggedInCustomer && item.category) {
      void api.trackCustomerCategoryActivity(loggedInCustomer.id, {
        category: item.category,
        type: 'view',
      });
    }
    setSelectedProduct(item);
    setSelectedVariantSize(
      parseProductVariantOptions(item.size, item.category)[0] || ''
    );
    setSelectedProductImageUrl(
      item.imageDataUrls[0] || item.imageDataUrl || ''
    );
    setActiveImageIndex(0);
    setModalStep('detail');
    setOrderQty('1');
    setOrderError('');
    setAddressStepError('');
    setPlacedOrder(null);
    setReviewError('');
    setReviewRating(5);
    setReviewComment('');
    setReviewMediaUrl('');
    setReviewMediaType(undefined);
    setReviewMediaRecord(undefined);
  };

  useEffect(() => {
    if (handledQueryProductRef.current || shoppingItems.length === 0) return;
    const parsed = parseStorefrontUrl(
      window.location.href,
      storefrontCategoryOptions
    );
    const sharedProductKey = parsed.productKey;
    if (!sharedProductKey) return;

    const idCandidates = Array.from(
      new Set(
        [parsed.extractedId, sharedProductKey]
          .map((v) => v.trim().toLowerCase())
          .filter(Boolean)
      )
    );

    let match = shoppingItems.find((i) => {
      const iId = i.id.toLowerCase();
      const iCatId = (i.catalogProductId || '').toLowerCase();
      const iNum = (i.productNumber || '').toLowerCase();
      return idCandidates.some(
        (cand) =>
          iId === cand ||
          iCatId === cand ||
          `cat-${cand}` === iId ||
          (Boolean(iNum) && iNum === cand)
      );
    });

    if (!match) {
      const targetSlug = parsed.extractedSlug || slugifySeoSegment(sharedProductKey);
      if (targetSlug) {
        match = shoppingItems.find(
          (i) => slugifySeoSegment(i.name) === targetSlug
        );
      }
    }

    if (match) {
      handledQueryProductRef.current = true;
      setPortalView('shop');
      setSelectedProduct(match);
      setSelectedVariantSize(
        parseProductVariantOptions(match.size, match.category)[0] || ''
      );
      setSelectedProductImageUrl(
        match.imageDataUrls[0] || match.imageDataUrl || ''
      );
      setActiveImageIndex(0);
      setModalStep('detail');
      setOrderQty('1');
      setOrderError('');
      setAddressStepError('');
      setPlacedOrder(null);
    }
  }, [shoppingItems, storefrontCategoryOptions]);

  // Track daily storefront site visits (unique browser sessions per day, guest vs logged-in, total views)
  useEffect(() => {
    const { dateKey } = getTodayAnalyticsDateParts();
    const DAILY_STATE_KEY = 'gg_daily_analytics_state_v1';

    type DailyLocalState = {
      dateKey: string;
      countedVisitor: boolean;
      countedGuest: boolean;
      countedLoggedIn: boolean;
    };

    let state: DailyLocalState = {
      dateKey,
      countedVisitor: false,
      countedGuest: false,
      countedLoggedIn: false,
    };

    try {
      const raw = window.localStorage.getItem(DAILY_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DailyLocalState>;
        if (parsed && parsed.dateKey === dateKey) {
          state = {
            dateKey,
            countedVisitor: Boolean(parsed.countedVisitor),
            countedGuest: Boolean(parsed.countedGuest),
            countedLoggedIn: Boolean(parsed.countedLoggedIn),
          };
        }
      }
    } catch {
      // Ignore storage read failures
    }

    const isLoggedIn = Boolean(loggedInCustomer?.id);

    if (!siteVisitInitializedRef.current) {
      siteVisitInitializedRef.current = true;
      const totalVisitorDelta = state.countedVisitor ? 0 : 1;
      const guestDelta = !isLoggedIn && !state.countedGuest ? 1 : 0;
      const loggedInDelta = isLoggedIn && !state.countedLoggedIn ? 1 : 0;

      state.countedVisitor = true;
      if (isLoggedIn) {
        state.countedLoggedIn = true;
        loggedInVisitTrackedDateRef.current = dateKey;
      } else {
        state.countedGuest = true;
      }

      try {
        window.localStorage.setItem(DAILY_STATE_KEY, JSON.stringify(state));
      } catch {
        // Ignore storage write failures
      }

      void api.recordSiteAnalyticsVisit({
        guestDelta,
        loggedInDelta,
        totalVisitorDelta,
        pageViewDelta: 1,
      });
      return;
    }

    if (
      isLoggedIn &&
      !state.countedLoggedIn &&
      loggedInVisitTrackedDateRef.current !== dateKey
    ) {
      loggedInVisitTrackedDateRef.current = dateKey;
      const totalVisitorDelta = state.countedVisitor ? 0 : 1;
      state.countedVisitor = true;
      state.countedLoggedIn = true;
      try {
        window.localStorage.setItem(DAILY_STATE_KEY, JSON.stringify(state));
      } catch {
        // Ignore storage write failures
      }

      void api.recordSiteAnalyticsVisit({
        guestDelta: 0,
        loggedInDelta: 1,
        totalVisitorDelta,
        pageViewDelta: 0,
      });
    }
  }, [loggedInCustomer?.id]);

  // Track product view statistics whenever a product detail/modal opens (including direct shared links)
  useEffect(() => {
    if (!selectedProduct) return;
    const rawId = String(
      selectedProduct.catalogProductId || selectedProduct.id || ''
    )
      .replace(/^cat-/, '')
      .trim();
    if (!rawId) return;

    const { dateKey } = getTodayAnalyticsDateParts();
    const sessionKey = `${dateKey}:${rawId}`;
    const SESSION_VIEWS_KEY = 'gg_viewed_product_stats_v1';

    let storedKeys: string[] = [];
    try {
      const raw = window.sessionStorage.getItem(SESSION_VIEWS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          storedKeys = parsed.filter((v): v is string => typeof v === 'string');
        }
      }
    } catch {
      storedKeys = [];
    }

    if (
      viewedProductStatsRef.current.has(sessionKey) ||
      storedKeys.includes(sessionKey)
    ) {
      return;
    }

    viewedProductStatsRef.current.add(sessionKey);
    try {
      const nextStored = [...storedKeys, sessionKey].slice(-120);
      window.sessionStorage.setItem(SESSION_VIEWS_KEY, JSON.stringify(nextStored));
    } catch {
      // Ignore sessionStorage write failures
    }

    const candidates = [
      ...(Array.isArray(selectedProduct.imageDataUrls)
        ? selectedProduct.imageDataUrls
        : []),
      ...(selectedProduct.imageDataUrl ? [selectedProduct.imageDataUrl] : []),
    ];
    const firstThumbnail =
      candidates.find((url) => {
        const clean = String(url || '').trim();
        return (
          Boolean(clean) &&
          !clean.startsWith('blob:') &&
          !clean.startsWith('data:') &&
          !isVideoUrl(clean)
        );
      }) || '';

    void api.recordProductViewStat({
      productId: rawId,
      title: selectedProduct.name,
      thumbnailUrl: firstThumbnail,
      category: selectedProduct.category,
    });

    if (
      selectedProduct.catalogProductId &&
      !viewedThisSessionRef.current.has(selectedProduct.catalogProductId)
    ) {
      viewedThisSessionRef.current.add(selectedProduct.catalogProductId);
      void api.incrementProductPopularity(
        selectedProduct.catalogProductId,
        'viewCount',
        1
      );
    }
  }, [selectedProduct]);

  useEffect(() => {
    const upsertMeta = (
      attrName: 'name' | 'property',
      attrValue: string,
      content: string
    ) => {
      let tag = document.head.querySelector<HTMLMetaElement>(
        `meta[${attrName}="${attrValue}"]`
      );
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attrName, attrValue);
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', content);
    };

    const removeMeta = (attrName: 'name' | 'property', attrValue: string) => {
      const tag = document.head.querySelector<HTMLMetaElement>(
        `meta[${attrName}="${attrValue}"]`
      );
      if (tag) tag.remove();
    };

    const upsertCanonical = (href: string) => {
      let link = document.head.querySelector<HTMLLinkElement>(
        'link[rel="canonical"]'
      );
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', 'canonical');
        document.head.appendChild(link);
      }
      link.setAttribute('href', href);
    };

    const upsertJsonLd = (payload: Record<string, unknown> | null) => {
      document.head
        .querySelectorAll('script[type="application/ld+json"]')
        .forEach((node) => {
          if (node.id !== 'gg-seo-jsonld') node.remove();
        });
      let script = document.getElementById(
        'gg-seo-jsonld'
      ) as HTMLScriptElement | null;
      if (!payload) {
        if (script) script.remove();
        return;
      }
      if (!script) {
        script = document.createElement('script');
        script.id = 'gg-seo-jsonld';
        script.type = 'application/ld+json';
        document.head.appendChild(script);
      }
      script.textContent = JSON.stringify(payload);
    };

    const toSocialOgImage = (rawUrl: string): string => {
      let url = rawUrl.trim();
      if (!url || isVideoUrl(url) || url.startsWith('blob:')) return '';
      if (url.startsWith('//')) url = `https:${url}`;
      else if (url.startsWith('/')) url = `${window.location.origin}${url}`;
      if (!/^https?:\/\//i.test(url)) return '';
      if (
        url.toLowerCase().startsWith('http://') &&
        !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(url)
      ) {
        url = `https://${url.slice('http://'.length)}`;
      }
      const marker = '/image/upload/';
      if (!url.includes('res.cloudinary.com/') || !url.includes(marker)) {
        return url;
      }
      const idx = url.indexOf(marker);
      const prefix = url.slice(0, idx + marker.length);
      const rest = url.slice(idx + marker.length);
      const socialTransform = 'f_jpg,q_auto:good,w_1200,h_1200,c_pad,b_white';
      const firstSlash = rest.indexOf('/');
      if (firstSlash === -1) return `${prefix}${socialTransform}/${rest}`;
      const firstSeg = rest.slice(0, firstSlash);
      const afterFirst = rest.slice(firstSlash + 1);
      if (
        !/^v\d+$/.test(firstSeg) &&
        /(^|,)(?:f_|q_|w_|h_|c_|b_|dpr_|ar_)[a-z0-9_.:-]+/i.test(firstSeg)
      ) {
        return `${prefix}${socialTransform}/${afterFirst}`;
      }
      return `${prefix}${socialTransform}/${rest}`;
    };

    document.head
      .querySelectorAll('meta[data-gg-extra-og-image="1"]')
      .forEach((node) => node.remove());

    const origin = window.location.origin;
    const httpsOrigin = /^http:\/\/(localhost|127\.0\.0\.1)/i.test(origin)
      ? origin
      : origin.replace(/^http:\/\//i, 'https://');
    const defaultImage = `${httpsOrigin}/pwa-512x512.png`;

    if (standaloneMessengerOnly) {
      const ggTitle =
        portalView === 'account'
          ? 'My Profile | GG MESSAGE'
          : 'GG MESSAGE - Glamour Galleria';
      const ggDesc =
        'Chat with verified Glamour Galleria shoppers, share photos & videos, and place voice or video calls in GG MESSAGE.';
      const ggImage = `${httpsOrigin}/gg-message-og.png`;
      const ggUrl = `${httpsOrigin}/`;
      document.title = ggTitle;
      upsertCanonical(ggUrl);
      upsertMeta('name', 'robots', 'noindex, nofollow');
      upsertMeta('name', 'description', ggDesc);
      upsertMeta('property', 'og:site_name', 'GG MESSAGE');
      upsertMeta('property', 'og:title', ggTitle);
      upsertMeta('property', 'og:description', ggDesc);
      upsertMeta('property', 'og:type', 'website');
      upsertMeta('property', 'og:url', ggUrl);
      upsertMeta('property', 'og:image', ggImage);
      upsertMeta('property', 'og:image:secure_url', ggImage);
      upsertMeta('property', 'og:image:type', 'image/png');
      upsertMeta('property', 'og:image:width', '800');
      upsertMeta('property', 'og:image:height', '800');
      upsertMeta('property', 'og:image:alt', ggTitle);
      upsertMeta('name', 'twitter:card', 'summary_large_image');
      upsertMeta('name', 'twitter:title', ggTitle);
      upsertMeta('name', 'twitter:description', ggDesc);
      upsertMeta('name', 'twitter:image', ggImage);
      upsertMeta('name', 'twitter:image:alt', ggTitle);
      upsertJsonLd(null);
      return;
    }

    if (selectedProduct) {
      const rawCandidates = [
        ...(Array.isArray(selectedProduct.imageDataUrls)
          ? selectedProduct.imageDataUrls
          : []),
        ...(selectedProduct.imageDataUrl ? [selectedProduct.imageDataUrl] : []),
      ];
      const dedupedRaw: string[] = [];
      const seenRaw = new Set<string>();
      for (const raw of rawCandidates) {
        const trimmed = String(raw || '').trim();
        if (!trimmed || seenRaw.has(trimmed)) continue;
        if (isVideoUrl(trimmed) || trimmed.startsWith('blob:')) continue;
        seenRaw.add(trimmed);
        dedupedRaw.push(trimmed);
      }

      const resolvedImages: string[] = [];
      const seenOut = new Set<string>();
      for (let idx = 0; idx < dedupedRaw.length && resolvedImages.length < 8; idx += 1) {
        const raw = dedupedRaw[idx];
        const social = toSocialOgImage(raw);
        if (social) {
          if (!seenOut.has(social)) {
            seenOut.add(social);
            resolvedImages.push(social);
          }
          continue;
        }
        if (/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i.test(raw)) {
          const proxy = `${httpsOrigin}/api/product-image?id=${encodeURIComponent(
            selectedProduct.id
          )}${idx > 0 ? `&idx=${idx}` : ''}`;
          if (!seenOut.has(proxy)) {
            seenOut.add(proxy);
            resolvedImages.push(proxy);
          }
        }
      }

      const primaryHttpImage = resolvedImages[0] || defaultImage;
      const extraHttpImages = resolvedImages.slice(1);
      const canonicalProductId =
        selectedProduct.catalogProductId || selectedProduct.id;
      const ratingSummary = ratingSummaryByProductId.get(canonicalProductId);

      const seo = buildProductSeoMeta({
        id: selectedProduct.id,
        name: selectedProduct.name,
        category: selectedProduct.category,
        audience: selectedProduct.audience,
        price: selectedProduct.price,
        description: selectedProduct.description,
        stockQty: selectedProduct.stockQty,
        images: resolvedImages.length > 0 ? resolvedImages : [defaultImage],
        origin: httpsOrigin,
        currencySymbol: sym,
        ratingAvg: ratingSummary?.avg,
        ratingCount: ratingSummary?.count,
      });

      document.title = seo.title;
      upsertCanonical(seo.canonicalUrl);
      upsertMeta('name', 'robots', 'index, follow');
      upsertMeta('name', 'description', seo.description);
      upsertMeta('property', 'og:locale', 'en_IN');
      upsertMeta('property', 'og:site_name', 'Glamour Galleria');
      upsertMeta('property', 'og:title', seo.ogTitle);
      upsertMeta('property', 'og:description', seo.description);
      upsertMeta('property', 'og:type', 'product');
      upsertMeta('property', 'og:url', seo.canonicalUrl);
      upsertMeta('property', 'product:availability', seo.availabilityOg);
      if (selectedProduct.price > 0) {
        upsertMeta(
          'property',
          'product:price:amount',
          selectedProduct.price.toFixed(2)
        );
        upsertMeta('property', 'product:price:currency', 'INR');
      } else {
        removeMeta('property', 'product:price:amount');
        removeMeta('property', 'product:price:currency');
      }
      upsertMeta('property', 'og:image', primaryHttpImage);
      upsertMeta('property', 'og:image:secure_url', primaryHttpImage);
      if (primaryHttpImage.includes('w_1200,h_1200,c_pad')) {
        upsertMeta('property', 'og:image:width', '1200');
        upsertMeta('property', 'og:image:height', '1200');
      } else {
        removeMeta('property', 'og:image:width');
        removeMeta('property', 'og:image:height');
      }
      upsertMeta('property', 'og:image:alt', selectedProduct.name);

      for (const extraUrl of extraHttpImages) {
        const extraTag = document.createElement('meta');
        extraTag.setAttribute('data-gg-extra-og-image', '1');
        extraTag.setAttribute('property', 'og:image');
        extraTag.setAttribute('content', extraUrl);
        document.head.appendChild(extraTag);

        const extraSecureTag = document.createElement('meta');
        extraSecureTag.setAttribute('data-gg-extra-og-image', '1');
        extraSecureTag.setAttribute('property', 'og:image:secure_url');
        extraSecureTag.setAttribute('content', extraUrl);
        document.head.appendChild(extraSecureTag);
      }

      upsertMeta('name', 'twitter:card', 'summary_large_image');
      upsertMeta('name', 'twitter:url', seo.canonicalUrl);
      upsertMeta('name', 'twitter:title', seo.ogTitle);
      upsertMeta('name', 'twitter:description', seo.description);
      upsertMeta('name', 'twitter:image', primaryHttpImage);
      upsertMeta('name', 'twitter:image:alt', selectedProduct.name);
      upsertJsonLd(seo.jsonLd);
      return;
    }

    removeMeta('property', 'product:price:amount');
    removeMeta('property', 'product:price:currency');
    removeMeta('property', 'product:availability');

    if (
      portalView === 'shop' &&
      !viewingSellerId &&
      (shoppingCategory !== 'ALL' || genderFilter !== 'ALL')
    ) {
      const minPrice = filteredShoppingItems.reduce((min, item) => {
        if (item.price > 0 && (min === 0 || item.price < min)) return item.price;
        return min;
      }, 0);
      const seo = buildCategorySeoMeta({
        gender: genderFilter,
        category: shoppingCategory,
        subCategory: shoppingSubCategory,
        origin: httpsOrigin,
        itemCount: filteredShoppingItems.length,
        minPrice,
        currencySymbol: sym,
      });

      document.title = seo.title;
      upsertCanonical(seo.canonicalUrl);
      upsertMeta('name', 'robots', 'index, follow');
      upsertMeta('name', 'description', seo.description);
      upsertMeta('property', 'og:locale', 'en_IN');
      upsertMeta('property', 'og:site_name', 'Glamour Galleria');
      upsertMeta('property', 'og:title', seo.title);
      upsertMeta('property', 'og:description', seo.description);
      upsertMeta('property', 'og:type', 'website');
      upsertMeta('property', 'og:url', seo.canonicalUrl);
      upsertMeta('property', 'og:image', defaultImage);
      upsertMeta('property', 'og:image:secure_url', defaultImage);
      upsertMeta('property', 'og:image:width', '512');
      upsertMeta('property', 'og:image:height', '512');
      upsertMeta('property', 'og:image:alt', seo.title);
      upsertMeta('name', 'twitter:card', 'summary_large_image');
      upsertMeta('name', 'twitter:url', seo.canonicalUrl);
      upsertMeta('name', 'twitter:title', seo.title);
      upsertMeta('name', 'twitter:description', seo.description);
      upsertMeta('name', 'twitter:image', defaultImage);
      upsertMeta('name', 'twitter:image:alt', seo.title);
      upsertJsonLd(seo.jsonLd);
      return;
    }

    const homeSeo = buildHomeSeoMeta({
      origin: httpsOrigin,
      businessName: settings?.businessName || 'Glamour Galleria',
    });

    if (portalView !== 'shop' || viewingSellerId) {
      const subTitle =
        portalView === 'seller-profile' && viewingSellerProfile?.sellerName
          ? `${viewingSellerProfile.sellerName} | Glamour Galleria`
          : portalView === 'seller-hub'
            ? 'Seller Hub | Glamour Galleria'
            : portalView === 'account'
              ? 'My Account | Glamour Galleria'
              : portalView === 'favorites'
                ? 'My Wishlist | Glamour Galleria'
                : portalView === 'help-center'
                  ? 'Help Center | Glamour Galleria'
                  : portalView === 'refer-earn'
                    ? 'Refer & Earn | Glamour Galleria'
                    : portalView === 'gg-message'
                      ? 'GG MESSAGE | Glamour Galleria'
                      : homeSeo.title;

      document.title = subTitle;
      upsertCanonical(homeSeo.canonicalUrl);
      upsertMeta(
        'name',
        'robots',
        portalView === 'account' ||
          portalView === 'favorites' ||
          portalView === 'gg-message'
          ? 'noindex, nofollow'
          : 'index, follow'
      );
      upsertMeta('name', 'description', homeSeo.description);
      upsertMeta('property', 'og:title', subTitle);
      upsertMeta('property', 'og:description', homeSeo.description);
      upsertMeta('property', 'og:type', 'website');
      upsertMeta('property', 'og:url', homeSeo.canonicalUrl);
      upsertMeta('property', 'og:image', defaultImage);
      upsertMeta('property', 'og:image:secure_url', defaultImage);
      upsertMeta('property', 'og:image:width', '512');
      upsertMeta('property', 'og:image:height', '512');
      upsertMeta('property', 'og:image:alt', subTitle);
      upsertMeta('name', 'twitter:card', 'summary_large_image');
      upsertMeta('name', 'twitter:url', homeSeo.canonicalUrl);
      upsertMeta('name', 'twitter:title', subTitle);
      upsertMeta('name', 'twitter:description', homeSeo.description);
      upsertMeta('name', 'twitter:image', defaultImage);
      upsertMeta('name', 'twitter:image:alt', subTitle);
      upsertJsonLd(null);
      return;
    }

    document.title = homeSeo.title;
    upsertCanonical(homeSeo.canonicalUrl);
    upsertMeta('name', 'robots', 'index, follow');
    upsertMeta('name', 'description', homeSeo.description);
    upsertMeta('property', 'og:locale', 'en_IN');
    upsertMeta('property', 'og:site_name', 'Glamour Galleria');
    upsertMeta('property', 'og:title', homeSeo.title);
    upsertMeta('property', 'og:description', homeSeo.description);
    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:url', homeSeo.canonicalUrl);
    upsertMeta('property', 'og:image', defaultImage);
    upsertMeta('property', 'og:image:secure_url', defaultImage);
    upsertMeta('property', 'og:image:width', '512');
    upsertMeta('property', 'og:image:height', '512');
    upsertMeta('property', 'og:image:alt', homeSeo.title);
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:url', homeSeo.canonicalUrl);
    upsertMeta('name', 'twitter:title', homeSeo.title);
    upsertMeta('name', 'twitter:description', homeSeo.description);
    upsertMeta('name', 'twitter:image', defaultImage);
    upsertMeta('name', 'twitter:image:alt', homeSeo.title);
    upsertJsonLd(homeSeo.jsonLd);
  }, [
    selectedProduct,
    shoppingCategory,
    shoppingSubCategory,
    genderFilter,
    portalView,
    viewingSellerId,
    viewingSellerProfile?.sellerName,
    filteredShoppingItems,
    ratingSummaryByProductId,
    settings?.businessName,
    sym,
    standaloneMessengerOnly,
  ]);

  useEffect(() => {
    const isShopFeedActive =
      portalView === 'shop' &&
      hasShoppingContent &&
      (sectionTab === 'all' || sectionTab === 'shopping') &&
      filteredShoppingItems.length > 0;
    if (!isShopFeedActive) return;

    const advanceLoopCycleIfNearEnd = (triggeredByScroll: boolean) => {
      const sentinel = feedLoopSentinelRef.current;
      if (!sentinel) return;
      const rect = sentinel.getBoundingClientRect();
      if (rect.top > window.innerHeight + 450) return;

      const now = Date.now();
      if (now - lastFeedLoopAtRef.current < 140) return;

      const userHasScrolled = window.scrollY > 24;
      const canExtendShortFeedOnce =
        feedLoopCycles === 1 && filteredShoppingItems.length >= 4;
      if (!triggeredByScroll && !userHasScrolled && !canExtendShortFeedOnce) {
        return;
      }

      lastFeedLoopAtRef.current = now;
      setFeedLoopCycles((prev) => prev + 1);
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) {
                advanceLoopCycleIfNearEnd(false);
              }
            },
            { rootMargin: '0px 0px 450px 0px' }
          )
        : null;

    if (observer && feedLoopSentinelRef.current) {
      observer.observe(feedLoopSentinelRef.current);
    }

    const handleScroll = () => advanceLoopCycleIfNearEnd(true);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', handleScroll);
    };
  }, [
    portalView,
    hasShoppingContent,
    sectionTab,
    filteredShoppingItems.length,
    feedLoopCycles,
  ]);

  const closeProductModal = () => {
    setSelectedProduct(null);
    setOrderError('');
    setPlacedOrder(null);
    const nextBrowseUrl = buildBrowsePath({
      gender: genderFilter,
      category: shoppingCategory,
      subCategory: shoppingSubCategory,
    });
    const nextSnap: CustomerHistorySnapshot = {
      ...prevCustomerSnapRef.current,
      selectedProductId: null,
      modalStep: 'detail',
    };
    if (window.location.search.includes('product=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('product');
      const [cleanPathname, cleanSearch = ''] = nextBrowseUrl.split('?');
      url.pathname = cleanPathname || '/';
      if (cleanSearch) {
        const cleanParams = new URLSearchParams(cleanSearch);
        cleanParams.forEach((v, k) => url.searchParams.set(k, v));
      }
      window.history.replaceState(nextSnap, '', url.pathname + url.search + url.hash);
    } else if (/^\/product\//i.test(window.location.pathname)) {
      window.history.replaceState(nextSnap, '', nextBrowseUrl);
    }
  };

  const getProductShareImageSources = (item: PublicShopProduct) => {
    const shareOrigin =
      /^http:\/\/(localhost|127\.0\.0\.1)/i.test(window.location.origin)
        ? window.location.origin
        : window.location.origin.replace(/^http:\/\//i, 'https://');
    const shareUrl = `${shareOrigin}${buildProductPath(item)}`;

    const rawCandidates = [
      ...(Array.isArray(item.imageDataUrls) ? item.imageDataUrls : []),
      ...(item.imageDataUrl ? [item.imageDataUrl] : []),
    ];
    const dedupedRaw: string[] = [];
    const seenRaw = new Set<string>();
    for (const raw of rawCandidates) {
      const trimmed = String(raw || '').trim();
      if (!trimmed || seenRaw.has(trimmed)) continue;
      if (isVideoUrl(trimmed) || trimmed.startsWith('blob:')) continue;
      seenRaw.add(trimmed);
      dedupedRaw.push(trimmed);
    }

    const toShareHttpImage = (rawUrl: string): string => {
      let url = rawUrl.trim();
      if (url.startsWith('//')) url = `https:${url}`;
      else if (url.startsWith('/')) url = `${shareOrigin}${url}`;
      if (!/^https?:\/\//i.test(url)) return '';
      if (url.toLowerCase().startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(url)) {
        url = `https://${url.slice('http://'.length)}`;
      }
      const marker = '/image/upload/';
      if (!url.includes('res.cloudinary.com/') || !url.includes(marker)) {
        return url;
      }
      const idx = url.indexOf(marker);
      const prefix = url.slice(0, idx + marker.length);
      const rest = url.slice(idx + marker.length);
      const socialTransform = 'f_jpg,q_auto:good,w_1200,h_1200,c_pad,b_white';
      const firstSlash = rest.indexOf('/');
      if (firstSlash === -1) return `${prefix}${socialTransform}/${rest}`;
      const firstSeg = rest.slice(0, firstSlash);
      const afterFirst = rest.slice(firstSlash + 1);
      if (
        !/^v\d+$/.test(firstSeg) &&
        /(^|,)(?:f_|q_|w_|h_|c_|b_|dpr_|ar_)[a-z0-9_.:-]+/i.test(firstSeg)
      ) {
        return `${prefix}${socialTransform}/${afterFirst}`;
      }
      return `${prefix}${socialTransform}/${rest}`;
    };

    const fetchTargets: string[] = [];
    const httpImageUrls: string[] = [];
    const seenHttp = new Set<string>();

    for (let idx = 0; idx < dedupedRaw.length && httpImageUrls.length < 10; idx += 1) {
      const raw = dedupedRaw[idx];
      const httpUrl = toShareHttpImage(raw);
      if (httpUrl) {
        if (!seenHttp.has(httpUrl)) {
          seenHttp.add(httpUrl);
          httpImageUrls.push(httpUrl);
          fetchTargets.push(httpUrl);
        }
        continue;
      }
      if (/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i.test(raw)) {
        const proxyUrl = `${shareOrigin}/api/product-image?id=${encodeURIComponent(item.id)}${
          idx > 0 ? `&idx=${idx}` : ''
        }`;
        if (!seenHttp.has(proxyUrl)) {
          seenHttp.add(proxyUrl);
          httpImageUrls.push(proxyUrl);
          fetchTargets.push(raw);
        }
      }
    }

    return { shareUrl, fetchTargets, httpImageUrls };
  };

  const handleShareProduct = async (
    item: PublicShopProduct,
    e?: React.MouseEvent
  ) => {
    e?.stopPropagation();
    const { shareUrl } = getProductShareImageSources(item);
    const symPrice = formatCurrency(item.price, sym);
    try {
      if (navigator.share) {
        await navigator.share({
          title: item.name,
          text: `${item.name} (${symPrice}) - ${settings?.businessName || 'Glamour Galleria'}`,
          url: shareUrl,
        });
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      triggerStoreNotice('Product share link copied!');
    } catch {
      triggerStoreNotice('Share link ready: ' + shareUrl);
    }
  };

  const handleShareAllProductImages = async (
    item: PublicShopProduct,
    e?: React.MouseEvent
  ) => {
    e?.stopPropagation();
    const { shareUrl, fetchTargets, httpImageUrls } = getProductShareImageSources(item);
    if (httpImageUrls.length === 0) {
      await handleShareProduct(item, e);
      return;
    }

    const symPrice = formatCurrency(item.price, sym);
    const shortCaption = `${item.name} (${symPrice}) - ${settings?.businessName || 'Glamour Galleria'}`;
    const captionWithUrl = `${shortCaption}\n${shareUrl}`;
    const safeFileBase =
      String(item.name || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'product';

    setShareImagesBusyId(item.id);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const fetchedResults = await Promise.allSettled(
          fetchTargets.map(async (src, idx) => {
            const resp = await fetch(
              src,
              src.startsWith('data:') ? undefined : { mode: 'cors' }
            );
            if (!resp.ok) throw new Error('Image fetch failed');
            const blob = await resp.blob();
            if (!blob.size) throw new Error('Empty image blob');
            const mime =
              blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
            const ext = mime.includes('png')
              ? 'png'
              : mime.includes('webp')
                ? 'webp'
                : mime.includes('gif')
                  ? 'gif'
                  : 'jpg';
            return new File([blob], `${safeFileBase}-${idx + 1}.${ext}`, {
              type: mime,
            });
          })
        );

        const files = fetchedResults
          .filter((r): r is PromiseFulfilledResult<File> => r.status === 'fulfilled')
          .map((r) => r.value);

        if (files.length > 0) {
          const canCheck = typeof navigator.canShare === 'function';
          const payloadWithUrl: ShareData = {
            title: item.name,
            text: shortCaption,
            url: shareUrl,
            files,
          };
          const payloadWithTextUrl: ShareData = {
            title: item.name,
            text: captionWithUrl,
            files,
          };

          if (canCheck && navigator.canShare(payloadWithUrl)) {
            await navigator.share(payloadWithUrl);
            return;
          }
          if (!canCheck || navigator.canShare({ files })) {
            await navigator.share(payloadWithTextUrl);
            return;
          }
        }

        const textFallbackPayload: ShareData = {
          title: item.name,
          text: `${shortCaption}\n\nImages (${httpImageUrls.length}):\n${httpImageUrls.join('\n')}`,
          url: shareUrl,
        };
        await navigator.share(textFallbackPayload);
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setShareImagesBusyId(null);
        return;
      }
    } finally {
      setShareImagesBusyId(null);
    }

    const fullCopyPayload = [
      shortCaption,
      `Product Link: ${shareUrl}`,
      '',
      `Product Images (${httpImageUrls.length}):`,
      ...httpImageUrls.map((u, idx) => `${idx + 1}. ${u}`),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(fullCopyPayload);
      triggerStoreNotice('Product link & all image URLs copied!');
    } catch {
      // fallback dialog handles manual copying cleanly
    }
    setShareImagesModal({
      productName: item.name,
      shareUrl,
      imageUrls: httpImageUrls,
      product: item,
    });
  };

  const parsedQty = Math.max(1, Math.floor(Number(orderQty) || 1));
  const checkoutSubtotal = selectedProduct
    ? Number((parsedQty * selectedProduct.price).toFixed(2))
    : 0;
  const codDeliveryCharge =
    paymentMethod === 'COD' && !hasActiveSubscription
      ? COD_DELIVERY_CHARGE_PER_ITEM * parsedQty
      : 0;
  const checkoutTotal = Number(
    (checkoutSubtotal + codDeliveryCharge).toFixed(2)
  );

  const handleAddToCartAction = async (
    product: PublicShopProduct,
    qtyToAdd = 1,
    options?: {
      selectedSize?: string;
      selectedImageUrl?: string;
      redirectToCart?: boolean;
    }
  ) => {
    if (!loggedInCustomer) {
      openAuthForAction(
        {
          type: 'cart',
          product,
          qty: qtyToAdd,
          selectedSize: options?.selectedSize,
          selectedImageUrl: options?.selectedImageUrl,
          redirectToCart: options?.redirectToCart,
        },
        'Please sign in or create an account to add products to your cart.'
      );
      return;
    }
    await addItemToClientCart(loggedInCustomer, product, qtyToAdd, options);
  };

  const openCheckoutStep = () => {
    if (!selectedProduct) return;
    const chosenSize =
      selectedVariantSize ||
      parseProductVariantOptions(
        selectedProduct.size,
        selectedProduct.category
      )[0] ||
      selectedProduct.size ||
      '';
    const chosenImg =
      selectedProductImageUrl ||
      selectedProduct.imageDataUrls[0] ||
      selectedProduct.imageDataUrl ||
      '';
    if (!loggedInCustomer) {
      openAuthForAction(
        {
          type: 'order',
          product: selectedProduct,
          qty: parsedQty,
          selectedSize: chosenSize,
          selectedImageUrl: chosenImg,
        },
        'Please sign in or create a customer account to place your order.'
      );
      return;
    }
    prefillCheckoutFromClient(loggedInCustomer);
    setModalStep('address');
  };

  const handleContinueFromAddressStep = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!loggedInCustomer) return;
    setAddressStepError('');

    const nameCheck = validateEnglishName(customerName, 'Full Name');
    if (!nameCheck.valid) {
      setAddressStepError(
        nameCheck.error || 'Please enter your full name in English.'
      );
      return;
    }
    const phoneCheck = normalizeAsianPhone(customerPhone);
    if (!phoneCheck.valid) {
      setAddressStepError(
        phoneCheck.error || 'Please enter a valid mobile number.'
      );
      return;
    }
    if (!customerAddress.trim()) {
      setAddressStepError('Please enter your delivery address.');
      return;
    }
    const cleanEmail = customerEmailInput.trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAddressStepError('Please enter a valid Gmail / Email address.');
      return;
    }

    if (addingNewAddressMode && saveNewAddressToAccount) {
      setSavingAddressContinue(true);
      try {
        const updatedClient = await api.saveCustomerAddressBookEntry(
          loggedInCustomer.id,
          {
            fullName: nameCheck.cleaned,
            phone: phoneCheck.formatted,
            whatsapp: customerWhatsapp.trim() || phoneCheck.formatted,
            email: cleanEmail || undefined,
            address: customerAddress.trim(),
            city: customerCity.trim(),
            state: customerState.trim(),
            pinCode: customerPinCode.trim(),
            setPrimary: !loggedInCustomer.address,
          }
        );
        onCustomerUpdated?.(updatedClient);
      } catch (err) {
        setAddressStepError(
          formatApiError(err, 'Could not save delivery address.')
        );
        setSavingAddressContinue(false);
        return;
      } finally {
        setSavingAddressContinue(false);
      }
    }

    setCustomerName(nameCheck.cleaned);
    setOrderError('');
    setModalStep('checkout');
  };

  const selectedEffectivePayment = useMemo(() => {
    const sellerProfile = selectedProduct?.sellerId
      ? sellerPaymentProfiles?.[selectedProduct.sellerId]
      : undefined;
    return resolveEffectivePaymentDetails({
      product: selectedProduct,
      sellerProfile,
      adminPaymentSettings: paymentSettings,
      settings,
    });
  }, [selectedProduct, sellerPaymentProfiles, paymentSettings, settings]);

  const handleUploadUpiScreenshot = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setOrderError('');
    setUploadingScreenshot(true);
    setUploadingScreenshotProgress(1);
    try {
      const record = await uploadMediaToCloudinary(file, {
        role: 'customer',
        appSource: 'glamour-galleria',
        folder: 'glamour-galleria/customer/order-payments',
        relatedEntityType: 'order_payment',
        relatedEntityId:
          selectedProduct?.catalogProductId || selectedProduct?.id,
        uploadedByUid: loggedInCustomer?.id,
        allowedTypes: ['image'],
        onProgress: (pct) => setUploadingScreenshotProgress(pct),
      });
      setUpiScreenshotDataUrl(record.secureUrl);
    } catch (err) {
      setOrderError(
        err instanceof Error
          ? err.message
          : 'Invalid screenshot image. Please choose a valid JPG, PNG, or WebP file.'
      );
    } finally {
      setUploadingScreenshot(false);
      setUploadingScreenshotProgress(null);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct || !loggedInCustomer) return;
    setOrderError('');

    const nameCheck = validateEnglishName(customerName, 'Full Name');
    if (!nameCheck.valid) {
      setOrderError(nameCheck.error || 'Please enter your full name in English.');
      return;
    }
    const phoneCheck = normalizeAsianPhone(customerPhone);
    if (!phoneCheck.valid) {
      setOrderError(
        phoneCheck.error || 'Please enter a valid mobile number.'
      );
      return;
    }

    let formattedWhatsapp = phoneCheck.formatted;
    if (customerWhatsapp.trim()) {
      const waCheck = normalizeAsianPhone(customerWhatsapp);
      if (!waCheck.valid) {
        setOrderError(
          `WhatsApp Number: ${waCheck.error || 'Please enter a valid mobile number.'}`
        );
        return;
      }
      formattedWhatsapp = waCheck.formatted;
    }

    if (!customerAddress.trim()) {
      setOrderError('Please enter your full delivery address.');
      return;
    }
    if (paymentMethod === 'UPI' && !upiScreenshotDataUrl) {
      setOrderError(
        `Please upload your payment screenshot after paying to ${
          selectedEffectivePayment.upiId || 'the displayed Bank / QR details'
        }.`
      );
      return;
    }

    const chosenSize = String(
      selectedVariantSize ||
        parseProductVariantOptions(
          selectedProduct.size,
          selectedProduct.category
        )[0] ||
        selectedProduct.size ||
        ''
    ).trim();
    const chosenImageUrl = String(
      selectedProductImageUrl ||
        selectedProduct.imageDataUrls[0] ||
        selectedProduct.imageDataUrl ||
        ''
    ).trim();

    setOrderSubmitting(true);
    try {
      const res = await api.createCustomerOrder({
        clientId: loggedInCustomer.id,
        clearCart: false,
        saveAddressToAccount: addingNewAddressMode && saveNewAddressToAccount,
        customerName: nameCheck.cleaned,
        customerPhone: phoneCheck.formatted,
        customerWhatsapp: formattedWhatsapp,
        customerEmail:
          customerEmailInput.trim().toLowerCase() ||
          loggedInCustomer.email ||
          undefined,
        customerAddress: customerAddress.trim(),
        customerCity: customerCity.trim(),
        customerState: customerState.trim(),
        customerPinCode: customerPinCode.trim(),
        items: [
          {
            id: selectedProduct.id,
            productId: selectedProduct.catalogProductId,
            productNumber: selectedProduct.productNumber,
            productName: selectedProduct.name,
            productCategory: selectedProduct.category,
            productSize: chosenSize,
            productColor: selectedProduct.color,
            quantity: parsedQty,
            unitPrice: selectedProduct.price,
            originalPrice: selectedProduct.originalPrice,
            lineTotal: checkoutSubtotal,
            imageDataUrl: chosenImageUrl,
            selectedImageUrl: chosenImageUrl || undefined,
            sellerId: selectedProduct.sellerId,
            sellerName: selectedProduct.sellerName,
            sourceUrl: selectedProduct.sourceUrl,
            sourcePlatform: selectedProduct.sourcePlatform,
          },
        ],
        productId: selectedProduct.catalogProductId,
        productNumber: selectedProduct.productNumber,
        productName: selectedProduct.name,
        productCategory: selectedProduct.category,
        productSize: chosenSize,
        productColor: selectedProduct.color,
        imageDataUrl: chosenImageUrl || undefined,
        selectedImageUrl: chosenImageUrl || undefined,
        sourceUrl: selectedProduct.sourceUrl,
        sourcePlatform: selectedProduct.sourcePlatform,
        quantity: parsedQty,
        unitPrice: selectedProduct.price,
        paymentMethod,
        upiIdUsed:
          paymentMethod === 'UPI'
            ? selectedEffectivePayment.upiId ||
              (selectedEffectivePayment.bankAccountNo ||
              selectedEffectivePayment.qrDataUrl
                ? 'Bank/QR'
                : DEFAULT_ADMIN_UPI_ID)
            : '',
        sellerId: selectedEffectivePayment.sellerId || selectedProduct.sellerId,
        paymentRecipientType:
          paymentMethod === 'UPI'
            ? selectedEffectivePayment.recipientType
            : undefined,
        paymentRecipientName:
          paymentMethod === 'UPI'
            ? selectedEffectivePayment.recipientName
            : undefined,
        paymentScreenshotDataUrl:
          paymentMethod === 'UPI' ? upiScreenshotDataUrl : '',
        customerNote: customerNote.trim(),
      });
      trackSmartEngagement(selectedProduct, 'order', parsedQty);
      onCustomerUpdated?.(res.client);
      setPlacedOrder(res.order);
      setModalStep('success');
    } catch (err) {
      setOrderError(
        formatApiError(err, 'Could not submit order. Please try again.')
      );
    } finally {
      setOrderSubmitting(false);
    }
  };

  const adMediaRawSrc =
    viewPanel.advertisement.videoUrl ||
    viewPanel.advertisement.imageDataUrl ||
    '';
  const adMediaIsVideo = isVideoUrl(
    adMediaRawSrc,
    viewPanel.advertisement.mediaType
  );

  const subscriptionAdBannerCard = (
    <button
      type="button"
      onClick={handleOpenSubscriptionPurchase}
      className="w-full max-w-full text-left rounded-2xl overflow-hidden border border-[#E9D5FF] bg-gradient-to-r from-[#7E22CE] via-[#9333EA] to-[#DB2777] text-white p-4 sm:p-6 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
            <Sparkles className="w-3 h-3" />
            <span>
              {hasActiveSubscription
                ? `Active Pass · ${subscriptionRemainingDays} ${subscriptionRemainingDays === 1 ? 'day' : 'days'} left`
                : subscriptionStatus === 'pending'
                  ? 'Verification Pending'
                  : 'Limited Offer · Online Payment Only'}
            </span>
          </div>
          <div className="font-display-serif text-lg sm:text-2xl font-bold leading-snug">
            ₹{SUBSCRIPTION_PLAN_PRICE} / {SUBSCRIPTION_DURATION_DAYS} Days Free Delivery Subscription
          </div>
          <p className="text-xs sm:text-sm text-white/90">
            {hasActiveSubscription
              ? 'Free Delivery Pass is active — ₹0 delivery charge on all eligible orders!'
              : 'Get unlimited free delivery for 28 days at just ₹99. Subscribe now!'}
          </p>
        </div>

        <span className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-[#7E22CE] shrink-0 whitespace-nowrap shadow-xs">
          <Truck className="w-4 h-4 text-[#DB2777]" />
          <span>
            {hasActiveSubscription
              ? 'View Active Pass'
              : subscriptionStatus === 'pending'
                ? 'View Status'
                : `Subscribe ₹${SUBSCRIPTION_PLAN_PRICE}`}
          </span>
        </span>
      </div>
    </button>
  );

  const showSubscriptionBannerNow =
    isSubscriptionAdMode ||
    (isAutoCycleAd && (autoCycleShowSubscription || !hasRegularAdContent));

  const adBannerCard = (
    <div className="w-full max-w-full rounded-2xl overflow-hidden border border-[#EFE2F5] bg-white/95 backdrop-blur-md shadow-sm relative">
      {adMediaRawSrc && !failedAdImage ? (
        <div className="relative w-full max-w-full h-44 sm:h-64 md:h-72 overflow-hidden bg-[#FDF8FC]">
          {adMediaIsVideo ? (
            <video
              src={getOptimizedMediaUrl(adMediaRawSrc, 'video')}
              autoPlay
              muted
              loop
              playsInline
              controls
              onError={() => setFailedAdImage(true)}
              className="w-full h-full max-w-full object-cover bg-black block"
            />
          ) : (
            <img
              src={getOptimizedMediaUrl(adMediaRawSrc, 'image')}
              alt={viewPanel.advertisement.title || 'Featured Advertisement'}
              referrerPolicy="no-referrer"
              onError={() => setFailedAdImage(true)}
              className="w-full h-full max-w-full object-cover block"
            />
          )}
          {(viewPanel.advertisement.title ||
            viewPanel.advertisement.subtitle) && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-4 sm:px-5 py-3 sm:py-4 text-white">
              {viewPanel.advertisement.title && (
                <div className="font-display-serif text-base sm:text-xl font-bold leading-snug line-clamp-2">
                  {viewPanel.advertisement.title}
                </div>
              )}
              {viewPanel.advertisement.subtitle && (
                <p className="text-xs sm:text-sm text-white/90 mt-0.5 line-clamp-2">
                  {viewPanel.advertisement.subtitle}
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-gradient-to-r from-[#FDF2F8] via-white to-[#F3E8FF] px-5 py-4">
          <div className="font-display-serif text-lg font-bold text-[#1F122B]">
            {viewPanel.advertisement.title}
          </div>
          {viewPanel.advertisement.subtitle && (
            <p className="text-xs sm:text-sm text-[#5B4B6B] mt-0.5">
              {viewPanel.advertisement.subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );

  const upiDeepLink = selectedEffectivePayment.upiId
    ? buildUpiDeepLink(
        selectedEffectivePayment.upiId,
        selectedEffectivePayment.recipientName,
        checkoutSubtotal
      )
    : '';

  return (
    <div
      className={`relative w-full max-w-full text-[#1F122B] flex flex-col ${
        portalView === 'gg-message'
          ? 'h-[100dvh] overflow-hidden'
          : 'min-h-screen'
      }`}
    >
      <AppBackground
        backgroundImageDataUrl={settings?.backgroundImageDataUrl}
      />

      {/* Top Portal Header: omitted in standalone GG MESSAGE host mode (message.glamourgalleria.top) */}
      {!standaloneMessengerOnly && (
        <header className="no-print shrink-0 sticky top-0 z-40 w-full max-w-full bg-white/95 backdrop-blur-md border-b border-[#EFE2F5]">
          <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setPortalView('shop');
                setMenuSheetOpen(false);
                setCategoriesSheetOpen(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex-1 flex items-center gap-2.5 min-w-0 overflow-hidden text-left cursor-pointer"
            >
              <BrandLogo
                logoDataUrl={settings?.logoDataUrl}
                businessName={settings?.businessName}
                size={36}
              />
              <div className="min-w-0 flex-1">
                <div className="font-display-serif text-base sm:text-lg font-bold text-[#6D28D9] truncate">
                  {settings?.businessName || 'Glamour Galleria'}
                </div>
                <div className="text-[11px] font-medium text-[#9D174D] truncate hidden sm:block">
                  {settings?.tagline || 'Your Style, Our Priority'}
                </div>
              </div>
            </button>

            {/* Top-Right Action Icons: Install App (when available), Track Order, Download App, Favorites (Heart) & Profile Avatar */}
            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton variant="header-chip" />

              <button
                type="button"
                onClick={() => {
                  setMenuSheetOpen(false);
                  setCategoriesSheetOpen(false);
                  setTrackOrderOpen(true);
                }}
                aria-label="Track Order"
                title="Track Order"
                className="hidden sm:inline-flex items-center justify-center gap-1.5 h-9 sm:h-10 px-3 rounded-full border border-[#E6D9EE] bg-white text-xs font-bold text-[#4A3B59] hover:border-[#9333EA] hover:text-[#7E22CE] hover:bg-[#FAF5FF] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <PackageSearch className="w-4 h-4 text-[#7E22CE] shrink-0" />
                <span>Track Order</span>
              </button>

              <a
                href="https://drive.google.com/uc?export=download&id=1fGbHwNq8ICO-zmCnoCrVPRVDGBpB6dK7"
                target="_blank"
                rel="noopener noreferrer"
                download
                aria-label="Download App"
                title="Download App"
                className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-full border border-[#D8B4FE] bg-gradient-to-r from-[#FAF5FF] to-[#FDF2F8] text-[11px] sm:text-xs font-bold text-[#6D28D9] hover:border-[#9333EA] hover:from-[#F3E8FF] hover:to-[#FCE7F3] transition-colors shrink-0 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#DB2777] shrink-0" />
                <span>Download App</span>
              </a>

              <button
                type="button"
                onClick={() => {
                  setMenuSheetOpen(false);
                  setCategoriesSheetOpen(false);
                  setPortalView((prev) =>
                    prev === 'favorites' ? 'shop' : 'favorites'
                  );
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-label="Favorites"
                title="Saved Favorites"
                className={`relative inline-flex items-center justify-center w-10 h-10 rounded-full border transition-colors cursor-pointer shrink-0 ${
                  portalView === 'favorites'
                    ? 'border-[#DB2777] bg-[#FDF2F8] text-[#DB2777]'
                    : 'border-[#E6D9EE] bg-white text-[#4A3B59] hover:border-[#DB2777] hover:text-[#DB2777]'
                }`}
              >
                <Heart
                  className={`w-5 h-5 ${
                    portalView === 'favorites' || favoriteItems.length > 0
                      ? 'fill-[#DB2777] text-[#DB2777]'
                      : ''
                  }`}
                />
                {favoriteItems.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DB2777] text-white text-[10px] font-mono-num font-bold flex items-center justify-center border-2 border-white">
                    {favoriteItems.length > 99 ? '99+' : favoriteItems.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuSheetOpen(false);
                  setCategoriesSheetOpen(false);
                  if (loggedInCustomer) {
                    handleOpenAccount('orders');
                  } else {
                    openAuthForAction(
                      { type: 'account', tab: 'orders' },
                      '',
                      'login'
                    );
                  }
                }}
                aria-label={
                  loggedInCustomer
                    ? `Profile (${loggedInCustomer.name})`
                    : 'Sign in or create account'
                }
                title={
                  loggedInCustomer
                    ? loggedInCustomer.name
                    : 'Sign in or create account'
                }
                className={`inline-flex items-center justify-center rounded-full border transition-all cursor-pointer shrink-0 ${
                  loggedInCustomer
                    ? `p-0.5 ${
                        portalView === 'account'
                          ? 'border-[#7E22CE] ring-2 ring-[#7E22CE]/25'
                          : 'border-[#E6D9EE] hover:border-[#9333EA]'
                      }`
                    : 'w-10 h-10 border-[#E6D9EE] bg-white text-[#6D28D9] hover:border-[#9333EA] hover:bg-[#FAF5FF]'
                }`}
              >
                {loggedInCustomer ? (
                  <CustomerAvatar
                    photoDataUrl={loggedInCustomer.profilePhotoDataUrl}
                    name={loggedInCustomer.name}
                    size={36}
                    className="border-0"
                  />
                ) : (
                  <User className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>
        </header>
      )}

      <main
        className={
          portalView === 'gg-message'
            ? standaloneMessengerOnly
              ? 'relative z-10 flex-1 min-h-0 max-w-6xl w-full max-w-full mx-auto px-2 sm:px-6 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pt-3 sm:pb-4 flex flex-col overflow-hidden'
              : 'relative z-10 flex-1 min-h-0 max-w-6xl w-full max-w-full mx-auto px-2 sm:px-6 pt-2 pb-[calc(68px+env(safe-area-inset-bottom))] sm:pt-3 sm:pb-[calc(72px+env(safe-area-inset-bottom))] flex flex-col overflow-hidden'
            : standaloneMessengerOnly
              ? 'relative z-10 flex-1 max-w-6xl w-full max-w-full mx-auto px-3 sm:px-6 pt-4 pb-8 sm:pt-6 sm:pb-10 space-y-5'
              : 'relative z-10 flex-1 max-w-6xl w-full max-w-full mx-auto px-3 sm:px-6 pt-4 pb-24 sm:pt-6 sm:pb-24 space-y-5'
        }
      >
        {portalView === 'favorites' ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPortalView('shop')}
                  aria-label="Back to home"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#E6D9EE] bg-white text-[#4A3B59] hover:border-[#9333EA] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <h1 className="font-display-serif text-xl sm:text-2xl font-bold text-[#1F122B]">
                    Saved Favorites
                  </h1>
                  <p className="text-xs text-[#6B5B7B] font-mono-num">
                    {favoriteItems.length}{' '}
                    {favoriteItems.length === 1 ? 'item saved' : 'items saved'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPortalView('shop')}
                className="rounded-xl border border-[#E6D9EE] bg-white px-3.5 py-2 text-xs font-semibold text-[#6D28D9] hover:border-[#9333EA] whitespace-nowrap cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>

            {favoriteItems.length === 0 ? (
              <div className="rounded-3xl border border-[#EFE2F5] bg-white/95 p-8 sm:p-12 text-center space-y-3">
                <div className="w-14 h-14 rounded-full bg-[#FDF2F8] border border-[#FBCFE8] text-[#DB2777] flex items-center justify-center mx-auto">
                  <Heart className="w-7 h-7" />
                </div>
                <h2 className="font-display-serif text-lg font-bold text-[#1F122B]">
                  Your Favorites list is empty
                </h2>
                <p className="text-xs sm:text-sm text-[#6B5B7B] max-w-sm mx-auto">
                  Tap the heart icon on any product to save items here for quick access later.
                </p>
                <button
                  type="button"
                  onClick={() => setPortalView('shop')}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-5 py-2.5 text-xs font-bold text-white hover:opacity-95 cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Explore Products</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
                {favoriteItems.map((item) => {
                  const mainImg = item.imageDataUrls[0] || item.imageDataUrl || '';
                  const discountPercent =
                    item.originalPrice && item.originalPrice > item.price
                      ? Math.round(
                          ((item.originalPrice - item.price) /
                            item.originalPrice) *
                            100
                        )
                      : 0;
                  return (
                    <div
                      key={`fav-${item.id}`}
                      className={`group min-w-0 w-full max-w-full rounded-2xl border overflow-hidden flex flex-col justify-between transition-all text-left ${
                        item.isGold
                          ? 'border-[#D4AF37] bg-gradient-to-b from-[#FFFDF7] via-[#FFF9EB] to-[#FEF3C7]/45 ring-1 ring-[#F59E0B]/40 shadow-[0_6px_18px_-6px_rgba(180,83,9,0.28)] hover:border-[#B45309] hover:shadow-[0_10px_22px_-6px_rgba(180,83,9,0.38)]'
                          : 'border-[#EFE2F5] bg-white hover:border-[#9333EA] hover:shadow-md'
                      }`}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => openProductDetail(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openProductDetail(item);
                          }
                        }}
                        className="cursor-pointer min-w-0 w-full"
                      >
                        <div
                          className={`aspect-square w-full max-w-full relative overflow-hidden border-b flex items-center justify-center ${
                            item.isGold
                              ? 'bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/60 to-[#FDE68A]/35 border-[#F59E0B]/30'
                              : 'bg-gradient-to-br from-[#FDF2F8] to-[#F5F3FF] border-[#F4ECF8]'
                          }`}
                        >
                          {item.isGold && (
                            <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#92400E] via-[#FDE68A] to-[#92400E] z-10" />
                          )}
                          {mainImg ? (
                            <img
                              {...getStorefrontImageProps(
                                item,
                                getOptimizedMediaUrl(mainImg, 'image'),
                                0,
                                Math.max(1, item.imageDataUrls.length)
                              )}
                              referrerPolicy="no-referrer"
                              className="w-full h-full max-w-full object-cover block group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <ShoppingBag className="w-8 h-8 text-[#C084FC]" />
                          )}
                          <button
                            type="button"
                            onClick={(e) => toggleFavoriteProduct(item, e)}
                            aria-label={`Remove ${item.name} from favorites`}
                            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/95 border border-[#FBCFE8] text-[#DB2777] flex items-center justify-center shadow-xs hover:scale-105 transition-transform cursor-pointer"
                          >
                            <Heart className="w-4 h-4 fill-[#DB2777]" />
                          </button>
                          {(discountPercent > 0 || item.isGold) && (
                            <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
                              {item.isGold && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[#FCD34D]/80 bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#92400E] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#FEF3C7] shadow-xs">
                                  <Crown className="w-2.5 h-2.5 text-[#FDE68A] shrink-0" />
                                  <span>GOLD</span>
                                </span>
                              )}
                              {discountPercent > 0 && (
                                <span className="rounded-md bg-[#15803D] px-1.5 py-0.5 text-[10px] font-bold text-white font-mono-num">
                                  {discountPercent}% OFF
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="p-2.5 sm:p-3 space-y-1">
                          <div
                            className={`text-[10px] font-semibold flex items-center justify-between gap-1.5 ${
                              item.isGold ? 'text-[#92400E]' : 'text-[#7E22CE]'
                            }`}
                          >
                            <span className="truncate">{item.category}</span>
                            {item.isGold && (
                              <span className="inline-flex items-center gap-0.5 rounded border border-[#F59E0B]/60 bg-gradient-to-r from-[#78350F] to-[#B45309] px-1.5 py-0.5 text-[9px] font-bold text-[#FEF3C7] shrink-0">
                                <Crown className="w-2.5 h-2.5 text-[#FDE68A]" />
                                <span>Gold</span>
                              </span>
                            )}
                          </div>
                          <h3 className="text-xs sm:text-sm font-bold text-[#1F122B] leading-snug line-clamp-2 min-h-[2.25rem]">
                            {item.name}
                          </h3>
                        </div>
                      </div>
                      <div className="px-2.5 sm:px-3 pb-2.5 sm:pb-3 pt-1 space-y-2">
                        <div
                          onClick={() => openProductDetail(item)}
                          className="cursor-pointer font-mono-num flex items-baseline gap-1.5 flex-wrap"
                        >
                          <span
                            className={`text-sm sm:text-base font-bold ${
                              item.isGold ? 'text-[#78350F]' : 'text-[#1F122B]'
                            }`}
                          >
                            {formatCurrency(item.price, sym)}
                          </span>
                          {isBangladesh && (
                            <span className="text-xs sm:text-sm font-bold text-[#0F766E]">
                              · {formatBdt(convertInrToBdt(item.price, bdtRate))}
                            </span>
                          )}
                          {item.originalPrice &&
                            item.originalPrice > item.price && (
                              <span className="text-[11px] text-[#8E7C9E] line-through">
                                {formatCurrency(item.originalPrice, sym)}
                              </span>
                            )}
                        </div>
                        <button
                          type="button"
                          disabled={addingToCart}
                          onClick={() => handleAddToCartAction(item, 1)}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#7E22CE] bg-white py-2 px-2 text-[11px] font-bold text-[#6D28D9] hover:bg-[#FAF5FF] cursor-pointer whitespace-nowrap"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>Add to Cart</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : portalView === 'account' && loggedInCustomer ? (
          <CustomerDashboardView
            client={loggedInCustomer}
            orders={customerOrders}
            bills={customerBills}
            settings={settings}
            products={products}
            eligibleCatalogItems={shoppingItems}
            popularityByProductId={popularityByProductId}
            paymentSettings={paymentSettings}
            sellerPaymentProfiles={sellerPaymentProfiles}
            subscriptions={customerSubscriptions}
            initialTab={accountTab}
            onBackToShop={() =>
              setPortalView(standaloneMessengerOnly ? 'gg-message' : 'shop')
            }
            onLogout={() => {
              clearNativeUserSession();
              onCustomerLogout?.();
              setPortalView(standaloneMessengerOnly ? 'gg-message' : 'shop');
              triggerStoreNotice('Signed out of customer account.');
            }}
            onClientUpdated={(updated) => onCustomerUpdated?.(updated)}
            onSubscriptionCreated={onSubscriptionCreated}
            onOpenProductFromOrder={(productId, productName) => {
              const cleanTargetId = String(productId || '')
                .replace(/^cat-/, '')
                .trim();
              const lowerName = String(productName || '').trim().toLowerCase();
              const matched =
                shoppingItems.find(
                  (it) =>
                    (cleanTargetId &&
                      (it.catalogProductId === cleanTargetId ||
                        it.id === productId ||
                        it.id === `cat-${cleanTargetId}`)) ||
                    (lowerName && it.name.trim().toLowerCase() === lowerName)
                ) || null;
              if (standaloneMessengerOnly) {
                const targetPath = matched ? buildProductPath(matched) : '/';
                window.location.assign(`${MAIN_STOREFRONT_ORIGIN}${targetPath}`);
                return;
              }
              if (matched) {
                setPortalView('shop');
                openProductDetail(matched);
              } else {
                setPortalView('shop');
                triggerStoreNotice('Product is currently unavailable.');
              }
            }}
          />
        ) : portalView === 'seller-hub' ? (
          isSellerHubEnabled ? (
            <SellerHubView
              loggedInCustomer={loggedInCustomer}
              products={products}
              settings={settings}
              paymentSettings={paymentSettings}
              highlightSeatUsage={highlightSeatUsage}
              sellerFollows={sellerFollows}
              productReviews={productReviews}
              currencySymbol={sym}
              defaultLowStock={settings?.lowStockThreshold || 5}
              onBackToShop={() => setPortalView('shop')}
              onOpenHelpCenter={() => {
                setPortalView('help-center');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onSaveProduct={async (payload, existingId, expectedSellerId) => {
                if (onSaveProduct) {
                  await onSaveProduct(payload, existingId, expectedSellerId);
                } else if (existingId) {
                  await api.updateProduct(existingId, payload, expectedSellerId);
                } else {
                  await api.createProduct(payload);
                }
                triggerStoreNotice(
                  existingId
                    ? 'Product updated and sent for Admin review.'
                    : 'Product submitted for Admin approval!'
                );
              }}
              onDeleteProduct={async (id, expectedSellerId) => {
                if (onDeleteProduct) {
                  await onDeleteProduct(id, expectedSellerId);
                } else {
                  await api.deleteProduct(id, expectedSellerId);
                }
                triggerStoreNotice('Product deleted.');
              }}
              onApplicationSubmitted={() =>
                triggerStoreNotice('Seller application submitted!')
              }
            />
          ) : (
            <div className="max-w-2xl mx-auto py-12 px-4">
              <div className="rounded-3xl border border-[#EFE2F5] bg-white/95 backdrop-blur-md p-8 sm:p-10 text-center space-y-5 shadow-sm">
                <div className="w-16 h-16 rounded-2xl bg-[#FDF2F8] border border-[#FBCFE8] text-[#DB2777] flex items-center justify-center mx-auto">
                  <Store className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <h2 className="font-display-serif text-2xl sm:text-3xl font-bold text-[#1F122B]">
                    Not Available
                  </h2>
                  <p className="text-sm text-[#6B5B7B] max-w-md mx-auto leading-relaxed">
                    Seller Hub is currently not available. Please check back later or return to the store.
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPortalView('shop');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-6 py-3 text-sm font-bold text-white hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Store</span>
                  </button>
                </div>
              </div>
            </div>
          )
        ) : portalView === 'seller-profile' && viewingSellerId ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setPortalView('shop')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6D9EE] bg-white px-3.5 py-2 text-xs font-semibold text-[#4A3B59] hover:border-[#9333EA] hover:text-[#7E22CE] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Shop</span>
              </button>
            </div>

            {/* Public Seller Store Banner (Strictly Public Info Only — zero private KYC/phone/email/status) */}
            <div className="w-full max-w-full rounded-3xl border border-[#EFE2F5] bg-white/95 backdrop-blur-md overflow-hidden shadow-sm">
              <div className="h-36 sm:h-48 w-full max-w-full bg-gradient-to-r from-[#FDF2F8] via-[#FAF5FF] to-[#F3E8FF] relative overflow-hidden">
                {viewingSellerProfile?.sellerCoverPhotoDataUrl ? (
                  <img
                    src={getOptimizedMediaUrl(
                      viewingSellerProfile.sellerCoverPhotoDataUrl,
                      'image'
                    )}
                    alt={`${viewingSellerProfile.sellerName} store cover`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full max-w-full object-cover block"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#C084FC]/50">
                    <Store className="w-12 h-12" />
                  </div>
                )}
              </div>

              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 max-w-full -mt-10 sm:-mt-12 relative z-10 rounded-2xl border-4 border-white bg-[#FDF9FE] shadow-md overflow-hidden shrink-0 flex items-center justify-center">
                    {viewingSellerProfile?.sellerPhotoDataUrl ? (
                      <img
                        src={getOptimizedMediaUrl(
                          viewingSellerProfile.sellerPhotoDataUrl,
                          'image'
                        )}
                        alt={viewingSellerProfile.sellerName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full max-w-full object-cover block"
                      />
                    ) : (
                      <Store className="w-8 h-8 text-[#7E22CE]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#15803D]">
                      Verified Seller Store
                    </div>
                    <h1 className="font-display-serif text-xl sm:text-2xl font-bold text-[#1F122B] truncate">
                      {viewingSellerProfile?.sellerName ||
                        viewingSellerProducts[0]?.sellerName ||
                        'Seller Store'}
                    </h1>
                    <div className="text-xs text-[#5B4B6B] font-mono-num mt-0.5 flex flex-wrap items-center gap-x-2.5">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#7E22CE]" />
                        <strong>
                          {followerCountsBySeller[viewingSellerId] || 0}
                        </strong>{' '}
                        Followers
                      </span>
                      <span>·</span>
                      <span>
                        <strong>{viewingSellerProducts.length}</strong> products
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={followBusySellerId === viewingSellerId}
                  onClick={() => handleToggleFollowAction(viewingSellerId)}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-bold transition-all cursor-pointer shrink-0 disabled:opacity-60 ${
                    followedSellerIdsSet.has(viewingSellerId)
                      ? 'border border-[#7E22CE] bg-[#FAF5FF] text-[#6D28D9]'
                      : 'bg-gradient-to-r from-[#DB2777] to-[#7E22CE] text-white hover:opacity-95'
                  }`}
                >
                  {followedSellerIdsSet.has(viewingSellerId) ? (
                    <>
                      <UserCheck className="w-4 h-4" />
                      <span>Following</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Follow Store</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Seller Store Products Grid */}
            <section className="rounded-3xl border border-[#EFE2F5] bg-white/92 backdrop-blur-md p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#F4ECF8] pb-3">
                <h2 className="font-display-serif text-lg sm:text-xl font-bold text-[#1F122B]">
                  Products by{' '}
                  {viewingSellerProfile?.sellerName ||
                    viewingSellerProducts[0]?.sellerName ||
                    'Seller'}
                </h2>
                <span className="text-xs font-mono-num text-[#6B5B7B]">
                  {viewingSellerProducts.length} items
                </span>
              </div>

              {viewingSellerProducts.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#6B5B7B]">
                  This seller currently has no live approved products listed.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {viewingSellerProducts.map((item) => {
                    const mainImg =
                      item.imageDataUrls[0] || item.imageDataUrl || '';
                    const canonicalId = item.catalogProductId || item.id;
                    const ratingSummary =
                      ratingSummaryByProductId.get(canonicalId);
                    return (
                      <div
                        key={item.id}
                        className={`group min-w-0 w-full max-w-full rounded-2xl border overflow-hidden flex flex-col justify-between transition-all text-left ${
                          item.isGold
                            ? 'border-[#D4AF37] bg-gradient-to-b from-[#FFFDF7] via-[#FFF9EB] to-[#FEF3C7]/45 ring-1 ring-[#F59E0B]/40 shadow-[0_6px_18px_-6px_rgba(180,83,9,0.28)] hover:border-[#B45309] hover:shadow-[0_10px_22px_-6px_rgba(180,83,9,0.38)]'
                            : 'border-[#EFE2F5] bg-white hover:border-[#9333EA] hover:shadow-md'
                        }`}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => openProductDetail(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openProductDetail(item);
                            }
                          }}
                          className="cursor-pointer min-w-0 w-full"
                        >
                          <div
                            className={`aspect-square w-full max-w-full relative overflow-hidden border-b flex items-center justify-center ${
                              item.isGold
                                ? 'bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/60 to-[#FDE68A]/35 border-[#F59E0B]/30'
                                : 'bg-gradient-to-br from-[#FDF2F8] to-[#F5F3FF] border-[#F4ECF8]'
                            }`}
                          >
                            {item.isGold && (
                              <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#92400E] via-[#FDE68A] to-[#92400E] z-10" />
                            )}
                            {mainImg ? (
                              <img
                                {...getStorefrontImageProps(
                                  item,
                                  getOptimizedMediaUrl(mainImg, 'image'),
                                  0,
                                  Math.max(1, item.imageDataUrls.length)
                                )}
                                referrerPolicy="no-referrer"
                                className="w-full h-full max-w-full object-cover block group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <ShoppingBag className="w-8 h-8 text-[#C084FC]" />
                            )}
                            {item.isGold && (
                              <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md border border-[#FCD34D]/80 bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#92400E] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#FEF3C7] shadow-xs">
                                <Crown className="w-2.5 h-2.5 text-[#FDE68A] shrink-0" />
                                <span>GOLD</span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => toggleFavoriteProduct(item, e)}
                              aria-label={
                                isProductFavorited(item)
                                  ? `Remove ${item.name} from favorites`
                                  : `Save ${item.name} to favorites`
                              }
                              className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/95 border border-[#E6D9EE] flex items-center justify-center shadow-xs hover:scale-105 transition-transform cursor-pointer"
                            >
                              <Heart
                                className={`w-4 h-4 ${
                                  isProductFavorited(item)
                                    ? 'fill-[#DB2777] text-[#DB2777]'
                                    : 'text-[#6B5B7B]'
                                }`}
                              />
                            </button>
                            {item.videoUrl && (
                              <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                <Video className="w-3 h-3" />
                                <span>Video</span>
                              </span>
                            )}
                          </div>
                          <div className="p-2.5 sm:p-3 space-y-1">
                            <div
                              className={`text-[10px] font-semibold flex items-center justify-between gap-1.5 ${
                                item.isGold ? 'text-[#92400E]' : 'text-[#7E22CE]'
                              }`}
                            >
                              <span className="truncate">{item.category}</span>
                              {item.isGold && (
                                <span className="inline-flex items-center gap-0.5 rounded border border-[#F59E0B]/60 bg-gradient-to-r from-[#78350F] to-[#B45309] px-1.5 py-0.5 text-[9px] font-bold text-[#FEF3C7] shrink-0">
                                  <Crown className="w-2.5 h-2.5 text-[#FDE68A]" />
                                  <span>Gold</span>
                                </span>
                              )}
                            </div>
                            <h3 className="text-xs sm:text-sm font-bold text-[#1F122B] leading-snug line-clamp-2 min-h-[2.25rem]">
                              {item.name}
                            </h3>
                            {ratingSummary && (
                              <div className="text-[11px] font-mono-num text-[#B45309] font-semibold">
                                ★ {ratingSummary.avg.toFixed(1)} ({ratingSummary.count})
                              </div>
                            )}
                          </div>
                        </div>
                        <div
                          onClick={() => openProductDetail(item)}
                          className="cursor-pointer px-2.5 sm:px-3 pb-2.5 sm:pb-3 pt-1"
                        >
                          <div className="font-mono-num flex items-baseline gap-1.5 flex-wrap">
                            <span
                              className={`text-sm sm:text-base font-bold ${
                                item.isGold ? 'text-[#78350F]' : 'text-[#1F122B]'
                              }`}
                            >
                              {formatCurrency(item.price, sym)}
                            </span>
                            {isBangladesh && (
                              <span className="text-xs sm:text-sm font-bold text-[#0F766E]">
                                · {formatBdt(convertInrToBdt(item.price, bdtRate))}
                              </span>
                            )}
                            {item.originalPrice &&
                              item.originalPrice > item.price && (
                                <span className="text-[11px] text-[#8E7C9E] line-through">
                                  {formatCurrency(item.originalPrice, sym)}
                                </span>
                              )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : portalView === 'help-center' ? (
          <HelpCenterChatView
            loggedInCustomer={loggedInCustomer}
            onBackToShop={() => setPortalView('shop')}
            onRequestSignIn={() =>
              openAuthForAction(
                { type: 'portal', view: 'help-center' },
                'Sign in to sync your Help Center support chat across devices.',
                'login'
              )
            }
          />
        ) : portalView === 'refer-earn' ? (
          <ReferEarnView
            loggedInCustomer={loggedInCustomer}
            settings={settings}
            onBackToShop={() => setPortalView('shop')}
            onRequestSignIn={() =>
              openAuthForAction(
                { type: 'portal', view: 'refer-earn' },
                'Sign in or create an account to generate your personal referral link.',
                'login'
              )
            }
          />
        ) : portalView === 'gg-message' ? (
          <GgMessageView
            loggedInCustomer={loggedInCustomer}
            isRestoringSession={isRestoringCustomerSession}
            incomingCalls={incomingGgCalls}
            autoAcceptCallId={pendingAcceptCallId}
            onConsumeAutoAcceptCall={() => setPendingAcceptCallId(null)}
            initialOpenThreadId={pendingOpenThreadId}
            onConsumeOpenThread={() => setPendingOpenThreadId(null)}
            standaloneMode={standaloneMessengerOnly}
            storefrontUrl={MAIN_STOREFRONT_ORIGIN}
            allProducts={products}
            onOpenStoreProduct={(prod) => {
              if (standaloneMessengerOnly) {
                window.location.assign(
                  `${MAIN_STOREFRONT_ORIGIN}/?product=${encodeURIComponent(
                    prod.productNumber || prod.id
                  )}`
                );
                return;
              }
              const matched = shoppingItems.find(
                (s) => s.catalogProductId === prod.id || s.id === `cat-${prod.id}`
              );
              const gallery =
                Array.isArray(prod.imageDataUrls) && prod.imageDataUrls.length > 0
                  ? prod.imageDataUrls.filter(Boolean)
                  : prod.imageDataUrl
                    ? [prod.imageDataUrl]
                    : [];
              const targetItem: PublicShopProduct = matched || {
                id: `cat-${prod.id}`,
                catalogProductId: prod.id,
                productNumber: prod.productNumber,
                name: String(prod.name || 'Product'),
                audience: prod.audience,
                category: prod.category || PRODUCT_CATEGORIES[0],
                subCategory: prod.subCategory,
                price: Number(prod.sellingPrice) || 0,
                originalPrice: prod.originalPrice,
                highlighted: isProductHighlightActive(prod),
                highlightPlacement: prod.highlightPlacement,
                boosted: isProductBoostActive(prod),
                boostPercentage: prod.boostPercentage,
                boostLevel: prod.boostLevel,
                boostExpiresAt: prod.boostExpiresAt,
                size: prod.size,
                color: prod.color,
                isGold: Boolean(prod.isGold),
                stockQty: prod.stockQty,
                imageDataUrl: gallery[0] || '',
                imageDataUrls: gallery,
                videoUrl: prod.videoUrl,
                description: prod.description,
                sellerId: prod.sellerId,
                sellerName: prod.sellerName,
              };
              setPortalView('shop');
              openProductDetail(targetItem);
            }}
            onClientUpdated={onCustomerUpdated}
            onOpenProfile={
              loggedInCustomer ? () => handleOpenAccount('orders') : undefined
            }
            onSignOut={
              loggedInCustomer
                ? () => {
                    clearNativeUserSession();
                    onCustomerLogout?.();
                    triggerStoreNotice('Signed out of customer account.');
                  }
                : undefined
            }
            onBackToShop={() => {
              if (standaloneMessengerOnly) {
                window.location.assign(MAIN_STOREFRONT_ORIGIN);
              } else {
                setPortalView('shop');
              }
            }}
            onRequestSignIn={() =>
              openAuthForAction(
                { type: 'portal', view: 'gg-message' },
                'Sign in or create an account to chat and call other Glamour Galleria customers.',
                'login'
              )
            }
            onPhoneAuthSuccess={(client) => {
              onCustomerLogin?.(client);
              triggerStoreNotice(`Signed in as ${client.name}`);
            }}
            onGoogleSignIn={handleDirectGoogleSignIn}
          />
        ) : (
          <div className="space-y-3 sm:space-y-4">
            {/* TOP OF HOME: STICKY MEESHO-STYLE SEARCH BAR + SORT / CATEGORY / GENDER / FILTERS BAR */}
            {hasShoppingContent && (
              <>
                <div
                  ref={searchBarStickyRef}
                  className={`no-print sticky top-[57px] sm:top-[65px] z-30 -mx-3 px-3 sm:-mx-6 sm:px-6 -mt-1.5 pt-1.5 pb-1.5 border-b transition-[background-color,border-color,box-shadow] duration-150 ${
                    isSearchBarSticky
                      ? 'bg-[#FDF9FC]/98 backdrop-blur-md border-[#EFE2F5] shadow-[0_8px_20px_-10px_rgba(31,18,43,0.18)]'
                      : 'bg-transparent border-transparent'
                  }`}
                >
                  <div className="w-full max-w-full bg-white/95 backdrop-blur-md border border-[#EFE2F5] rounded-2xl shadow-xs overflow-hidden">
                    <div className="px-3 py-2 sm:px-4 sm:py-2.5 space-y-2">
                      <form
                        action="."
                        onSubmit={handleCustomerSearchSubmit}
                        className="relative w-full"
                      >
                        <Search className="w-4 h-4 text-[#9333EA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          ref={searchInputRef}
                          type="search"
                          enterKeyHint="search"
                          value={searchQuery}
                          onChange={(e) => {
                            setSearchQuery(e.target.value);
                            if (sectionTab === 'discount' && e.target.value.trim()) {
                              setSectionTab('all');
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (sectionTab === 'discount') {
                                setSectionTab('all');
                              }
                              dismissSearchKeyboard();
                            }
                          }}
                          placeholder="Search by Keyword, ID or Photo"
                          aria-label="Search by Keyword, ID or Photo"
                          className={`w-full rounded-full border border-[#E6D9EE] bg-[#FDFBFE] pl-9 sm:pl-10 ${
                            searchQuery
                              ? 'pr-[182px] sm:pr-[196px]'
                              : 'pr-[154px] sm:pr-[168px]'
                          } py-2.5 text-xs sm:text-sm text-[#1F122B] placeholder:text-[#8E7C9E] focus:border-[#9333EA] focus:bg-white focus:outline-none`}
                        />
                        <div className="absolute right-2 sm:right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              aria-label="Clear search"
                              className="p-1 text-[#6B5B7B] hover:text-[#1F122B] cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => visualSearchInputRef.current?.click()}
                            aria-label="Search by Photo"
                            title="Search by Photo"
                            className={`inline-flex items-center justify-center w-8 h-8 rounded-full transition-colors cursor-pointer shrink-0 ${
                              visualSearch
                                ? 'bg-[#DB2777] text-white'
                                : 'bg-[#FAF5FF] text-[#7E22CE] hover:bg-[#F3E8FF]'
                            }`}
                          >
                            {visualSearch?.loading ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Camera className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handleLaunchGgMessage}
                            aria-label="Open GG MESSAGE"
                            title="GG MESSAGE"
                            className="inline-flex items-center justify-center gap-1.5 h-8 px-2 sm:px-2.5 rounded-full text-[10.5px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 border border-[#E9D5FF] bg-gradient-to-r from-[#FAF5FF] to-[#FDF2F8] text-[#7E22CE] hover:border-[#DB2777] hover:text-[#DB2777]"
                          >
                            <img
                              src="/gg-message-logo.png"
                              alt=""
                              aria-hidden="true"
                              loading="eager"
                              decoding="sync"
                              className="w-4 h-4 rounded-full object-cover shrink-0"
                            />
                            <span>GG MESSAGE</span>
                          </button>
                        </div>
                        <input
                          ref={visualSearchInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleVisualSearchFileChange}
                          className="sr-only"
                        />
                      </form>

                      {visualSearch && (
                        <div className="flex items-start sm:items-center justify-between gap-2.5 rounded-xl border border-[#FBCFE8] bg-[#FDF2F8] px-2.5 py-2 text-xs">
                          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                            <img
                              src={visualSearch.previewUrl}
                              alt="Visual search preview"
                              className="w-10 h-10 rounded-lg object-cover border border-[#F9A8D4] shrink-0"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-[#9D174D] truncate">
                                  {visualSearch.loading
                                    ? 'Detecting product, color & style...'
                                    : visualSearch.productType ||
                                      visualSearch.summary ||
                                      'Photo Search Active'}
                                </span>
                                {!visualSearch.loading && (
                                  <span className="rounded bg-white border border-[#F9A8D4] px-1.5 py-0.5 text-[10px] font-bold text-[#BE185D] font-mono-num shrink-0">
                                    {filteredShoppingItems.length}{' '}
                                    {filteredShoppingItems.length === 1 ? 'match' : 'matches'}
                                  </span>
                                )}
                              </div>
                              {!visualSearch.loading && (
                                <div className="flex flex-wrap items-center gap-1 text-[10px]">
                                  {visualSearch.category && (
                                    <span className="rounded bg-[#F3E8FF] border border-[#E9D5FF] px-1.5 py-0.5 font-semibold text-[#6D28D9]">
                                      {visualSearch.category}
                                    </span>
                                  )}
                                  {visualSearch.subCategory && (
                                    <span className="rounded bg-white border border-[#E6D9EE] px-1.5 py-0.5 font-medium text-[#5B4B6B]">
                                      {visualSearch.subCategory}
                                    </span>
                                  )}
                                  {visualSearch.colors.slice(0, 2).map((col) => (
                                    <span
                                      key={col}
                                      className="rounded bg-white border border-[#FBCFE8] px-1.5 py-0.5 font-medium text-[#9D174D] capitalize"
                                    >
                                      {col}
                                    </span>
                                  ))}
                                  {visualSearch.material && (
                                    <span className="rounded bg-white border border-[#E6D9EE] px-1.5 py-0.5 font-medium text-[#5B4B6B] capitalize">
                                      {visualSearch.material}
                                    </span>
                                  )}
                                  {visualSearch.pattern && (
                                    <span className="rounded bg-white border border-[#E6D9EE] px-1.5 py-0.5 font-medium text-[#5B4B6B] capitalize">
                                      {visualSearch.pattern}
                                    </span>
                                  )}
                                </div>
                              )}
                              {!visualSearch.loading && visualSearch.aiError && (
                                <div className="text-[10px] text-[#B45309]">
                                  Matching by visual colors &amp; keywords ({visualSearch.aiError})
                                </div>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={clearVisualSearch}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#F9A8D4] bg-white px-2.5 py-1 text-[11px] font-bold text-[#BE185D] hover:bg-[#FCE7F3] shrink-0 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>Clear</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Sort · Category · Gender · Filters Control Strip */}
                <div className="no-print w-full max-w-full bg-white/95 backdrop-blur-md border border-[#EFE2F5] rounded-2xl shadow-xs overflow-hidden">
                  <div className="w-full max-w-full grid grid-cols-4 divide-x divide-[#EFE2F5] text-xs font-semibold text-[#1F122B]">
                  <button
                    type="button"
                    onClick={() => {
                      setCategoriesSheetOpen(false);
                      setGenderSheetOpen(false);
                      setFiltersSheetOpen(false);
                      setSortSheetOpen(true);
                    }}
                    className={`min-w-0 min-h-[42px] px-1.5 py-2 flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      sortBy !== 'featured'
                        ? 'bg-[#FAF5FF] text-[#7E22CE]'
                        : 'hover:bg-[#FDF9FC]'
                    }`}
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Sort</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSortSheetOpen(false);
                      setGenderSheetOpen(false);
                      setFiltersSheetOpen(false);
                      setCategoriesSheetOpen(true);
                    }}
                    className={`min-h-[42px] px-1.5 py-2 flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      shoppingCategory !== 'ALL'
                        ? 'bg-[#FDF2F8] text-[#DB2777]'
                        : 'hover:bg-[#FDF9FC]'
                    }`}
                  >
                    <span className="truncate">
                      {shoppingCategory === 'ALL' ? 'Category' : shoppingCategory.split('&')[0].trim()}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSortSheetOpen(false);
                      setCategoriesSheetOpen(false);
                      setFiltersSheetOpen(false);
                      setGenderSheetOpen(true);
                    }}
                    className={`min-h-[42px] px-1.5 py-2 flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      genderFilter !== 'ALL'
                        ? 'bg-[#FAF5FF] text-[#7E22CE]'
                        : 'hover:bg-[#FDF9FC]'
                    }`}
                  >
                    <span className="truncate">
                      {genderFilter === 'ALL'
                        ? 'Gender'
                        : genderFilter === 'women'
                          ? 'Women'
                          : genderFilter === 'men'
                            ? 'Men'
                            : 'Unisex'}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSortSheetOpen(false);
                      setCategoriesSheetOpen(false);
                      setGenderSheetOpen(false);
                      setFiltersSheetOpen(true);
                    }}
                    className={`min-h-[42px] px-1.5 py-2 flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      activeFiltersCount > 0
                        ? 'bg-[#FDF2F8] text-[#DB2777]'
                        : 'hover:bg-[#FDF9FC]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      Filters{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
                    </span>
                  </button>
                  </div>
                </div>
              </>
            )}

            {/* Welcome bar shown only when a customer is signed in */}
            {loggedInCustomer && (
              <div className="no-print flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#EFE2F5] bg-white/95 backdrop-blur-md px-3.5 py-2 text-xs text-[#4A3B59]">
                <div className="flex flex-wrap items-center gap-2">
                  <CustomerAvatar
                    photoDataUrl={loggedInCustomer.profilePhotoDataUrl}
                    name={loggedInCustomer.name}
                    size={26}
                  />
                  <span>
                    Welcome, <strong>{loggedInCustomer.name}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenAccount('orders')}
                    className="font-bold text-[#7E22CE] hover:underline cursor-pointer"
                  >
                    Orders ({customerOrders.length})
                  </button>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => handleOpenAccount('bills')}
                    className="font-bold text-[#DB2777] hover:underline cursor-pointer"
                  >
                    Bills ({customerBills.length})
                  </button>
                </div>
              </div>
            )}

            {/* ADVERTISEMENT BANNER */}
            {showAdvertisement && (
              <section className="no-print" aria-label="Featured Advertisement">
                {showSubscriptionBannerNow ? (
                  subscriptionAdBannerCard
                ) : isSafeHttpUrl(viewPanel.advertisement.linkUrl) ? (
                  <a
                    href={viewPanel.advertisement.linkUrl.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block hover:opacity-95 transition-opacity"
                  >
                    {adBannerCard}
                  </a>
                ) : (
                  adBannerCard
                )}
              </section>
            )}

            {/* 2. DISCOUNT & FULL-SCREEN EDGE-TO-EDGE PRODUCT FEED */}
            {(hasDiscountContent || hasShoppingContent) && (
              <div className="no-print space-y-4">
                {hasDiscountContent && hasShoppingContent && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/90 backdrop-blur-md border border-[#EFE2F5]">
                      <button
                        type="button"
                        onClick={() => setSectionTab('all')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          sectionTab === 'all'
                            ? 'bg-gradient-to-r from-[#DB2777] to-[#7E22CE] text-white'
                            : 'text-[#5B4B6B] hover:text-[#1F122B]'
                        }`}
                      >
                        All Offers & Shop
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionTab('discount')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          sectionTab === 'discount'
                            ? 'bg-gradient-to-r from-[#DB2777] to-[#7E22CE] text-white'
                            : 'text-[#5B4B6B] hover:text-[#1F122B]'
                        }`}
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>Discount</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSectionTab('shopping')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          sectionTab === 'shopping'
                            ? 'bg-gradient-to-r from-[#DB2777] to-[#7E22CE] text-white'
                            : 'text-[#5B4B6B] hover:text-[#1F122B]'
                        }`}
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Shopping</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* DISCOUNT SECTION */}
                {hasDiscountContent &&
                  (sectionTab === 'all' || sectionTab === 'discount') && (
                    <section
                      aria-label="Discount Offers"
                      className="rounded-3xl border border-[#EFE2F5] bg-white/92 backdrop-blur-md p-4 sm:p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#F4ECF8] pb-3">
                        <div>
                          <h2 className="font-display-serif text-xl font-bold text-[#1F122B] flex items-center gap-2">
                            <Tag className="w-4 h-4 text-[#DB2777] shrink-0" />
                            <span>
                              {viewPanel.discount.sectionTitle ||
                                'Special Discounts & Offers'}
                            </span>
                          </h2>
                          {viewPanel.discount.headline && (
                            <p className="text-xs sm:text-sm text-[#6B5B7B] mt-0.5">
                              {viewPanel.discount.headline}
                            </p>
                          )}
                        </div>
                      </div>

                      {viewPanel.discount.offers.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                          {viewPanel.discount.offers.map((offer) => (
                            <div
                              key={offer.id}
                              className="rounded-2xl border border-[#F2E6F7] bg-[#FDF9FE] p-4 flex flex-col justify-between gap-3"
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-baseline justify-between gap-2">
                                  <h3 className="text-sm font-bold text-[#1F122B]">
                                    {offer.title}
                                  </h3>
                                  <span className="font-mono-num text-sm font-bold text-[#DB2777] shrink-0">
                                    {offer.discountLabel}
                                  </span>
                                </div>
                                {offer.description && (
                                  <p className="text-xs text-[#5B4B6B] leading-relaxed">
                                    {offer.description}
                                  </p>
                                )}
                              </div>

                              {(offer.promoCode || offer.validTill) && (
                                <div className="pt-2.5 border-t border-[#EFE2F5] flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <span className="text-[#6B5B7B]">
                                    {offer.validTill || 'Limited time offer'}
                                  </span>
                                  {offer.promoCode && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleCopyCode(
                                          offer.id,
                                          offer.promoCode!
                                        )
                                      }
                                      className="inline-flex items-center gap-1 font-mono-num font-bold text-[#7E22CE] hover:text-[#DB2777] cursor-pointer whitespace-nowrap"
                                    >
                                      {copiedCodeId === offer.id ? (
                                        <>
                                          <Check className="w-3.5 h-3.5 text-[#15803D]" />
                                          <span className="text-[#15803D]">
                                            Copied
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3.5 h-3.5" />
                                          <span>{offer.promoCode}</span>
                                        </>
                                      )}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                {/* FULL-SCREEN EDGE-TO-EDGE MEESHO-STYLE SHOPPING PRODUCT FEED */}
                {hasShoppingContent &&
                  (sectionTab === 'all' || sectionTab === 'shopping') && (
                    <section
                      id="shop-categories-section"
                      ref={categoriesSectionRef}
                      aria-label="Shopping Collection"
                      className="space-y-3 scroll-mt-32 sm:scroll-mt-36"
                    >
                      {/* Horizontal Quick Category Strip + Active Filters Summary */}
                      <div className="w-full max-w-full space-y-2">
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full sm:flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleSelectShoppingCategory('ALL')}
                            className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              shoppingCategory === 'ALL'
                                ? 'border-[#7E22CE] bg-[#7E22CE] text-white'
                                : 'border-[#E6D9EE] bg-white text-[#4A3B59] hover:border-[#9333EA]'
                            }`}
                          >
                            {isCatalogLoading && shoppingItems.length === 0
                              ? 'All (...)'
                              : `All (${shoppingItems.length})`}
                          </button>
                          {storefrontCategoryOptions.map((cat) => {
                            const hasSubs = getSubCategoriesForCategory(cat).length > 0;
                            const isSelected = shoppingCategory === cat;
                            return (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => handleSelectShoppingCategory(cat)}
                                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  isSelected
                                    ? 'border-[#DB2777] bg-[#DB2777] text-white'
                                    : 'border-[#E6D9EE] bg-white text-[#4A3B59] hover:border-[#DB2777]'
                                }`}
                              >
                                <span>{cat}</span>
                                {hasSubs && isSelected && (
                                  <ChevronDown
                                    className={`w-3.5 h-3.5 transition-transform ${
                                      subCategoryMenuOpen ? 'rotate-180' : ''
                                    }`}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {shoppingCategory !== 'ALL' &&
                          subCategoryMenuOpen &&
                          getSubCategoriesForCategory(shoppingCategory).length > 0 && (
                            <div className="rounded-2xl border border-[#FBCFE8] bg-white/95 shadow-sm p-2.5 space-y-2">
                              <div className="flex items-center justify-between gap-2 px-1">
                                <span className="text-[11px] font-bold text-[#9D174D]">
                                  {shoppingCategory} Sub-Categories
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSubCategoryMenuOpen(false)}
                                  className="text-[11px] font-semibold text-[#6B5B7B] hover:text-[#1F122B] cursor-pointer"
                                >
                                  Close
                                </button>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShoppingSubCategory('ALL');
                                    setSubCategoryMenuOpen(false);
                                  }}
                                  className={`rounded-xl px-2.5 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                                    shoppingSubCategory === 'ALL'
                                      ? 'border-[#7E22CE] bg-[#7E22CE] text-white'
                                      : 'border-[#EFE2F5] bg-[#FDFBFE] text-[#4A3B59] hover:border-[#9333EA]'
                                  }`}
                                >
                                  All {shoppingCategory}
                                </button>
                                {getSubCategoriesForCategory(shoppingCategory).map((sub) => (
                                  <button
                                    key={sub}
                                    type="button"
                                    onClick={() => {
                                      setShoppingSubCategory(sub);
                                      setSubCategoryMenuOpen(false);
                                    }}
                                    className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                                      shoppingSubCategory === sub
                                        ? 'border-[#DB2777] bg-[#DB2777] text-white'
                                        : 'border-[#EFE2F5] bg-[#FDFBFE] text-[#4A3B59] hover:border-[#DB2777]'
                                    }`}
                                  >
                                    {sub}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                        {(searchQuery ||
                          visualSearch ||
                          shoppingCategory !== 'ALL' ||
                          shoppingSubCategory !== 'ALL' ||
                          genderFilter !== 'ALL' ||
                          sortBy !== 'featured' ||
                          activeFiltersCount > 0) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/95 border border-[#EFE2F5] px-3 py-1.5 text-xs">
                            <span className="text-[#5B4B6B] font-mono-num">
                              Showing <strong>{filteredShoppingItems.length}</strong>{' '}
                              {filteredShoppingItems.length === 1 ? 'product' : 'products'}
                              {shoppingSubCategory !== 'ALL' ? (
                                <span className="ml-1.5 font-sans text-[#DB2777] font-semibold">
                                  · {shoppingSubCategory}
                                </span>
                              ) : null}
                              {searchRescuedWithFuzzy && searchQuery.trim() ? (
                                <span className="ml-1.5 font-sans text-[#7E22CE] font-semibold">
                                  · Smart typo match active
                                </span>
                              ) : null}
                            </span>
                            <button
                              type="button"
                              onClick={resetAllShoppingFilters}
                              className="font-bold text-[#DB2777] hover:underline cursor-pointer"
                            >
                              Reset Filters
                            </button>
                          </div>
                        )}

                        {isBangladesh && (
                          <div className="w-full max-w-full rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="font-bold text-[#0F766E]">
                                {BANGLADESH_CHARGE_NOTICE}
                              </div>
                              <div className="text-[11px] font-mono-num text-[#115E59]">
                                Bangladesh BDT Rate: 1 INR = {bdtRate} BDT
                              </div>
                            </div>
                            <a
                              href={`https://wa.me/${normalizeWhatsappDigits(
                                bdConfig.whatsappNumber
                              )}?text=${encodeURIComponent(
                                'Assalamu Alaikum / Hello Glamour Galleria, I am browsing from Bangladesh and would like to place an order.'
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#15803D] px-3 py-1.5 text-[11px] font-bold text-white hover:opacity-95 shrink-0 whitespace-nowrap"
                            >
                              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>WhatsApp Order</span>
                            </a>
                          </div>
                        )}
                      </div>

                      {isCatalogLoading && shoppingItems.length === 0 ? (
                        <div className="w-full max-w-full grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3">
                          {Array.from({ length: 6 }).map((_, idx) => (
                            <div
                              key={`skel-${idx}`}
                              className="rounded-xl sm:rounded-2xl border border-[#EFE2F5] bg-white overflow-hidden animate-pulse"
                            >
                              <div className="aspect-square w-full bg-[#F6EFFA]" />
                              <div className="p-2.5 space-y-2">
                                <div className="h-2.5 w-1/2 rounded bg-[#EFE2F5]" />
                                <div className="h-3.5 w-full rounded bg-[#F6EFFA]" />
                                <div className="h-4 w-1/3 rounded bg-[#EFE2F5]" />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : shoppingItems.length === 0 ? (
                        <div className="rounded-2xl border border-[#EFE2F5] bg-white/95 py-12 px-4 text-center space-y-3">
                          <div className="text-xs sm:text-sm font-semibold text-[#5B4B6B]">
                            {catalogLoadError
                              ? 'Could not load products right now. Please check your connection and try again.'
                              : 'No products are currently available in the catalog.'}
                          </div>
                          {onRetryCatalog && (
                            <button
                              type="button"
                              onClick={onRetryCatalog}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF5FF] border border-[#D8B4FE] px-4 py-2 text-xs font-bold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer"
                            >
                              Retry Loading Products
                            </button>
                          )}
                        </div>
                      ) : hasActiveCatalogFilter && filteredShoppingItems.length === 0 ? (
                        <div className="space-y-4">
                          {visualSearch && !visualSearch.loading ? (
                            <div className="rounded-2xl border border-[#FBCFE8] bg-white/95 py-8 px-4 text-center space-y-3">
                              <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#FDF2F8] border border-[#FBCFE8] text-[#DB2777]">
                                <Camera className="w-5 h-5" />
                              </div>
                              <div className="space-y-1 max-w-md mx-auto">
                                <div className="text-sm font-bold text-[#1F122B]">
                                  No close visual matches found in our catalog
                                </div>
                                <p className="text-xs text-[#6B5B7B]">
                                  {[
                                    visualSearch.productType || visualSearch.category
                                      ? `Detected: ${visualSearch.productType || visualSearch.category}`
                                      : '',
                                    visualSearch.colors.length > 0
                                      ? `Colors: ${visualSearch.colors.slice(0, 2).join(', ')}`
                                      : '',
                                    visualSearch.material || visualSearch.pattern
                                      ? `Style: ${[visualSearch.material, visualSearch.pattern].filter(Boolean).join(' · ')}`
                                      : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') ||
                                    'Try a clearer, close-up product photo or browse matching categories below.'}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                                {(() => {
                                  if (!visualSearch.category) return null;
                                  const matchedCatOption = storefrontCategoryOptions.find((opt) =>
                                    areCategoriesEquivalent(opt, visualSearch.category)
                                  );
                                  if (!matchedCatOption) return null;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        clearVisualSearch();
                                        setShoppingCategory(matchedCatOption);
                                        setShoppingSubCategory('ALL');
                                      }}
                                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7E22CE] to-[#DB2777] px-4 py-2 text-xs font-bold text-white shadow-xs cursor-pointer"
                                    >
                                      <span>Browse {matchedCatOption}</span>
                                    </button>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() => visualSearchInputRef.current?.click()}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF5FF] border border-[#D8B4FE] px-4 py-2 text-xs font-bold text-[#6D28D9] cursor-pointer"
                                >
                                  <Camera className="w-3.5 h-3.5" />
                                  <span>Try Another Photo</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={resetAllShoppingFilters}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E6D9EE] px-4 py-2 text-xs font-bold text-[#5B4B6B] cursor-pointer"
                                >
                                  Clear Photo Search
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="rounded-2xl border border-[#EFE2F5] bg-white/95 py-10 px-4 text-center space-y-2.5">
                              <div className="text-xs sm:text-sm font-semibold text-[#5B4B6B]">
                                No products match your current search or filter selection.
                              </div>
                              <button
                                type="button"
                                onClick={resetAllShoppingFilters}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF5FF] border border-[#D8B4FE] px-4 py-2 text-xs font-bold text-[#6D28D9] cursor-pointer"
                              >
                                Reset All Filters
                              </button>
                            </div>
                          )}

                          {trendingFallbackItems.length > 0 && (
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between gap-2 px-1">
                                <div className="text-xs sm:text-sm font-bold text-[#1F122B] flex items-center gap-1.5">
                                  <Sparkles className="w-4 h-4 text-[#DB2777]" />
                                  <span>Trending / Picks for You</span>
                                </div>
                                <span className="text-[11px] text-[#6B5B7B]">
                                  Keep exploring top picks
                                </span>
                              </div>
                              <div className="w-full max-w-full grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3">
                                {trendingFallbackItems.map((item) => {
                                  const mainImg =
                                    item.imageDataUrls[0] || item.imageDataUrl || '';
                                  return (
                                    <div
                                      key={`fallback-${item.id}`}
                                      className={`rounded-xl sm:rounded-2xl border overflow-hidden flex flex-col justify-between transition-all text-left ${
                                        item.isGold
                                          ? 'border-[#D4AF37] bg-gradient-to-b from-[#FFFDF7] via-[#FFF9EB] to-[#FEF3C7]/45 ring-1 ring-[#F59E0B]/40 shadow-[0_6px_18px_-6px_rgba(180,83,9,0.28)] hover:border-[#B45309]'
                                          : 'border-[#EFE2F5] bg-white hover:border-[#9333EA]'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => openProductDetail(item)}
                                        className="cursor-pointer w-full text-left"
                                      >
                                        <div
                                          className={`aspect-square w-full border-b relative overflow-hidden flex items-center justify-center ${
                                            item.isGold
                                              ? 'bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/60 to-[#FDE68A]/35 border-[#F59E0B]/30'
                                              : 'bg-[#FDF9FC] border-[#F4ECF8]'
                                          }`}
                                        >
                                          {item.isGold && (
                                            <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#92400E] via-[#FDE68A] to-[#92400E]" />
                                          )}
                                          {mainImg ? (
                                            <img
                                              {...getStorefrontImageProps(
                                                item,
                                                getOptimizedMediaUrl(mainImg, 'image'),
                                                0,
                                                Math.max(1, item.imageDataUrls.length)
                                              )}
                                              referrerPolicy="no-referrer"
                                              className="w-full h-full object-cover"
                                            />
                                          ) : (
                                            <ShoppingBag className="w-8 h-8 text-[#C084FC]" />
                                          )}
                                          {item.isGold && (
                                            <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-md border border-[#FCD34D]/80 bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#92400E] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#FEF3C7] shadow-xs">
                                              <Crown className="w-2.5 h-2.5 text-[#FDE68A] shrink-0" />
                                              <span>GOLD</span>
                                            </span>
                                          )}
                                        </div>
                                        <div className="p-2 sm:p-2.5 space-y-1">
                                          <div
                                            className={`text-[10px] font-semibold flex items-center justify-between gap-1.5 ${
                                              item.isGold ? 'text-[#92400E]' : 'text-[#7E22CE]'
                                            }`}
                                          >
                                            <span className="truncate">{item.category}</span>
                                            {item.isGold && (
                                              <span className="inline-flex items-center gap-0.5 rounded border border-[#F59E0B]/60 bg-gradient-to-r from-[#78350F] to-[#B45309] px-1.5 py-0.5 text-[9px] font-bold text-[#FEF3C7] shrink-0">
                                                <Crown className="w-2.5 h-2.5 text-[#FDE68A]" />
                                                <span>Gold</span>
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-xs font-bold text-[#1F122B] line-clamp-2 leading-snug">
                                            {item.name}
                                          </div>
                                          <div
                                            className={`font-mono-num text-xs sm:text-sm font-bold ${
                                              item.isGold ? 'text-[#78350F]' : 'text-[#1F122B]'
                                            }`}
                                          >
                                            {isBangladesh
                                              ? formatBdt(convertInrToBdt(item.price, bdtRate))
                                              : formatCurrency(item.price, sym)}
                                          </div>
                                        </div>
                                      </button>
                                      <div className="px-2 pb-2 sm:px-2.5 sm:pb-2.5">
                                        <button
                                          type="button"
                                          disabled={addingToCart}
                                          onClick={() =>
                                            void handleAddToCartAction(item, 1)
                                          }
                                          className="w-full rounded-xl border border-[#E6D9EE] bg-[#FAF5FF] py-1.5 text-[11px] font-semibold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer"
                                        >
                                          + Add to Cart
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {recentlyViewedItems.length > 0 &&
                            !hasActiveCatalogFilter &&
                            sortBy === 'featured' && (
                              <div className="rounded-2xl border border-[#EFE2F5] bg-white/95 p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="text-xs font-bold text-[#1F122B] flex items-center gap-1.5">
                                    <Sparkles className="w-3.5 h-3.5 text-[#7E22CE]" />
                                    <span>Recently Viewed</span>
                                  </div>
                                  <span className="text-[10px] font-semibold text-[#6B5B7B]">
                                    Jump back in
                                  </span>
                                </div>
                                <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
                                  {recentlyViewedItems.slice(0, 8).map((rv) => {
                                    const rvImg =
                                      rv.imageDataUrls[0] || rv.imageDataUrl || '';
                                    return (
                                      <button
                                        key={`rv-${rv.id}`}
                                        type="button"
                                        onClick={() => openProductDetail(rv)}
                                        className={`w-28 sm:w-32 shrink-0 rounded-xl border overflow-hidden text-left cursor-pointer transition-colors ${
                                          rv.isGold
                                            ? 'border-[#D4AF37] bg-gradient-to-b from-[#FFFDF7] to-[#FEF3C7]/45 ring-1 ring-[#F59E0B]/30 hover:border-[#B45309]'
                                            : 'border-[#EFE2F5] bg-[#FDFBFE] hover:border-[#9333EA]'
                                        }`}
                                      >
                                        <div
                                          className={`aspect-square w-full relative overflow-hidden flex items-center justify-center border-b ${
                                            rv.isGold
                                              ? 'bg-[#FFFBEB] border-[#F59E0B]/30'
                                              : 'bg-[#FAF5FF] border-[#F4ECF8]'
                                          }`}
                                        >
                                          {rvImg ? (
                                            <img
                                              {...getStorefrontImageProps(
                                                rv,
                                                getOptimizedMediaUrl(rvImg, 'image'),
                                                0,
                                                Math.max(1, rv.imageDataUrls.length)
                                              )}
                                              referrerPolicy="no-referrer"
                                              className="w-full h-full object-cover"
                                            />
                                          ) : (
                                            <ShoppingBag className="w-5 h-5 text-[#C084FC]" />
                                          )}
                                          {rv.isGold && (
                                            <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 rounded border border-[#FCD34D]/80 bg-gradient-to-r from-[#78350F] to-[#B45309] px-1 py-0.5 text-[8px] font-bold text-[#FEF3C7]">
                                              <Crown className="w-2 h-2 text-[#FDE68A]" />
                                              <span>GOLD</span>
                                            </span>
                                          )}
                                        </div>
                                        <div className="p-1.5 space-y-0.5">
                                          <div className="text-[11px] font-bold text-[#1F122B] truncate">
                                            {rv.name}
                                          </div>
                                          <div
                                            className={`text-[10px] font-mono-num font-bold ${
                                              rv.isGold ? 'text-[#92400E]' : 'text-[#7E22CE]'
                                            }`}
                                          >
                                            {isBangladesh
                                              ? formatBdt(convertInrToBdt(rv.price, bdtRate))
                                              : formatCurrency(rv.price, sym)}
                                          </div>
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                          <div className="w-full max-w-full grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3">
                            {loopedShoppingItems.map(({ item, renderKey }, cardIdx) => {
                            const discountPercent =
                              item.originalPrice &&
                              item.originalPrice > item.price
                                ? Math.round(
                                    ((item.originalPrice - item.price) /
                                      item.originalPrice) *
                                      100
                                  )
                                : 0;
                            const mainImg =
                              item.imageDataUrls[0] || item.imageDataUrl || '';
                            const isFav = isProductFavorited(item);

                            return (
                              <div
                                key={renderKey}
                                data-gg-product-id={item.id}
                                className={`group min-w-0 w-full max-w-full rounded-xl sm:rounded-2xl border overflow-hidden flex flex-col justify-between transition-all text-left ${
                                  item.isGold
                                    ? 'border-[#D4AF37] bg-gradient-to-b from-[#FFFDF7] via-[#FFF9EB] to-[#FEF3C7]/45 ring-1 ring-[#F59E0B]/45 shadow-[0_6px_18px_-6px_rgba(180,83,9,0.28)] hover:border-[#B45309] hover:shadow-[0_10px_22px_-6px_rgba(180,83,9,0.4)]'
                                    : item.highlighted
                                      ? 'bg-white border-[#DB2777]/60 ring-1 ring-[#DB2777]/20 hover:border-[#9333EA] hover:shadow-md'
                                      : 'bg-white border-[#EFE2F5] hover:border-[#9333EA] hover:shadow-md'
                                }`}
                              >
                                <div
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => openProductDetail(item)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      openProductDetail(item);
                                    }
                                  }}
                                  className="cursor-pointer min-w-0 w-full"
                                >
                                  <div
                                    className={`aspect-square w-full max-w-full relative overflow-hidden border-b flex items-center justify-center ${
                                      item.isGold
                                        ? 'bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/60 to-[#FDE68A]/35 border-[#F59E0B]/30'
                                        : 'bg-gradient-to-br from-[#FDF2F8] to-[#F5F3FF] border-[#F4ECF8]'
                                    }`}
                                  >
                                    {item.isGold && (
                                      <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#92400E] via-[#FDE68A] to-[#92400E] z-10" />
                                    )}
                                    {mainImg ? (
                                      <img
                                        {...getStorefrontImageProps(
                                          item,
                                          getOptimizedMediaUrl(mainImg, 'image'),
                                          0,
                                          Math.max(1, item.imageDataUrls.length)
                                        )}
                                        loading={cardIdx < 5 ? 'eager' : 'lazy'}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full max-w-full object-cover block group-hover:scale-105 transition-transform duration-300"
                                      />
                                    ) : (
                                      <ShoppingBag className="w-8 h-8 text-[#C084FC]" />
                                    )}
                                      <div className="absolute top-1.5 left-1.5 flex flex-col items-start gap-1">
                                        {item.isGold && (
                                          <span className="inline-flex items-center gap-1 rounded-md border border-[#FCD34D]/80 bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#92400E] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#FEF3C7] shadow-xs">
                                            <Crown className="w-2.5 h-2.5 text-[#FDE68A] shrink-0" />
                                            <span>GOLD</span>
                                          </span>
                                        )}
                                        {item.highlighted && (
                                          <span className="rounded-md bg-[#DB2777] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                            Featured
                                          </span>
                                        )}
                                        {discountPercent > 0 && (
                                          <span className="rounded-md bg-[#15803D] px-1.5 py-0.5 text-[10px] font-bold text-white font-mono-num">
                                            {discountPercent}% OFF
                                          </span>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(e) => toggleFavoriteProduct(item, e)}
                                        title={
                                          isFav
                                            ? 'Remove from Favorites'
                                            : 'Save to Favorites'
                                        }
                                        aria-label={
                                          isFav
                                            ? `Remove ${item.name} from Favorites`
                                            : `Save ${item.name} to Favorites`
                                        }
                                        className="absolute top-1.5 right-1.5 w-8 h-8 rounded-full bg-white/95 border border-[#E6D9EE] flex items-center justify-center shadow-xs hover:scale-105 transition-transform cursor-pointer"
                                      >
                                        <Heart
                                          className={`w-4 h-4 ${
                                            isFav
                                              ? 'fill-[#DB2777] text-[#DB2777]'
                                              : 'text-[#6B5B7B]'
                                          }`}
                                        />
                                      </button>
                                      {(item.imageDataUrls.length > 1 || item.videoUrl) && (
                                        <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1">
                                          {item.videoUrl && (
                                            <span className="inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                              <Video className="w-3 h-3" />
                                              <span>Video</span>
                                            </span>
                                          )}
                                          {item.imageDataUrls.length > 1 && (
                                            <span className="rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white font-mono-num">
                                              {item.imageDataUrls.length} photos
                                            </span>
                                          )}
                                        </div>
                                      )}
                                  </div>

                                  <div className="p-2 sm:p-3 space-y-1">
                                    <div
                                      className={`text-[10px] font-semibold flex items-center justify-between gap-1.5 ${
                                        item.isGold ? 'text-[#92400E]' : 'text-[#7E22CE]'
                                      }`}
                                    >
                                      <span className="truncate">{item.category}</span>
                                      {item.isGold && (
                                        <span className="inline-flex items-center gap-0.5 rounded border border-[#F59E0B]/60 bg-gradient-to-r from-[#78350F] to-[#B45309] px-1.5 py-0.5 text-[9px] font-bold text-[#FEF3C7] shrink-0">
                                          <Crown className="w-2.5 h-2.5 text-[#FDE68A]" />
                                          <span>Gold</span>
                                        </span>
                                      )}
                                    </div>
                                    <h3 className="text-xs sm:text-sm font-bold text-[#1F122B] leading-snug line-clamp-2 min-h-[2.25rem]">
                                      {item.name}
                                    </h3>
                                    {(() => {
                                      const canonicalId =
                                        item.catalogProductId || item.id;
                                      const ratingSummary =
                                        ratingSummaryByProductId.get(
                                          canonicalId
                                        );
                                      if (!ratingSummary) return null;
                                      return (
                                        <div className="text-[11px] font-mono-num text-[#B45309] font-semibold">
                                          ★ {ratingSummary.avg.toFixed(1)} ({ratingSummary.count})
                                        </div>
                                      );
                                    })()}
                                    {(item.size || item.color) && (
                                      <div className="text-[10px] text-[#6B5B7B] truncate">
                                        {[
                                          item.size ? `Size ${item.size}` : '',
                                          item.color,
                                        ]
                                          .filter(Boolean)
                                          .join(' · ')}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                  <div
                                    onClick={() => openProductDetail(item)}
                                    className="cursor-pointer px-2 sm:px-3 pb-2.5 sm:pb-3 pt-1 space-y-1.5"
                                  >
                                    <div className="font-mono-num flex items-baseline gap-1.5 flex-wrap">
                                      <span
                                        className={`text-sm sm:text-base font-bold ${
                                          item.isGold ? 'text-[#78350F]' : 'text-[#1F122B]'
                                        }`}
                                      >
                                        {formatCurrency(item.price, sym)}
                                      </span>
                                      {isBangladesh && (
                                        <span className="text-xs sm:text-sm font-bold text-[#0F766E]">
                                          · {formatBdt(convertInrToBdt(item.price, bdtRate))}
                                        </span>
                                      )}
                                      {item.originalPrice &&
                                        item.originalPrice > item.price && (
                                          <span className="text-[11px] text-[#8E7C9E] line-through">
                                            {formatCurrency(
                                              item.originalPrice,
                                              sym
                                            )}
                                          </span>
                                        )}
                                    </div>

                                    {hasActiveSubscription && !isBangladesh && (
                                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[#15803D]">
                                        <Truck className="w-3 h-3 shrink-0" />
                                        <span>Free Delivery Eligible</span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <div
                            ref={feedLoopSentinelRef}
                            className="h-1 w-full pointer-events-none"
                            aria-hidden="true"
                          />

                          {hasActiveCatalogFilter &&
                            filteredShoppingItems.length > 0 &&
                            filteredShoppingItems.length <= 3 &&
                            trendingFallbackItems.length > 0 && (
                              <div className="pt-2 space-y-2.5">
                                <div className="flex items-center justify-between gap-2 px-1">
                                  <div className="text-xs sm:text-sm font-bold text-[#1F122B] flex items-center gap-1.5">
                                    <Sparkles className="w-4 h-4 text-[#DB2777]" />
                                    <span>Trending / Picks for You</span>
                                  </div>
                                  <span className="text-[11px] text-[#6B5B7B]">
                                    More picks you may like
                                  </span>
                                </div>
                                <div className="w-full max-w-full grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3">
                                  {trendingFallbackItems.slice(0, 8).map((item) => {
                                    const mainImg =
                                      item.imageDataUrls[0] || item.imageDataUrl || '';
                                    return (
                                      <div
                                        key={`sparse-fb-${item.id}`}
                                        className={`rounded-xl sm:rounded-2xl border overflow-hidden flex flex-col justify-between transition-all text-left ${
                                          item.isGold
                                            ? 'border-[#D4AF37] bg-gradient-to-b from-[#FFFDF7] via-[#FFF9EB] to-[#FEF3C7]/45 ring-1 ring-[#F59E0B]/40 shadow-[0_6px_18px_-6px_rgba(180,83,9,0.28)] hover:border-[#B45309]'
                                            : 'border-[#EFE2F5] bg-white hover:border-[#9333EA]'
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => openProductDetail(item)}
                                          className="cursor-pointer w-full text-left"
                                        >
                                          <div
                                            className={`aspect-square w-full border-b relative overflow-hidden flex items-center justify-center ${
                                              item.isGold
                                                ? 'bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/60 to-[#FDE68A]/35 border-[#F59E0B]/30'
                                                : 'bg-[#FDF9FC] border-[#F4ECF8]'
                                            }`}
                                          >
                                            {item.isGold && (
                                              <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#92400E] via-[#FDE68A] to-[#92400E]" />
                                            )}
                                            {mainImg ? (
                                              <img
                                                {...getStorefrontImageProps(
                                                  item,
                                                  getOptimizedMediaUrl(mainImg, 'image'),
                                                  0,
                                                  Math.max(1, item.imageDataUrls.length)
                                                )}
                                                referrerPolicy="no-referrer"
                                                className="w-full h-full object-cover"
                                              />
                                            ) : (
                                              <ShoppingBag className="w-8 h-8 text-[#C084FC]" />
                                            )}
                                            {item.isGold && (
                                              <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-md border border-[#FCD34D]/80 bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#92400E] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#FEF3C7] shadow-xs">
                                                <Crown className="w-2.5 h-2.5 text-[#FDE68A] shrink-0" />
                                                <span>GOLD</span>
                                              </span>
                                            )}
                                          </div>
                                          <div className="p-2 sm:p-2.5 space-y-1">
                                            <div
                                              className={`text-[10px] font-semibold flex items-center justify-between gap-1.5 ${
                                                item.isGold ? 'text-[#92400E]' : 'text-[#7E22CE]'
                                              }`}
                                            >
                                              <span className="truncate">{item.category}</span>
                                              {item.isGold && (
                                                <span className="inline-flex items-center gap-0.5 rounded border border-[#F59E0B]/60 bg-gradient-to-r from-[#78350F] to-[#B45309] px-1.5 py-0.5 text-[9px] font-bold text-[#FEF3C7] shrink-0">
                                                  <Crown className="w-2.5 h-2.5 text-[#FDE68A]" />
                                                  <span>Gold</span>
                                                </span>
                                              )}
                                            </div>
                                            <div className="text-xs font-bold text-[#1F122B] line-clamp-2 leading-snug">
                                              {item.name}
                                            </div>
                                            <div
                                              className={`font-mono-num text-xs sm:text-sm font-bold ${
                                                item.isGold ? 'text-[#78350F]' : 'text-[#1F122B]'
                                              }`}
                                            >
                                              {isBangladesh
                                                ? formatBdt(convertInrToBdt(item.price, bdtRate))
                                                : formatCurrency(item.price, sym)}
                                            </div>
                                          </div>
                                        </button>
                                        <div className="px-2 pb-2 sm:px-2.5 sm:pb-2.5">
                                          <button
                                            type="button"
                                            disabled={addingToCart}
                                            onClick={() =>
                                              void handleAddToCartAction(item, 1)
                                            }
                                            className="w-full rounded-xl border border-[#E6D9EE] bg-[#FAF5FF] py-1.5 text-[11px] font-semibold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer"
                                          >
                                            + Add to Cart
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                        </div>
                      )}
                    </section>
                  )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* FULL-SCREEN PRODUCT DETAIL + AUTH-GATED ORDER CHECKOUT VIEW */}
      {selectedProduct && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#FDFBFE] flex flex-col overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label={
            modalStep === 'detail'
              ? selectedProduct.name
              : modalStep === 'address'
                ? 'Select Delivery Address'
                : modalStep === 'checkout'
                  ? 'Complete Your Order'
                  : 'Order Placed Successfully'
          }
        >
          {/* Full-Screen Top Header with Back Button (←) & Cart Icon */}
          <header className="shrink-0 sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#EFE2F5]">
            <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (modalStep === 'checkout') {
                      popCustomerOverlayOrReset(
                        prevCustomerSnapRef.current.modalStep === 'checkout',
                        () => {
                          setModalStep('address');
                          setOrderError('');
                        }
                      );
                    } else if (modalStep === 'address') {
                      popCustomerOverlayOrReset(
                        prevCustomerSnapRef.current.modalStep === 'address',
                        () => {
                          setModalStep('detail');
                          setAddressStepError('');
                        }
                      );
                    } else {
                      if (
                        window.location.search.includes('product=') ||
                        /^\/product\//i.test(window.location.pathname)
                      ) {
                        closeProductModal();
                        return;
                      }
                      popCustomerOverlayOrReset(
                        Boolean(prevCustomerSnapRef.current.selectedProductId),
                        closeProductModal
                      );
                    }
                  }}
                  aria-label="Back"
                  className="inline-flex items-center justify-center w-10 h-10 -ml-1.5 rounded-full text-[#1F122B] hover:bg-[#FAF5FF] transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="text-sm sm:text-base font-bold text-[#1F122B] truncate">
                  {modalStep === 'detail'
                    ? 'Product Details'
                    : modalStep === 'address'
                      ? 'Select Delivery Address'
                      : modalStep === 'checkout'
                        ? 'Complete Your Order'
                        : 'Order Placed Successfully'}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  closeProductModal();
                  handleOpenAccount('cart');
                }}
                aria-label={`Open cart (${cartItemCount} items)`}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#E6D9EE] bg-white text-[#4A3B59] hover:border-[#9333EA] hover:text-[#6D28D9] transition-colors cursor-pointer shrink-0"
              >
                <ShoppingCart className="w-5 h-5" />
                {cartItemCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DB2777] text-white text-[10px] font-mono-num font-bold flex items-center justify-center border-2 border-white">
                    {cartItemCount > 99 ? '99+' : cartItemCount}
                  </span>
                )}
              </button>
            </div>
          </header>

          {/* Scrollable Body */}
          <div
            data-product-modal-scroll="true"
            className={`flex-1 overflow-y-auto ${
              modalStep === 'detail' ||
              modalStep === 'address' ||
              modalStep === 'checkout'
                ? 'pb-24 sm:pb-24'
                : 'pb-10'
            }`}
          >
            <div className="max-w-5xl mx-auto">
              {/* STEP 1: PRODUCT DETAIL VIEW WITH MULTI-IMAGE & VIDEO GALLERY */}
              {modalStep === 'detail' && (
                <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                {(() => {
                  const mediaSlides: Array<{ type: 'image' | 'video'; url: string }> = [
                    ...selectedProduct.imageDataUrls.map((url) => ({
                      type: 'image' as const,
                      url,
                    })),
                    ...(selectedProduct.videoUrl
                      ? [{ type: 'video' as const, url: selectedProduct.videoUrl }]
                      : []),
                  ];
                  const safeSlideIdx =
                    mediaSlides.length > 0
                      ? Math.min(activeImageIndex, mediaSlides.length - 1)
                      : 0;
                  const currentSlide = mediaSlides[safeSlideIdx];
                  const selectMediaSlideIndex = (idx: number) => {
                    setActiveImageIndex(idx);
                    const slide = mediaSlides[idx];
                    if (slide?.type === 'image' && slide.url) {
                      setSelectedProductImageUrl(slide.url);
                    }
                  };

                  return (
                    <div className="space-y-2.5 min-w-0 w-full max-w-full">
                      <div className="aspect-square w-full max-w-full rounded-2xl border border-[#EFE2F5] bg-gradient-to-br from-[#FDF2F8] to-[#F5F3FF] relative overflow-hidden flex items-center justify-center">
                        {currentSlide ? (
                          <>
                            {currentSlide.type === 'video' ? (
                              <video
                                key={currentSlide.url}
                                src={getOptimizedMediaUrl(currentSlide.url, 'video')}
                                controls
                                playsInline
                                className="w-full h-full max-w-full object-contain bg-black block"
                              />
                            ) : (
                              <img
                                {...getStorefrontImageProps(
                                  selectedVariantSize
                                    ? { ...selectedProduct, variant: selectedVariantSize }
                                    : selectedProduct,
                                  getOptimizedMediaUrl(currentSlide.url, 'image'),
                                  safeSlideIdx,
                                  Math.max(1, selectedProduct.imageDataUrls.length)
                                )}
                                referrerPolicy="no-referrer"
                                className="w-full h-full max-w-full object-cover block"
                              />
                            )}
                            {mediaSlides.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  aria-label="Previous media"
                                  onClick={() => {
                                    const nextIdx =
                                      safeSlideIdx <= 0
                                        ? mediaSlides.length - 1
                                        : safeSlideIdx - 1;
                                    selectMediaSlideIndex(nextIdx);
                                  }}
                                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 border border-[#E6D9EE] p-1.5 text-[#1F122B] hover:bg-white shadow-sm cursor-pointer"
                                >
                                  <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Next media"
                                  onClick={() => {
                                    const nextIdx =
                                      (safeSlideIdx + 1) % mediaSlides.length;
                                    selectMediaSlideIndex(nextIdx);
                                  }}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 border border-[#E6D9EE] p-1.5 text-[#1F122B] hover:bg-white shadow-sm cursor-pointer"
                                >
                                  <ChevronRight className="w-4 h-4" />
                                </button>
                                <span className="pointer-events-none absolute bottom-2 right-2 rounded-lg bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white font-mono-num">
                                  {safeSlideIdx + 1} / {mediaSlides.length}
                                </span>
                              </>
                            )}
                          </>
                        ) : (
                          <ShoppingBag className="w-14 h-14 text-[#C084FC]" />
                        )}
                      </div>

                      {mediaSlides.length > 1 && (
                        <div className="grid grid-cols-5 gap-2 w-full max-w-full">
                          {mediaSlides.map((slide, idx) => (
                            <button
                              key={`${slide.type}-${idx}-${slide.url.slice(0, 20)}`}
                              type="button"
                              onClick={() => selectMediaSlideIndex(idx)}
                              className={`aspect-square w-full max-w-full rounded-xl border overflow-hidden cursor-pointer transition-all flex items-center justify-center ${
                                safeSlideIdx === idx
                                  ? 'border-[#DB2777] ring-2 ring-[#DB2777]/30'
                                  : 'border-[#E6D9EE] opacity-75 hover:opacity-100'
                              } ${slide.type === 'video' ? 'bg-[#1F122B] text-white' : ''}`}
                            >
                              {slide.type === 'video' ? (
                                <div className="flex flex-col items-center justify-center gap-0.5">
                                  <Video className="w-4 h-4" />
                                  <span className="text-[9px] font-bold">Video</span>
                                </div>
                              ) : (
                                <img
                                  {...getStorefrontImageProps(
                                    selectedVariantSize
                                      ? { ...selectedProduct, variant: selectedVariantSize }
                                      : selectedProduct,
                                    getOptimizedMediaUrl(slide.url, 'image'),
                                    idx,
                                    Math.max(1, selectedProduct.imageDataUrls.length)
                                  )}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full max-w-full object-cover block"
                                />
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="space-y-4">
                  <div
                    className={`space-y-2 rounded-2xl border p-4 ${
                      selectedProduct.isGold
                        ? 'border-[#D4AF37] bg-gradient-to-br from-[#FFFDF7] via-[#FFF9EB] to-[#FEF3C7]/50 ring-1 ring-[#F59E0B]/35'
                        : 'border-[#EFE2F5] bg-white'
                    }`}
                  >
                    <div
                      className={`flex flex-wrap items-center gap-2 text-xs font-semibold ${
                        selectedProduct.isGold ? 'text-[#92400E]' : 'text-[#7E22CE]'
                      }`}
                    >
                      <span>
                        {selectedProduct.category}
                        {selectedProduct.subCategory
                          ? ` · ${selectedProduct.subCategory}`
                          : ''}
                      </span>
                      {selectedProduct.isGold && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#FCD34D]/80 bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#92400E] px-2 py-0.5 text-[11px] font-bold text-[#FEF3C7] shadow-xs">
                          <Crown className="w-3 h-3 text-[#FDE68A]" />
                          <span>Gold Luxury Collection</span>
                        </span>
                      )}
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="font-display-serif text-xl sm:text-2xl font-bold text-[#1F122B] leading-snug flex-1">
                        {selectedProduct.name}
                      </h2>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => toggleFavoriteProduct(selectedProduct, e)}
                          aria-label={
                            isProductFavorited(selectedProduct)
                              ? 'Remove from Favorites'
                              : 'Save to Favorites'
                          }
                          title={
                            isProductFavorited(selectedProduct)
                              ? 'Saved in Favorites'
                              : 'Save to Favorites'
                          }
                          className={`inline-flex items-center justify-center w-10 h-10 rounded-full border transition-colors cursor-pointer ${
                            isProductFavorited(selectedProduct)
                              ? 'border-[#FBCFE8] bg-[#FDF2F8] text-[#DB2777]'
                              : 'border-[#E6D9EE] bg-[#FDFBFE] text-[#4A3B59] hover:border-[#DB2777] hover:text-[#DB2777]'
                          }`}
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              isProductFavorited(selectedProduct)
                                ? 'fill-[#DB2777] text-[#DB2777]'
                                : ''
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShareProduct(selectedProduct)}
                          aria-label="Share product link"
                          title="Share"
                          className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#E6D9EE] bg-[#FDFBFE] text-[#6D28D9] hover:border-[#9333EA] hover:bg-[#FAF5FF] transition-colors cursor-pointer"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={shareImagesBusyId === selectedProduct.id}
                          onClick={(e) => void handleShareAllProductImages(selectedProduct, e)}
                          aria-label="Share product link and all images"
                          title="Share All Images"
                          className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#E6D9EE] bg-[#FDFBFE] text-[#DB2777] hover:border-[#DB2777] hover:bg-[#FDF2F8] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <ImageIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {(() => {
                      const detailProductNumber =
                        selectedProduct.productNumber ||
                        products.find(
                          (p) =>
                            p.id ===
                            (selectedProduct.catalogProductId ||
                              selectedProduct.id)
                        )?.productNumber;
                      if (!detailProductNumber) return null;
                      const copyKey = `product-no-${selectedProduct.id}`;
                      const isCopied = copiedCodeId === copyKey;
                      return (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                          <span className="font-mono-num font-semibold text-[#6D28D9]">
                            Product No: {detailProductNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyCode(copyKey, detailProductNumber)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E6D9EE] bg-[#FDFBFE] px-2 py-0.5 text-[11px] font-semibold text-[#5B4B6B] hover:border-[#9333EA] hover:text-[#7E22CE] cursor-pointer"
                            title="Copy Product Number"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3 h-3 text-[#15803D]" />
                                <span className="text-[#15803D]">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })()}

                    <div className="flex items-baseline gap-2.5 flex-wrap font-mono-num pt-1">
                      <span className="text-2xl font-bold text-[#1F122B]">
                        {formatCurrency(selectedProduct.price, sym)}
                      </span>
                      {isBangladesh && (
                        <span className="text-xl font-bold text-[#0F766E]">
                          · {formatBdt(convertInrToBdt(selectedProduct.price, bdtRate))}
                        </span>
                      )}
                      {selectedProduct.originalPrice &&
                        selectedProduct.originalPrice > selectedProduct.price && (
                          <>
                            <span className="text-sm text-[#8E7C9E] line-through">
                              {formatCurrency(selectedProduct.originalPrice, sym)}
                              {isBangladesh
                                ? ` / ${formatBdt(
                                    convertInrToBdt(selectedProduct.originalPrice, bdtRate)
                                  )}`
                                : ''}
                            </span>
                            <span className="text-xs font-bold text-[#15803D]">
                              {Math.round(
                                ((selectedProduct.originalPrice -
                                  selectedProduct.price) /
                                  selectedProduct.originalPrice) *
                                  100
                              )}
                              % OFF
                            </span>
                          </>
                        )}
                    </div>

                    {(() => {
                      const canonicalId =
                        selectedProduct.catalogProductId || selectedProduct.id;
                      const summary = ratingSummaryByProductId.get(canonicalId);
                      if (!summary) return null;
                      return (
                        <div className="text-xs font-mono-num font-bold text-[#B45309]">
                          ★ {summary.avg.toFixed(1)} · {summary.count}{' '}
                          {summary.count === 1 ? 'review' : 'reviews'}
                        </div>
                      );
                    })()}

                    {!isBangladesh && (
                      hasActiveSubscription ? (
                        <div className="mt-1 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#15803D]">
                            <Truck className="w-3.5 h-3.5 shrink-0" />
                            <span>Free Delivery Eligible · GG PASS Active</span>
                          </span>
                          <span className="font-mono-num font-bold text-[#166534] shrink-0">
                            {subscriptionRemainingDays}d left
                          </span>
                        </div>
                      ) : subscriptionStatus === 'pending' ? (
                        <div className="mt-1 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] font-semibold text-[#B45309]">
                          GG PASS ₹{SUBSCRIPTION_PLAN_PRICE} verification pending — Free Delivery unlocks on approval.
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            closeProductModal();
                            handleOpenSubscriptionPurchase();
                          }}
                          className="mt-1 w-full rounded-xl border border-[#E9D5FF] bg-[#FAF5FF] hover:border-[#9333EA] px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#6D28D9]">
                            <Sparkles className="w-3.5 h-3.5 text-[#DB2777] shrink-0" />
                            <span>
                              Get <strong>GG PASS ₹{SUBSCRIPTION_PLAN_PRICE}</strong> (28 Days) for Free Delivery on COD orders
                            </span>
                          </span>
                          <span className="text-[11px] font-bold text-[#DB2777] shrink-0">
                            Activate →
                          </span>
                        </button>
                      )
                    )}
                  </div>

                  {/* Verified Seller Info + Follow + View Store (Public Store Info Only) */}
                  {selectedProduct.sellerId &&
                    approvedSellerIdsSet.has(selectedProduct.sellerId) && (() => {
                      const sid = selectedProduct.sellerId!;
                      const sellerProf = sellerPaymentProfiles[sid];
                      const sellerDisplayName =
                        sellerProf?.sellerName ||
                        selectedProduct.sellerName ||
                        'Verified Seller';
                      const isFollowing = followedSellerIdsSet.has(sid);
                      const followers = followerCountsBySeller[sid] || 0;
                      return (
                        <div className="rounded-2xl border border-[#EFE2F5] bg-white p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                          <button
                            type="button"
                            onClick={(e) => openSellerProfile(sid, e)}
                            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                          >
                            <div className="w-10 h-10 max-w-full rounded-xl border border-[#D8B4FE] bg-[#FDF9FE] overflow-hidden shrink-0 flex items-center justify-center">
                              {sellerProf?.sellerPhotoDataUrl ? (
                                <img
                                  src={getOptimizedMediaUrl(
                                    sellerProf.sellerPhotoDataUrl,
                                    'image'
                                  )}
                                  alt={sellerDisplayName}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full max-w-full object-cover block"
                                />
                              ) : (
                                <Store className="w-4 h-4 text-[#7E22CE]" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#1F122B] group-hover:text-[#7E22CE] truncate">
                                {sellerDisplayName}
                              </div>
                              <div className="text-[11px] text-[#6B5B7B] font-mono-num">
                                {followers}{' '}
                                {followers === 1 ? 'Follower' : 'Followers'} ·
                                View Store
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={followBusySellerId === sid}
                              onClick={(e) => handleToggleFollowAction(sid, e)}
                              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                                isFollowing
                                  ? 'border border-[#7E22CE] bg-[#FAF5FF] text-[#6D28D9]'
                                  : 'bg-[#7E22CE] text-white hover:opacity-95'
                              }`}
                            >
                              {isFollowing ? (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Following</span>
                                </>
                              ) : (
                                <>
                                  <UserPlus className="w-3.5 h-3.5" />
                                  <span>Follow</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => openSellerProfile(sid, e)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#E6D9EE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#4A3B59] hover:border-[#9333EA] cursor-pointer"
                            >
                              <Store className="w-3.5 h-3.5 text-[#DB2777]" />
                              <span>Store</span>
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                  {(selectedProduct.size ||
                    selectedProduct.color ||
                    selectedProduct.stockQty !== undefined) && (() => {
                    const sizeOptions = parseProductVariantOptions(
                      selectedProduct.size,
                      selectedProduct.category
                    );
                    return (
                      <div className="rounded-2xl border border-[#EFE2F5] bg-white p-3.5 space-y-2 text-xs text-[#4A3B59]">
                        {sizeOptions.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="font-semibold text-[#4A3B59]">
                              Select Size / Variant:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {sizeOptions.map((opt) => {
                                const activeOpt =
                                  (selectedVariantSize || sizeOptions[0]) === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => setSelectedVariantSize(opt)}
                                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                                      activeOpt
                                        ? 'border-[#DB2777] bg-[#FDF2F8] text-[#9D174D]'
                                        : 'border-[#E6D9EE] bg-[#FDFBFE] text-[#4A3B59] hover:border-[#9333EA]'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        {selectedProduct.color && (
                          <div>
                            Color: <strong>{selectedProduct.color}</strong>
                          </div>
                        )}
                        {selectedProduct.stockQty !== undefined && (
                          <div
                            className={
                              selectedProduct.stockQty > 0
                                ? 'text-[#15803D] font-semibold'
                                : 'text-[#B45309] font-semibold'
                            }
                          >
                            {selectedProduct.stockQty > 0
                              ? `In Stock (${selectedProduct.stockQty} available)`
                              : 'Made to order / Limited stock'}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {selectedProduct.description && (
                    <div className="rounded-2xl border border-[#EFE2F5] bg-white p-4 space-y-1.5">
                      <div className="text-xs font-bold text-[#4A3B59]">
                        Product Information
                      </div>
                      <p className="text-xs sm:text-sm text-[#5B4B6B] leading-relaxed whitespace-pre-line">
                        {selectedProduct.description}
                      </p>
                    </div>
                  )}

                  {/* Quantity Selector */}
                  <div className="rounded-2xl border border-[#EFE2F5] bg-white px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#4A3B59]">
                      Select Quantity
                    </span>
                    <div className="inline-flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE]">
                      <button
                        type="button"
                        onClick={() =>
                          setOrderQty(String(Math.max(1, parsedQty - 1)))
                        }
                        aria-label="Decrease quantity"
                        className="p-2 text-[#5B4B6B] hover:text-[#1F122B] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={orderQty}
                        onChange={(e) =>
                          setOrderQty(
                            sanitizeNumericInput(e.target.value, {
                              allowDecimal: false,
                            })
                          )
                        }
                        className="w-10 text-center text-sm font-mono-num font-bold text-[#1F122B] bg-transparent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setOrderQty(String(parsedQty + 1))}
                        aria-label="Increase quantity"
                        className="p-2 text-[#5B4B6B] hover:text-[#1F122B] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isBangladesh && (
                    <div className="rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] px-4 py-3 text-xs sm:text-sm font-bold text-[#0F766E]">
                      {BANGLADESH_CHARGE_NOTICE}
                    </div>
                  )}

                  {orderError && (
                    <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2 text-xs font-medium text-[#BE123C]">
                      {orderError}
                    </div>
                  )}
                </div>

                {/* Product Ratings & Customer Reviews Section */}
                {(() => {
                  const canonicalId =
                    selectedProduct.catalogProductId || selectedProduct.id;
                  const itemReviews = reviewsByProductId.get(canonicalId) || [];
                  const summary = ratingSummaryByProductId.get(canonicalId);
                  return (
                    <div className="md:col-span-2 pt-5 border-t border-[#F4ECF8] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 text-sm font-bold text-[#1F122B]">
                          <MessageSquare className="w-4 h-4 text-[#7E22CE]" />
                          <span>
                            Ratings &amp; Customer Reviews ({itemReviews.length})
                          </span>
                        </div>
                        {summary && (
                          <span className="text-xs font-mono-num font-bold text-[#B45309]">
                            Average: ★ {summary.avg.toFixed(1)} / 5
                          </span>
                        )}
                      </div>

                      <form
                        onSubmit={handleSubmitReviewForm}
                        className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FE] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#4A3B59]">
                            Rate &amp; Review this Product
                          </span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((starVal) => (
                              <button
                                key={starVal}
                                type="button"
                                onClick={() => setReviewRating(starVal)}
                                aria-label={`Rate ${starVal} star${starVal > 1 ? 's' : ''}`}
                                className="p-0.5 cursor-pointer"
                              >
                                <Star
                                  className={`w-5 h-5 ${
                                    starVal <= reviewRating
                                      ? 'text-[#F59E0B] fill-[#F59E0B]'
                                      : 'text-[#D6C9E0]'
                                  }`}
                                />
                              </button>
                            ))}
                            <span className="ml-1.5 text-xs font-mono-num font-bold text-[#4A3B59]">
                              {reviewRating}/5
                            </span>
                          </div>
                        </div>

                        {reviewError && (
                          <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-xs font-medium text-[#BE123C]">
                            {reviewError}
                          </div>
                        )}

                        <textarea
                          rows={2}
                          maxLength={1000}
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Share your honest review about quality, sizing, or delivery..."
                          className="w-full rounded-xl border border-[#E6D9EE] bg-white px-3.5 py-2 text-xs sm:text-sm text-[#1F122B] focus:border-[#9333EA] focus:outline-none"
                        />

                        <div className="flex flex-wrap items-center gap-2.5">
                          <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8B4FE] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {uploadingReviewMedia
                                ? `Uploading${reviewMediaProgress !== null ? ` ${reviewMediaProgress}%` : ''}...`
                                : reviewMediaUrl
                                  ? 'Change Photo / Video'
                                  : 'Attach Photo / Video (Optional)'}
                            </span>
                            <input
                              type="file"
                              accept="image/*,video/*"
                              disabled={uploadingReviewMedia}
                              onChange={handleUploadReviewMedia}
                              className="sr-only"
                            />
                          </label>

                          {reviewMediaUrl && (
                            <div className="flex items-center gap-2">
                              {isVideoUrl(reviewMediaUrl, reviewMediaType) ? (
                                <video
                                  src={getOptimizedMediaUrl(reviewMediaUrl, 'video')}
                                  controls
                                  playsInline
                                  className="w-16 h-12 rounded-lg object-cover border border-[#D8B4FE] bg-black"
                                />
                              ) : (
                                <img
                                  src={getOptimizedMediaUrl(reviewMediaUrl, 'image')}
                                  alt="Review attachment preview"
                                  width={48}
                                  height={48}
                                  referrerPolicy="no-referrer"
                                  className="w-12 h-12 max-w-full rounded-lg object-cover border border-[#D8B4FE] shrink-0 block"
                                />
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewMediaUrl('');
                                  setReviewMediaType(undefined);
                                  setReviewMediaRecord(undefined);
                                }}
                                className="text-[11px] font-semibold text-[#BE123C] cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-[#6B5B7B]">
                            {loggedInCustomer
                              ? `Posting as ${loggedInCustomer.name}`
                              : 'Sign in required to post your review.'}
                          </span>
                          <button
                            type="submit"
                            disabled={reviewSubmitting || uploadingReviewMedia}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-4 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-60"
                          >
                            <Star className="w-3.5 h-3.5 fill-current" />
                            <span>
                              {reviewSubmitting
                                ? 'Posting...'
                                : 'Post Rating & Review'}
                            </span>
                          </button>
                        </div>
                      </form>

                      {itemReviews.length === 0 ? (
                        <p className="text-xs text-[#6B5B7B]">
                          No reviews yet. Be the first customer to review this product.
                        </p>
                      ) : (
                        <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                          {itemReviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="rounded-2xl border border-[#EFE2F5] bg-white p-3 space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#1F122B]">
                                  {rev.customerName}
                                </span>
                                <span className="text-[#D97706] font-mono-num font-bold">
                                  {'★'.repeat(rev.rating)}
                                  <span className="text-[#D6C9E0]">
                                    {'★'.repeat(Math.max(0, 5 - rev.rating))}
                                  </span>
                                </span>
                              </div>
                              <p className="text-[#4A3B59] leading-relaxed">
                                {rev.comment}
                              </p>
                              {rev.mediaUrl && (
                                <div className="pt-1 overflow-hidden max-w-full">
                                  {isVideoUrl(rev.mediaUrl, rev.mediaType) ? (
                                    <video
                                      src={getOptimizedMediaUrl(rev.mediaUrl, 'video')}
                                      controls
                                      playsInline
                                      className="w-full max-w-xs max-h-44 rounded-xl border border-[#EFE2F5] bg-black block"
                                    />
                                  ) : (
                                    <img
                                      src={getOptimizedMediaUrl(rev.mediaUrl, 'image')}
                                      alt={`Review media by ${rev.customerName}`}
                                      referrerPolicy="no-referrer"
                                      className="w-full max-w-xs max-h-40 rounded-xl border border-[#EFE2F5] object-cover block"
                                    />
                                  )}
                                </div>
                              )}
                              <div className="text-[10px] text-[#8E7C9E] font-mono-num">
                                {rev.createdAt.slice(0, 10)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Similar Products & Smart Cross-Sell Recommendations */}
                {(() => {
                  const cartItemsList = Array.isArray(loggedInCustomer?.cart)
                    ? loggedInCustomer!.cart
                    : [];
                  const similarList = getSimilarProducts(
                    selectedProduct,
                    shoppingItems,
                    popularityByProductId,
                    rotationSeed,
                    6
                  );
                  const crossSellList = getComplementaryCrossSellProducts(
                    selectedProduct,
                    shoppingItems,
                    smartProfile,
                    popularityByProductId,
                    rotationSeed,
                    6,
                    cartItemsList
                  );

                  if (similarList.length === 0 && crossSellList.length === 0) {
                    return null;
                  }

                  const renderRecStrip = (
                    title: string,
                    subtitle: string,
                    items: PublicShopProduct[]
                  ) => {
                    if (items.length === 0) return null;
                    return (
                      <div className="space-y-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-[#1F122B] flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4 text-[#DB2777] shrink-0" />
                              <span>{title}</span>
                            </h3>
                            <p className="text-[11px] text-[#6B5B7B]">{subtitle}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {items.map((rec) => {
                            const recImg =
                              rec.imageDataUrls[0] || rec.imageDataUrl || '';
                            const recPriceLabel = isBangladesh
                              ? formatBdt(convertInrToBdt(rec.price, bdtRate))
                              : formatCurrency(rec.price, sym);
                            return (
                              <div
                                key={rec.id}
                                className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-all ${
                                  rec.isGold
                                    ? 'border-[#D4AF37] bg-gradient-to-b from-[#FFFDF7] via-[#FFF9EB] to-[#FEF3C7]/45 ring-1 ring-[#F59E0B]/40 hover:border-[#B45309]'
                                    : 'border-[#EFE2F5] bg-white hover:border-[#9333EA]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    openProductDetail(rec);
                                    const modalScroll = document.querySelector(
                                      '[data-product-modal-scroll]'
                                    );
                                    modalScroll?.scrollTo({
                                      top: 0,
                                      behavior: 'smooth',
                                    });
                                  }}
                                  className="text-left w-full cursor-pointer"
                                >
                                  <div
                                    className={`aspect-square w-full border-b relative overflow-hidden flex items-center justify-center ${
                                      rec.isGold
                                        ? 'bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/60 to-[#FDE68A]/35 border-[#F59E0B]/30'
                                        : 'bg-[#FDF9FC] border-[#F4ECF8]'
                                    }`}
                                  >
                                    {rec.isGold && (
                                      <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#92400E] via-[#FDE68A] to-[#92400E]" />
                                    )}
                                    {recImg ? (
                                      <img
                                        {...getStorefrontImageProps(
                                          rec,
                                          getOptimizedMediaUrl(recImg, 'image'),
                                          0,
                                          Math.max(1, rec.imageDataUrls.length)
                                        )}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <ShoppingBag className="w-6 h-6 text-[#C084FC]" />
                                    )}
                                    {rec.isGold && (
                                      <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-md border border-[#FCD34D]/80 bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#92400E] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#FEF3C7] shadow-xs">
                                        <Crown className="w-2.5 h-2.5 text-[#FDE68A] shrink-0" />
                                        <span>GOLD</span>
                                      </span>
                                    )}
                                  </div>
                                  <div className="p-2.5 space-y-1">
                                    <div
                                      className={`text-[10px] font-semibold flex items-center justify-between gap-1.5 ${
                                        rec.isGold ? 'text-[#92400E]' : 'text-[#7E22CE]'
                                      }`}
                                    >
                                      <span className="truncate">{rec.category}</span>
                                      {rec.isGold && (
                                        <span className="inline-flex items-center gap-0.5 rounded border border-[#F59E0B]/60 bg-gradient-to-r from-[#78350F] to-[#B45309] px-1.5 py-0.5 text-[9px] font-bold text-[#FEF3C7] shrink-0">
                                          <Crown className="w-2.5 h-2.5 text-[#FDE68A]" />
                                          <span>Gold</span>
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-xs font-bold text-[#1F122B] line-clamp-2 leading-snug">
                                      {rec.name}
                                    </div>
                                    <div
                                      className={`font-mono-num text-xs font-bold ${
                                        rec.isGold ? 'text-[#78350F]' : 'text-[#1F122B]'
                                      }`}
                                    >
                                      {recPriceLabel}
                                    </div>
                                  </div>
                                </button>

                                <div className="px-2.5 pb-2.5">
                                  <button
                                    type="button"
                                    disabled={addingToCart}
                                    onClick={() =>
                                      void handleAddToCartAction(rec, 1)
                                    }
                                    className="w-full inline-flex items-center justify-center gap-1 rounded-xl border border-[#D8B4FE] bg-[#FAF5FF] px-2.5 py-1.5 text-[11px] font-bold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer disabled:opacity-60"
                                  >
                                    <Plus className="w-3 h-3 shrink-0" />
                                    <span>Add to Cart</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  };

                  return (
                    <div className="md:col-span-2 pt-5 border-t border-[#F4ECF8] space-y-5">
                      {renderRecStrip(
                        'Similar Products',
                        `More picks in ${selectedProduct.category} & nearby price range`,
                        similarList
                      )}
                      {renderRecStrip(
                        cartItemsList.length > 0
                          ? 'Complete Your Cart & Look · Smart Add-Ons'
                          : 'Complete Your Look · Recommended Add-Ons',
                        cartItemsList.length > 0
                          ? 'Tailored from your cart items & complementary categories'
                          : 'Complementary styles shoppers frequently pair together',
                        crossSellList
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* STEP 2A: SELECT DELIVERY ADDRESS STEP */}
            {modalStep === 'address' && (
              <form
                id="buy-now-address-form"
                onSubmit={handleContinueFromAddressStep}
                className="p-5 sm:p-6 space-y-5"
              >
                {addressStepError && (
                  <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#BE123C]">
                    {addressStepError}
                  </div>
                )}

                {(() => {
                  const savedList = buildCustomerSavedAddressList(loggedInCustomer);
                  return (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold uppercase tracking-wide text-[#4A3B59]">
                          Saved Delivery Addresses
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (addingNewAddressMode && savedList.length > 0) {
                              const first = savedList[0];
                              setAddingNewAddressMode(false);
                              setSelectedAddressOptionId(first.id);
                              setCustomerName(first.fullName);
                              setCustomerPhone(first.phone);
                              setCustomerWhatsapp(first.whatsapp);
                              setCustomerEmailInput(
                                first.email || loggedInCustomer?.email || ''
                              );
                              setCustomerAddress(first.address);
                              setCustomerCity(first.city);
                              setCustomerState(first.state);
                              setCustomerPinCode(first.pinCode);
                              setAddressStepError('');
                            } else {
                              setAddingNewAddressMode(true);
                              setSelectedAddressOptionId('new');
                              setCustomerName(loggedInCustomer?.name || '');
                              setCustomerPhone(
                                stripPlus91Prefix(
                                  displayCustomerPhone(loggedInCustomer?.mobile)
                                )
                              );
                              setCustomerWhatsapp(
                                stripPlus91Prefix(
                                  displayCustomerPhone(
                                    loggedInCustomer?.whatsapp ||
                                      loggedInCustomer?.mobile
                                  )
                                )
                              );
                              setCustomerEmailInput(loggedInCustomer?.email || '');
                              setCustomerAddress('');
                              setCustomerCity('');
                              setCustomerState('');
                              setCustomerPinCode('');
                              setAddressStepError('');
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D8B4FE] bg-[#FAF5FF] px-3 py-1 text-[11px] font-bold text-[#7E22CE] hover:border-[#9333EA] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>
                            {addingNewAddressMode && savedList.length > 0
                              ? 'Use Saved Address'
                              : 'Add New Address'}
                          </span>
                        </button>
                      </div>

                      {savedList.length > 0 && (
                        <div className="space-y-2">
                          {savedList.map((addr) => {
                            const selected =
                              !addingNewAddressMode &&
                              selectedAddressOptionId === addr.id;
                            return (
                              <button
                                key={addr.id}
                                type="button"
                                onClick={() => {
                                  setAddingNewAddressMode(false);
                                  setSelectedAddressOptionId(addr.id);
                                  setCustomerName(addr.fullName);
                                  setCustomerPhone(addr.phone);
                                  setCustomerWhatsapp(addr.whatsapp);
                                  setCustomerEmailInput(
                                    addr.email || loggedInCustomer?.email || ''
                                  );
                                  setCustomerAddress(addr.address);
                                  setCustomerCity(addr.city);
                                  setCustomerState(addr.state);
                                  setCustomerPinCode(addr.pinCode);
                                  setAddressStepError('');
                                }}
                                className={`w-full text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                                  selected
                                    ? 'border-[#7E22CE] bg-[#FAF5FF] ring-1 ring-[#7E22CE]'
                                    : 'border-[#E6D9EE] bg-white hover:border-[#C084FC]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="space-y-0.5 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-sm font-bold text-[#1F122B]">
                                        {addr.fullName}
                                      </span>
                                      <span className="text-[10px] font-bold uppercase tracking-wide rounded-md bg-white border border-[#E6D9EE] px-1.5 py-0.5 text-[#7E22CE]">
                                        {addr.label}
                                      </span>
                                    </div>
                                    <div className="text-xs text-[#4A3B59] leading-relaxed">
                                      {addr.address}
                                      {addr.city ? `, ${addr.city}` : ''}
                                      {addr.state ? `, ${addr.state}` : ''}
                                      {addr.pinCode ? ` - ${addr.pinCode}` : ''}
                                    </div>
                                    <div className="text-[11px] font-mono-num text-[#6B5B7B]">
                                      Phone: +91 {addr.phone}
                                      {addr.email ? ` · ${addr.email}` : ''}
                                    </div>
                                  </div>
                                  <div
                                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                                      selected
                                        ? 'border-[#7E22CE] bg-[#7E22CE]'
                                        : 'border-[#D8B4FE]'
                                    }`}
                                  >
                                    {selected && (
                                      <Check className="w-3 h-3 text-white" />
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {(addingNewAddressMode || savedList.length === 0) && (
                        <div className="rounded-2xl border border-[#EFE2F5] bg-white p-4 space-y-3">
                          <div className="text-xs font-bold text-[#1F122B]">
                            Enter New Delivery Address
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-[#4A3B59] mb-1">
                                Full Name <span className="text-[#DB2777]">*</span>
                              </label>
                              <input
                                type="text"
                                required
                                value={customerName}
                                onChange={(e) => setCustomerName(e.target.value)}
                                placeholder="Your full name"
                                className="w-full rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3.5 py-2 text-sm text-[#1F122B] focus:border-[#9333EA] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-[#4A3B59] mb-1">
                                Phone Number <span className="text-[#DB2777]">*</span>
                              </label>
                              <div className="flex items-stretch rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] overflow-hidden focus-within:border-[#9333EA] focus-within:bg-white">
                                <span className="inline-flex items-center px-3 bg-[#F6EFFA] border-r border-[#E6D9EE] text-xs font-mono-num font-bold text-[#6D28D9] select-none shrink-0">
                                  +91
                                </span>
                                <input
                                  type="tel"
                                  inputMode="tel"
                                  required
                                  value={customerPhone}
                                  onChange={(e) =>
                                    setCustomerPhone(e.target.value)
                                  }
                                  placeholder="9876543210"
                                  className="w-full bg-transparent px-3 py-2 text-sm font-mono-num text-[#1F122B] focus:outline-none"
                                />
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[#4A3B59] mb-1">
                              Gmail / Email (for order confirmation)
                            </label>
                            <input
                              type="email"
                              value={customerEmailInput}
                              onChange={(e) =>
                                setCustomerEmailInput(e.target.value)
                              }
                              placeholder="name@gmail.com"
                              className="w-full rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3.5 py-2 text-sm text-[#1F122B] focus:border-[#9333EA] focus:bg-white focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[#4A3B59] mb-1">
                              Address (Village / Area / House No){' '}
                              <span className="text-[#DB2777]">*</span>
                            </label>
                            <textarea
                              rows={2}
                              required
                              value={customerAddress}
                              onChange={(e) =>
                                setCustomerAddress(e.target.value)
                              }
                              placeholder="House/Flat No, Village, Street, Area..."
                              className="w-full rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3.5 py-2 text-sm text-[#1F122B] focus:border-[#9333EA] focus:bg-white focus:outline-none"
                            />
                          </div>

                          <div className="grid grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-xs font-semibold text-[#4A3B59] mb-1">
                                City
                              </label>
                              <input
                                type="text"
                                value={customerCity}
                                onChange={(e) => setCustomerCity(e.target.value)}
                                placeholder="City"
                                className="w-full rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3 py-2 text-sm text-[#1F122B] focus:border-[#9333EA] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-[#4A3B59] mb-1">
                                State
                              </label>
                              <input
                                type="text"
                                value={customerState}
                                onChange={(e) =>
                                  setCustomerState(e.target.value)
                                }
                                placeholder="State"
                                className="w-full rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3 py-2 text-sm text-[#1F122B] focus:border-[#9333EA] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-[#4A3B59] mb-1">
                                PIN Code
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={customerPinCode}
                                onChange={(e) =>
                                  setCustomerPinCode(
                                    sanitizeNumericInput(e.target.value, {
                                      allowDecimal: false,
                                    })
                                  )
                                }
                                placeholder="700001"
                                className="w-full rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3 py-2 text-sm font-mono-num text-[#1F122B] focus:border-[#9333EA] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>

                          <label className="inline-flex items-center gap-2 text-xs text-[#4A3B59] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={saveNewAddressToAccount}
                              onChange={(e) =>
                                setSaveNewAddressToAccount(e.target.checked)
                              }
                              className="w-4 h-4 accent-[#7E22CE] rounded"
                            />
                            <span>Save this address to my account</span>
                          </label>
                        </div>
                      )}

                      {/* Confirmed Selected Address + Price Preview */}
                      <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FC] p-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-[11px] font-bold uppercase tracking-wide text-[#7E22CE]">
                            Selected Delivery Address
                          </div>
                          <div className="text-xs font-semibold text-[#1F122B] truncate">
                            {customerAddress.trim()
                              ? `${customerName || 'Customer'} — ${[
                                  customerAddress,
                                  customerCity,
                                  customerState,
                                  customerPinCode,
                                ]
                                  .filter(Boolean)
                                  .join(', ')}`
                              : 'Enter or choose a delivery address above'}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[10px] text-[#6B5B7B]">Price</div>
                          <div className="font-mono-num text-base font-bold text-[#7E22CE]">
                            {formatCurrency(checkoutSubtotal, sym)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </form>
            )}

            {/* STEP 2B: AUTHENTICATED CUSTOMER CHECKOUT & PAYMENT */}
            {modalStep === 'checkout' && (
              <form
                id="direct-order-checkout-form"
                onSubmit={handlePlaceOrder}
                className="p-5 sm:p-6 space-y-5"
              >
                {/* Confirmed Address Compact Card */}
                <div className="rounded-2xl border border-[#EFE2F5] bg-white p-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#7E22CE]">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>Deliver To</span>
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-[#1F122B]">
                      {customerName} · +91 {customerPhone}
                    </div>
                    <div className="text-xs text-[#4A3B59] leading-relaxed">
                      {[
                        customerAddress,
                        customerCity,
                        customerState,
                        customerPinCode,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </div>
                    {customerEmailInput.trim() && (
                      <div className="text-[11px] text-[#6B5B7B]">
                        Email: {customerEmailInput.trim()}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAddressStepError('');
                      setModalStep('address');
                    }}
                    className="rounded-lg border border-[#D8B4FE] bg-[#FAF5FF] px-2.5 py-1 text-[11px] font-bold text-[#7E22CE] hover:border-[#9333EA] shrink-0 cursor-pointer"
                  >
                    Change
                  </button>
                </div>

                {/* Item & Delivery Charge Summary Breakdown at Top */}
                <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FC] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 max-w-full rounded-xl border border-[#EFE2F5] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                        {(selectedProductImageUrl ||
                          selectedProduct.imageDataUrls[0] ||
                          selectedProduct.imageDataUrl) ? (
                          <img
                            {...getStorefrontImageProps(
                              selectedVariantSize
                                ? { ...selectedProduct, variant: selectedVariantSize }
                                : selectedProduct,
                              getOptimizedMediaUrl(
                                selectedProductImageUrl ||
                                  selectedProduct.imageDataUrls[0] ||
                                  selectedProduct.imageDataUrl ||
                                  '',
                                'image'
                              ),
                              0,
                              1
                            )}
                            referrerPolicy="no-referrer"
                            className="w-full h-full max-w-full object-cover block"
                          />
                        ) : (
                          <ShoppingBag className="w-5 h-5 text-[#C084FC]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#1F122B] truncate">
                          {selectedProduct.name}
                        </div>
                        <div className="text-xs text-[#6B5B7B] font-mono-num">
                          Qty: {parsedQty} ×{' '}
                          {formatCurrency(selectedProduct.price, sym)}
                          {(selectedVariantSize ||
                            parseProductVariantOptions(
                              selectedProduct.size,
                              selectedProduct.category
                            )[0]) &&
                            ` · Size: ${
                              selectedVariantSize ||
                              parseProductVariantOptions(
                                selectedProduct.size,
                                selectedProduct.category
                              )[0]
                            }`}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono-num text-base font-bold text-[#7E22CE] shrink-0">
                      {formatCurrency(checkoutTotal, sym)}
                    </div>
                  </div>

                  <div className="border-t border-[#F4ECF8] pt-2 space-y-1 text-xs">
                    <div className="flex justify-between text-[#5B4B6B]">
                      <span>Item Subtotal</span>
                      <span className="font-mono-num font-semibold text-[#1F122B]">
                        {formatCurrency(checkoutSubtotal, sym)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#5B4B6B]">
                      <span>
                        Delivery Charge{' '}
                        {hasActiveSubscription
                          ? '(Free Delivery Pass)'
                          : paymentMethod === 'COD'
                            ? `(COD ₹${COD_DELIVERY_CHARGE_PER_ITEM} × ${parsedQty})`
                            : '(Online UPI Free)'}
                      </span>
                      <span
                        className={`font-mono-num font-semibold ${
                          codDeliveryCharge > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                        }`}
                      >
                        {codDeliveryCharge > 0
                          ? `+ ${formatCurrency(codDeliveryCharge, sym)}`
                          : hasActiveSubscription
                            ? '₹0 - Free Delivery Subscription Applied'
                            : 'FREE'}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-bold text-[#1F122B] pt-1 border-t border-[#EFE2F5]">
                      <span>Total Amount</span>
                      <span className="font-mono-num text-[#7E22CE]">
                        {formatCurrency(checkoutTotal, sym)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Free Delivery Subscription Benefit Banner at Product Checkout */}
                {hasActiveSubscription ? (
                  <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#15803D]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        ₹{SUBSCRIPTION_PLAN_PRICE} Free Delivery Pass Active ({subscriptionRemainingDays} {subscriptionRemainingDays === 1 ? 'day' : 'days'} left)
                      </span>
                    </span>
                    <span className="font-mono-num font-bold text-[#166534] shrink-0">
                      ₹0 Delivery
                    </span>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-[#E9D5FF] bg-gradient-to-r from-[#FAF5FF] to-[#FDF2F8] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-bold text-[#6D28D9] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#DB2777] shrink-0" />
                        <span>
                          {subscriptionStatus === 'pending'
                            ? '₹99 Free Delivery Pass — Verification Pending'
                            : `Get ₹${SUBSCRIPTION_PLAN_PRICE} / ${SUBSCRIPTION_DURATION_DAYS} Days Free Delivery Pass!`}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#5B4B6B]">
                        {subscriptionStatus === 'pending'
                          ? 'Your payment screenshot is awaiting Admin approval.'
                          : 'Skip delivery charges on eligible orders (Online payment + screenshot only).'}
                      </div>
                    </div>
                    {subscriptionStatus !== 'pending' && (
                      <button
                        type="button"
                        onClick={() => setSubscriptionModalOpen(true)}
                        className="rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-3 py-1.5 text-[11px] font-bold text-white hover:opacity-95 cursor-pointer shrink-0"
                      >
                        Subscribe ₹{SUBSCRIPTION_PLAN_PRICE}
                      </button>
                    )}
                  </div>
                )}

                {orderError && (
                  <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#BE123C]">
                    {orderError}
                  </div>
                )}

                {/* Size & Quantity + Optional Order Note */}
                <div className="rounded-2xl border border-[#EFE2F5] bg-white p-4 space-y-3">
                  {(() => {
                    const sizeOptions = parseProductVariantOptions(
                      selectedProduct.size,
                      selectedProduct.category
                    );
                    if (sizeOptions.length === 0) return null;
                    return (
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-[#4A3B59]">
                          Selected Size
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sizeOptions.map((opt) => {
                            const active =
                              (selectedVariantSize || sizeOptions[0]) === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setSelectedVariantSize(opt)}
                                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                                  active
                                    ? 'border-[#DB2777] bg-[#FDF2F8] text-[#9D174D]'
                                    : 'border-[#E6D9EE] bg-[#FDFBFE] text-[#4A3B59] hover:border-[#9333EA]'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#4A3B59]">
                      Quantity
                    </span>
                    <div className="inline-flex items-center rounded-xl border border-[#E6D9EE] bg-[#FDFBFE]">
                      <button
                        type="button"
                        onClick={() =>
                          setOrderQty(String(Math.max(1, parsedQty - 1)))
                        }
                        aria-label="Decrease quantity"
                        className="p-2 text-[#5B4B6B] hover:text-[#1F122B] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={orderQty}
                        onChange={(e) =>
                          setOrderQty(
                            sanitizeNumericInput(e.target.value, {
                              allowDecimal: false,
                            })
                          )
                        }
                        className="w-10 text-center text-sm font-mono-num font-bold text-[#1F122B] bg-transparent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setOrderQty(String(parsedQty + 1))}
                        aria-label="Increase quantity"
                        className="p-2 text-[#5B4B6B] hover:text-[#1F122B] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4A3B59] mb-1">
                      Order Note (optional)
                    </label>
                    <input
                      type="text"
                      value={customerNote}
                      onChange={(e) => setCustomerNote(e.target.value)}
                      placeholder="Any delivery instruction or note..."
                      className="w-full rounded-xl border border-[#E6D9EE] bg-[#FDFBFE] px-3.5 py-2 text-sm text-[#1F122B] focus:border-[#9333EA] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Payment Method Selection */}
                <div className="space-y-3 pt-2 border-t border-[#F4ECF8]">
                  <div className="text-xs font-bold uppercase tracking-wide text-[#4A3B59]">
                    Select Payment Method
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('COD');
                        setOrderError('');
                      }}
                      className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                        paymentMethod === 'COD'
                          ? 'border-[#7E22CE] bg-[#FAF5FF] ring-1 ring-[#7E22CE]'
                          : 'border-[#E6D9EE] bg-white hover:border-[#C084FC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#1F122B]">
                          Cash on Delivery (COD)
                        </span>
                        <Truck className="w-4 h-4 text-[#7E22CE]" />
                      </div>
                      <p className="text-xs text-[#6B5B7B] mt-1">
                        Pay when your order arrives.{' '}
                        <strong
                          className={
                            hasActiveSubscription ? 'text-[#15803D]' : 'text-[#B45309]'
                          }
                        >
                          {hasActiveSubscription
                            ? '₹0 Free Delivery Subscription Applied'
                            : `+ ₹${COD_DELIVERY_CHARGE_PER_ITEM}/item delivery fee`}
                        </strong>
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('UPI');
                        setOrderError('');
                      }}
                      className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                        paymentMethod === 'UPI'
                          ? 'border-[#7E22CE] bg-[#FAF5FF] ring-1 ring-[#7E22CE]'
                          : 'border-[#E6D9EE] bg-white hover:border-[#C084FC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#1F122B]">
                          Online Payment (UPI)
                        </span>
                        <CreditCard className="w-4 h-4 text-[#DB2777]" />
                      </div>
                      <p className="text-xs text-[#6B5B7B] mt-1">
                        Pay via UPI &amp; upload screenshot.{' '}
                        <strong className="text-[#15803D]">
                          ₹0 delivery fee
                        </strong>
                      </p>
                    </button>
                  </div>

                  {paymentMethod === 'UPI' && (
                    <div className="rounded-2xl border border-[#E9D5FF] bg-[#FDF9FF] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[#7E22CE] bg-white border border-[#E6D9EE] rounded-md px-2 py-0.5">
                            <span>
                              {selectedEffectivePayment.source === 'product'
                                ? 'Product Custom Payment'
                                : selectedEffectivePayment.source === 'seller'
                                  ? 'Seller Payment'
                                  : 'Store Payment'}
                            </span>
                            <span>·</span>
                            <span>{selectedEffectivePayment.recipientName}</span>
                          </div>
                          <div className="text-[11px] font-semibold text-[#6B5B7B] pt-1">
                            Pay {formatCurrency(checkoutSubtotal, sym)}
                            {selectedEffectivePayment.upiId
                              ? ' to UPI ID:'
                              : ' via Bank / QR Details:'}
                          </div>
                          {selectedEffectivePayment.upiId && (
                            <div className="font-mono-num text-base font-bold text-[#6D28D9] select-all">
                              {selectedEffectivePayment.upiId}
                            </div>
                          )}
                          {selectedEffectivePayment.upiNumber && (
                            <div className="text-[11px] font-mono-num text-[#4A3B59]">
                              UPI Number:{' '}
                              <strong>{selectedEffectivePayment.upiNumber}</strong>
                            </div>
                          )}
                        </div>

                        {selectedEffectivePayment.upiId && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyUpi(selectedEffectivePayment.upiId)
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8B4FE] bg-white px-3 py-1.5 text-xs font-semibold text-[#7E22CE] hover:bg-[#FAF5FF] cursor-pointer whitespace-nowrap"
                            >
                              {upiCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[#15803D]" />
                                  <span className="text-[#15803D]">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy UPI ID</span>
                                </>
                              )}
                            </button>

                            {upiDeepLink && (
                              <a
                                href={upiDeepLink}
                                className="inline-flex items-center gap-1 rounded-xl bg-[#7E22CE] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap"
                              >
                                <span>Pay App</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>

                      {(selectedEffectivePayment.bankAccountNo ||
                        selectedEffectivePayment.bankAccountName ||
                        selectedEffectivePayment.bankName ||
                        selectedEffectivePayment.bankIfscBranch ||
                        selectedEffectivePayment.qrDataUrl) && (
                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-start pt-2 border-t border-[#EFE2F5]">
                          {(selectedEffectivePayment.bankAccountNo ||
                            selectedEffectivePayment.bankAccountName ||
                            selectedEffectivePayment.bankName ||
                            selectedEffectivePayment.bankIfscBranch) && (
                            <div className="rounded-xl border border-[#EFE2F5] bg-white p-2.5 text-[11px] text-[#4A3B59] space-y-0.5">
                              <div className="font-bold text-[#1F122B]">
                                Bank Transfer Details
                              </div>
                              {selectedEffectivePayment.bankAccountName && (
                                <div>
                                  Holder:{' '}
                                  <strong>
                                    {selectedEffectivePayment.bankAccountName}
                                  </strong>
                                </div>
                              )}
                              {selectedEffectivePayment.bankName && (
                                <div>
                                  Bank:{' '}
                                  <strong>
                                    {selectedEffectivePayment.bankName}
                                  </strong>
                                </div>
                              )}
                              {selectedEffectivePayment.bankAccountNo && (
                                <div className="font-mono-num">
                                  A/C:{' '}
                                  <strong>
                                    {selectedEffectivePayment.bankAccountNo}
                                  </strong>
                                </div>
                              )}
                              {selectedEffectivePayment.bankIfscBranch && (
                                <div className="font-mono-num">
                                  IFSC / Branch:{' '}
                                  <strong>
                                    {selectedEffectivePayment.bankIfscBranch}
                                  </strong>
                                </div>
                              )}
                            </div>
                          )}

                          {selectedEffectivePayment.qrDataUrl && (
                            <div className="rounded-xl border border-[#EFE2F5] bg-white p-2 text-center overflow-hidden max-w-full">
                              <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[#6D28D9] mb-1">
                                <QrCode className="w-3 h-3" />
                                <span>Scan QR</span>
                              </div>
                              <img
                                src={getOptimizedMediaUrl(
                                  selectedEffectivePayment.qrDataUrl,
                                  'image'
                                )}
                                alt="Payment QR Code"
                                referrerPolicy="no-referrer"
                                className="w-28 h-28 max-w-full object-contain rounded-lg mx-auto block"
                              />
                            </div>
                          )}
                        </div>
                      )}

                      <div className="pt-2 border-t border-[#EFE2F5] space-y-2">
                        <div className="text-xs font-semibold text-[#4A3B59]">
                          Upload Payment Screenshot{' '}
                          <span className="text-[#DB2777]">*</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8B4FE] bg-white px-3.5 py-2 text-xs font-semibold text-[#6D28D9] hover:border-[#9333EA] cursor-pointer whitespace-nowrap">
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {uploadingScreenshot
                                ? `Uploading${uploadingScreenshotProgress !== null ? ` ${uploadingScreenshotProgress}%` : ''}...`
                                : upiScreenshotDataUrl
                                  ? 'Change Screenshot'
                                  : 'Upload Screenshot'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingScreenshot}
                              onChange={handleUploadUpiScreenshot}
                              className="sr-only"
                            />
                          </label>

                          {upiScreenshotDataUrl && (
                            <div className="flex items-center gap-2">
                              <img
                                src={getOptimizedMediaUrl(upiScreenshotDataUrl, 'image')}
                                alt="Uploaded UPI payment screenshot"
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 max-w-full rounded-lg object-cover border border-[#D8B4FE] shrink-0 block"
                              />
                              <span className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1">
                                <ImageIcon className="w-3.5 h-3.5" />
                                Attached
                              </span>
                              <button
                                type="button"
                                onClick={() => setUpiScreenshotDataUrl('')}
                                className="text-xs font-semibold text-[#BE123C] cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                          <span className="text-[11px] text-[#6B5B7B]">
                            Saved to Cloudinary
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </form>
            )}

            {/* STEP 3: ORDER PLACED CONFIRMATION */}
            {modalStep === 'success' && placedOrder && (
              <div className="p-6 sm:p-8 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>

                <div className="space-y-1">
                  <h3 className="font-display-serif text-2xl font-bold text-[#1F122B]">
                    Order Placed!
                  </h3>
                  <p className="text-xs sm:text-sm text-[#6B5B7B]">
                    Order{' '}
                    <strong className="font-mono-num text-[#6D28D9]">
                      {placedOrder.orderNumber}
                    </strong>{' '}
                    has been saved to your account.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EFE2F5] bg-[#FDF9FC] p-4 text-left text-xs space-y-1.5 max-w-md mx-auto">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6B5B7B]">Item</span>
                    <span className="font-bold text-[#1F122B]">
                      {placedOrder.productName} × {placedOrder.quantity}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6B5B7B] inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      Order Date
                    </span>
                    <span className="font-mono-num font-semibold text-[#1F122B]">
                      {placedOrder.orderDate ||
                        placedOrder.createdAt.slice(0, 10)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6B5B7B] inline-flex items-center gap-1">
                      <Truck className="w-3 h-3" />
                      Est. Delivery
                    </span>
                    <span className="font-mono-num font-bold text-[#15803D]">
                      {placedOrder.estimatedDeliveryDate || 'Within 5 days'}
                    </span>
                  </div>
                  {(placedOrder.deliveryCharge || 0) > 0 && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[#6B5B7B]">COD Delivery Fee</span>
                      <span className="font-mono-num font-semibold text-[#B45309]">
                        + {formatCurrency(placedOrder.deliveryCharge || 0, sym)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6B5B7B]">Total Payable</span>
                    <span className="font-mono-num font-bold text-[#7E22CE]">
                      {formatCurrency(placedOrder.totalAmount, sym)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6B5B7B]">Payment</span>
                    <span className="font-semibold text-[#1F122B]">
                      {placedOrder.paymentMethod === 'UPI'
                        ? 'Online Payment (UPI)'
                        : 'Cash on Delivery (COD)'}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2 pt-1 border-t border-[#F4ECF8]">
                    <span className="text-[#6B5B7B] inline-flex items-center gap-1 shrink-0">
                      <MapPin className="w-3 h-3" />
                      Address
                    </span>
                    <span className="text-right text-[#1F122B]">
                      {[
                        placedOrder.customerAddress,
                        placedOrder.customerCity,
                        placedOrder.customerPinCode,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#6B5B7B] max-w-md mx-auto">
                  Once confirmed by our team, your official bill/invoice will appear automatically in your Account &rarr; Bills tab.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      closeProductModal();
                      setAccountTab('orders');
                      setPortalView('account');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>View My Orders &amp; Bills</span>
                  </button>
                  <button
                    type="button"
                    onClick={closeProductModal}
                    className="rounded-xl border border-[#E6D9EE] bg-white px-5 py-2.5 text-xs font-semibold text-[#4A3B59] hover:border-[#9333EA] cursor-pointer"
                  >
                    Continue Shopping
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>

          {/* Sticky Bottom Action Bar on Product Details View */}
          {modalStep === 'detail' && (
            <div className="shrink-0 sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#EFE2F5] shadow-[0_-4px_20px_rgba(31,18,43,0.08)] px-3 sm:px-6 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <div className="max-w-5xl mx-auto grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={addingToCart}
                  onClick={() =>
                    handleAddToCartAction(selectedProduct, parsedQty, {
                      selectedSize:
                        selectedVariantSize ||
                        parseProductVariantOptions(
                          selectedProduct.size,
                          selectedProduct.category
                        )[0] ||
                        selectedProduct.size,
                      selectedImageUrl:
                        selectedProductImageUrl ||
                        selectedProduct.imageDataUrls[0] ||
                        selectedProduct.imageDataUrl ||
                        '',
                      redirectToCart: true,
                    })
                  }
                  className="w-full min-w-0 h-12 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl border-2 border-[#7E22CE] bg-white px-2.5 sm:px-4 text-xs sm:text-sm font-bold text-[#6D28D9] hover:bg-[#FAF5FF] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                >
                  <ShoppingCart className="w-4 h-4 shrink-0" />
                  <span className="truncate">{addingToCart ? 'Adding...' : 'Add to Cart'}</span>
                </button>

                {isBangladesh ? (
                  <a
                    href={buildBangladeshWhatsAppOrderUrl({
                      whatsappNumber: bdConfig.whatsappNumber,
                      inrToBdtRate: bdtRate,
                      items: [
                        {
                          id: selectedProduct.id,
                          productId:
                            selectedProduct.catalogProductId || selectedProduct.id,
                          name: selectedProduct.name,
                          priceInr: selectedProduct.price,
                          quantity: parsedQty,
                          selectedVariant:
                            selectedVariantSize || selectedProduct.size,
                          color: selectedProduct.color,
                          sellerId: selectedProduct.sellerId,
                          sellerName: selectedProduct.sellerName,
                        },
                      ],
                      customer: loggedInCustomer,
                      productUrl: `${window.location.origin}${buildProductPath(selectedProduct)}`,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-w-0 h-12 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#15803D] px-2.5 sm:px-4 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span className="truncate">Order on WhatsApp</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={openCheckoutStep}
                    className="w-full min-w-0 h-12 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-2.5 sm:px-4 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4 shrink-0" />
                    <span className="truncate">Buy Now</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Sticky Bottom Continue Bar on Select Delivery Address Step */}
          {modalStep === 'address' && (
            <div className="shrink-0 sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#EFE2F5] shadow-[0_-4px_20px_rgba(31,18,43,0.08)] px-3 sm:px-6 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-[#6B5B7B]">Price</div>
                  <div className="font-mono-num text-base font-bold text-[#7E22CE]">
                    {formatCurrency(checkoutSubtotal, sym)}
                  </div>
                </div>
                <button
                  type="submit"
                  form="buy-now-address-form"
                  disabled={savingAddressContinue}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-6 h-12 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {savingAddressContinue ? 'Saving...' : 'Continue'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Sticky Bottom Place Order Bar on Checkout Step */}
          {modalStep === 'checkout' && (
            <div className="shrink-0 sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#EFE2F5] shadow-[0_-4px_20px_rgba(31,18,43,0.08)] px-3 sm:px-6 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-[#6B5B7B]">Total</div>
                  <div className="font-mono-num text-base font-bold text-[#7E22CE]">
                    {formatCurrency(checkoutTotal, sym)}
                  </div>
                </div>
                <button
                  type="submit"
                  form="direct-order-checkout-form"
                  disabled={orderSubmitting || uploadingScreenshot}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-6 h-12 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {orderSubmitting
                      ? 'Placing Order...'
                      : `Place Order (${formatCurrency(checkoutTotal, sym)})`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Menu Sheet Drawer (Seller Hub, Help Center, Refer & Earn) */}
      {menuSheetOpen && (
        <div
          className="no-print fixed inset-0 z-[45] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Store Menu"
          onClick={() =>
            popCustomerOverlayOrReset(
              prevCustomerSnapRef.current.activeSheet === 'menu',
              () => setMenuSheetOpen(false)
            )
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#EFE2F5] bg-white shadow-2xl p-4 pb-24 sm:p-5 space-y-2"
          >
            <div className="w-10 h-1 rounded-full bg-[#D6C9E0] mx-auto mb-2 sm:hidden" />
            <div className="flex items-center justify-between px-1 pb-2 border-b border-[#F4ECF8]">
              <h2 className="font-display-serif text-base font-bold text-[#1F122B]">
                Menu
              </h2>
              <button
                type="button"
                onClick={() =>
                  popCustomerOverlayOrReset(
                    prevCustomerSnapRef.current.activeSheet === 'menu',
                    () => setMenuSheetOpen(false)
                  )
                }
                aria-label="Close menu"
                className="p-1.5 rounded-full text-[#6B5B7B] hover:bg-[#FAF5FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setMenuSheetOpen(false);
                setPortalView('seller-hub');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition-colors cursor-pointer ${
                portalView === 'seller-hub'
                  ? 'bg-[#FAF5FF] text-[#6D28D9]'
                  : 'hover:bg-[#FDF8FC] text-[#1F122B]'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FDF2F8] text-[#DB2777] flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold">Seller Hub</div>
                  <div className="text-[11px] text-[#6B5B7B]">
                    Become a seller or manage your storefront products
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8E7C9E]" />
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuSheetOpen(false);
                setTrackOrderOpen(true);
              }}
              className="w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition-colors cursor-pointer hover:bg-[#FDF8FC] text-[#1F122B]"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FAF5FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <PackageSearch className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold">Track Order</div>
                  <div className="text-[11px] text-[#6B5B7B]">
                    Check live order status, courier & tracking ID
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8E7C9E]" />
            </button>

            <button
              type="button"
              onClick={handleLaunchGgMessage}
              className={`w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition-colors cursor-pointer ${
                portalView === 'gg-message'
                  ? 'bg-[#FAF5FF] text-[#6D28D9]'
                  : 'hover:bg-[#FDF8FC] text-[#1F122B]'
              }`}
            >
              <div className="flex items-center gap-3">
                <img
                  src="/gg-message-logo.png"
                  alt="GG MESSAGE"
                  className="w-10 h-10 rounded-xl object-cover border border-[#E9D5FF] bg-white shrink-0"
                />
                <div>
                  <div className="text-sm font-bold">GG MESSAGE</div>
                  <div className="text-[11px] text-[#6B5B7B]">
                    Customer chat, photo/video sharing & voice/video calls
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8E7C9E]" />
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuSheetOpen(false);
                setPortalView('help-center');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition-colors cursor-pointer ${
                portalView === 'help-center'
                  ? 'bg-[#FAF5FF] text-[#6D28D9]'
                  : 'hover:bg-[#FDF8FC] text-[#1F122B]'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] text-[#7E22CE] flex items-center justify-center shrink-0">
                  <LifeBuoy className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold">Help Center</div>
                  <div className="text-[11px] text-[#6B5B7B]">
                    Chat with customer support & track inquiries
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8E7C9E]" />
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuSheetOpen(false);
                setPortalView('refer-earn');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition-colors cursor-pointer ${
                portalView === 'refer-earn'
                  ? 'bg-[#FAF5FF] text-[#6D28D9]'
                  : 'hover:bg-[#FDF8FC] text-[#1F122B]'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F0FDF4] text-[#15803D] flex items-center justify-center shrink-0">
                  <Gift className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold">Refer & Earn</div>
                  <div className="text-[11px] text-[#6B5B7B]">
                    Share your personal referral code and earn rewards
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8E7C9E]" />
            </button>

            <PWAInstallButton
              variant="menu-card"
              onActionComplete={() => setMenuSheetOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Categories Sheet Drawer */}
      {categoriesSheetOpen && (
        <div
          className="no-print fixed inset-0 z-[45] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Product Categories"
          onClick={() =>
            popCustomerOverlayOrReset(
              prevCustomerSnapRef.current.activeSheet === 'categories',
              () => setCategoriesSheetOpen(false)
            )
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-[#EFE2F5] bg-white shadow-2xl p-4 pb-24 sm:p-5 space-y-3 max-h-[82vh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-[#D6C9E0] mx-auto sm:hidden" />
            <div className="flex items-center justify-between px-1 pb-2 border-b border-[#F4ECF8]">
              <h2 className="font-display-serif text-base font-bold text-[#1F122B]">
                Product Categories
              </h2>
              <button
                type="button"
                onClick={() =>
                  popCustomerOverlayOrReset(
                    prevCustomerSnapRef.current.activeSheet === 'categories',
                    () => setCategoriesSheetOpen(false)
                  )
                }
                aria-label="Close categories"
                className="p-1.5 rounded-full text-[#6B5B7B] hover:bg-[#FAF5FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCategoriesSheetOpen(false);
                  handleSelectShoppingCategory('ALL');
                  scrollToCategoriesSection();
                }}
                className={`min-h-[48px] rounded-2xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                  shoppingCategory === 'ALL'
                    ? 'border-[#7E22CE] bg-[#FAF5FF] text-[#6D28D9]'
                    : 'border-[#EFE2F5] bg-[#FDFBFE] text-[#1F122B] hover:border-[#9333EA]'
                }`}
              >
                <span className="text-xs font-bold truncate">All Categories</span>
                <span className="text-[11px] font-mono-num text-[#6B5B7B]">
                  {shoppingItems.length}
                </span>
              </button>

              {storefrontCategoryOptions.map((cat) => {
                const count = shoppingItems.filter((i) => i.category === cat).length;
                const isSelected = shoppingCategory === cat;
                const subs = getSubCategoriesForCategory(cat);
                return (
                  <React.Fragment key={cat}>
                    <button
                      type="button"
                      onClick={() => {
                        setCategoriesSheetOpen(false);
                        handleSelectShoppingCategory(cat, 'ALL', true);
                        scrollToCategoriesSection();
                      }}
                      className={`min-h-[48px] rounded-2xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'border-[#DB2777] bg-[#FDF2F8] text-[#DB2777]'
                          : 'border-[#EFE2F5] bg-[#FDFBFE] text-[#1F122B] hover:border-[#DB2777]'
                      }`}
                    >
                      <span className="text-xs font-bold truncate">{cat}</span>
                      <span className="text-[11px] font-mono-num text-[#6B5B7B]">
                        {count}
                      </span>
                    </button>
                    {isSelected && subs.length > 0 && (
                      <div className="col-span-2 rounded-2xl border border-[#FBCFE8] bg-[#FDF9FC] p-2.5 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCategoriesSheetOpen(false);
                            handleSelectShoppingCategory(cat, 'ALL', false);
                            scrollToCategoriesSection();
                          }}
                          className={`rounded-xl px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                            shoppingSubCategory === 'ALL'
                              ? 'border-[#7E22CE] bg-[#7E22CE] text-white'
                              : 'border-[#EFE2F5] bg-white text-[#4A3B59]'
                          }`}
                        >
                          All {cat}
                        </button>
                        {subs.map((sub) => (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => {
                              setCategoriesSheetOpen(false);
                              handleSelectShoppingCategory(cat, sub, false);
                              scrollToCategoriesSection();
                            }}
                            className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                              shoppingSubCategory === sub
                                ? 'border-[#DB2777] bg-[#DB2777] text-white'
                                : 'border-[#EFE2F5] bg-white text-[#4A3B59]'
                            }`}
                          >
                            {sub}
                          </button>
                        ))}
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Sort Sheet Drawer */}
      {sortSheetOpen && (
        <div
          className="no-print fixed inset-0 z-[45] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Sort Products"
          onClick={() =>
            popCustomerOverlayOrReset(
              prevCustomerSnapRef.current.activeSheet === 'sort',
              () => setSortSheetOpen(false)
            )
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#EFE2F5] bg-white shadow-2xl p-4 pb-24 sm:p-5 space-y-2"
          >
            <div className="w-10 h-1 rounded-full bg-[#D6C9E0] mx-auto sm:hidden" />
            <div className="flex items-center justify-between px-1 pb-2 border-b border-[#F4ECF8]">
              <h2 className="font-display-serif text-base font-bold text-[#1F122B]">
                Sort By
              </h2>
              <button
                type="button"
                onClick={() =>
                  popCustomerOverlayOrReset(
                    prevCustomerSnapRef.current.activeSheet === 'sort',
                    () => setSortSheetOpen(false)
                  )
                }
                aria-label="Close sort"
                className="p-1.5 rounded-full text-[#6B5B7B] hover:bg-[#FAF5FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {(
              [
                { id: 'featured', label: 'For You · Smart Mix' },
                { id: 'price_asc', label: 'Price: Low to High' },
                { id: 'price_desc', label: 'Price: High to Low' },
                { id: 'discount_desc', label: 'Highest Discount' },
                { id: 'rating_desc', label: 'Customer Rating' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSortBy(opt.id);
                  setSortSheetOpen(false);
                }}
                className={`w-full min-h-[46px] rounded-2xl px-3.5 py-2.5 text-left text-xs sm:text-sm font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                  sortBy === opt.id
                    ? 'bg-[#FAF5FF] text-[#7E22CE] border border-[#D8B4FE]'
                    : 'text-[#1F122B] hover:bg-[#FDF8FC] border border-transparent'
                }`}
              >
                <span>{opt.label}</span>
                {sortBy === opt.id && <Check className="w-4 h-4 text-[#7E22CE]" />}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Gender Sheet Drawer */}
      {genderSheetOpen && (
        <div
          className="no-print fixed inset-0 z-[45] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Filter by Gender"
          onClick={() =>
            popCustomerOverlayOrReset(
              prevCustomerSnapRef.current.activeSheet === 'gender',
              () => setGenderSheetOpen(false)
            )
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#EFE2F5] bg-white shadow-2xl p-4 pb-24 sm:p-5 space-y-2"
          >
            <div className="w-10 h-1 rounded-full bg-[#D6C9E0] mx-auto sm:hidden" />
            <div className="flex items-center justify-between px-1 pb-2 border-b border-[#F4ECF8]">
              <h2 className="font-display-serif text-base font-bold text-[#1F122B]">
                Gender
              </h2>
              <button
                type="button"
                onClick={() =>
                  popCustomerOverlayOrReset(
                    prevCustomerSnapRef.current.activeSheet === 'gender',
                    () => setGenderSheetOpen(false)
                  )
                }
                aria-label="Close gender filter"
                className="p-1.5 rounded-full text-[#6B5B7B] hover:bg-[#FAF5FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {(
                [
                  { id: 'ALL', label: 'All Styles' },
                  { id: 'women', label: 'Women & Girls' },
                  { id: 'men', label: 'Men' },
                  { id: 'unisex', label: 'Unisex & Gifts' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setGenderFilter(opt.id);
                    setGenderSheetOpen(false);
                  }}
                  className={`min-h-[48px] rounded-2xl border px-3.5 py-2.5 text-xs font-bold flex items-center justify-between cursor-pointer transition-colors ${
                    genderFilter === opt.id
                      ? 'border-[#DB2777] bg-[#FDF2F8] text-[#DB2777]'
                      : 'border-[#EFE2F5] bg-[#FDFBFE] text-[#1F122B] hover:border-[#9333EA]'
                  }`}
                >
                  <span>{opt.label}</span>
                  {genderFilter === opt.id && <Check className="w-4 h-4" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Filters Sheet Drawer */}
      {filtersSheetOpen && (
        <div
          className="no-print fixed inset-0 z-[45] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Product Filters"
          onClick={() =>
            popCustomerOverlayOrReset(
              prevCustomerSnapRef.current.activeSheet === 'filters',
              () => setFiltersSheetOpen(false)
            )
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-[#EFE2F5] bg-white shadow-2xl p-4 pb-24 sm:p-5 space-y-4 max-h-[84vh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-[#D6C9E0] mx-auto sm:hidden" />
            <div className="flex items-center justify-between px-1 pb-2 border-b border-[#F4ECF8]">
              <h2 className="font-display-serif text-base font-bold text-[#1F122B]">
                Filters
              </h2>
              <button
                type="button"
                onClick={() =>
                  popCustomerOverlayOrReset(
                    prevCustomerSnapRef.current.activeSheet === 'filters',
                    () => setFiltersSheetOpen(false)
                  )
                }
                aria-label="Close filters"
                className="p-1.5 rounded-full text-[#6B5B7B] hover:bg-[#FAF5FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-[#4A3B59]">Price Range</div>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'ALL', label: 'Any Price' },
                    { id: 'under_299', label: `Under ${sym}299` },
                    { id: '300_599', label: `${sym}300 – ${sym}599` },
                    { id: '600_999', label: `${sym}600 – ${sym}999` },
                    { id: '1000_plus', label: `${sym}1,000+` },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPriceRangeFilter(p.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      priceRangeFilter === p.id
                        ? 'border-[#7E22CE] bg-[#7E22CE] text-white'
                        : 'border-[#E6D9EE] bg-[#FDFBFE] text-[#4A3B59]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-[#4A3B59]">Minimum Discount</div>
              <div className="flex flex-wrap gap-2">
                {[0, 10, 25, 40].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setMinDiscountFilter(pct)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      minDiscountFilter === pct
                        ? 'border-[#DB2777] bg-[#DB2777] text-white'
                        : 'border-[#E6D9EE] bg-[#FDFBFE] text-[#4A3B59]'
                    }`}
                  >
                    {pct === 0 ? 'Any Discount' : `${pct}%+ OFF`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-[#4A3B59]">Customer Rating</div>
              <div className="flex flex-wrap gap-2">
                {[0, 3, 4].map((stars) => (
                  <button
                    key={stars}
                    type="button"
                    onClick={() => setMinRatingFilter(stars)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      minRatingFilter === stars
                        ? 'border-[#7E22CE] bg-[#7E22CE] text-white'
                        : 'border-[#E6D9EE] bg-[#FDFBFE] text-[#4A3B59]'
                    }`}
                  >
                    {stars === 0 ? 'All Ratings' : `${stars}★ & above`}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between rounded-2xl border border-[#EFE2F5] bg-[#FDFBFE] px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-semibold text-[#1F122B]">
                In Stock Items Only
              </span>
              <input
                type="checkbox"
                checked={inStockOnlyFilter}
                onChange={(e) => setInStockOnlyFilter(e.target.checked)}
                className="w-4 h-4 accent-[#7E22CE]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#F4ECF8]">
              <button
                type="button"
                onClick={resetAllShoppingFilters}
                className="rounded-xl border border-[#E6D9EE] bg-white py-2.5 text-xs font-bold text-[#5B4B6B] cursor-pointer"
              >
                Clear All
              </button>
              <button
                type="button"
                onClick={() => setFiltersSheetOpen(false)}
                className="rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                Done ({filteredShoppingItems.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed 5-Tab Bottom Navigation Bar (omitted in standalone GG MESSAGE host mode) */}
      {!standaloneMessengerOnly && (
        <nav
          aria-label="Primary Customer Navigation"
          className="no-print fixed bottom-0 left-0 right-0 z-40 w-full max-w-full overflow-x-hidden bg-white/95 backdrop-blur-md border-t border-[#EFE2F5] shadow-[0_-4px_20px_rgba(31,18,43,0.06)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="w-full max-w-6xl mx-auto grid grid-cols-5 items-center h-16">
            {/* 1. Menu */}
            <button
              type="button"
              onClick={() => {
                setCategoriesSheetOpen(false);
                setMenuSheetOpen((prev) => !prev);
              }}
              className={`min-w-0 h-full px-1 overflow-hidden flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                menuSheetOpen ||
                portalView === 'seller-hub' ||
                portalView === 'help-center' ||
                portalView === 'refer-earn' ||
                portalView === 'gg-message'
                  ? 'text-[#7E22CE]'
                  : 'text-[#5B4B6B] hover:text-[#1F122B]'
              }`}
            >
              <Menu className="w-5 h-5 shrink-0" />
              <span className="whitespace-nowrap truncate max-w-full">Menu</span>
            </button>

            {/* 2. Home */}
            <button
              type="button"
              onClick={() => {
                setMenuSheetOpen(false);
                setCategoriesSheetOpen(false);
                setPortalView('shop');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`min-w-0 h-full px-1 overflow-hidden flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                portalView === 'shop' && !menuSheetOpen && !categoriesSheetOpen
                  ? 'text-[#DB2777]'
                  : 'text-[#5B4B6B] hover:text-[#1F122B]'
              }`}
            >
              <Home className="w-5 h-5 shrink-0" />
              <span className="whitespace-nowrap truncate max-w-full">Home</span>
            </button>

            {/* 3. Categories */}
            <button
              type="button"
              onClick={() => {
                setMenuSheetOpen(false);
                setCategoriesSheetOpen((prev) => !prev);
                scrollToCategoriesSection();
              }}
              className={`min-w-0 h-full px-1 overflow-hidden flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                categoriesSheetOpen
                  ? 'text-[#DB2777]'
                  : 'text-[#5B4B6B] hover:text-[#1F122B]'
              }`}
            >
              <LayoutGrid className="w-5 h-5 shrink-0" />
              <span className="whitespace-nowrap truncate max-w-full">Categories</span>
            </button>

            {/* 4. Cart */}
            <button
              type="button"
              onClick={() => {
                setMenuSheetOpen(false);
                setCategoriesSheetOpen(false);
                handleOpenAccount('cart');
              }}
              className={`min-w-0 relative h-full px-1 overflow-hidden flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                portalView === 'account' && accountTab === 'cart'
                  ? 'text-[#DB2777]'
                  : 'text-[#5B4B6B] hover:text-[#1F122B]'
              }`}
            >
              <div className="relative">
                <ShoppingCart className="w-5 h-5 shrink-0" />
                {cartItemCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#DB2777] text-white text-[9px] font-mono-num font-bold flex items-center justify-center">
                    {cartItemCount > 99 ? '99+' : cartItemCount}
                  </span>
                )}
              </div>
              <span className="whitespace-nowrap truncate max-w-full">Cart</span>
            </button>

            {/* 5. My Orders */}
            <button
              type="button"
              onClick={() => {
                setMenuSheetOpen(false);
                setCategoriesSheetOpen(false);
                handleOpenAccount('orders');
              }}
              className={`min-w-0 h-full px-1 overflow-hidden flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                portalView === 'account' &&
                (accountTab === 'orders' || accountTab === 'bills')
                  ? 'text-[#7E22CE]'
                  : 'text-[#5B4B6B] hover:text-[#1F122B]'
              }`}
            >
              <Package className="w-5 h-5 shrink-0" />
              <span className="whitespace-nowrap truncate max-w-full">My Orders</span>
            </button>
          </div>
        </nav>
      )}

      {/* Customer Google & Phone/Password Sign-In Modal */}
      <CustomerAuthModal
        open={authModalOpen}
        bangladeshModeEnabled={bdFeatureEnabled}
        noticeBanner={authNotice}
        initialMode={authModalMode}
        initialOnboardingUser={pendingOnboardingUser}
        allowGuestMode={
          standaloneMessengerOnly ||
          portalView === 'gg-message' ||
          (pendingAction?.type === 'portal' &&
            pendingAction.view === 'gg-message')
        }
        onClose={() =>
          popCustomerOverlayOrReset(
            prevCustomerSnapRef.current.authModalOpen,
            () => {
              setAuthModalOpen(false);
              setPendingAction(null);
              setPendingOnboardingUser(null);
              setAuthNotice('');
            }
          )
        }
        onSuccess={handleCustomerAuthSuccess}
      />

      {/* ₹99 Free Delivery Subscription Checkout Modal (Online Only) */}
      <SubscriptionPurchaseModal
        open={subscriptionModalOpen}
        client={loggedInCustomer}
        settings={settings}
        paymentSettings={paymentSettings}
        onClose={() => setSubscriptionModalOpen(false)}
        onSuccess={(created) => {
          setSubscriptionModalOpen(false);
          onSubscriptionCreated?.(created);
          triggerStoreNotice(
            '₹99 Subscription request submitted! Admin approval will start your 28-day pass.'
          );
        }}
      />

      {/* Customer Storefront Order Lookup & Tracking Modal */}
      <TrackOrderModal
        open={trackOrderOpen}
        onClose={() => setTrackOrderOpen(false)}
        currencySymbol={sym}
        defaultPhone={loggedInCustomer?.mobile || ''}
      />

      {/* GG AI Voice Shopping Assistant Modal */}
      <GgAiAssistantModal
        open={ggAiModalOpen}
        onClose={() => {
          setGgAiModalOpen(false);
          setGgAiMinimized(false);
        }}
        minimized={ggAiMinimized}
        onMinimizedChange={setGgAiMinimized}
        screenContext={ggScreenContext}
        catalogItems={shoppingItems}
        currencySymbol={sym}
        isBangladesh={isBangladesh}
        bdtRate={bdtRate}
        onSelectProduct={(item) => openProductDetail(item)}
        onApplySearchFilters={({
          action,
          searchQuery: voiceSearchQuery,
          category,
          gender,
          priceRange,
        }) => {
          if (action === 'reset') {
            resetAllShoppingFilters();
            setSectionTab('all');
            setPortalView('shop');
            return;
          }
          if (action === 'offers') {
            resetAllShoppingFilters();
            setSectionTab('discount');
            setPortalView('shop');
            return;
          }
          if (action === 'cart') {
            handleOpenAccount('cart');
            return;
          }
          if (action === 'orders') {
            handleOpenAccount('orders');
            return;
          }
          clearVisualSearch();
          if (sectionTab === 'discount') {
            setSectionTab('all');
          }
          setPortalView('shop');
          setSearchQuery(voiceSearchQuery);
          if (category) {
            const matchedOpt = storefrontCategoryOptions.find(
              (opt) => opt.toLowerCase() === category.toLowerCase()
            );
            setShoppingCategory(matchedOpt || 'ALL');
          } else {
            setShoppingCategory('ALL');
          }
          setShoppingSubCategory('ALL');
          setSubCategoryMenuOpen(false);
          setGenderFilter(gender || 'ALL');
          setPriceRangeFilter(priceRange || 'ALL');
        }}
      />

      {/* Share Product Link & All Image URLs Fallback Modal */}
      {shareImagesModal && (
        <div
          className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShareImagesModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E6D9EE] bg-white p-4 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display-serif text-base font-bold text-[#1F122B] truncate">
                  Share Product & Images
                </h3>
                <p className="text-xs text-[#6B5B7B] truncate">
                  {shareImagesModal.productName} ({shareImagesModal.imageUrls.length}{' '}
                  {shareImagesModal.imageUrls.length === 1 ? 'image' : 'images'})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareImagesModal(null)}
                aria-label="Close"
                className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-[#E6D9EE] text-[#4A3B59] hover:bg-[#FAF5FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-[#EFE2F5] bg-[#FDFBFE] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#6D28D9]">
                  Product Link
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(shareImagesModal.shareUrl)
                      .then(() => triggerStoreNotice('Product link copied!'));
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6D9EE] bg-white px-2 py-1 text-[11px] font-semibold text-[#6D28D9] hover:bg-[#FAF5FF] cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy Link
                </button>
              </div>
              <div className="text-[11px] text-[#4A3B59] break-all select-all">
                {shareImagesModal.shareUrl}
              </div>
            </div>

            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
              {shareImagesModal.imageUrls.map((imgUrl, idx) => (
                <div
                  key={`${imgUrl}-${idx}`}
                  className="flex items-center gap-2.5 rounded-xl border border-[#EFE2F5] bg-white p-2"
                >
                  <img
                    {...getStorefrontImageProps(
                      shareImagesModal.product || {
                        name: shareImagesModal.productName,
                        images: shareImagesModal.imageUrls,
                      },
                      getOptimizedMediaUrl(imgUrl, 'image'),
                      idx,
                      shareImagesModal.imageUrls.length
                    )}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-lg object-cover border border-[#EFE2F5] shrink-0"
                  />
                  <div className="min-w-0 flex-1 text-[11px] text-[#4A3B59] truncate select-all">
                    {imgUrl}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard
                        ?.writeText(imgUrl)
                        .then(() => triggerStoreNotice(`Image ${idx + 1} URL copied!`));
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E6D9EE] bg-[#FDFBFE] px-2 py-1 text-[11px] font-semibold text-[#DB2777] hover:bg-[#FDF2F8] shrink-0 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const allPayload = [
                  shareImagesModal.productName,
                  `Product Link: ${shareImagesModal.shareUrl}`,
                  '',
                  ...shareImagesModal.imageUrls.map((u, i) => `${i + 1}. ${u}`),
                ].join('\n');
                void navigator.clipboard
                  ?.writeText(allPayload)
                  .then(() => triggerStoreNotice('Link & all image URLs copied!'));
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#DB2777] to-[#7E22CE] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Link & All {shareImagesModal.imageUrls.length} Image URLs
            </button>
          </div>
        </div>
      )}

      {/* High-Priority Full-Screen Incoming Call Modal across the entire Storefront (z-index 10020) */}
      {typeof document !== 'undefined' &&
        portalView !== 'gg-message' &&
        activeGlobalIncomingCall &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Incoming GG MESSAGE Call"
            className="no-print fixed inset-0 z-[10020] flex items-center justify-center bg-[#0F172A]/85 backdrop-blur-md p-4"
          >
            <div className="w-full max-w-sm rounded-3xl border border-[#EFE2F5] bg-white p-6 text-center shadow-2xl space-y-5">
              <div className="flex flex-col items-center space-y-3">
                <div className="flex items-center gap-2">
                  <img
                    src="/gg-message-logo.png"
                    alt="GG MESSAGE"
                    className="w-6 h-6 rounded-full object-cover border border-[#0F4C5C]/20 bg-white"
                  />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F4C5C]">
                    GG MESSAGE
                  </span>
                </div>

                <div className="relative">
                  <div className="absolute -inset-2.5 rounded-full bg-emerald-400/25 animate-ping pointer-events-none" />
                  <CustomerAvatar
                    photoDataUrl={activeGlobalIncomingCall.callerAvatar}
                    name={activeGlobalIncomingCall.callerName}
                    size={84}
                  />
                  <span className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#0F4C5C] text-white flex items-center justify-center shadow-sm">
                    {activeGlobalIncomingCall.mode === 'video' ? (
                      <Video className="w-4 h-4" />
                    ) : (
                      <PhoneIncoming className="w-4 h-4" />
                    )}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-bold text-[#1F122B]">
                    {activeGlobalIncomingCall.callerName}
                  </h3>
                  <p className="text-xs font-semibold text-[#0F4C5C] mt-0.5">
                    Incoming GG MESSAGE{' '}
                    {activeGlobalIncomingCall.mode === 'video'
                      ? 'Video Call'
                      : 'Audio Call'}
                    ...
                  </p>
                  <p className="text-[10px] text-[#6B5B7B] mt-1">
                    In-app ringtone alert (active while browser tab is open)
                  </p>
                </div>

                {ggStoreSoundsMuted ? (
                  <button
                    type="button"
                    onClick={() => {
                      setGgSoundsMuted(false);
                      setGgStoreSoundsMuted(false);
                      void unlockGgAudio().then((ok) => {
                        setGgStoreAudioUnlocked(ok);
                        if (ok && activeGlobalIncomingCall) {
                          startGgIncomingRingtone(activeGlobalIncomingCall.id);
                        }
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] px-3 py-1.5 text-[11px] font-bold text-[#BE123C] hover:bg-[#FFE4E6] cursor-pointer"
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Sounds Muted — Tap to Unmute</span>
                  </button>
                ) : (
                  !ggStoreAudioUnlocked && (
                    <button
                      type="button"
                      onClick={() => {
                        void unlockGgAudio().then((ok) => {
                          setGgStoreAudioUnlocked(ok);
                          if (ok && activeGlobalIncomingCall) {
                            startGgIncomingRingtone(activeGlobalIncomingCall.id);
                          }
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF5FF] border border-[#E9D5FF] px-3 py-1.5 text-[11px] font-bold text-[#6D28D9] hover:bg-[#F3E8FF] cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Tap for Ringtone Sound</span>
                    </button>
                  )
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const activeIncoming = activeGlobalIncomingCall;
                    stopGgIncomingRingtone(activeIncoming.id);
                    closeGgIncomingCallNotification(activeIncoming.id);
                    setDismissedIncomingCallIds((prev) =>
                      prev.includes(activeIncoming.id)
                        ? prev
                        : [...prev, activeIncoming.id]
                    );
                    void api.updateGgCallSession(activeIncoming.id, {
                      status: 'rejected',
                      endedAt: new Date().toISOString(),
                    });
                  }}
                  aria-label="Decline call"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-3.5 text-sm font-bold text-white hover:bg-rose-700 shadow-md cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const activeIncoming = activeGlobalIncomingCall;
                    stopGgIncomingRingtone(activeIncoming.id);
                    closeGgIncomingCallNotification(activeIncoming.id);
                    void unlockGgAudio();
                    setMenuSheetOpen(false);
                    setCategoriesSheetOpen(false);
                    setSortSheetOpen(false);
                    setGenderSheetOpen(false);
                    setFiltersSheetOpen(false);
                    setSelectedProduct(null);
                    setPendingAcceptCallId(activeIncoming.id);
                    setPortalView('gg-message');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  aria-label="Accept call"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-sm font-bold text-white hover:bg-emerald-700 shadow-md cursor-pointer"
                >
                  {activeGlobalIncomingCall.mode === 'video' ? (
                    <Video className="w-4 h-4" />
                  ) : (
                    <Phone className="w-4 h-4" />
                  )}
                  <span>Accept</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Offline Status Indicator & Storefront Notification Toast */}
      <OfflineIndicator />
      {storeNotice && (
        <div className="no-print fixed bottom-20 right-4 z-[55] rounded-xl bg-[#1F122B] text-white px-4 py-2.5 text-xs font-semibold shadow-lg border border-[#A855F7]/40">
          {storeNotice}
        </div>
      )}
    </div>
  );
};
