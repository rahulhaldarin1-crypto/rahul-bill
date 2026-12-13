import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminPanelControlConfig,
  AdminPaymentSettings,
  BoostRequest,
  BoostRequestStatus,
  BusinessSettings,
  CategoryInterestEntry,
  Client,
  CloudinaryMediaRecord,
  CustomerCartItem,
  CustomerChatPeer,
  CustomerEngagementProfile,
  CustomerOrder,
  CustomerOrderItem,
  CustomerOrderPaymentMethod,
  DeliveryStatus,
  DeliverySubscription,
  DeliverySubscriptionPaymentDetails,
  EmailOtpPurpose,
  EmailOtpRecord,
  ExpenseRecord,
  GgCallIceCandidate,
  GgCallMode,
  GgCallSdpPayload,
  GgCallSession,
  GgCallStatus,
  GgChatMessage,
  GgChatMessageType,
  GgChatThread,
  GgConnectionRecord,
  GgConnectionStatus,
  GgDemoGender,
  GgDemoModeConfig,
  GgFeedComment,
  GgFeedPost,
  GgFeedPostKind,
  GgFeedPostPrivacy,
  GgNotification,
  GgNotificationType,
  GgProfileInfoVisibility,
  GgProfileRoleType,
  GgReactionType,
  GgStory,
  GgStoryMediaType,
  HighlightRequest,
  HighlightRequestStatus,
  Invoice,
  InvoiceLineItem,
  MediaResourceType,
  OrderExchangeRequest,
  OrderExchangeRequestStatus,
  OrderExchangeRequestType,
  OrderTrackingHistoryEntry,
  OrderTrackingStatus,
  PaymentMethod,
  PaymentRecord,
  Product,
  ProductReview,
  ProductViewStatRecord,
  PublicCustomerLookupResult,
  PublicOrderTrackSummary,
  SavedAddressEntry,
  SellerAccountStatus,
  SellerApplication,
  SellerApprovalStatus,
  SellerFollowRecord,
  SellerPublicPaymentProfile,
  SentMailRecord,
  SiteAnalyticsDailyRecord,
  SubscriptionStatus,
  SupportChatMessage,
  SupportChatThread,
  SupportSenderRole,
  WorkspaceData,
} from '../types/business';
import {
  calculateSellerBoostFee,
  clampBoostPercentage,
  isProductBoostActive,
} from './smartDiscovery';
import {
  encryptRunningPassword,
  getOrCreateDeviceInstallId,
  getStoredDeviceGuestProfile,
  hashCustomerPassword,
  hydrateDeviceGuestStorage,
  setStoredDeviceGuestProfile,
  verifyCustomerPassword,
} from './adminAuth';
import { resolveApiUrl } from './appMode';
import {
  addDaysIsoDate,
  ADMIN_OTP_EMAIL,
  ALL_ORDER_TRACKING_STATUSES,
  buildForgotPasswordWhatsAppUrl,
  COD_DELIVERY_CHARGE_PER_ITEM,
  computeCategoryScore,
  DEFAULT_ADMIN_PAYMENT_SETTINGS,
  DEFAULT_ADMIN_UPI_ID,
  DEFAULT_HIGHLIGHT_CONFIG,
  DEFAULT_SETTINGS,
  deriveDefaultGgHandle,
  formatDateDDMMYYYY,
  formatGgHandle,
  formatPhoneWithPlus91,
  generateNextInvoiceNumber,
  generateProductNumber,
  generateRandomGuestName,
  getCustomerReferralCode,
  getTodayAnalyticsDateParts,
  hasActiveDeliverySubscription,
  HIGHLIGHT_UPI_ID,
  isMasterAdminEmail,
  isOrderWithinExchangeWindow,
  isProductHighlightActive,
  isValidDDMMYYYY,
  mergeAdminPaymentSettings,
  mergeBusinessSettings,
  normalizeAdminPanelControl,
  normalizeAsianPhone,
  normalizeIndianPhone,
  normalizePhoneDigits,
  normalizeSupportName,
  OTP_MAX_ATTEMPTS,
  parseAnalyticsDateToIso,
  phoneNumbersMatch,
  resolveOrderTrackingStatus,
  resolveSubscriptionEffectiveStatus,
  resolveSubscriptionExpiresAtMs,
  SUBSCRIPTION_DURATION_DAYS,
  SUBSCRIPTION_PLAN_PRICE,
  todayDDMMYYYY,
  todayIsoDate,
  validateAdultDateOfBirth,
  validateEnglishName,
  validateGmailAddress,
  validateGuestDisplayName,
} from './calculations';
import {
  isInternalCustomerAuthEmail,
  isValidIndianPhone,
  isValidRecoveryEmail,
  maskEmailForDisplay,
  maskPhoneForDisplay,
  normalizeIndianPhone as normalizeIndianPhoneDigits,
  normalizeRecoveryEmail,
  normalizeSecurityAnswer,
  phoneToInternalAuthEmail,
} from './customerPhoneAuth';
import {
  detectClientBangladeshFallback,
  fetchGeoRegion,
} from './region';
import {
  buildClientSheetPayload,
  buildInvoiceSheetPayload,
  buildOrderSheetPayload,
  isValidSheetsWebhookUrl,
  postToGoogleSheetsWebhook,
} from './sheetsSync';
import { extractCoreSubscriberDigits } from './ggPresence';
import {
  getDemoFeedPostsPage,
  getDemoFriendsPreviewForProfile,
  getDemoProfileById,
  getDemoProfilesPage,
  getDemoStoriesSlice,
  isDemoEntityId,
  searchDemoProfiles,
} from './ggDemoPool';

const SETTINGS_COL = 'settings';
const SETTINGS_DOC = 'business';
const GG_DEMO_CONFIG_DOC = 'gg_demo_config';
const GG_DEMO_CONFIG_CACHE_KEY = 'gg_demo_config_cache_v1';
const GG_DEMO_CONFIG_TTL_MS = 60_000;
const PAYMENT_SETTINGS_COL = 'payment_settings';
const PAYMENT_SETTINGS_DOC = 'admin';
const CLIENTS_COL = 'clients';
const PRODUCTS_COL = 'products';
const INVOICES_COL = 'invoices';
const PAYMENTS_COL = 'payments';
const EXPENSES_COL = 'expenses';
const ORDERS_COL = 'orders';
const SELLER_APPLICATIONS_COL = 'seller_applications';
const SELLER_FOLLOWS_COL = 'seller_follows';
const PRODUCT_REVIEWS_COL = 'product_reviews';
const HIGHLIGHT_REQUESTS_COL = 'highlight_requests';
const BOOST_REQUESTS_COL = 'boost_requests';
const SUPPORT_CHATS_COL = 'support_chats';
const EMAIL_OTPS_COL = 'email_otps';
const MEDIA_RECORDS_COL = 'media_records';
const SUBSCRIPTIONS_COL = 'subscriptions';
const ORDER_EXCHANGES_COL = 'order_exchanges';
const SITE_ANALYTICS_DAILY_COL = 'site_analytics_daily';
const PRODUCT_VIEW_STATS_COL = 'product_view_stats';
const GG_CONNECTIONS_COL = 'gg_connections';
const GG_CHAT_THREADS_COL = 'gg_chat_threads';
const GG_CHAT_MESSAGES_SUBCOL = 'messages';
const GG_CALLS_COL = 'gg_calls';
const GG_CALL_CALLER_CANDIDATES_SUBCOL = 'callerCandidates';
const GG_CALL_CALLEE_CANDIDATES_SUBCOL = 'calleeCandidates';
const GG_STORIES_COL = 'gg_stories';
const GG_FEED_POSTS_COL = 'gg_feed_posts';
const GG_FEED_COMMENTS_SUBCOL = 'comments';
const GG_NOTIFICATIONS_COL = 'gg_notifications';
const SENT_MAIL_BOX_DOC = 'sent_mail_box';
const SENT_MAIL_LOCAL_KEY = 'gg_admin_sent_mail_box_v1';

let demoConfigMemoryCache: { config: GgDemoModeConfig; cachedAt: number } | null = null;
const inFlightGgThreadCreations = new Map<string, Promise<GgChatThread>>();

function readCachedDemoModeConfig(): { config: GgDemoModeConfig; fresh: boolean } | null {
  const now = Date.now();
  if (demoConfigMemoryCache) {
    return {
      config: demoConfigMemoryCache.config,
      fresh: now - demoConfigMemoryCache.cachedAt < GG_DEMO_CONFIG_TTL_MS,
    };
  }
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(GG_DEMO_CONFIG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { config?: GgDemoModeConfig; cachedAt?: number };
    if (
      parsed &&
      parsed.config &&
      typeof parsed.config.demoEnabled === 'boolean' &&
      typeof parsed.cachedAt === 'number'
    ) {
      demoConfigMemoryCache = { config: parsed.config, cachedAt: parsed.cachedAt };
      return {
        config: parsed.config,
        fresh: now - parsed.cachedAt < GG_DEMO_CONFIG_TTL_MS,
      };
    }
  } catch {
    // Ignore storage parse failures
  }
  return null;
}

function writeCachedDemoModeConfig(config: GgDemoModeConfig): void {
  const payload = { config, cachedAt: Date.now() };
  demoConfigMemoryCache = payload;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GG_DEMO_CONFIG_CACHE_KEY, JSON.stringify(payload));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function sanitizeGgDocIdSegment(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
}

function safeHttpsAvatarUrl(raw?: string): string | undefined {
  const clean = String(raw || '').trim();
  if (!clean) return undefined;
  if (clean.startsWith('https://') && clean.length <= 1000) {
    return clean;
  }
  return undefined;
}

function buildDeterministicPairId(prefix: 'thr' | 'conn', idA: string, idB: string): string {
  const [p1, p2] = [sanitizeGgDocIdSegment(idA), sanitizeGgDocIdSegment(idB)].sort(
    (a, b) => a.localeCompare(b)
  );
  const combined = `${prefix}-${p1}__${p2}`;
  if (combined.length <= 120) return combined;
  let hash = 2166136261;
  for (let i = 0; i < combined.length; i += 1) {
    hash ^= combined.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `${prefix}-${p1.slice(0, 46)}__${p2.slice(0, 46)}_${hex}`;
}

export function buildGgChatThreadId(idA: string, idB: string): string {
  return buildDeterministicPairId('thr', idA, idB);
}

export function buildGgConnectionId(idA: string, idB: string): string {
  return buildDeterministicPairId('conn', idA, idB);
}

function normalizeGgPhoneLast10(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

function collectClientPhoneDigitsList(data: Client): string[] {
  const out = new Set<string>();
  for (const v of [data.normalizedPhone, data.mobile, data.phone, data.whatsapp]) {
    const raw = String(v || '').trim();
    if (!raw) continue;
    const digits = raw.replace(/\D/g, '');
    if (digits) out.add(digits);
    const core = extractCoreSubscriberDigits(raw);
    if (core) out.add(core);
  }
  return Array.from(out);
}

function resolveClientDisplayEmail(data: Client): string | undefined {
  const candidates = [data.email, data.authEmail, data.recoveryEmail];
  for (const candidate of candidates) {
    const clean = String(candidate || '').trim();
    if (clean && !isInternalCustomerAuthEmail(clean)) {
      return clean;
    }
  }
  return undefined;
}

function resolveClientFullPhone(data: Partial<Client>): string | undefined {
  const candidates = [data.normalizedPhone, data.mobile, data.whatsapp, data.phone];
  for (const candidate of candidates) {
    const raw = String(candidate || '').trim();
    if (!raw) continue;
    const normalized = normalizeAsianPhone(raw);
    if (normalized.valid && normalized.formatted) {
      return normalized.formatted;
    }
    if (raw.startsWith('+') && raw.replace(/\D/g, '').length >= 7) {
      return raw;
    }
  }
  return undefined;
}

function clientToCustomerChatPeer(
  docId: string,
  data: Client,
  savedContactName?: string,
  options?: { includePhone?: boolean; isSavedContact?: boolean }
): CustomerChatPeer {
  const cid = String(data.id || docId || '').trim();
  const name = String(data.name || 'Customer').trim();
  const includePhone = options?.includePhone !== false;
  const phoneList = includePhone ? collectClientPhoneDigitsList(data) : [];
  const primaryDigits = phoneList[0] || '';
  const phoneTail =
    includePhone && primaryDigits.length >= 4
      ? primaryDigits.slice(-4)
      : undefined;
  const fullPhone = includePhone ? resolveClientFullPhone(data) : undefined;
  const mergedBlockedIds = Array.from(
    new Set(
      [
        ...(Array.isArray(data.blockedUserIds) ? data.blockedUserIds : []),
        ...(Array.isArray(data.ggBlockedPeerIds) ? data.ggBlockedPeerIds : []),
      ]
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    )
  );
  const rawAge = Number(data.age);
  const validAge =
    Number.isFinite(rawAge) && rawAge >= 1 && rawAge <= 130
      ? Math.round(rawAge)
      : undefined;
  const roleType: GgProfileRoleType | undefined =
    data.roleType === 'student' || data.roleType === 'working'
      ? data.roleType
      : undefined;
  const infoVisibility: GgProfileInfoVisibility | undefined =
    data.infoVisibility === 'everyone' ||
    data.infoVisibility === 'friends' ||
    data.infoVisibility === 'only_me'
      ? data.infoVisibility
      : undefined;

  return {
    id: cid,
    name,
    ggHandle: deriveDefaultGgHandle({
      id: cid,
      name,
      ggHandle: data.ggHandle,
    }),
    profilePhotoDataUrl:
      String(data.profilePhotoDataUrl || '').trim() || undefined,
    address: String(data.address || '').trim() || undefined,
    city: String(data.city || '').trim() || undefined,
    state: String(data.state || '').trim() || undefined,
    phoneTail,
    fullPhone,
    email: resolveClientDisplayEmail(data),
    kycVerified: Boolean(data.kycVerified && data.kycEmail),
    coverPhotoDataUrl:
      safeHttpsAvatarUrl(data.coverPhotoDataUrl) ||
      (String(data.coverPhotoDataUrl || '').trim() || undefined),
    bio: String(data.bio || '').trim() || undefined,
    age: validAge,
    birthday: String(data.birthday || '').trim() || undefined,
    country: String(data.country || '').trim() || undefined,
    district: String(data.district || '').trim() || undefined,
    roleType,
    schoolName: String(data.schoolName || '').trim() || undefined,
    workTitle: String(data.workTitle || '').trim() || undefined,
    infoVisibility,
    profileLocked: Boolean(data.profileLocked),
    blockedUserIds: mergedBlockedIds.length > 0 ? mergedBlockedIds : undefined,
    workplace: String(data.workplace || '').trim() || undefined,
    education: String(data.education || '').trim() || undefined,
    hometown: String(data.hometown || '').trim() || undefined,
    savedContactName,
    isSavedContact: options?.isSavedContact ?? Boolean(savedContactName),
    isOnline: Boolean(data.isOnline),
    lastSeen: String(data.lastSeen || '').trim() || undefined,
    normalizedPhone: includePhone
      ? String(data.normalizedPhone || fullPhone || '').trim() || undefined
      : undefined,
    phoneDigitsList: includePhone ? phoneList : undefined,
  };
}

function formatVoicePreviewDuration(totalSec?: number): string {
  const safe = Math.max(0, Math.round(Number(totalSec) || 0));
  if (safe <= 0) return 'Voice message';
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `Voice message · ${mins}:${String(secs).padStart(2, '0')}`;
}

async function triggerOrderConfirmationEmail(
  orderId: string,
  event: 'placed' | 'confirmed'
): Promise<void> {
  if (!orderId || typeof fetch !== 'function') return;
  try {
    await fetch(resolveApiUrl('/api/orders?action=confirm-email'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'confirm-email',
        orderId,
        eventType: event,
        event,
      }),
    });
  } catch {
    // Non-blocking confirmation email dispatch
  }
}

function readLocalSentMails(): SentMailRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SENT_MAIL_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SentMailRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalSentMails(records: SentMailRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SENT_MAIL_LOCAL_KEY, JSON.stringify(records.slice(0, 150)));
  } catch {
    // ignore storage quota errors
  }
}

function mergeSentMailRecords(
  primary: SentMailRecord[],
  secondary: SentMailRecord[]
): SentMailRecord[] {
  const map = new Map<string, SentMailRecord>();
  for (const item of [...primary, ...secondary]) {
    if (!item || !item.id || !item.recipientEmail) continue;
    if (!map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => String(b.sentAt || '').localeCompare(String(a.sentAt || '')))
    .slice(0, 150);
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function applyCategoryInterestDelta(
  existingInterests: Record<string, CategoryInterestEntry> | undefined,
  categoryRaw: string,
  activityType: 'search' | 'view' | 'order',
  delta = 1,
  nowIso = new Date().toISOString()
): {
  categoryInterests: Record<string, CategoryInterestEntry>;
  totalCategoryOrders: number;
} {
  const category = String(categoryRaw || '').trim();
  const baseMap: Record<string, CategoryInterestEntry> = {
    ...(existingInterests || {}),
  };
  if (!category) {
    const total = Object.values(baseMap).reduce(
      (sum, entry) => sum + Math.max(0, safeNum(entry?.orders, 0)),
      0
    );
    return { categoryInterests: baseMap, totalCategoryOrders: total };
  }

  const prev = baseMap[category] || {
    searches: 0,
    views: 0,
    orders: 0,
    score: 0,
    lastActivityAt: nowIso,
  };
  const step = Math.max(1, Math.floor(safeNum(delta, 1)));
  const searches =
    Math.max(0, safeNum(prev.searches, 0)) + (activityType === 'search' ? step : 0);
  const views =
    Math.max(0, safeNum(prev.views, 0)) + (activityType === 'view' ? step : 0);
  const orders =
    Math.max(0, safeNum(prev.orders, 0)) + (activityType === 'order' ? step : 0);

  baseMap[category] = {
    searches,
    views,
    orders,
    score: computeCategoryScore(searches, views, orders),
    lastActivityAt: nowIso,
  };

  const totalCategoryOrders = Object.values(baseMap).reduce(
    (sum, entry) => sum + Math.max(0, safeNum(entry?.orders, 0)),
    0
  );

  return {
    categoryInterests: baseMap,
    totalCategoryOrders,
  };
}

function isPermissionDeniedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('permission-denied') ||
    msg.includes('Missing or insufficient permissions')
  );
}

function coerceIsoString(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }
  if (typeof value === 'object') {
    const maybeTs = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      try {
        const d = maybeTs.toDate();
        return Number.isNaN(d.getTime()) ? '' : d.toISOString();
      } catch {
        return '';
      }
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      return new Date(maybeTs.seconds * 1000).toISOString();
    }
  }
  return String(value);
}

function normalizeStorefrontProduct(
  rawInput: Partial<Product> | Record<string, unknown>,
  docId: string
): Product {
  const raw = (rawInput || {}) as Record<string, unknown>;
  const rawUrls = Array.isArray(raw.imageDataUrls)
    ? raw.imageDataUrls
        .map((u) => String(u || '').trim())
        .filter(Boolean)
    : [];
  const primaryImg = String(raw.imageDataUrl || '').trim();
  const imageDataUrls =
    rawUrls.length > 0 ? rawUrls : primaryImg ? [primaryImg] : [];

  const sellingPrice = Math.max(0, safeNum(raw.sellingPrice ?? raw.price, 0));
  const purchasePrice = Math.max(0, safeNum(raw.purchasePrice, 0));
  const rawOriginal =
    raw.originalPrice !== undefined && raw.originalPrice !== null
      ? Math.max(0, safeNum(raw.originalPrice, 0))
      : undefined;
  const stockQty = Math.max(0, safeNum(raw.stockQty, 0));
  const sellerId = String(raw.sellerId || '').trim() || undefined;
  const createdAt = coerceIsoString(raw.createdAt);
  const updatedAt = coerceIsoString(raw.updatedAt) || createdAt;

  return {
    ...(raw as unknown as Product),
    id: String(raw.id || docId).trim() || docId,
    name: String(raw.name || 'Glamour Galleria Product').trim() || 'Glamour Galleria Product',
    category: String(raw.category || 'Women\'s Clothing').trim() || 'Women\'s Clothing',
    purchasePrice,
    sellingPrice,
    originalPrice: rawOriginal,
    stockQty,
    imageDataUrl: imageDataUrls[0] || primaryImg,
    imageDataUrls,
    sellerId,
    createdAt,
    updatedAt,
  };
}

function sortDescByCreated<T extends { createdAt?: unknown }>(arr: T[]): T[] {
  return [...arr].sort((a, b) =>
    coerceIsoString(b.createdAt).localeCompare(coerceIsoString(a.createdAt))
  );
}

function sortDescByUpdated<T extends { updatedAt?: unknown; createdAt?: unknown }>(
  arr: T[]
): T[] {
  return [...arr].sort((a, b) =>
    (coerceIsoString(b.updatedAt) || coerceIsoString(b.createdAt)).localeCompare(
      coerceIsoString(a.updatedAt) || coerceIsoString(a.createdAt)
    )
  );
}

function sanitizePublicClient(c: Client): Client {
  const {
    passwordHash: _ph,
    passwordSalt: _ps,
    runningPasswordEnc: _rp,
    ...safe
  } = c;
  return safe as Client;
}

function sanitizePublicSeller(app: SellerApplication): SellerApplication {
  const {
    passwordHash: _ph,
    passwordSalt: _ps,
    runningPasswordEnc: _rp,
    ...safe
  } = app;
  return safe as SellerApplication;
}

function extractPublicSellerPaymentProfile(
  app: SellerApplication
): SellerPublicPaymentProfile {
  return {
    sellerId: app.id,
    sellerName: app.name || 'Seller',
    sellerPhotoDataUrl: String(app.sellerPhotoDataUrl || '').trim(),
    sellerCoverPhotoDataUrl: String(app.sellerCoverPhotoDataUrl || '').trim(),
    followersCount: Math.max(0, Number(app.followersCount) || 0),
    upiId: String(app.sellerUpiId || '').trim(),
    bankAccountName: String(app.sellerBankAccountName || '').trim(),
    bankName: String(app.sellerBankName || '').trim(),
    bankAccountNo: String(app.sellerBankAccountNo || '').trim(),
    bankIfscBranch: String(app.sellerBankIfscBranch || '').trim(),
    qrDataUrl: String(app.sellerQrDataUrl || '').trim(),
  };
}

function sanitizePublicInvoice(inv: Invoice): Invoice {
  return {
    ...inv,
    totalPurchaseCost: 0,
    profitAmount: 0,
    notes: '',
    items: Array.isArray(inv.items)
      ? inv.items.map((item) => ({
          ...item,
          purchasePrice: 0,
          lineCost: 0,
          lineProfit: 0,
        }))
      : [],
  };
}

function sanitizePublicSettings(settings: BusinessSettings): BusinessSettings {
  const {
    lastAdminOtpVerifiedAt: _admOtp,
    adminPanelControl: _adminPanelControl,
    ...rest
  } = settings;
  return rest as BusinessSettings;
}

async function postOtpApiJson<T extends Record<string, unknown>>(
  relativePath: string,
  fallbackPath: string | null,
  body: Record<string, unknown>,
  timeoutMs = 20000
): Promise<{ ok: boolean; status: number; data: T & { error?: string; hint?: string } }> {
  const candidates: string[] = [];
  const primary = resolveApiUrl(relativePath);
  candidates.push(primary);
  if (primary !== relativePath) {
    candidates.push(relativePath);
  }
  if (fallbackPath && !candidates.includes(fallbackPath)) {
    candidates.push(fallbackPath);
  }

  let lastNetworkError: Error | null = null;
  for (let i = 0; i < candidates.length; i += 1) {
    const url = candidates[i];
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer =
      controller !== null
        ? globalThis.setTimeout(() => controller.abort(), timeoutMs)
        : null;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (timer !== null) globalThis.clearTimeout(timer);

      if (response.status === 404 && i < candidates.length - 1) {
        continue;
      }

      const rawText = await response.text().catch(() => '');
      let parsed: Record<string, unknown> = {};
      if (rawText) {
        try {
          const obj = JSON.parse(rawText);
          if (obj && typeof obj === 'object') {
            parsed = obj as Record<string, unknown>;
          }
        } catch {
          // non-JSON response (e.g. gateway HTML)
        }
      }
      return {
        ok: response.ok,
        status: response.status,
        data: parsed as T & { error?: string; hint?: string },
      };
    } catch (err: unknown) {
      if (timer !== null) globalThis.clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        lastNetworkError = new Error(
          'Email OTP request timed out. Please check your connection and try again.'
        );
      } else {
        lastNetworkError =
          err instanceof Error ? err : new Error(String(err || 'Network error'));
      }
      if (i < candidates.length - 1) {
        continue;
      }
    }
  }

  const offline =
    typeof navigator !== 'undefined' && navigator.onLine === false;
  if (offline) {
    throw new Error(
      'You appear to be offline. Please check your internet connection and tap Send OTP again.'
    );
  }
  if (
    lastNetworkError &&
    !lastNetworkError.message.toLowerCase().includes('failed to fetch') &&
    !lastNetworkError.message.toLowerCase().includes('load failed')
  ) {
    throw lastNetworkError;
  }
  throw new Error(
    'Unable to reach the Email OTP service (/api/otp). Please check your connection or verify the /api/otp serverless route and SMTP environment variables are active.'
  );
}

async function assertVerifiedEmailOtp(
  otpId: string | undefined,
  expectedEmail: string,
  expectedPurpose: EmailOtpPurpose,
  options?: { disallowFallbackTarget?: boolean }
): Promise<void> {
  const cleanOtpId = String(otpId || '').trim();
  if (!cleanOtpId) {
    throw new Error('Please verify the 6-digit Email OTP sent to your email address.');
  }
  let snap;
  try {
    snap = await getDoc(doc(db, EMAIL_OTPS_COL, cleanOtpId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${EMAIL_OTPS_COL}/${cleanOtpId}`);
  }
  if (!snap || !snap.exists()) {
    throw new Error('Email OTP verification record not found. Please request a new OTP.');
  }
  const record = snap.data() as EmailOtpRecord;
  if (!record.verified) {
    throw new Error('Email OTP is not verified yet. Please click Verify OTP first.');
  }
  if (record.used) {
    throw new Error('This Email OTP has already been used. Please request a new OTP.');
  }
  if (options?.disallowFallbackTarget && record.targetPurpose) {
    throw new Error('Verified Email OTP does not match this verification flow.');
  }
  const effectivePurpose = record.targetPurpose || record.purpose;
  if (
    effectivePurpose !== expectedPurpose ||
    String(record.email || '').trim().toLowerCase() !== expectedEmail.trim().toLowerCase()
  ) {
    throw new Error('Verified Email OTP does not match this email address.');
  }
  const expMs = Date.parse(record.expiresAt);
  if (!Number.isNaN(expMs) && Date.now() > expMs + 15 * 60 * 1000) {
    throw new Error('Email OTP verification session has expired. Please request a new OTP.');
  }
}

function normalizeInvoice(raw: Partial<Invoice>, existing?: Invoice): Invoice {
  const now = new Date().toISOString();
  const items: InvoiceLineItem[] = Array.isArray(raw.items)
    ? raw.items.map((item, idx) => {
        const qty = Math.max(1, safeNum(item.quantity, 1));
        const purchasePrice = Math.max(0, safeNum(item.purchasePrice, 0));
        const sellingPrice = Math.max(0, safeNum(item.sellingPrice, 0));
        const lineTotal = Number((qty * sellingPrice).toFixed(2));
        const lineCost = Number((qty * purchasePrice).toFixed(2));
        const normalizedItem: InvoiceLineItem = {
          id: String(item.id || `item-${Date.now()}-${idx}`),
          productName: String(item.productName || '').trim(),
          size: item.size ? String(item.size).trim() : '',
          color: item.color ? String(item.color).trim() : '',
          quantity: qty,
          purchasePrice,
          sellingPrice,
          lineTotal,
          lineCost,
          lineProfit: Number((lineTotal - lineCost).toFixed(2)),
        };
        if (item.productId) {
          normalizedItem.productId = String(item.productId);
        }
        if (item.originalPrice !== undefined && item.originalPrice !== null) {
          normalizedItem.originalPrice = Math.max(0, safeNum(item.originalPrice, 0));
        }
        return normalizedItem;
      })
    : [];

  const subtotal = Number(items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
  const totalPurchaseCost = Number(items.reduce((s, i) => s + i.lineCost, 0).toFixed(2));
  const discount = Math.max(0, safeNum(raw.discount, 0));
  const gstPercent = Math.max(0, safeNum(raw.gstPercent, 0));
  const taxable = Math.max(0, subtotal - discount);
  const gstAmount = Number(((taxable * gstPercent) / 100).toFixed(2));
  const deliveryCharge = Math.max(0, safeNum(raw.deliveryCharge, 0));
  const totalAmount = Number((taxable + gstAmount + deliveryCharge).toFixed(2));
  const paidAmount = Number(
    Math.min(totalAmount, Math.max(0, safeNum(raw.paidAmount, 0))).toFixed(2)
  );
  const dueAmount = Number(Math.max(0, totalAmount - paidAmount).toFixed(2));
  const profitAmount = Number((taxable - totalPurchaseCost).toFixed(2));

  const validMethod: PaymentMethod =
    raw.paymentMethod === 'UPI' || raw.paymentMethod === 'Bank Transfer'
      ? raw.paymentMethod
      : 'Cash';
  const validStatus: DeliveryStatus =
    raw.deliveryStatus === 'Processing' ||
    raw.deliveryStatus === 'Shipped' ||
    raw.deliveryStatus === 'Delivered' ||
    raw.deliveryStatus === 'Returned'
      ? raw.deliveryStatus
      : 'Pending';

  return stripUndefinedDeep({
    id: existing ? existing.id : String(raw.id || `inv-${crypto.randomUUID()}`),
    invoiceNumber: String(raw.invoiceNumber || '').trim(),
    invoiceDate: String(raw.invoiceDate || now.slice(0, 10)),
    deliveryDate: String(raw.deliveryDate || '').trim(),
    orderVia: String(raw.orderVia || 'WhatsApp').trim(),
    clientId: String(raw.clientId || ''),
    customerName: String(raw.customerName || '').trim(),
    customerMobile: String(raw.customerMobile || '').trim(),
    customerWhatsapp: String(raw.customerWhatsapp || '').trim(),
    customerAddress: String(raw.customerAddress || '').trim(),
    customerCityStatePin: String(raw.customerCityStatePin || '').trim(),
    items,
    subtotal,
    discount,
    gstPercent,
    gstAmount,
    deliveryCharge,
    totalAmount,
    paidAmount,
    dueAmount,
    totalPurchaseCost,
    profitAmount,
    paymentMethod: validMethod,
    courierName: String(raw.courierName || '').trim(),
    trackingNumber: String(raw.trackingNumber || '').trim(),
    trackingUrl: String(raw.trackingUrl || '').trim(),
    deliveryStatus: validStatus,
    notes: String(raw.notes || '').trim(),
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
  });
}

async function computeStockDeltaProducts(
  itemsDelta: Array<{ productId?: string; delta: number }>
): Promise<Product[]> {
  const path = PRODUCTS_COL;
  try {
    const snap = await getDocs(collection(db, path));
    const allProducts = snap.docs.map((d) => d.data() as Product);

    const deltaMap = new Map<string, number>();
    for (const entry of itemsDelta) {
      if (!entry.productId) continue;
      deltaMap.set(entry.productId, (deltaMap.get(entry.productId) || 0) + entry.delta);
    }

    const updatedProducts = allProducts.map((p) => {
      const change = deltaMap.get(p.id);
      if (!change) return p;
      return {
        ...p,
        stockQty: Math.max(0, safeNum(p.stockQty, 0) + change),
        updatedAt: new Date().toISOString(),
      };
    });

    return sortDescByCreated(updatedProducts);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

interface SheetSyncTriggerParams {
  client?: Client;
  clientIdToSync?: string;
  order?: CustomerOrder;
  invoice?: Invoice;
}

function syncRecordsToGoogleSheetsBackground(
  params: SheetSyncTriggerParams
): void {
  void (async () => {
    try {
      const settingsSnap = await getDoc(doc(db, SETTINGS_COL, SETTINGS_DOC));
      if (!settingsSnap.exists()) return;
      const settings = mergeBusinessSettings(
        settingsSnap.data() as Partial<BusinessSettings>
      );
      const webhookUrl = String(settings.googleSheetsWebhookUrl || '').trim();
      if (!isValidSheetsWebhookUrl(webhookUrl)) return;

      let targetClient = params.client;
      const lookupClientId =
        targetClient?.id ||
        params.clientIdToSync ||
        params.order?.clientId ||
        params.invoice?.clientId;

      if (!targetClient && lookupClientId) {
        try {
          const cliSnap = await getDoc(doc(db, CLIENTS_COL, lookupClientId));
          if (cliSnap.exists()) {
            targetClient = cliSnap.data() as Client;
          }
        } catch {
          // Non-blocking lookup
        }
      }

      if (targetClient || params.clientIdToSync) {
        let allInvoices: Invoice[] = [];
        try {
          const invSnap = await getDocs(collection(db, INVOICES_COL));
          allInvoices = invSnap.docs.map((d) => d.data() as Invoice);
        } catch {
          // Non-blocking lookup
        }
        if (targetClient) {
          postToGoogleSheetsWebhook(
            webhookUrl,
            buildClientSheetPayload(targetClient, allInvoices)
          );
        }
      }

      if (params.order) {
        postToGoogleSheetsWebhook(
          webhookUrl,
          buildOrderSheetPayload(params.order, targetClient?.email)
        );
      }

      if (params.invoice) {
        postToGoogleSheetsWebhook(
          webhookUrl,
          buildInvoiceSheetPayload(params.invoice, targetClient?.email)
        );
      }
    } catch {
      // Background Google Sheets sync must never delay or fail Firestore operations
    }
  })();
}

export const firestoreService = {
  async saveMediaRecord(record: CloudinaryMediaRecord): Promise<CloudinaryMediaRecord> {
    const cleanRecord: CloudinaryMediaRecord = stripUndefinedDeep({
      ...record,
      id: record.id || `med-${crypto.randomUUID()}`,
      createdAt: record.createdAt || new Date().toISOString(),
    });
    try {
      await setDoc(doc(db, MEDIA_RECORDS_COL, cleanRecord.id), cleanRecord);
      return cleanRecord;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${MEDIA_RECORDS_COL}/${cleanRecord.id}`
      );
    }
  },

  async fetchWorkspace(): Promise<WorkspaceData> {
    let settings: BusinessSettings = mergeBusinessSettings();
    let paymentSettings: AdminPaymentSettings = { ...DEFAULT_ADMIN_PAYMENT_SETTINGS };
    try {
      const settingsSnap = await getDoc(doc(db, SETTINGS_COL, SETTINGS_DOC));
      if (settingsSnap.exists()) {
        settings = mergeBusinessSettings(settingsSnap.data() as Partial<BusinessSettings>);
      } else {
        await setDoc(doc(db, SETTINGS_COL, SETTINGS_DOC), stripUndefinedDeep(DEFAULT_SETTINGS));
      }
      try {
        const paymentSnap = await getDoc(
          doc(db, PAYMENT_SETTINGS_COL, PAYMENT_SETTINGS_DOC)
        );
        if (paymentSnap.exists()) {
          paymentSettings = mergeAdminPaymentSettings(
            paymentSnap.data() as Partial<AdminPaymentSettings>,
            settings
          );
        } else {
          paymentSettings = mergeAdminPaymentSettings(undefined, settings);
          await setDoc(
            doc(db, PAYMENT_SETTINGS_COL, PAYMENT_SETTINGS_DOC),
            stripUndefinedDeep(paymentSettings)
          );
        }
      } catch (payErr) {
        if (!isPermissionDeniedError(payErr)) {
          throw payErr;
        }
        paymentSettings = mergeAdminPaymentSettings(undefined, settings);
      }
      settings = mergeBusinessSettings({
        ...settings,
        upiId: paymentSettings.upiId,
        upiNumber: paymentSettings.upiNumber,
        bankAccountName: paymentSettings.bankAccountName,
        bankName: paymentSettings.bankName,
        bankAccountNo: paymentSettings.bankAccountNo,
        bankIfscBranch: paymentSettings.bankIfscBranch,
        paymentQrDataUrl: paymentSettings.qrDataUrl,
        highlightConfig: {
          ...(settings.highlightConfig || DEFAULT_HIGHLIGHT_CONFIG),
          upiId: paymentSettings.upiId,
        },
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `${SETTINGS_COL}/${SETTINGS_DOC}`);
    }

    const fetchCol = async <T extends { createdAt?: string }>(colName: string): Promise<T[]> => {
      try {
        const snap = await getDocs(collection(db, colName));
        return sortDescByCreated(snap.docs.map((d) => d.data() as T));
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, colName);
      }
    };

    const fetchColSafe = async <T extends { createdAt?: string }>(
      colName: string
    ): Promise<T[]> => {
      try {
        const snap = await getDocs(collection(db, colName));
        return sortDescByCreated(snap.docs.map((d) => d.data() as T));
      } catch (error) {
        if (isPermissionDeniedError(error)) return [];
        handleFirestoreError(error, OperationType.LIST, colName);
      }
    };

    const [
      clients,
      products,
      invoices,
      payments,
      expenses,
      orders,
      sellerApplications,
      supportChatsRaw,
      highlightRequests,
      boostRequests,
      sellerFollows,
      productReviews,
      subscriptions,
      orderExchanges,
      siteAnalyticsDailyRaw,
      productViewStatsRaw,
    ] = await Promise.all([
      fetchCol<Client>(CLIENTS_COL),
      fetchCol<Product>(PRODUCTS_COL),
      fetchCol<Invoice>(INVOICES_COL),
      fetchCol<PaymentRecord>(PAYMENTS_COL),
      fetchCol<ExpenseRecord>(EXPENSES_COL),
      fetchCol<CustomerOrder>(ORDERS_COL),
      fetchCol<SellerApplication>(SELLER_APPLICATIONS_COL),
      fetchCol<SupportChatThread>(SUPPORT_CHATS_COL),
      fetchCol<HighlightRequest>(HIGHLIGHT_REQUESTS_COL),
      fetchColSafe<BoostRequest>(BOOST_REQUESTS_COL),
      fetchColSafe<SellerFollowRecord>(SELLER_FOLLOWS_COL),
      fetchColSafe<ProductReview>(PRODUCT_REVIEWS_COL),
      fetchColSafe<DeliverySubscription>(SUBSCRIPTIONS_COL),
      fetchColSafe<OrderExchangeRequest>(ORDER_EXCHANGES_COL),
      fetchColSafe<SiteAnalyticsDailyRecord>(SITE_ANALYTICS_DAILY_COL),
      fetchColSafe<ProductViewStatRecord>(PRODUCT_VIEW_STATS_COL),
    ]);

    const siteAnalyticsDaily = [...siteAnalyticsDailyRaw].sort((a, b) => {
      const isoA = parseAnalyticsDateToIso(a.dateKey, a.isoDate, a.id);
      const isoB = parseAnalyticsDateToIso(b.dateKey, b.isoDate, b.id);
      return isoB.localeCompare(isoA);
    });
    const productViewStats = [...productViewStatsRaw].sort(
      (a, b) => (Number(b.viewCount) || 0) - (Number(a.viewCount) || 0)
    );

    return {
      settings,
      paymentSettings,
      clients,
      products,
      invoices,
      payments,
      expenses,
      orders,
      sellerApplications,
      supportChats: sortDescByUpdated(supportChatsRaw),
      highlightRequests,
      boostRequests,
      sellerFollows,
      productReviews,
      subscriptions,
      orderExchanges,
      siteAnalyticsDaily,
      productViewStats,
    };
  },

  subscribeWorkspace(
    onUpdate: (updater: (prev: WorkspaceData) => WorkspaceData) => void,
    onError: (err: Error) => void
  ): () => void {
    const reportError = (op: OperationType, path: string, err: unknown) => {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    };

    const unsubSettings = onSnapshot(
      doc(db, SETTINGS_COL, SETTINGS_DOC),
      (snap) => {
        if (snap.exists()) {
          const nextSettings = mergeBusinessSettings(
            snap.data() as Partial<BusinessSettings>
          );
          onUpdate((prev) => ({
            ...prev,
            settings: nextSettings,
            paymentSettings: mergeAdminPaymentSettings(
              prev.paymentSettings,
              nextSettings
            ),
          }));
        }
      },
      (err) => reportError(OperationType.GET, `${SETTINGS_COL}/${SETTINGS_DOC}`, err)
    );

    const unsubPaymentSettings = onSnapshot(
      doc(db, PAYMENT_SETTINGS_COL, PAYMENT_SETTINGS_DOC),
      (snap) => {
        if (snap.exists()) {
          const rawPay = snap.data() as Partial<AdminPaymentSettings>;
          onUpdate((prev) => {
            const nextPay = mergeAdminPaymentSettings(rawPay, prev.settings);
            return {
              ...prev,
              paymentSettings: nextPay,
              settings: mergeBusinessSettings({
                ...prev.settings,
                upiId: nextPay.upiId,
                upiNumber: nextPay.upiNumber,
                bankAccountName: nextPay.bankAccountName,
                bankName: nextPay.bankName,
                bankAccountNo: nextPay.bankAccountNo,
                bankIfscBranch: nextPay.bankIfscBranch,
                paymentQrDataUrl: nextPay.qrDataUrl,
                highlightConfig: {
                  ...(prev.settings.highlightConfig || DEFAULT_HIGHLIGHT_CONFIG),
                  upiId: nextPay.upiId,
                },
              }),
            };
          });
        }
      },
      (err) => {
        if (!isPermissionDeniedError(err)) {
          reportError(
            OperationType.GET,
            `${PAYMENT_SETTINGS_COL}/${PAYMENT_SETTINGS_DOC}`,
            err
          );
        }
      }
    );

    const unsubClients = onSnapshot(
      collection(db, CLIENTS_COL),
      (snap) => {
        const clients = sortDescByCreated(snap.docs.map((d) => d.data() as Client));
        onUpdate((prev) => ({ ...prev, clients }));
      },
      (err) => reportError(OperationType.LIST, CLIENTS_COL, err)
    );

    const unsubProducts = onSnapshot(
      collection(db, PRODUCTS_COL),
      (snap) => {
        const products = sortDescByCreated(snap.docs.map((d) => d.data() as Product));
        onUpdate((prev) => ({ ...prev, products }));
      },
      (err) => reportError(OperationType.LIST, PRODUCTS_COL, err)
    );

    const unsubInvoices = onSnapshot(
      collection(db, INVOICES_COL),
      (snap) => {
        const invoices = sortDescByCreated(snap.docs.map((d) => d.data() as Invoice));
        onUpdate((prev) => ({ ...prev, invoices }));
      },
      (err) => reportError(OperationType.LIST, INVOICES_COL, err)
    );

    const unsubPayments = onSnapshot(
      collection(db, PAYMENTS_COL),
      (snap) => {
        const payments = sortDescByCreated(snap.docs.map((d) => d.data() as PaymentRecord));
        onUpdate((prev) => ({ ...prev, payments }));
      },
      (err) => reportError(OperationType.LIST, PAYMENTS_COL, err)
    );

    const unsubExpenses = onSnapshot(
      collection(db, EXPENSES_COL),
      (snap) => {
        const expenses = sortDescByCreated(snap.docs.map((d) => d.data() as ExpenseRecord));
        onUpdate((prev) => ({ ...prev, expenses }));
      },
      (err) => reportError(OperationType.LIST, EXPENSES_COL, err)
    );

    const unsubOrders = onSnapshot(
      collection(db, ORDERS_COL),
      (snap) => {
        const orders = sortDescByCreated(snap.docs.map((d) => d.data() as CustomerOrder));
        onUpdate((prev) => ({ ...prev, orders }));
      },
      (err) => reportError(OperationType.LIST, ORDERS_COL, err)
    );

    const unsubSellerApps = onSnapshot(
      collection(db, SELLER_APPLICATIONS_COL),
      (snap) => {
        const sellerApplications = sortDescByCreated(
          snap.docs.map((d) => d.data() as SellerApplication)
        );
        onUpdate((prev) => ({ ...prev, sellerApplications }));
      },
      (err) => reportError(OperationType.LIST, SELLER_APPLICATIONS_COL, err)
    );

    const unsubSupportChats = onSnapshot(
      collection(db, SUPPORT_CHATS_COL),
      (snap) => {
        const supportChats = sortDescByUpdated(
          snap.docs.map((d) => d.data() as SupportChatThread)
        );
        onUpdate((prev) => ({ ...prev, supportChats }));
      },
      (err) => reportError(OperationType.LIST, SUPPORT_CHATS_COL, err)
    );

    const unsubHighlightRequests = onSnapshot(
      collection(db, HIGHLIGHT_REQUESTS_COL),
      (snap) => {
        const highlightRequests = sortDescByCreated(
          snap.docs.map((d) => d.data() as HighlightRequest)
        );
        onUpdate((prev) => ({ ...prev, highlightRequests }));
      },
      (err) => reportError(OperationType.LIST, HIGHLIGHT_REQUESTS_COL, err)
    );

    const unsubBoostRequests = onSnapshot(
      collection(db, BOOST_REQUESTS_COL),
      (snap) => {
        const boostRequests = sortDescByCreated(
          snap.docs.map((d) => d.data() as BoostRequest)
        );
        onUpdate((prev) => ({ ...prev, boostRequests }));
      },
      (err) => {
        if (!isPermissionDeniedError(err)) {
          reportError(OperationType.LIST, BOOST_REQUESTS_COL, err);
        }
      }
    );

    const unsubSellerFollows = onSnapshot(
      collection(db, SELLER_FOLLOWS_COL),
      (snap) => {
        const sellerFollows = sortDescByCreated(
          snap.docs.map((d) => d.data() as SellerFollowRecord)
        );
        onUpdate((prev) => ({ ...prev, sellerFollows }));
      },
      (err) => {
        if (!isPermissionDeniedError(err)) {
          reportError(OperationType.LIST, SELLER_FOLLOWS_COL, err);
        }
      }
    );

    const unsubProductReviews = onSnapshot(
      collection(db, PRODUCT_REVIEWS_COL),
      (snap) => {
        const productReviews = sortDescByCreated(
          snap.docs.map((d) => d.data() as ProductReview)
        );
        onUpdate((prev) => ({ ...prev, productReviews }));
      },
      (err) => {
        if (!isPermissionDeniedError(err)) {
          reportError(OperationType.LIST, PRODUCT_REVIEWS_COL, err);
        }
      }
    );

    const unsubSubscriptions = onSnapshot(
      collection(db, SUBSCRIPTIONS_COL),
      (snap) => {
        const subscriptions = sortDescByCreated(
          snap.docs.map((d) => d.data() as DeliverySubscription)
        );
        onUpdate((prev) => ({ ...prev, subscriptions }));
      },
      (err) => {
        if (!isPermissionDeniedError(err)) {
          reportError(OperationType.LIST, SUBSCRIPTIONS_COL, err);
        }
      }
    );

    const unsubOrderExchanges = onSnapshot(
      collection(db, ORDER_EXCHANGES_COL),
      (snap) => {
        const orderExchanges = sortDescByCreated(
          snap.docs.map((d) => d.data() as OrderExchangeRequest)
        );
        onUpdate((prev) => ({ ...prev, orderExchanges }));
      },
      (err) => {
        if (!isPermissionDeniedError(err)) {
          reportError(OperationType.LIST, ORDER_EXCHANGES_COL, err);
        }
      }
    );

    const unsubSiteAnalyticsDaily = onSnapshot(
      collection(db, SITE_ANALYTICS_DAILY_COL),
      (snap) => {
        const siteAnalyticsDaily = snap.docs
          .map((d) => d.data() as SiteAnalyticsDailyRecord)
          .sort((a, b) => {
            const isoA = parseAnalyticsDateToIso(a.dateKey, a.isoDate, a.id);
            const isoB = parseAnalyticsDateToIso(b.dateKey, b.isoDate, b.id);
            return isoB.localeCompare(isoA);
          });
        onUpdate((prev) => ({ ...prev, siteAnalyticsDaily }));
      },
      (err) => {
        if (!isPermissionDeniedError(err)) {
          reportError(OperationType.LIST, SITE_ANALYTICS_DAILY_COL, err);
        }
      }
    );

    const unsubProductViewStats = onSnapshot(
      collection(db, PRODUCT_VIEW_STATS_COL),
      (snap) => {
        const productViewStats = snap.docs
          .map((d) => d.data() as ProductViewStatRecord)
          .sort((a, b) => (Number(b.viewCount) || 0) - (Number(a.viewCount) || 0));
        onUpdate((prev) => ({ ...prev, productViewStats }));
      },
      (err) => {
        if (!isPermissionDeniedError(err)) {
          reportError(OperationType.LIST, PRODUCT_VIEW_STATS_COL, err);
        }
      }
    );

    return () => {
      unsubSettings();
      unsubPaymentSettings();
      unsubClients();
      unsubProducts();
      unsubInvoices();
      unsubPayments();
      unsubExpenses();
      unsubOrders();
      unsubSellerApps();
      unsubSupportChats();
      unsubHighlightRequests();
      unsubBoostRequests();
      unsubSellerFollows();
      unsubProductReviews();
      unsubSubscriptions();
      unsubOrderExchanges();
      unsubSiteAnalyticsDaily();
      unsubProductViewStats();
    };
  },

  async updateSettings(next: BusinessSettings): Promise<BusinessSettings> {
    const clean = stripUndefinedDeep(mergeBusinessSettings(next));
    const settingsRef = doc(db, SETTINGS_COL, SETTINGS_DOC);
    const paymentRef = doc(db, PAYMENT_SETTINGS_COL, PAYMENT_SETTINGS_DOC);
    try {
      let syncedUpi =
        String(clean.upiId || DEFAULT_ADMIN_UPI_ID).trim() || DEFAULT_ADMIN_UPI_ID;
      let preservedAdminPanelControl = normalizeAdminPanelControl();
      const existingSnap = await getDoc(settingsRef);
      if (existingSnap.exists()) {
        const existing = mergeBusinessSettings(
          existingSnap.data() as Partial<BusinessSettings>
        );
        preservedAdminPanelControl = normalizeAdminPanelControl(
          existing.adminPanelControl
        );
        const hcUpi = String(clean.highlightConfig?.upiId || '').trim();
        const prevHcUpi = String(existing.highlightConfig?.upiId || '').trim();
        if (hcUpi && hcUpi !== prevHcUpi && clean.upiId === existing.upiId) {
          syncedUpi = hcUpi;
        }
      }
      const syncedSettings = stripUndefinedDeep(
        mergeBusinessSettings({
          ...clean,
          upiId: syncedUpi,
          adminPanelControl: preservedAdminPanelControl,
          highlightConfig: {
            ...(clean.highlightConfig || DEFAULT_HIGHLIGHT_CONFIG),
            upiId: syncedUpi,
          },
        })
      );
      const syncedPayment = stripUndefinedDeep({
        ...mergeAdminPaymentSettings(undefined, syncedSettings),
        upiId: syncedUpi,
        updatedAt: new Date().toISOString(),
      });
      try {
        const batch = writeBatch(db);
        batch.set(settingsRef, syncedSettings);
        batch.set(paymentRef, syncedPayment);
        await batch.commit();
      } catch (batchErr) {
        if (!isPermissionDeniedError(batchErr)) {
          throw batchErr;
        }
        await setDoc(settingsRef, syncedSettings);
      }
      return syncedSettings;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${SETTINGS_COL}/${SETTINGS_DOC}`);
    }
  },

  async updatePaymentSettings(
    next: AdminPaymentSettings
  ): Promise<{ paymentSettings: AdminPaymentSettings; settings: BusinessSettings }> {
    const cleanUpi = String(next.upiId || '').trim();
    if (cleanUpi.length < 3 || !cleanUpi.includes('@')) {
      throw new Error('Please enter a valid UPI ID (e.g., name@axl or name@ibl).');
    }
    const now = new Date().toISOString();
    const cleanPayment: AdminPaymentSettings = stripUndefinedDeep({
      upiId: cleanUpi,
      upiNumber: String(next.upiNumber || '').trim(),
      bankAccountName: String(next.bankAccountName || '').trim(),
      bankName: String(next.bankName || '').trim(),
      bankAccountNo: String(next.bankAccountNo || '').trim(),
      bankIfscBranch: String(next.bankIfscBranch || '').trim(),
      qrDataUrl: String(next.qrDataUrl || '').trim(),
      updatedAt: now,
    });

    const settingsRef = doc(db, SETTINGS_COL, SETTINGS_DOC);
    const paymentRef = doc(db, PAYMENT_SETTINGS_COL, PAYMENT_SETTINGS_DOC);
    try {
      const snap = await getDoc(settingsRef);
      const baseSettings = snap.exists()
        ? mergeBusinessSettings(snap.data() as Partial<BusinessSettings>)
        : mergeBusinessSettings();
      const updatedSettings: BusinessSettings = stripUndefinedDeep(
        mergeBusinessSettings({
          ...baseSettings,
          upiId: cleanPayment.upiId,
          upiNumber: cleanPayment.upiNumber,
          bankAccountName: cleanPayment.bankAccountName,
          bankName: cleanPayment.bankName,
          bankAccountNo: cleanPayment.bankAccountNo,
          bankIfscBranch: cleanPayment.bankIfscBranch,
          paymentQrDataUrl: cleanPayment.qrDataUrl,
          highlightConfig: {
            ...(baseSettings.highlightConfig || DEFAULT_HIGHLIGHT_CONFIG),
            upiId: cleanPayment.upiId,
            updatedAt: now,
          },
        })
      );
      try {
        const batch = writeBatch(db);
        batch.set(paymentRef, cleanPayment);
        batch.set(settingsRef, updatedSettings);
        await batch.commit();
      } catch (batchErr) {
        if (!isPermissionDeniedError(batchErr)) {
          throw batchErr;
        }
        await setDoc(settingsRef, updatedSettings);
      }
      return { paymentSettings: cleanPayment, settings: updatedSettings };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${PAYMENT_SETTINGS_COL}/${PAYMENT_SETTINGS_DOC}`
      );
    }
  },

  async updateSellerHubEnabled(enabled: boolean): Promise<BusinessSettings> {
    const settingsRef = doc(db, SETTINGS_COL, SETTINGS_DOC);
    try {
      const snap = await getDoc(settingsRef);
      const baseSettings = snap.exists()
        ? mergeBusinessSettings(snap.data() as Partial<BusinessSettings>)
        : mergeBusinessSettings();
      const updatedSettings = stripUndefinedDeep(
        mergeBusinessSettings({
          ...baseSettings,
          sellerHubEnabled: Boolean(enabled),
        })
      );
      await setDoc(settingsRef, updatedSettings);
      return updatedSettings;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${SETTINGS_COL}/${SETTINGS_DOC}`);
    }
  },

  async updateAdminPanelControl(
    nextControl: AdminPanelControlConfig,
    actorEmail?: string | null
  ): Promise<BusinessSettings> {
    const resolvedActor = String(
      actorEmail || auth.currentUser?.email || ''
    )
      .trim()
      .toLowerCase();
    if (!isMasterAdminEmail(resolvedActor)) {
      throw new Error(
        'Only Master Admin (rahulhaldar.in@gmail.com) can modify Admin Panel Control accounts or permissions.'
      );
    }
    const settingsRef = doc(db, SETTINGS_COL, SETTINGS_DOC);
    try {
      const snap = await getDoc(settingsRef);
      const baseSettings = snap.exists()
        ? mergeBusinessSettings(snap.data() as Partial<BusinessSettings>)
        : mergeBusinessSettings();
      const now = new Date().toISOString();
      const normalizedControl = normalizeAdminPanelControl({
        ...nextControl,
        updatedAt: now,
        updatedBy: resolvedActor,
      });
      const updatedSettings = stripUndefinedDeep(
        mergeBusinessSettings({
          ...baseSettings,
          adminPanelControl: normalizedControl,
        })
      );
      await setDoc(settingsRef, updatedSettings);
      return updatedSettings;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${SETTINGS_COL}/${SETTINGS_DOC}`);
    }
  },

  async updateSellerPaymentDetails(
    sellerId: string,
    payload: {
      sellerUpiId?: string;
      sellerBankAccountName?: string;
      sellerBankName?: string;
      sellerBankAccountNo?: string;
      sellerBankIfscBranch?: string;
      sellerQrDataUrl?: string;
    }
  ): Promise<SellerApplication> {
    const cleanUpi = String(payload.sellerUpiId || '').trim();
    if (cleanUpi && !cleanUpi.includes('@')) {
      throw new Error('Please enter a valid Seller UPI ID (e.g., seller@axl).');
    }
    const ref = doc(db, SELLER_APPLICATIONS_COL, sellerId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Seller account not found.');
      const existing = snap.data() as SellerApplication;
      const now = new Date().toISOString();
      const updated: SellerApplication = stripUndefinedDeep({
        ...existing,
        sellerUpiId: cleanUpi,
        sellerBankAccountName: String(payload.sellerBankAccountName || '').trim(),
        sellerBankName: String(payload.sellerBankName || '').trim(),
        sellerBankAccountNo: String(payload.sellerBankAccountNo || '').trim(),
        sellerBankIfscBranch: String(payload.sellerBankIfscBranch || '').trim(),
        sellerQrDataUrl: String(payload.sellerQrDataUrl || '').trim(),
        updatedAt: now,
      });
      await setDoc(ref, updated);
      return sanitizePublicSeller(updated);
    } catch (error) {
      if (error instanceof Error && error.message.includes('Seller')) throw error;
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${SELLER_APPLICATIONS_COL}/${sellerId}`
      );
    }
  },

  async updateSellerStoreProfile(
    sellerId: string,
    payload: {
      name: string;
      sellerPhotoDataUrl?: string;
      sellerCoverPhotoDataUrl?: string;
    }
  ): Promise<SellerApplication> {
    const nameCheck = validateEnglishName(payload.name, 'Seller Name');
    if (!nameCheck.valid) {
      throw new Error(nameCheck.error);
    }
    const ref = doc(db, SELLER_APPLICATIONS_COL, sellerId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Seller account not found.');
      const existing = snap.data() as SellerApplication;
      const now = new Date().toISOString();
      const updated: SellerApplication = stripUndefinedDeep({
        ...existing,
        name: nameCheck.cleaned,
        sellerPhotoDataUrl:
          payload.sellerPhotoDataUrl !== undefined
            ? String(payload.sellerPhotoDataUrl || '').trim()
            : existing.sellerPhotoDataUrl,
        sellerCoverPhotoDataUrl:
          payload.sellerCoverPhotoDataUrl !== undefined
            ? String(payload.sellerCoverPhotoDataUrl || '').trim()
            : String(existing.sellerCoverPhotoDataUrl || '').trim(),
        updatedAt: now,
      });
      await setDoc(ref, updated);

      if (existing.name !== nameCheck.cleaned) {
        try {
          const prodSnap = await getDocs(
            query(collection(db, PRODUCTS_COL), where('sellerId', '==', sellerId))
          );
          if (!prodSnap.empty) {
            const batch = writeBatch(db);
            for (const prodDoc of prodSnap.docs) {
              batch.update(prodDoc.ref, {
                sellerName: nameCheck.cleaned,
                updatedAt: now,
              });
            }
            await batch.commit();
          }
        } catch {
          // non-blocking secondary sync
        }
      }

      return sanitizePublicSeller(updated);
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('Seller') || error.message.includes('English'))
      ) {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${SELLER_APPLICATIONS_COL}/${sellerId}`
      );
    }
  },

  async toggleSellerFollow(payload: {
    sellerId: string;
    clientId: string;
    customerName?: string;
  }): Promise<{
    following: boolean;
    followersCount: number;
    follow?: SellerFollowRecord;
  }> {
    const cleanSellerId = String(payload.sellerId || '').trim();
    const cleanClientId = String(payload.clientId || '').trim();
    if (!cleanSellerId || !cleanClientId) {
      throw new Error('Please sign in to follow this seller.');
    }
    const followId = `${cleanSellerId}__${cleanClientId}`.replace(
      /[^a-zA-Z0-9_-]/g,
      ''
    ).slice(0, 128);
    const followRef = doc(db, SELLER_FOLLOWS_COL, followId);
    const now = new Date().toISOString();

    try {
      const existingSnap = await getDoc(followRef);
      let following = false;
      let createdFollow: SellerFollowRecord | undefined;

      if (existingSnap.exists()) {
        await deleteDoc(followRef);
        following = false;
      } else {
        createdFollow = stripUndefinedDeep({
          id: followId,
          sellerId: cleanSellerId,
          clientId: cleanClientId,
          customerName: String(payload.customerName || 'Customer').trim(),
          createdAt: now,
        });
        await setDoc(followRef, createdFollow);
        following = true;
      }

      const countSnap = await getDocs(
        query(
          collection(db, SELLER_FOLLOWS_COL),
          where('sellerId', '==', cleanSellerId)
        )
      );
      const followersCount = countSnap.size;

      try {
        await updateDoc(doc(db, SELLER_APPLICATIONS_COL, cleanSellerId), {
          followersCount,
          updatedAt: now,
        });
      } catch {
        // non-blocking if seller document doesn't exist
      }

      return { following, followersCount, follow: createdFollow };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${SELLER_FOLLOWS_COL}/${followId}`
      );
    }
  },

  async submitProductReview(payload: {
    productId: string;
    sellerId?: string;
    clientId: string;
    customerName: string;
    rating: number;
    comment: string;
    mediaUrl?: string;
    mediaType?: MediaResourceType;
    mediaRecord?: CloudinaryMediaRecord;
  }): Promise<ProductReview> {
    const cleanProductId = String(payload.productId || '').trim();
    const cleanClientId = String(payload.clientId || '').trim();
    if (!cleanProductId) {
      throw new Error('Invalid product selected for review.');
    }
    if (!cleanClientId) {
      throw new Error('Please sign in to submit a rating and review.');
    }
    const cleanCustomerName =
      String(payload.customerName || '').trim() || 'Customer';
    const numericRating = Math.min(
      5,
      Math.max(1, Math.round(Number(payload.rating) || 0))
    );
    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      throw new Error('Please select a rating between 1 and 5 stars.');
    }
    const cleanComment = String(payload.comment || '').trim().slice(0, 1000);
    if (cleanComment.length < 2) {
      throw new Error('Please write a review comment (minimum 2 characters).');
    }

    const cleanMediaUrl = payload.mediaUrl ? String(payload.mediaUrl).trim().slice(0, 1000) : '';
    const now = new Date().toISOString();
    const review: ProductReview = stripUndefinedDeep({
      id: `rev-${crypto.randomUUID()}`,
      productId: cleanProductId,
      sellerId: payload.sellerId ? String(payload.sellerId).trim() : '',
      clientId: cleanClientId,
      customerName: cleanCustomerName,
      rating: numericRating,
      comment: cleanComment,
      ...(cleanMediaUrl
        ? {
            mediaUrl: cleanMediaUrl,
            mediaType: payload.mediaType || 'image',
            ...(payload.mediaRecord ? { mediaRecord: payload.mediaRecord } : {}),
          }
        : {}),
      createdAt: now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, PRODUCT_REVIEWS_COL, review.id), review);
      return review;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${PRODUCT_REVIEWS_COL}/${review.id}`
      );
    }
  },

  async createClient(
    payload: Omit<Client, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Client> {
    const nameCheck = validateEnglishName(payload.name, 'Customer Name');
    if (!nameCheck.valid) {
      throw new Error(nameCheck.error);
    }
    const now = new Date().toISOString();
    const formattedMobile = formatPhoneWithPlus91(payload.mobile);
    const formattedWhatsapp = formatPhoneWithPlus91(
      payload.whatsapp || payload.mobile
    );
    const client: Client = stripUndefinedDeep({
      ...payload,
      name: nameCheck.cleaned,
      mobile: formattedMobile,
      whatsapp: formattedWhatsapp || formattedMobile,
      id: `cli-${crypto.randomUUID()}`,
      createdAt: now,
      updatedAt: now,
    });
    try {
      await setDoc(doc(db, CLIENTS_COL, client.id), client);
      syncRecordsToGoogleSheetsBackground({ client });
      return client;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${CLIENTS_COL}/${client.id}`);
    }
  },

  async updateClient(
    id: string,
    payload: Omit<Client, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Client> {
    const nameCheck = validateEnglishName(payload.name, 'Customer Name');
    if (!nameCheck.valid) {
      throw new Error(nameCheck.error);
    }
    const ref = doc(db, CLIENTS_COL, id);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer not found.');
      const existing = snap.data() as Client;
      const formattedMobile = formatPhoneWithPlus91(payload.mobile);
      const formattedWhatsapp = formatPhoneWithPlus91(
        payload.whatsapp || payload.mobile
      );
      const updated: Client = stripUndefinedDeep({
        ...existing,
        ...payload,
        name: nameCheck.cleaned,
        mobile: formattedMobile,
        whatsapp: formattedWhatsapp || formattedMobile,
        id,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, updated);
      syncRecordsToGoogleSheetsBackground({ client: updated });
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Customer not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${id}`);
    }
  },

  async deleteClient(id: string): Promise<{ ok: boolean }> {
    try {
      await deleteDoc(doc(db, CLIENTS_COL, id));
      return { ok: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${CLIENTS_COL}/${id}`);
    }
  },

  async createProduct(
    payload: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Product> {
    const now = new Date().toISOString();
    const product: Product = stripUndefinedDeep({
      ...payload,
      productNumber:
        String(payload.productNumber || '').trim() || generateProductNumber(),
      id: `prd-${crypto.randomUUID()}`,
      createdAt: now,
      updatedAt: now,
    });
    try {
      await setDoc(doc(db, PRODUCTS_COL, product.id), product);
      return product;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${PRODUCTS_COL}/${product.id}`);
    }
  },

  async updateProduct(
    id: string,
    payload: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
    expectedSellerId?: string
  ): Promise<Product> {
    const ref = doc(db, PRODUCTS_COL, id);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Product not found.');
      const existing = snap.data() as Product;
      if (expectedSellerId && existing.sellerId !== expectedSellerId) {
        throw new Error('You can only edit products belonging to your Seller account.');
      }
      const updated: Product = stripUndefinedDeep({
        ...existing,
        ...payload,
        productNumber:
          String(payload.productNumber || existing.productNumber || '').trim() ||
          generateProductNumber(),
        sellerId: expectedSellerId ? existing.sellerId : payload.sellerId,
        id,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === 'Product not found.' ||
          error.message.includes('only edit products'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `${PRODUCTS_COL}/${id}`);
    }
  },

  async deleteProduct(
    id: string,
    expectedSellerId?: string
  ): Promise<{ ok: boolean }> {
    const ref = doc(db, PRODUCTS_COL, id);
    try {
      if (expectedSellerId) {
        const snap = await getDoc(ref);
        if (!snap.exists()) return { ok: true };
        const existing = snap.data() as Product;
        if (existing.sellerId !== expectedSellerId) {
          throw new Error('You can only delete products belonging to your Seller account.');
        }
      }
      await deleteDoc(ref);
      return { ok: true };
    } catch (error) {
      if (error instanceof Error && error.message.includes('only delete products')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.DELETE, `${PRODUCTS_COL}/${id}`);
    }
  },

  async createInvoice(payload: Partial<Invoice>): Promise<{
    invoice: Invoice;
    payment: PaymentRecord | null;
    products: Product[];
  }> {
    if (!String(payload.customerName || '').trim()) {
      throw new Error('Please select or enter a customer.');
    }
    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      throw new Error('Please add at least one product to the invoice.');
    }

    const invoice = normalizeInvoice({ ...payload, id: `inv-${crypto.randomUUID()}` });
    const stockAdjustments = invoice.items
      .filter((i) => i.productId)
      .map((i) => ({ productId: i.productId, delta: -i.quantity }));

    const products = await computeStockDeltaProducts(stockAdjustments);

    let payment: PaymentRecord | null = null;
    if (invoice.paidAmount > 0) {
      payment = stripUndefinedDeep({
        id: `pay-${crypto.randomUUID()}`,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        clientId: invoice.clientId,
        customerName: invoice.customerName,
        totalBill: invoice.totalAmount,
        amountPaid: invoice.paidAmount,
        remainingDueAfter: invoice.dueAmount,
        paymentDate: invoice.invoiceDate,
        paymentMethod: invoice.paymentMethod,
        note: 'Initial invoice payment',
        createdAt: new Date().toISOString(),
      });
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, INVOICES_COL, invoice.id), invoice);
      if (payment) {
        batch.set(doc(db, PAYMENTS_COL, payment.id), payment);
      }
      const affectedIds = new Set(stockAdjustments.map((s) => s.productId));
      for (const prod of products) {
        if (affectedIds.has(prod.id)) {
          batch.update(doc(db, PRODUCTS_COL, prod.id), {
            stockQty: prod.stockQty,
            updatedAt: prod.updatedAt,
          });
        }
      }
      await batch.commit();
      syncRecordsToGoogleSheetsBackground({
        invoice,
        clientIdToSync: invoice.clientId || undefined,
      });
      return { invoice, payment, products };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${INVOICES_COL}/${invoice.id}`);
    }
  },

  async updateInvoice(
    id: string,
    payload: Partial<Invoice>
  ): Promise<{
    invoice: Invoice;
    products: Product[];
    payments: PaymentRecord[];
  }> {
    const invRef = doc(db, INVOICES_COL, id);
    let existing: Invoice;
    try {
      const snap = await getDoc(invRef);
      if (!snap.exists()) throw new Error('Invoice not found.');
      existing = snap.data() as Invoice;
    } catch (error) {
      if (error instanceof Error && error.message === 'Invoice not found.') throw error;
      handleFirestoreError(error, OperationType.GET, `${INVOICES_COL}/${id}`);
    }

    const updated = normalizeInvoice(payload, existing);

    const stockAdjustments = [
      ...existing.items
        .filter((i) => i.productId)
        .map((i) => ({ productId: i.productId, delta: i.quantity })),
      ...updated.items
        .filter((i) => i.productId)
        .map((i) => ({ productId: i.productId, delta: -i.quantity })),
    ];
    const products = await computeStockDeltaProducts(stockAdjustments);

    let allPayments: PaymentRecord[] = [];
    try {
      const paySnap = await getDocs(collection(db, PAYMENTS_COL));
      allPayments = paySnap.docs.map((d) => d.data() as PaymentRecord);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, PAYMENTS_COL);
    }

    const updatedPayments = allPayments.map((p) =>
      p.invoiceId === updated.id
        ? {
            ...p,
            invoiceNumber: updated.invoiceNumber,
            customerName: updated.customerName,
            totalBill: updated.totalAmount,
          }
        : p
    );

    try {
      const batch = writeBatch(db);
      batch.set(invRef, updated);

      const affectedIds = new Set(stockAdjustments.map((s) => s.productId));
      for (const prod of products) {
        if (affectedIds.has(prod.id)) {
          batch.update(doc(db, PRODUCTS_COL, prod.id), {
            stockQty: prod.stockQty,
            updatedAt: prod.updatedAt,
          });
        }
      }

      for (const p of updatedPayments) {
        if (p.invoiceId === updated.id) {
          batch.update(doc(db, PAYMENTS_COL, p.id), {
            invoiceNumber: p.invoiceNumber,
            customerName: p.customerName,
            totalBill: p.totalBill,
          });
        }
      }

      await batch.commit();
      syncRecordsToGoogleSheetsBackground({
        invoice: updated,
        clientIdToSync: updated.clientId || undefined,
      });
      return {
        invoice: updated,
        products,
        payments: sortDescByCreated(updatedPayments),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${INVOICES_COL}/${id}`);
    }
  },

  async deleteInvoice(id: string): Promise<{ ok: boolean; products: Product[] }> {
    const invRef = doc(db, INVOICES_COL, id);
    let existing: Invoice | null = null;
    try {
      const snap = await getDoc(invRef);
      if (snap.exists()) existing = snap.data() as Invoice;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `${INVOICES_COL}/${id}`);
    }

    const stockAdjustments = existing
      ? existing.items
          .filter((i) => i.productId)
          .map((i) => ({ productId: i.productId, delta: i.quantity }))
      : [];
    const products = await computeStockDeltaProducts(stockAdjustments);

    let linkedPaymentIds: string[] = [];
    try {
      const paySnap = await getDocs(collection(db, PAYMENTS_COL));
      linkedPaymentIds = paySnap.docs
        .map((d) => d.data() as PaymentRecord)
        .filter((p) => p.invoiceId === id)
        .map((p) => p.id);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, PAYMENTS_COL);
    }

    try {
      const batch = writeBatch(db);
      batch.delete(invRef);
      for (const payId of linkedPaymentIds) {
        batch.delete(doc(db, PAYMENTS_COL, payId));
      }
      const affectedIds = new Set(stockAdjustments.map((s) => s.productId));
      for (const prod of products) {
        if (affectedIds.has(prod.id)) {
          batch.update(doc(db, PRODUCTS_COL, prod.id), {
            stockQty: prod.stockQty,
            updatedAt: prod.updatedAt,
          });
        }
      }
      await batch.commit();
      if (existing?.clientId) {
        syncRecordsToGoogleSheetsBackground({
          clientIdToSync: existing.clientId,
        });
      }
      return { ok: true, products };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${INVOICES_COL}/${id}`);
    }
  },

  async createPayment(payload: {
    invoiceId: string;
    amountPaid: number;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    note: string;
  }): Promise<{ payment: PaymentRecord; invoice: Invoice }> {
    const invRef = doc(db, INVOICES_COL, payload.invoiceId);
    let invoice: Invoice;
    try {
      const snap = await getDoc(invRef);
      if (!snap.exists()) throw new Error('Invoice not found for this payment.');
      invoice = snap.data() as Invoice;
    } catch (error) {
      if (error instanceof Error && error.message === 'Invoice not found for this payment.') {
        throw error;
      }
      handleFirestoreError(error, OperationType.GET, `${INVOICES_COL}/${payload.invoiceId}`);
    }

    const amountPaid = Number(safeNum(payload.amountPaid, 0).toFixed(2));
    if (amountPaid <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }

    const nextPaid = Number(
      Math.min(invoice.totalAmount, invoice.paidAmount + amountPaid).toFixed(2)
    );
    const nextDue = Number(Math.max(0, invoice.totalAmount - nextPaid).toFixed(2));
    const updatedInvoice: Invoice = stripUndefinedDeep({
      ...invoice,
      paidAmount: nextPaid,
      dueAmount: nextDue,
      updatedAt: new Date().toISOString(),
    });

    const payment: PaymentRecord = stripUndefinedDeep({
      id: `pay-${crypto.randomUUID()}`,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      clientId: invoice.clientId,
      customerName: invoice.customerName,
      totalBill: invoice.totalAmount,
      amountPaid,
      remainingDueAfter: nextDue,
      paymentDate: String(payload.paymentDate || new Date().toISOString().slice(0, 10)),
      paymentMethod: payload.paymentMethod,
      note: String(payload.note || '').trim(),
      createdAt: new Date().toISOString(),
    });

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, PAYMENTS_COL, payment.id), payment);
      batch.update(invRef, {
        paidAmount: updatedInvoice.paidAmount,
        dueAmount: updatedInvoice.dueAmount,
        updatedAt: updatedInvoice.updatedAt,
      });
      await batch.commit();
      syncRecordsToGoogleSheetsBackground({
        invoice: updatedInvoice,
        clientIdToSync: updatedInvoice.clientId || undefined,
      });
      return { payment, invoice: updatedInvoice };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${PAYMENTS_COL}/${payment.id}`);
    }
  },

  async deletePayment(id: string): Promise<{ ok: boolean; invoice?: Invoice }> {
    const payRef = doc(db, PAYMENTS_COL, id);
    let payment: PaymentRecord;
    try {
      const snap = await getDoc(payRef);
      if (!snap.exists()) throw new Error('Payment record not found.');
      payment = snap.data() as PaymentRecord;
    } catch (error) {
      if (error instanceof Error && error.message === 'Payment record not found.') {
        throw error;
      }
      handleFirestoreError(error, OperationType.GET, `${PAYMENTS_COL}/${id}`);
    }

    let updatedInvoice: Invoice | undefined;
    const invRef = doc(db, INVOICES_COL, payment.invoiceId);
    try {
      const invSnap = await getDoc(invRef);
      if (invSnap.exists()) {
        const inv = invSnap.data() as Invoice;
        const nextPaid = Number(
          Math.max(0, inv.paidAmount - safeNum(payment.amountPaid, 0)).toFixed(2)
        );
        updatedInvoice = {
          ...inv,
          paidAmount: nextPaid,
          dueAmount: Number(Math.max(0, inv.totalAmount - nextPaid).toFixed(2)),
          updatedAt: new Date().toISOString(),
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `${INVOICES_COL}/${payment.invoiceId}`);
    }

    try {
      const batch = writeBatch(db);
      batch.delete(payRef);
      if (updatedInvoice) {
        batch.update(invRef, {
          paidAmount: updatedInvoice.paidAmount,
          dueAmount: updatedInvoice.dueAmount,
          updatedAt: updatedInvoice.updatedAt,
        });
      }
      await batch.commit();
      if (updatedInvoice) {
        syncRecordsToGoogleSheetsBackground({
          invoice: updatedInvoice,
          clientIdToSync: updatedInvoice.clientId || undefined,
        });
      }
      return { ok: true, invoice: updatedInvoice };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${PAYMENTS_COL}/${id}`);
    }
  },

  async updateDelivery(
    invoiceId: string,
    payload: {
      courierName: string;
      trackingNumber: string;
      deliveryStatus: DeliveryStatus;
    }
  ): Promise<Invoice> {
    const invRef = doc(db, INVOICES_COL, invoiceId);
    try {
      const snap = await getDoc(invRef);
      if (!snap.exists()) throw new Error('Order not found.');
      const existing = snap.data() as Invoice;
      const updatedAt = new Date().toISOString();
      const updated: Invoice = {
        ...existing,
        courierName: payload.courierName.trim(),
        trackingNumber: payload.trackingNumber.trim(),
        deliveryStatus: payload.deliveryStatus,
        updatedAt,
      };
      await updateDoc(invRef, {
        courierName: updated.courierName,
        trackingNumber: updated.trackingNumber,
        deliveryStatus: updated.deliveryStatus,
        updatedAt,
      });
      syncRecordsToGoogleSheetsBackground({ invoice: updated });
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Order not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `${INVOICES_COL}/${invoiceId}`);
    }
  },

  async createExpense(
    payload: Omit<ExpenseRecord, 'id' | 'createdAt'>
  ): Promise<ExpenseRecord> {
    const expense: ExpenseRecord = stripUndefinedDeep({
      ...payload,
      id: `exp-${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
    });
    try {
      await setDoc(doc(db, EXPENSES_COL, expense.id), expense);
      return expense;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${EXPENSES_COL}/${expense.id}`);
    }
  },

  async deleteExpense(id: string): Promise<{ ok: boolean }> {
    try {
      await deleteDoc(doc(db, EXPENSES_COL, id));
      return { ok: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${EXPENSES_COL}/${id}`);
    }
  },

  async restoreBackup(workspace: WorkspaceData): Promise<WorkspaceData> {
    const restoredSettings = stripUndefinedDeep(mergeBusinessSettings(workspace.settings));
    const restoredPaymentSettings = stripUndefinedDeep(
      mergeAdminPaymentSettings(workspace.paymentSettings, restoredSettings)
    );
    const restored: WorkspaceData = {
      settings: restoredSettings,
      paymentSettings: restoredPaymentSettings,
      clients: Array.isArray(workspace.clients)
        ? workspace.clients.map((c) => stripUndefinedDeep(c))
        : [],
      products: Array.isArray(workspace.products)
        ? workspace.products.map((p) => stripUndefinedDeep(p))
        : [],
      invoices: Array.isArray(workspace.invoices)
        ? workspace.invoices.map((inv) => normalizeInvoice(inv))
        : [],
      payments: Array.isArray(workspace.payments)
        ? workspace.payments.map((p) => stripUndefinedDeep(p))
        : [],
      expenses: Array.isArray(workspace.expenses)
        ? workspace.expenses.map((e) => stripUndefinedDeep(e))
        : [],
      orders: Array.isArray(workspace.orders)
        ? workspace.orders.map((o) => stripUndefinedDeep(o))
        : [],
      sellerApplications: Array.isArray(workspace.sellerApplications)
        ? workspace.sellerApplications.map((s) => stripUndefinedDeep(s))
        : [],
      supportChats: Array.isArray(workspace.supportChats)
        ? workspace.supportChats.map((c) => stripUndefinedDeep(c))
        : [],
      highlightRequests: Array.isArray(workspace.highlightRequests)
        ? workspace.highlightRequests.map((h) => stripUndefinedDeep(h))
        : [],
    };

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    const existingCollections = [
      CLIENTS_COL,
      PRODUCTS_COL,
      INVOICES_COL,
      PAYMENTS_COL,
      EXPENSES_COL,
      ORDERS_COL,
    ];
    for (const colName of existingCollections) {
      try {
        const snap = await getDocs(collection(db, colName));
        for (const d of snap.docs) {
          ops.push((batch) => batch.delete(d.ref));
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, colName);
      }
    }

    ops.push((batch) =>
      batch.set(doc(db, SETTINGS_COL, SETTINGS_DOC), restored.settings)
    );
    if (restored.paymentSettings) {
      ops.push((batch) =>
        batch.set(
          doc(db, PAYMENT_SETTINGS_COL, PAYMENT_SETTINGS_DOC),
          restored.paymentSettings!
        )
      );
    }
    for (const c of restored.clients) {
      ops.push((batch) => batch.set(doc(db, CLIENTS_COL, c.id), c));
    }
    for (const p of restored.products) {
      ops.push((batch) => batch.set(doc(db, PRODUCTS_COL, p.id), p));
    }
    for (const inv of restored.invoices) {
      ops.push((batch) => batch.set(doc(db, INVOICES_COL, inv.id), inv));
    }
    for (const pay of restored.payments) {
      ops.push((batch) => batch.set(doc(db, PAYMENTS_COL, pay.id), pay));
    }
    for (const exp of restored.expenses) {
      ops.push((batch) => batch.set(doc(db, EXPENSES_COL, exp.id), exp));
    }
    for (const ord of restored.orders) {
      ops.push((batch) => batch.set(doc(db, ORDERS_COL, ord.id), ord));
    }

    try {
      for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        const chunk = ops.slice(i, i + 400);
        for (const applyOp of chunk) {
          applyOp(batch);
        }
        await batch.commit();
      }
      return restored;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'workspace/restore');
    }
  },

  async searchPublicBills(query: string): Promise<{
    results: Array<{ invoice: Invoice; settings: BusinessSettings }>;
  }> {
    const rawQuery = query.trim();
    if (rawQuery.length < 2) {
      throw new Error(
        'Please enter at least 2 characters (Order / Invoice Number or Client Name).'
      );
    }

    const qLower = rawQuery.toLowerCase();
    const qDigits = rawQuery.replace(/[^\d]/g, '');

    let settings: BusinessSettings = mergeBusinessSettings();
    try {
      const settingsSnap = await getDoc(doc(db, SETTINGS_COL, SETTINGS_DOC));
      if (settingsSnap.exists()) {
        settings = mergeBusinessSettings(settingsSnap.data() as Partial<BusinessSettings>);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `${SETTINGS_COL}/${SETTINGS_DOC}`);
    }

    let invoices: Invoice[] = [];
    let clients: Client[] = [];
    try {
      const [invSnap, cliSnap] = await Promise.all([
        getDocs(collection(db, INVOICES_COL)),
        getDocs(collection(db, CLIENTS_COL)),
      ]);
      invoices = invSnap.docs.map((d) => d.data() as Invoice);
      clients = cliSnap.docs.map((d) => d.data() as Client);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, INVOICES_COL);
    }

    const matches: Array<{ invoice: Invoice; settings: BusinessSettings }> = [];

    for (const inv of invoices) {
      const linkedClient = clients.find((c) => c.id === inv.clientId);
      const clientName = linkedClient ? linkedClient.name.toLowerCase() : '';
      const invNum = String(inv.invoiceNumber || '').toLowerCase();
      const custName = String(inv.customerName || '').toLowerCase();
      const trackingNum = String(inv.trackingNumber || '').toLowerCase();
      const mobileDigits = String(inv.customerMobile || '').replace(/[^\d]/g, '');

      const isMatch =
        invNum.includes(qLower) ||
        custName.includes(qLower) ||
        clientName.includes(qLower) ||
        (trackingNum && trackingNum.includes(qLower)) ||
        (qDigits.length >= 4 && mobileDigits.includes(qDigits));

      if (!isMatch) continue;

      matches.push({
        invoice: {
          ...inv,
          totalPurchaseCost: 0,
          profitAmount: 0,
          notes: '',
          items: Array.isArray(inv.items)
            ? inv.items.map((item) => ({
                ...item,
                purchasePrice: 0,
                lineCost: 0,
                lineProfit: 0,
              }))
            : [],
        },
        settings,
      });
    }

    matches.sort((a, b) =>
      String(b.invoice.invoiceDate || b.invoice.createdAt).localeCompare(
        String(a.invoice.invoiceDate || a.invoice.createdAt)
      )
    );

    return { results: matches.slice(0, 20) };
  },

  async registerCustomerAccount(payload: {
    name: string;
    email: string;
    otpId: string;
    phone: string;
    address: string;
    city?: string;
    state?: string;
    pinCode?: string;
    password: string;
    profilePhotoDataUrl?: string;
    referredBy?: string;
  }): Promise<{ client: Client }> {
    const nameCheck = validateEnglishName(payload.name, 'Full Name');
    const gmailCheck = validateGmailAddress(payload.email);
    const phoneCheck = normalizeIndianPhone(payload.phone);
    const cleanAddress = String(payload.address || '').trim();
    const cleanPassword = String(payload.password || '').trim();

    if (!nameCheck.valid) {
      throw new Error(nameCheck.error);
    }
    const cleanName = nameCheck.cleaned;
    if (!gmailCheck.valid) {
      throw new Error(gmailCheck.error);
    }
    if (!phoneCheck.valid) {
      throw new Error(
        phoneCheck.error || 'Please enter a valid 10-digit Indian mobile number.'
      );
    }
    if (!cleanAddress) {
      throw new Error('Please enter your full delivery address.');
    }
    if (cleanPassword.length < 4) {
      throw new Error('Password must be at least 4 characters long.');
    }

    await assertVerifiedEmailOtp(
      payload.otpId,
      gmailCheck.email,
      'customer_register'
    );

    const formattedPhone = phoneCheck.formatted;

    let existingClients: Client[] = [];
    try {
      const cliSnap = await getDocs(collection(db, CLIENTS_COL));
      existingClients = cliSnap.docs.map((d) => d.data() as Client);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    const matchedClient = existingClients.find(
      (c) =>
        phoneNumbersMatch(c.mobile, formattedPhone) ||
        phoneNumbersMatch(c.whatsapp, formattedPhone)
    );

    if (matchedClient && matchedClient.passwordHash) {
      throw new Error(
        'An account with this phone number already exists. Please Sign In or click Forgot Password.'
      );
    }

    const emailConflict = existingClients.find(
      (c) =>
        c.id !== matchedClient?.id &&
        c.passwordHash &&
        String(c.email || '').trim().toLowerCase() === gmailCheck.email
    );
    if (emailConflict) {
      throw new Error(
        'An account with this Gmail address already exists. Please Sign In or click Forgot Password.'
      );
    }

    const { salt, hash } = await hashCustomerPassword(cleanPassword);
    const runningPasswordEnc = encryptRunningPassword(cleanPassword, salt);
    const now = new Date().toISOString();

    const cleanReferredBy = String(payload.referredBy || '').trim();
    const newClientId = matchedClient ? matchedClient.id : `cli-${crypto.randomUUID()}`;
    const referralCode =
      matchedClient?.referralCode ||
      getCustomerReferralCode({ id: newClientId, mobile: formattedPhone });

    const client: Client = matchedClient
      ? stripUndefinedDeep({
          ...matchedClient,
          name: cleanName,
          email: gmailCheck.email,
          mobile: formattedPhone,
          whatsapp: matchedClient.whatsapp
            ? formatPhoneWithPlus91(matchedClient.whatsapp)
            : formattedPhone,
          address: cleanAddress,
          city: String(payload.city || matchedClient.city || '').trim(),
          state: String(payload.state || matchedClient.state || '').trim(),
          pinCode: String(payload.pinCode || matchedClient.pinCode || '').trim(),
          profilePhotoDataUrl:
            payload.profilePhotoDataUrl !== undefined
              ? String(payload.profilePhotoDataUrl || '')
              : matchedClient.profilePhotoDataUrl || '',
          referralCode,
          referredBy: matchedClient.referredBy || cleanReferredBy || '',
          passwordSalt: salt,
          passwordHash: hash,
          runningPasswordEnc,
          passwordUpdatedAt: now,
          cart: Array.isArray(matchedClient.cart) ? matchedClient.cart : [],
          updatedAt: now,
        })
      : stripUndefinedDeep({
          id: newClientId,
          name: cleanName,
          email: gmailCheck.email,
          mobile: formattedPhone,
          whatsapp: formattedPhone,
          address: cleanAddress,
          city: String(payload.city || '').trim(),
          state: String(payload.state || '').trim(),
          pinCode: String(payload.pinCode || '').trim(),
          profilePhotoDataUrl: String(payload.profilePhotoDataUrl || ''),
          referralCode,
          referredBy: cleanReferredBy,
          passwordSalt: salt,
          passwordHash: hash,
          runningPasswordEnc,
          passwordUpdatedAt: now,
          cart: [],
          createdAt: now,
          updatedAt: now,
        });

    try {
      await setDoc(doc(db, CLIENTS_COL, client.id), client);
      syncRecordsToGoogleSheetsBackground({ client });
      return { client };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${CLIENTS_COL}/${client.id}`);
    }
  },

  async loginCustomerAccount(
    phone: string,
    password: string
  ): Promise<{ client: Client }> {
    const phoneCheck = normalizeIndianPhone(phone);
    const cleanPassword = String(password || '').trim();
    if (!phoneCheck.valid) {
      throw new Error(
        phoneCheck.error || 'Please enter a valid 10-digit Indian mobile number.'
      );
    }
    if (!cleanPassword) {
      throw new Error('Please enter your password.');
    }

    let existingClients: Client[] = [];
    try {
      const cliSnap = await getDocs(collection(db, CLIENTS_COL));
      existingClients = cliSnap.docs.map((d) => d.data() as Client);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    const matched = existingClients.find(
      (c) =>
        phoneNumbersMatch(c.mobile, phoneCheck.formatted) ||
        phoneNumbersMatch(c.whatsapp, phoneCheck.formatted)
    );

    if (!matched) {
      throw new Error(
        'No customer account found with this phone number. Please Create Account first.'
      );
    }
    if (!matched.passwordHash) {
      throw new Error(
        'Password is not set for this account yet. Use Forgot Password on WhatsApp or ask admin to set your password.'
      );
    }

    const valid = await verifyCustomerPassword(
      cleanPassword,
      matched.passwordSalt,
      matched.passwordHash
    );
    if (!valid) {
      throw new Error('Incorrect password. Please try again or use Forgot Password.');
    }

    return { client: matched };
  },

  async setClientPassword(clientId: string, newPassword: string): Promise<Client> {
    const cleanPassword = String(newPassword || '').trim();
    if (cleanPassword.length < 4) {
      throw new Error('Password must be at least 4 characters long.');
    }

    const ref = doc(db, CLIENTS_COL, clientId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer not found.');
      const existing = snap.data() as Client;
      const { salt, hash } = await hashCustomerPassword(cleanPassword);
      const runningPasswordEnc = encryptRunningPassword(cleanPassword, salt);
      const now = new Date().toISOString();
      const updated: Client = stripUndefinedDeep({
        ...existing,
        passwordSalt: salt,
        passwordHash: hash,
        runningPasswordEnc,
        passwordUpdatedAt: now,
        updatedAt: now,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Customer not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${clientId}`);
    }
  },

  async updateCustomerProfilePhoto(
    clientId: string,
    profilePhotoDataUrl: string
  ): Promise<Client> {
    const ref = doc(db, CLIENTS_COL, clientId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer account not found.');
      const existing = snap.data() as Client;
      const now = new Date().toISOString();
      const updated: Client = stripUndefinedDeep({
        ...existing,
        profilePhotoDataUrl: String(profilePhotoDataUrl || ''),
        updatedAt: now,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Customer account not found.') {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${clientId}`);
    }
  },

  async updateCustomerCoverPhoto(
    clientId: string,
    coverPhotoDataUrl: string
  ): Promise<Client> {
    const ref = doc(db, CLIENTS_COL, clientId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer account not found.');
      const existing = snap.data() as Client;
      const now = new Date().toISOString();
      const updated: Client = stripUndefinedDeep({
        ...existing,
        coverPhotoDataUrl: String(coverPhotoDataUrl || '').trim().slice(0, 1000),
        updatedAt: now,
      });
      await setDoc(ref, updated);
      return sanitizePublicClient(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'Customer account not found.') {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${clientId}`);
    }
  },

  async createGuestGgCustomer(preferredName?: string): Promise<Client> {
    const cleanedName = String(preferredName || '').trim();
    if (cleanedName) {
      const check = validateGuestDisplayName(cleanedName, 'Guest Name');
      if (!check.valid) {
        throw new Error(check.error);
      }
    }

    await hydrateDeviceGuestStorage();
    const deviceId = getOrCreateDeviceInstallId();
    const storedProfile = getStoredDeviceGuestProfile();
    const now = new Date().toISOString();

    // 1. Check if a guest profile already exists for this device (local cache first, then Firestore deviceId lookup)
    let existingGuest: Client | null = null;
    if (storedProfile?.clientId) {
      try {
        const snap = await getDoc(doc(db, CLIENTS_COL, storedProfile.clientId));
        if (snap.exists()) {
          const data = snap.data() as Client;
          if (
            data.isGuest ||
            data.authProvider === 'guest' ||
            data.id.startsWith('guest-')
          ) {
            existingGuest = data;
          }
        }
      } catch {
        // Fallback to deviceId query below
      }
    }

    if (!existingGuest) {
      try {
        const q = query(
          collection(db, CLIENTS_COL),
          where('deviceId', '==', deviceId),
          limit(5)
        );
        const snap = await getDocs(q);
        for (const docSnap of snap.docs) {
          const data = docSnap.data() as Client;
          if (
            data.isGuest ||
            data.authProvider === 'guest' ||
            data.id.startsWith('guest-')
          ) {
            existingGuest = data;
            break;
          }
        }
      } catch {
        // Ignore query error and proceed to create if needed
      }
    }

    if (existingGuest) {
      let updatedRecord: Client = existingGuest;
      const needsDeviceAttach = existingGuest.deviceId !== deviceId;
      const nextName =
        cleanedName && cleanedName !== existingGuest.name
          ? validateGuestDisplayName(cleanedName, 'Guest Name').cleaned
          : existingGuest.name;
      const needsNameUpdate = nextName !== existingGuest.name;

      if (needsDeviceAttach || needsNameUpdate) {
        updatedRecord = stripUndefinedDeep({
          ...existingGuest,
          name: nextName,
          deviceId,
          updatedAt: now,
        });
        try {
          await setDoc(doc(db, CLIENTS_COL, existingGuest.id), updatedRecord);
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.UPDATE,
            `${CLIENTS_COL}/${existingGuest.id}`
          );
        }
      }

      setStoredDeviceGuestProfile({
        clientId: updatedRecord.id,
        deviceId,
        name: updatedRecord.name,
      });
      return sanitizePublicClient(updatedRecord);
    }

    // 2. First-time guest creation on this device: tie permanently to deviceId
    const finalName = cleanedName
      ? validateGuestDisplayName(cleanedName, 'Guest Name').cleaned
      : generateRandomGuestName();

    const randomSuffix =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const id = `guest-${randomSuffix}`;

    const guestClient: Client = stripUndefinedDeep({
      id,
      name: finalName,
      mobile: '',
      whatsapp: '',
      address: '',
      state: '',
      city: '',
      pinCode: '',
      authProvider: 'guest',
      deviceId,
      isGuest: true,
      profileCompleted: true,
      createdAt: now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, CLIENTS_COL, id), guestClient);
      setStoredDeviceGuestProfile({
        clientId: id,
        deviceId,
        name: finalName,
      });
      return sanitizePublicClient(guestClient);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${CLIENTS_COL}/${id}`);
    }
  },

  async lookupClientByFullPhone(fullPhone: string): Promise<Client | null> {
    const phoneCheck = normalizeAsianPhone(fullPhone);
    const normalizedFull = phoneCheck.valid
      ? phoneCheck.formatted
      : String(fullPhone || '').trim();
    if (!normalizedFull) {
      return null;
    }

    const candidates: Client[] = [];
    const seenIds = new Set<string>();
    const pushUnique = (c: Client) => {
      if (!seenIds.has(c.id)) {
        seenIds.add(c.id);
        candidates.push(c);
      }
    };

    try {
      const qNorm = query(
        collection(db, CLIENTS_COL),
        where('normalizedPhone', '==', normalizedFull),
        limit(10)
      );
      const qMob = query(
        collection(db, CLIENTS_COL),
        where('mobile', '==', normalizedFull),
        limit(10)
      );
      const [snapNorm, snapMob] = await Promise.all([getDocs(qNorm), getDocs(qMob)]);
      snapNorm.docs.forEach((d) => pushUnique(d.data() as Client));
      snapMob.docs.forEach((d) => pushUnique(d.data() as Client));

      if (candidates.length === 0) {
        const allSnap = await getDocs(collection(db, CLIENTS_COL));
        for (const docSnap of allSnap.docs) {
          const c = docSnap.data() as Client;
          if (
            c.normalizedPhone === normalizedFull ||
            phoneNumbersMatch(c.mobile, normalizedFull) ||
            phoneNumbersMatch(c.whatsapp, normalizedFull) ||
            phoneNumbersMatch(c.phone, normalizedFull)
          ) {
            pushUnique(c);
          }
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    if (candidates.length === 0) return null;

    const sorted = [...candidates].sort((a, b) => {
      const score = (c: Client) =>
        (c.normalizedPhone === normalizedFull ? 8 : 0) +
        (c.kycVerified && c.kycEmail ? 6 : 0) +
        (!c.isGuest ? 4 : 0) +
        (c.profilePhotoDataUrl ? 2 : 0) +
        (c.name ? 1 : 0);
      return score(b) - score(a);
    });

    return sanitizePublicClient(sorted[0]);
  },

  async completePhoneSignInOrRegister(payload: {
    fullPhone: string;
    name: string;
    profilePhotoDataUrl?: string;
    existingClientId?: string;
    kycLoginOtpId?: string;
  }): Promise<Client> {
    const phoneCheck = normalizeAsianPhone(payload.fullPhone);
    if (!phoneCheck.valid) {
      throw new Error(phoneCheck.error || 'Please enter a valid mobile number.');
    }
    const cleanFullPhone = phoneCheck.formatted;
    const nameCheck = validateGuestDisplayName(payload.name, 'Name');
    if (!nameCheck.valid) {
      throw new Error(nameCheck.error);
    }

    await hydrateDeviceGuestStorage();
    const deviceId = getOrCreateDeviceInstallId();
    const now = new Date().toISOString();
    const cleanPhotoInput =
      payload.profilePhotoDataUrl !== undefined
        ? String(payload.profilePhotoDataUrl).trim()
        : undefined;

    let matched: Client | null = null;
    if (payload.existingClientId) {
      try {
        const snap = await getDoc(doc(db, CLIENTS_COL, payload.existingClientId));
        if (snap.exists()) {
          matched = snap.data() as Client;
        }
      } catch {
        // fallback to full phone lookup
      }
    }

    if (!matched) {
      try {
        const allSnap = await getDocs(collection(db, CLIENTS_COL));
        const all = allSnap.docs.map((d) => d.data() as Client);
        const matches = all.filter(
          (c) =>
            c.normalizedPhone === cleanFullPhone ||
            phoneNumbersMatch(c.mobile, cleanFullPhone) ||
            phoneNumbersMatch(c.whatsapp, cleanFullPhone) ||
            phoneNumbersMatch(c.phone, cleanFullPhone)
        );
        if (matches.length > 0) {
          matches.sort((a, b) => {
            const score = (c: Client) =>
              (c.normalizedPhone === cleanFullPhone ? 8 : 0) +
              (c.kycVerified && c.kycEmail ? 6 : 0) +
              (!c.isGuest ? 4 : 0) +
              (c.profilePhotoDataUrl ? 2 : 0) +
              (c.name ? 1 : 0);
            return score(b) - score(a);
          });
          matched = matches[0];
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
      }
    }

    const detectedCountry =
      phoneCheck.dialCode === '+880'
        ? 'BD'
        : phoneCheck.dialCode === '+91'
          ? 'IN'
          : matched?.detectedCountry;

    if (matched) {
      const kycEmailClean = normalizeRecoveryEmail(matched.kycEmail || '');
      let verifiedLoginOtpId = '';
      if (matched.kycVerified && kycEmailClean) {
        await assertVerifiedEmailOtp(
          payload.kycLoginOtpId,
          kycEmailClean,
          'gg_phone_login'
        );
        verifiedLoginOtpId = String(payload.kycLoginOtpId || '').trim();
      }

      const nextPhoto =
        cleanPhotoInput !== undefined && cleanPhotoInput.length > 0
          ? cleanPhotoInput
          : String(matched.profilePhotoDataUrl || '').trim();
      const nextHandle = deriveDefaultGgHandle({
        id: matched.id,
        name: nameCheck.cleaned,
        ggHandle: matched.ggHandle,
      });
      const updated: Client = stripUndefinedDeep({
        ...matched,
        name: nameCheck.cleaned,
        mobile: matched.mobile || cleanFullPhone,
        phone: matched.phone || cleanFullPhone,
        normalizedPhone: cleanFullPhone,
        whatsapp: matched.whatsapp || cleanFullPhone,
        profilePhotoDataUrl: nextPhoto,
        ggHandle: nextHandle,
        deviceId,
        detectedCountry,
        isGuest: false,
        profileCompleted: true,
        updatedAt: now,
      });

      try {
        await setDoc(doc(db, CLIENTS_COL, matched.id), updated);
        if (verifiedLoginOtpId) {
          await updateDoc(doc(db, EMAIL_OTPS_COL, verifiedLoginOtpId), {
            used: true,
            usedAt: now,
            updatedAt: now,
          }).catch(() => undefined);
        }
        syncRecordsToGoogleSheetsBackground({ client: updated });
        return sanitizePublicClient(updated);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${matched.id}`);
      }
    }

    const randomSuffix =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const id = `cust-${randomSuffix}`;
    const ggHandle = deriveDefaultGgHandle({
      id,
      name: nameCheck.cleaned,
    });
    const referralCode = getCustomerReferralCode({
      id,
      mobile: cleanFullPhone,
    });

    const created: Client = stripUndefinedDeep({
      id,
      name: nameCheck.cleaned,
      mobile: cleanFullPhone,
      phone: cleanFullPhone,
      normalizedPhone: cleanFullPhone,
      whatsapp: cleanFullPhone,
      address: '',
      city: '',
      state: '',
      pinCode: '',
      profilePhotoDataUrl: cleanPhotoInput || '',
      ggHandle,
      referralCode,
      authProvider: 'phone',
      deviceId,
      detectedCountry,
      isGuest: false,
      profileCompleted: true,
      cart: [],
      favoriteProductIds: [],
      savedAddresses: [],
      createdAt: now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, CLIENTS_COL, id), created);
      syncRecordsToGoogleSheetsBackground({ client: created });
      return sanitizePublicClient(created);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${CLIENTS_COL}/${id}`);
    }
  },

  async updateCustomerDisplayProfile(
    clientId: string,
    payload: {
      name: string;
      ggHandle?: string;
      whatsapp?: string;
      address?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      bio?: string;
      age?: number | '';
      birthday?: string;
      country?: string;
      district?: string;
      roleType?: GgProfileRoleType | '';
      schoolName?: string;
      workTitle?: string;
      infoVisibility?: GgProfileInfoVisibility;
      profileLocked?: boolean;
      workplace?: string;
      education?: string;
      hometown?: string;
      coverPhotoDataUrl?: string;
    }
  ): Promise<Client> {
    const ref = doc(db, CLIENTS_COL, clientId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer account not found.');
      const existing = snap.data() as Client;
      const isGuestAccount = Boolean(
        existing.isGuest ||
          existing.authProvider === 'guest' ||
          clientId.startsWith('guest-')
      );
      const nameCheck = isGuestAccount
        ? validateGuestDisplayName(payload.name, 'Display Name')
        : validateEnglishName(payload.name, 'Customer Name');
      if (!nameCheck.valid) {
        throw new Error(nameCheck.error);
      }
      const formattedWhatsapp = payload.whatsapp?.trim()
        ? formatPhoneWithPlus91(payload.whatsapp)
        : isGuestAccount && payload.whatsapp !== undefined
          ? ''
          : existing.whatsapp || existing.mobile;
      const nextHandle =
        payload.ggHandle !== undefined
          ? formatGgHandle(payload.ggHandle, nameCheck.cleaned, clientId)
          : deriveDefaultGgHandle({
              id: clientId,
              name: nameCheck.cleaned,
              ggHandle: existing.ggHandle,
            });
      let nextAge = existing.age;
      if (payload.age !== undefined) {
        if (payload.age === '' || payload.age === null) {
          nextAge = undefined;
        } else {
          const parsedAge = Number(payload.age);
          if (!Number.isFinite(parsedAge) || parsedAge < 1 || parsedAge > 130) {
            throw new Error('Please enter a valid age between 1 and 130.');
          }
          nextAge = Math.round(parsedAge);
        }
      }
      const nextRoleType: GgProfileRoleType | undefined =
        payload.roleType !== undefined
          ? payload.roleType === 'student' || payload.roleType === 'working'
            ? payload.roleType
            : undefined
          : existing.roleType;
      const nextSchoolName =
        payload.schoolName !== undefined
          ? String(payload.schoolName).trim().slice(0, 140)
          : existing.schoolName;
      const nextWorkTitle =
        payload.workTitle !== undefined
          ? String(payload.workTitle).trim().slice(0, 140)
          : existing.workTitle;
      const nextInfoVisibility: GgProfileInfoVisibility | undefined =
        payload.infoVisibility !== undefined
          ? payload.infoVisibility === 'everyone' ||
            payload.infoVisibility === 'friends' ||
            payload.infoVisibility === 'only_me'
            ? payload.infoVisibility
            : 'everyone'
          : existing.infoVisibility;

      const now = new Date().toISOString();
      const updated: Client = stripUndefinedDeep({
        ...existing,
        name: nameCheck.cleaned,
        ggHandle: nextHandle,
        whatsapp: formattedWhatsapp,
        address:
          payload.address !== undefined
            ? String(payload.address).trim().slice(0, 400)
            : existing.address || '',
        city:
          payload.city !== undefined
            ? String(payload.city).trim().slice(0, 80)
            : existing.city || '',
        state:
          payload.state !== undefined
            ? String(payload.state).trim().slice(0, 80)
            : existing.state || '',
        pinCode:
          payload.pinCode !== undefined
            ? String(payload.pinCode).trim().slice(0, 20)
            : existing.pinCode || '',
        bio:
          payload.bio !== undefined
            ? String(payload.bio).trim().slice(0, 400)
            : existing.bio || '',
        age: nextAge,
        birthday:
          payload.birthday !== undefined
            ? String(payload.birthday).trim().slice(0, 40) || undefined
            : existing.birthday,
        country:
          payload.country !== undefined
            ? String(payload.country).trim().slice(0, 80)
            : existing.country,
        district:
          payload.district !== undefined
            ? String(payload.district).trim().slice(0, 80)
            : existing.district,
        roleType: nextRoleType,
        schoolName: nextSchoolName,
        workTitle: nextWorkTitle,
        infoVisibility: nextInfoVisibility,
        profileLocked:
          payload.profileLocked !== undefined
            ? Boolean(payload.profileLocked)
            : existing.profileLocked,
        workplace:
          payload.workplace !== undefined
            ? String(payload.workplace).trim().slice(0, 120)
            : nextRoleType === 'working' && nextWorkTitle
              ? nextWorkTitle.slice(0, 120)
              : existing.workplace || '',
        education:
          payload.education !== undefined
            ? String(payload.education).trim().slice(0, 120)
            : nextRoleType === 'student' && nextSchoolName
              ? nextSchoolName.slice(0, 120)
              : existing.education || '',
        hometown:
          payload.hometown !== undefined
            ? String(payload.hometown).trim().slice(0, 120)
            : existing.hometown || '',
        coverPhotoDataUrl:
          payload.coverPhotoDataUrl !== undefined
            ? String(payload.coverPhotoDataUrl).trim().slice(0, 1000)
            : existing.coverPhotoDataUrl,
        updatedAt: now,
      });
      await setDoc(ref, updated);
      if (isGuestAccount) {
        setStoredDeviceGuestProfile({
          clientId: updated.id,
          deviceId: updated.deviceId || getOrCreateDeviceInstallId(),
          name: updated.name,
        });
      }
      return sanitizePublicClient(updated);
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === 'Customer account not found.' ||
          error.message.includes('Name') ||
          error.message.includes('age'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${clientId}`);
    }
  },

  async updateCustomerCart(
    clientId: string,
    cart: CustomerCartItem[]
  ): Promise<Client> {
    const ref = doc(db, CLIENTS_COL, clientId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer account not found.');
      const existing = snap.data() as Client;
      const cleanCart: CustomerCartItem[] = (Array.isArray(cart) ? cart : []).map(
        (item) => ({
          id: String(item.id),
          productId: item.productId ? String(item.productId) : '',
          productNumber: item.productNumber
            ? String(item.productNumber).trim()
            : undefined,
          name: String(item.name || '').trim(),
          category: item.category ? String(item.category).trim() : '',
          size: item.size ? String(item.size).trim() : '',
          color: item.color ? String(item.color).trim() : '',
          price: Math.max(0, Number(safeNum(item.price, 0).toFixed(2))),
          originalPrice:
            item.originalPrice !== undefined
              ? Math.max(0, Number(safeNum(item.originalPrice, 0).toFixed(2)))
              : undefined,
          quantity: Math.max(1, Math.floor(safeNum(item.quantity, 1))),
          imageDataUrl: item.imageDataUrl ? String(item.imageDataUrl) : '',
          sellerId: item.sellerId ? String(item.sellerId) : '',
          sellerName: item.sellerName ? String(item.sellerName).trim() : '',
          sourceUrl: item.sourceUrl ? String(item.sourceUrl).trim() : undefined,
          sourcePlatform: item.sourcePlatform,
        })
      );
      const now = new Date().toISOString();
      const updated: Client = stripUndefinedDeep({
        ...existing,
        cart: cleanCart,
        updatedAt: now,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Customer account not found.') {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${clientId}`);
    }
  },

  async fetchPublicSettingsOnly(): Promise<BusinessSettings> {
    try {
      const snap = await getDoc(doc(db, SETTINGS_COL, SETTINGS_DOC));
      if (snap.exists()) {
        return mergeBusinessSettings(snap.data() as Partial<BusinessSettings>);
      }
      return mergeBusinessSettings();
    } catch {
      return mergeBusinessSettings();
    }
  },

  async resolveGoogleCustomerAccount(payload: {
    uid: string;
    email?: string | null;
    displayName?: string | null;
    photoURL?: string | null;
    detectedCountry?: string;
    isBangladesh?: boolean;
  }): Promise<{ client: Client | null; needsOnboarding: boolean }> {
    const cleanUid = String(payload.uid || '').trim();
    const cleanEmail = String(payload.email || '').trim().toLowerCase();
    const cleanPhoto = String(payload.photoURL || '').trim();
    if (!cleanUid) {
      throw new Error('Google authentication account ID is missing.');
    }

    let matched: Client | undefined;
    try {
      const byUidSnap = await getDocs(
        query(collection(db, CLIENTS_COL), where('authUid', '==', cleanUid))
      );
      if (!byUidSnap.empty) {
        matched = byUidSnap.docs[0].data() as Client;
      }

      if (!matched && cleanEmail) {
        const allClientsSnap = await getDocs(collection(db, CLIENTS_COL));
        const allClients = allClientsSnap.docs.map((d) => d.data() as Client);
        matched = allClients.find(
          (c) => String(c.email || '').trim().toLowerCase() === cleanEmail
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    if (!matched) {
      return { client: null, needsOnboarding: true };
    }

    const isBdAccount = Boolean(
      payload.isBangladesh ||
        String(payload.detectedCountry || '').toUpperCase() === 'BD' ||
        String(matched.detectedCountry || '').toUpperCase() === 'BD'
    );

    const phoneValid = normalizeAsianPhone(matched.mobile).valid;
    const hasName = Boolean(String(matched.name || '').trim());
    const hasPhoto = Boolean(String(matched.profilePhotoDataUrl || cleanPhoto).trim());
    const isComplete = isBdAccount
      ? hasName && hasPhoto && matched.profileCompleted !== false
      : phoneValid && matched.profileCompleted !== false;

    if (!isComplete) {
      return { client: matched, needsOnboarding: true };
    }

    const desiredCountry = isBdAccount ? 'BD' : matched.detectedCountry;
    const inferredNormalizedPhone = isValidIndianPhone(matched.phone || matched.mobile || '')
      ? normalizeIndianPhoneDigits(matched.phone || matched.mobile || '')
      : matched.normalizedPhone || '';
    const needsSync =
      matched.authUid !== cleanUid ||
      matched.authProvider !== (matched.authProvider || 'google') ||
      (inferredNormalizedPhone && matched.normalizedPhone !== inferredNormalizedPhone) ||
      (cleanEmail && String(matched.email || '').trim().toLowerCase() !== cleanEmail) ||
      (!matched.profilePhotoDataUrl && cleanPhoto) ||
      (desiredCountry && matched.detectedCountry !== desiredCountry) ||
      matched.profileCompleted !== true;

    if (needsSync) {
      const now = new Date().toISOString();
      const updated: Client = stripUndefinedDeep({
        ...matched,
        authUid: cleanUid,
        authProvider: matched.authProvider || 'google',
        normalizedPhone: inferredNormalizedPhone || undefined,
        email: cleanEmail || matched.email || '',
        profilePhotoDataUrl: matched.profilePhotoDataUrl || cleanPhoto || '',
        detectedCountry: desiredCountry,
        profileCompleted: true,
        referralCode:
          matched.referralCode ||
          getCustomerReferralCode({
            id: matched.id,
            mobile: matched.mobile,
            referralCode: matched.referralCode,
          }),
        updatedAt: now,
      });
      try {
        await setDoc(doc(db, CLIENTS_COL, matched.id), updated);
        syncRecordsToGoogleSheetsBackground({ client: updated });
        return { client: updated, needsOnboarding: false };
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${matched.id}`);
      }
    }

    return { client: matched, needsOnboarding: false };
  },

  async completeGoogleCustomerOnboarding(payload: {
    uid: string;
    email?: string | null;
    name: string;
    mobile?: string;
    profilePhotoDataUrl?: string;
    referredBy?: string;
    detectedCountry?: string;
    isBangladesh?: boolean;
  }): Promise<Client> {
    const cleanUid = String(payload.uid || '').trim();
    const cleanEmail = String(payload.email || '').trim().toLowerCase();
    const isBdFlow = Boolean(
      payload.isBangladesh ??
        (String(payload.detectedCountry || '').toUpperCase() === 'BD' ||
          detectClientBangladeshFallback())
    );
    const nameCheck = validateEnglishName(payload.name, 'Full Name');
    const rawMobile = String(payload.mobile || '').trim();
    const cleanPhotoInput = String(
      payload.profilePhotoDataUrl !== undefined ? payload.profilePhotoDataUrl : ''
    ).trim();

    if (!cleanUid) {
      throw new Error('Please sign in with Google first.');
    }
    if (!nameCheck.valid) {
      throw new Error(nameCheck.error);
    }

    let cleanPhone = '';
    if (rawMobile && rawMobile.toLowerCase() !== 'not provided') {
      const phoneCheck = normalizeAsianPhone(
        rawMobile,
        isBdFlow ? '+880' : '+91'
      );
      if (!phoneCheck.valid) {
        throw new Error(
          phoneCheck.error || 'Please enter a valid mobile number.'
        );
      }
      cleanPhone = phoneCheck.formatted;
    } else if (!isBdFlow) {
      throw new Error('Please enter a valid mobile number.');
    }

    const cleanName = nameCheck.cleaned;
    const cleanReferredBy = String(payload.referredBy || '').trim().toUpperCase();

    let allClients: Client[] = [];
    try {
      const snap = await getDocs(collection(db, CLIENTS_COL));
      allClients = snap.docs.map((d) => d.data() as Client);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    const matched =
      allClients.find((c) => c.authUid === cleanUid) ||
      (cleanEmail
        ? allClients.find(
            (c) => String(c.email || '').trim().toLowerCase() === cleanEmail
          )
        : undefined) ||
      (cleanPhone
        ? allClients.find(
            (c) =>
              phoneNumbersMatch(c.mobile, cleanPhone) ||
              phoneNumbersMatch(c.whatsapp, cleanPhone)
          )
        : undefined);

    const finalPhotoUrl = cleanPhotoInput || String(matched?.profilePhotoDataUrl || '').trim();
    if (isBdFlow && !finalPhotoUrl) {
      throw new Error('Please upload a profile photo to complete your account.');
    }

    const now = new Date().toISOString();
    const id = matched ? matched.id : `cli-${crypto.randomUUID()}`;
    const resolvedReferralCode =
      matched?.referralCode && matched.referralCode.trim()
        ? matched.referralCode.trim()
        : getCustomerReferralCode({ id, mobile: cleanPhone });

    let finalReferredBy = matched?.referredBy || '';
    if (!finalReferredBy && cleanReferredBy && cleanReferredBy !== resolvedReferralCode) {
      const referrerExists = allClients.some(
        (c) =>
          c.id !== id &&
          getCustomerReferralCode({
            id: c.id,
            mobile: c.mobile,
            referralCode: c.referralCode,
          }) === cleanReferredBy
      );
      if (referrerExists) {
        finalReferredBy = cleanReferredBy;
      }
    }

    const resolvedCountry = isBdFlow
      ? 'BD'
      : payload.detectedCountry || matched?.detectedCountry;
    const existingCleanWhatsapp =
      matched?.whatsapp && matched.whatsapp.toLowerCase() !== 'not provided'
        ? formatPhoneWithPlus91(matched.whatsapp)
        : '';

    const normalizedIndianDigits = isValidIndianPhone(cleanPhone)
      ? normalizeIndianPhoneDigits(cleanPhone)
      : '';

    const client: Client = stripUndefinedDeep({
      ...(matched || {}),
      id,
      name: cleanName,
      email: cleanEmail || matched?.email || '',
      authUid: cleanUid,
      authProvider: matched?.authProvider || 'google',
      profileCompleted: true,
      detectedCountry: resolvedCountry,
      mobile: cleanPhone,
      phone: cleanPhone || matched?.phone || '',
      normalizedPhone: normalizedIndianDigits || matched?.normalizedPhone || undefined,
      whatsapp: existingCleanWhatsapp || cleanPhone,
      address: matched?.address || '',
      city: matched?.city || '',
      state: matched?.state || '',
      pinCode: matched?.pinCode || '',
      profilePhotoDataUrl: finalPhotoUrl,
      cart: Array.isArray(matched?.cart) ? matched.cart : [],
      favoriteProductIds: Array.isArray(matched?.favoriteProductIds)
        ? matched.favoriteProductIds
        : [],
      referralCode: resolvedReferralCode,
      referredBy: finalReferredBy,
      categoryInterests: matched?.categoryInterests || {},
      totalCategoryOrders: matched?.totalCategoryOrders || 0,
      createdAt: matched ? matched.createdAt : now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, CLIENTS_COL, client.id), client);
      syncRecordsToGoogleSheetsBackground({ client });
      return client;
    } catch (error) {
      if (isBdFlow && !cleanPhone && isPermissionDeniedError(error)) {
        const fallbackClient: Client = stripUndefinedDeep({
          ...client,
          mobile: 'Not provided',
          whatsapp: client.whatsapp || 'Not provided',
        });
        try {
          await setDoc(doc(db, CLIENTS_COL, fallbackClient.id), fallbackClient);
          syncRecordsToGoogleSheetsBackground({ client: fallbackClient });
          return fallbackClient;
        } catch (fallbackErr) {
          handleFirestoreError(
            fallbackErr,
            OperationType.WRITE,
            `${CLIENTS_COL}/${fallbackClient.id}`
          );
        }
      }
      handleFirestoreError(error, OperationType.WRITE, `${CLIENTS_COL}/${client.id}`);
    }
  },

  async checkPhonePasswordSignupAvailability(
    rawPhone: string,
    recoveryEmail?: string
  ): Promise<{
    phone10: string;
    formattedPhone: string;
    internalAliasEmail: string;
  }> {
    const phone10 = normalizeIndianPhoneDigits(rawPhone);
    if (!isValidIndianPhone(phone10)) {
      throw new Error('Please enter a valid 10-digit Indian mobile number.');
    }
    const formattedPhone = `+91${phone10}`;
    const internalAliasEmail = phoneToInternalAuthEmail(phone10);
    const cleanRecovery = normalizeRecoveryEmail(recoveryEmail || '');
    if (
      cleanRecovery &&
      (!isValidRecoveryEmail(cleanRecovery) || isInternalCustomerAuthEmail(cleanRecovery))
    ) {
      throw new Error('Please enter a valid email address or leave it blank.');
    }

    let allClients: Client[] = [];
    try {
      const snap = await getDocs(collection(db, CLIENTS_COL));
      allClients = snap.docs.map((d) => d.data() as Client);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    const matched = allClients.find(
      (c) =>
        c.normalizedPhone === phone10 ||
        normalizeIndianPhoneDigits(c.phone || c.mobile) === phone10 ||
        phoneNumbersMatch(c.mobile, formattedPhone) ||
        phoneNumbersMatch(c.whatsapp, formattedPhone)
    );

    if (
      matched &&
      (matched.authProvider === 'phone_password' ||
        (matched.authUid && isInternalCustomerAuthEmail(matched.authEmail || '')) ||
        Boolean(matched.passwordHash))
    ) {
      throw new Error('This mobile number is already registered. Please log in.');
    }

    if (
      matched &&
      matched.authUid &&
      (matched.authProvider === 'google' ||
        (Boolean(matched.email) && !isInternalCustomerAuthEmail(matched.authEmail || '')))
    ) {
      throw new Error(
        'This mobile number is already linked to a Google Sign-In account. Please tap Continue with Google to sign in.'
      );
    }

    if (cleanRecovery) {
      const recoveryTaken = allClients.find(
        (c) =>
          c.id !== matched?.id &&
          (c.authProvider === 'phone_password' || Boolean(c.passwordHash)) &&
          (normalizeRecoveryEmail(c.recoveryEmail || '') === cleanRecovery ||
            normalizeRecoveryEmail(c.email || '') === cleanRecovery ||
            normalizeRecoveryEmail(c.authEmail || '') === cleanRecovery)
      );
      if (recoveryTaken) {
        throw new Error(
          'This email is already linked to another customer account. Please use a different email or leave it blank.'
        );
      }
    }

    return { phone10, formattedPhone, internalAliasEmail };
  },

  async lookupPhonePasswordAuthCandidates(rawPhone: string): Promise<{
    client: Client | null;
    phone10: string;
    candidateEmails: string[];
  }> {
    const phone10 = normalizeIndianPhoneDigits(rawPhone);
    if (!isValidIndianPhone(phone10)) {
      throw new Error('Please enter a valid 10-digit Indian mobile number.');
    }
    const formattedPhone = `+91${phone10}`;
    const internalAliasEmail = phoneToInternalAuthEmail(phone10);

    let allClients: Client[] = [];
    try {
      const snap = await getDocs(collection(db, CLIENTS_COL));
      allClients = snap.docs.map((d) => d.data() as Client);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    const matchesPhone = (c: Client) =>
      c.normalizedPhone === phone10 ||
      normalizeIndianPhoneDigits(c.phone || c.mobile) === phone10 ||
      phoneNumbersMatch(c.mobile, formattedPhone) ||
      phoneNumbersMatch(c.whatsapp, formattedPhone);

    const matched =
      allClients.find((c) => c.authProvider === 'phone_password' && matchesPhone(c)) ||
      allClients.find((c) => Boolean(c.passwordHash) && matchesPhone(c)) ||
      allClients.find(matchesPhone) ||
      null;

    const candidates: string[] = [];
    const pushEmail = (val?: string) => {
      const clean = String(val || '').trim().toLowerCase();
      if (clean && clean.includes('@') && !candidates.includes(clean)) {
        candidates.push(clean);
      }
    };

    if (matched) {
      pushEmail(matched.authEmail);
      pushEmail(matched.recoveryEmail);
      if (matched.authProvider === 'phone_password') {
        pushEmail(matched.email);
      }
    }
    pushEmail(internalAliasEmail);

    return {
      client: matched,
      phone10,
      candidateEmails: candidates,
    };
  },

  async syncPhonePasswordCustomerProfile(payload: {
    uid?: string;
    authEmail: string;
    phone: string;
    name?: string;
    recoveryEmail?: string;
    password?: string;
    securityQuestion?: string;
    securityAnswer?: string;
    referredBy?: string;
    mode: 'signup' | 'login';
  }): Promise<Client> {
    const phone10 = normalizeIndianPhoneDigits(payload.phone);
    if (!isValidIndianPhone(phone10)) {
      throw new Error('Please enter a valid 10-digit Indian mobile number.');
    }
    const cleanUid =
      String(payload.uid || '').trim() ||
      (payload.mode === 'signup' ? `phone-${phone10}` : '');
    const cleanAuthEmail = String(payload.authEmail || '').trim().toLowerCase();
    if (!cleanUid) {
      throw new Error('Authentication session is missing. Please try again.');
    }

    const formattedPhone = `+91${phone10}`;
    const cleanRecoveryEmail = normalizeRecoveryEmail(payload.recoveryEmail || '');
    if (
      cleanRecoveryEmail &&
      (!isValidRecoveryEmail(cleanRecoveryEmail) ||
        isInternalCustomerAuthEmail(cleanRecoveryEmail))
    ) {
      throw new Error('Please enter a valid email address or leave it blank.');
    }

    const rawName = String(payload.name || '').trim();
    const nameCheck = rawName ? validateEnglishName(rawName, 'Full Name') : null;
    if (payload.mode === 'signup' && (!nameCheck || !nameCheck.valid)) {
      throw new Error(nameCheck?.error || 'Please enter your full name in English.');
    }

    let allClients: Client[] = [];
    try {
      const snap = await getDocs(collection(db, CLIENTS_COL));
      allClients = snap.docs.map((d) => d.data() as Client);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    const matched =
      allClients.find((c) => c.authUid === cleanUid) ||
      allClients.find(
        (c) =>
          c.normalizedPhone === phone10 ||
          normalizeIndianPhoneDigits(c.phone || c.mobile) === phone10 ||
          phoneNumbersMatch(c.mobile, formattedPhone) ||
          phoneNumbersMatch(c.whatsapp, formattedPhone)
      );

    if (
      payload.mode === 'login' &&
      matched &&
      matched.authUid === cleanUid &&
      matched.authProvider === 'phone_password' &&
      matched.phone === formattedPhone &&
      matched.mobile === formattedPhone &&
      matched.normalizedPhone === phone10 &&
      matched.authEmail === cleanAuthEmail &&
      matched.profileCompleted === true
    ) {
      return matched;
    }

    const now = new Date().toISOString();
    const id = matched ? matched.id : `cli-${crypto.randomUUID()}`;
    const resolvedReferralCode =
      matched?.referralCode && matched.referralCode.trim()
        ? matched.referralCode.trim()
        : getCustomerReferralCode({ id, mobile: formattedPhone });

    const cleanReferredBy = String(payload.referredBy || '').trim().toUpperCase();
    let finalReferredBy = matched?.referredBy || '';
    if (!finalReferredBy && cleanReferredBy && cleanReferredBy !== resolvedReferralCode) {
      const referrerExists = allClients.some(
        (c) =>
          c.id !== id &&
          getCustomerReferralCode({
            id: c.id,
            mobile: c.mobile,
            referralCode: c.referralCode,
          }) === cleanReferredBy
      );
      if (referrerExists) {
        finalReferredBy = cleanReferredBy;
      }
    }

    const existingRealEmail =
      matched?.email && !isInternalCustomerAuthEmail(matched.email)
        ? matched.email.trim().toLowerCase()
        : '';
    const inferredRecoveryEmail =
      cleanRecoveryEmail ||
      (matched?.recoveryEmail && !isInternalCustomerAuthEmail(matched.recoveryEmail)
        ? matched.recoveryEmail.trim().toLowerCase()
        : '') ||
      (!isInternalCustomerAuthEmail(cleanAuthEmail) ? cleanAuthEmail : '') ||
      existingRealEmail;

    const existingCleanWhatsapp =
      matched?.whatsapp && matched.whatsapp.toLowerCase() !== 'not provided'
        ? formatPhoneWithPlus91(matched.whatsapp)
        : '';

    const finalName =
      (nameCheck && nameCheck.valid ? nameCheck.cleaned : '') ||
      String(matched?.name || '').trim() ||
      'Customer';

    let nextPasswordSalt = matched?.passwordSalt;
    let nextPasswordHash = matched?.passwordHash;
    let nextPasswordUpdatedAt = matched?.passwordUpdatedAt;
    let nextPasswordResetAuthPending = matched?.passwordResetAuthPending;

    const cleanSignupPassword = String(payload.password || '').trim();
    if (payload.mode === 'signup' && cleanSignupPassword.length >= 6) {
      const hashed = await hashCustomerPassword(cleanSignupPassword);
      nextPasswordSalt = hashed.salt;
      nextPasswordHash = hashed.hash;
      nextPasswordUpdatedAt = now;
      nextPasswordResetAuthPending = false;
    }

    let nextSecurityQuestion = matched?.securityQuestion;
    let nextSecurityAnswerSalt = matched?.securityAnswerSalt;
    let nextSecurityAnswerHash = matched?.securityAnswerHash;
    const cleanSecQuestion = String(payload.securityQuestion || '').trim().slice(0, 180);
    const cleanSecAnswer = normalizeSecurityAnswer(payload.securityAnswer || '');
    if (payload.mode === 'signup' && cleanSecAnswer.length >= 2 && cleanSecQuestion) {
      const hashedAnswer = await hashCustomerPassword(cleanSecAnswer);
      nextSecurityQuestion = cleanSecQuestion;
      nextSecurityAnswerSalt = hashedAnswer.salt;
      nextSecurityAnswerHash = hashedAnswer.hash;
    }

    const client: Client = stripUndefinedDeep({
      ...(matched || {}),
      id,
      name: finalName,
      phone: formattedPhone,
      normalizedPhone: phone10,
      mobile: formattedPhone,
      whatsapp: existingCleanWhatsapp || formattedPhone,
      email: inferredRecoveryEmail || existingRealEmail || '',
      recoveryEmail: inferredRecoveryEmail || '',
      authEmail: cleanAuthEmail || matched?.authEmail || phoneToInternalAuthEmail(phone10),
      authProvider: 'phone_password',
      authUid: cleanUid,
      profileCompleted: true,
      passwordSalt: nextPasswordSalt,
      passwordHash: nextPasswordHash,
      passwordUpdatedAt: nextPasswordUpdatedAt,
      passwordResetAuthPending: nextPasswordResetAuthPending,
      securityQuestion: nextSecurityQuestion,
      securityAnswerSalt: nextSecurityAnswerSalt,
      securityAnswerHash: nextSecurityAnswerHash,
      address: matched?.address || '',
      city: matched?.city || '',
      state: matched?.state || '',
      pinCode: matched?.pinCode || '',
      profilePhotoDataUrl: matched?.profilePhotoDataUrl || '',
      cart: Array.isArray(matched?.cart) ? matched.cart : [],
      favoriteProductIds: Array.isArray(matched?.favoriteProductIds)
        ? matched.favoriteProductIds
        : [],
      referralCode: resolvedReferralCode,
      referredBy: finalReferredBy,
      categoryInterests: matched?.categoryInterests || {},
      totalCategoryOrders: matched?.totalCategoryOrders || 0,
      createdAt: matched ? matched.createdAt : now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, CLIENTS_COL, client.id), client);
      syncRecordsToGoogleSheetsBackground({ client });
      return client;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${CLIENTS_COL}/${client.id}`);
    }
  },

  async verifyPhonePasswordFallbackLogin(
    rawPhone: string,
    rawPassword: string
  ): Promise<Client> {
    const phone10 = normalizeIndianPhoneDigits(rawPhone);
    const cleanPassword = String(rawPassword || '').trim();
    if (!isValidIndianPhone(phone10)) {
      throw new Error('Please enter a valid 10-digit Indian mobile number.');
    }
    if (!cleanPassword) {
      throw new Error('Please enter your password.');
    }
    const formattedPhone = `+91${phone10}`;

    let allClients: Client[] = [];
    try {
      const snap = await getDocs(collection(db, CLIENTS_COL));
      allClients = snap.docs.map((d) => d.data() as Client);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    const matchesPhone = (c: Client) =>
      c.normalizedPhone === phone10 ||
      normalizeIndianPhoneDigits(c.phone || c.mobile) === phone10 ||
      phoneNumbersMatch(c.mobile, formattedPhone) ||
      phoneNumbersMatch(c.whatsapp, formattedPhone);

    const matched =
      allClients.find((c) => c.authProvider === 'phone_password' && matchesPhone(c)) ||
      allClients.find((c) => Boolean(c.passwordHash) && matchesPhone(c)) ||
      allClients.find(matchesPhone);

    if (!matched || !matched.passwordHash) {
      throw new Error('Incorrect mobile number or password.');
    }

    const valid = await verifyCustomerPassword(
      cleanPassword,
      matched.passwordSalt,
      matched.passwordHash
    );
    if (!valid) {
      throw new Error('Incorrect mobile number or password.');
    }

    return matched;
  },

  async lookupCustomerPasswordRecoveryTarget(rawIdentifier: string): Promise<
    | {
        canSendReset: true;
        mode: 'email_otp';
        clientId: string;
        phone10: string;
        resetEmail: string;
        maskedEmail: string;
      }
    | {
        canSendReset: true;
        mode: 'non_email_verify';
        clientId: string;
        phone10: string;
        maskedPhone: string;
        hasSecurityQuestion: boolean;
        securityQuestionLabel: string;
        hasPinCode: boolean;
        hasCity: boolean;
        hasRecentOrder: boolean;
        isLocked: boolean;
        lockMinutesRemaining: number;
      }
    | {
        canSendReset: false;
        reason: 'not_found' | 'google_account';
        maskedEmail?: string;
      }
  > {
    const trimmed = String(rawIdentifier || '').trim();
    if (!trimmed) {
      throw new Error('Please enter your 10-digit mobile number or recovery email.');
    }

    let allClients: Client[] = [];
    try {
      const snap = await getDocs(collection(db, CLIENTS_COL));
      allClients = snap.docs.map((d) => d.data() as Client);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    let matched: Client | undefined;
    if (trimmed.includes('@')) {
      const cleanEmail = normalizeRecoveryEmail(trimmed);
      if (!isValidRecoveryEmail(cleanEmail) || isInternalCustomerAuthEmail(cleanEmail)) {
        throw new Error('Please enter a valid recovery email address.');
      }
      matched =
        allClients.find(
          (c) =>
            c.authProvider === 'phone_password' &&
            (normalizeRecoveryEmail(c.recoveryEmail || '') === cleanEmail ||
              normalizeRecoveryEmail(c.email || '') === cleanEmail ||
              normalizeRecoveryEmail(c.authEmail || '') === cleanEmail)
        ) ||
        allClients.find(
          (c) =>
            normalizeRecoveryEmail(c.recoveryEmail || '') === cleanEmail ||
            normalizeRecoveryEmail(c.email || '') === cleanEmail ||
            normalizeRecoveryEmail(c.authEmail || '') === cleanEmail
        );
    } else {
      const phone10 = normalizeIndianPhoneDigits(trimmed);
      if (!isValidIndianPhone(phone10)) {
        throw new Error(
          'Please enter a valid 10-digit Indian mobile number or recovery email.'
        );
      }
      const formattedPhone = `+91${phone10}`;
      const matchesPhone = (c: Client) =>
        c.normalizedPhone === phone10 ||
        normalizeIndianPhoneDigits(c.phone || c.mobile) === phone10 ||
        phoneNumbersMatch(c.mobile, formattedPhone) ||
        phoneNumbersMatch(c.whatsapp, formattedPhone);

      matched =
        allClients.find((c) => c.authProvider === 'phone_password' && matchesPhone(c)) ||
        allClients.find((c) => Boolean(c.passwordHash) && matchesPhone(c)) ||
        allClients.find(matchesPhone);
    }

    if (!matched) {
      return { canSendReset: false, reason: 'not_found' };
    }

    const candidateRecovery = [
      matched.recoveryEmail,
      matched.email,
      matched.authEmail,
    ]
      .map((v) => normalizeRecoveryEmail(v || ''))
      .find(
        (v) => v && isValidRecoveryEmail(v) && !isInternalCustomerAuthEmail(v)
      );

    if (
      matched.authUid &&
      matched.authProvider !== 'phone_password' &&
      !matched.passwordHash &&
      !isInternalCustomerAuthEmail(matched.authEmail || '')
    ) {
      return {
        canSendReset: false,
        reason: 'google_account',
        maskedEmail: candidateRecovery
          ? maskEmailForDisplay(candidateRecovery)
          : undefined,
      };
    }

    const rawPhoneDigits = normalizeIndianPhoneDigits(
      matched.normalizedPhone || matched.phone || matched.mobile || ''
    );
    const phone10 = isValidIndianPhone(rawPhoneDigits) ? rawPhoneDigits : '';

    if (candidateRecovery) {
      return {
        canSendReset: true,
        mode: 'email_otp',
        clientId: matched.id,
        phone10,
        resetEmail: candidateRecovery,
        maskedEmail: maskEmailForDisplay(candidateRecovery),
      };
    }

    // No email linked on this account -> inspect available non-email verification signals
    // without exposing any stored PII (city, PIN, order number, or name) to the UI.
    const hasSecurityQuestion = Boolean(
      String(matched.securityQuestion || '').trim() &&
        String(matched.securityAnswerHash || '').trim()
    );
    const hasPinCode = String(matched.pinCode || '').trim().length >= 4;
    const hasCity = String(matched.city || '').trim().length >= 2;

    let hasRecentOrder = false;
    try {
      const ordersByClient = await getDocs(
        query(collection(db, ORDERS_COL), where('clientId', '==', matched.id))
      );
      if (!ordersByClient.empty) {
        hasRecentOrder = true;
      } else if (phone10) {
        const ordersByPhone = await getDocs(
          query(collection(db, ORDERS_COL), where('normalizedPhone', '==', phone10))
        );
        hasRecentOrder = !ordersByPhone.empty;
      }
    } catch {
      hasRecentOrder = false;
    }

    const lockedUntilMs = Date.parse(matched.recoveryLockedUntil || '');
    const nowMs = Date.now();
    const isLocked = Number.isFinite(lockedUntilMs) && lockedUntilMs > nowMs;
    const lockMinutesRemaining = isLocked
      ? Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 60_000))
      : 0;

    return {
      canSendReset: true,
      mode: 'non_email_verify',
      clientId: matched.id,
      phone10,
      maskedPhone: maskPhoneForDisplay(phone10 || matched.mobile),
      hasSecurityQuestion,
      securityQuestionLabel: hasSecurityQuestion
        ? String(matched.securityQuestion || '').trim()
        : '',
      hasPinCode,
      hasCity,
      hasRecentOrder,
      isLocked,
      lockMinutesRemaining,
    };
  },

  async verifyAndResetCustomerPasswordWithoutEmail(payload: {
    clientId?: string;
    phone: string;
    fullName: string;
    securityAnswer?: string;
    accountDetail?: string;
    newPassword: string;
  }): Promise<{ ok: boolean; phone10: string }> {
    const phone10 = normalizeIndianPhoneDigits(payload.phone);
    if (!isValidIndianPhone(phone10)) {
      throw new Error('Please enter your valid 10-digit registered mobile number.');
    }
    const cleanInputName = normalizeSecurityAnswer(payload.fullName || '');
    if (cleanInputName.length < 2) {
      throw new Error('Please enter your registered full name.');
    }
    const cleanNewPassword = String(payload.newPassword || '').trim();
    if (cleanNewPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.');
    }

    const formattedPhone = `+91${phone10}`;
    let matched: Client | undefined;
    try {
      if (payload.clientId) {
        const directSnap = await getDoc(
          doc(db, CLIENTS_COL, String(payload.clientId).trim())
        );
        if (directSnap.exists()) {
          matched = directSnap.data() as Client;
        }
      }
      if (!matched) {
        const snap = await getDocs(collection(db, CLIENTS_COL));
        const allClients = snap.docs.map((d) => d.data() as Client);
        const matchesPhone = (c: Client) =>
          c.normalizedPhone === phone10 ||
          normalizeIndianPhoneDigits(c.phone || c.mobile) === phone10 ||
          phoneNumbersMatch(c.mobile, formattedPhone) ||
          phoneNumbersMatch(c.whatsapp, formattedPhone);
        matched =
          allClients.find((c) => c.authProvider === 'phone_password' && matchesPhone(c)) ||
          allClients.find(matchesPhone);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    if (!matched) {
      throw new Error('No customer account matches that mobile number.');
    }

    const lockedUntilMs = Date.parse(matched.recoveryLockedUntil || '');
    if (Number.isFinite(lockedUntilMs) && lockedUntilMs > Date.now()) {
      const waitMins = Math.max(1, Math.ceil((lockedUntilMs - Date.now()) / 60_000));
      throw new Error(
        `Too many failed verification attempts. Please wait ${waitMins} minute${waitMins === 1 ? '' : 's'} or contact Glamour Galleria support.`
      );
    }

    const recordPhoneMatches =
      matched.normalizedPhone === phone10 ||
      normalizeIndianPhoneDigits(matched.phone || matched.mobile || '') === phone10 ||
      phoneNumbersMatch(matched.mobile, formattedPhone) ||
      phoneNumbersMatch(matched.whatsapp, formattedPhone);

    const recordNameMatches =
      normalizeSecurityAnswer(matched.name || '') === cleanInputName;

    const hasSecurityQuestion = Boolean(
      String(matched.securityQuestion || '').trim() &&
        String(matched.securityAnswerHash || '').trim()
    );

    let secondaryCheckPassed = false;
    if (hasSecurityQuestion) {
      const cleanSecAns = normalizeSecurityAnswer(payload.securityAnswer || '');
      if (!cleanSecAns) {
        throw new Error('Please enter the answer to your account security question.');
      }
      secondaryCheckPassed = await verifyCustomerPassword(
        cleanSecAns,
        matched.securityAnswerSalt,
        matched.securityAnswerHash
      );
    } else {
      const rawDetail = String(payload.accountDetail || '').trim();
      if (!rawDetail) {
        throw new Error(
          'Please enter your saved PIN code, delivery city, or a recent order number.'
        );
      }
      const normDetail = normalizeSecurityAnswer(rawDetail);
      const pinMatches =
        Boolean(String(matched.pinCode || '').trim()) &&
        String(matched.pinCode || '').trim() === rawDetail.replace(/\s+/g, '');
      const cityMatches =
        Boolean(String(matched.city || '').trim()) &&
        normalizeSecurityAnswer(matched.city || '') === normDetail;

      let orderMatches = false;
      if (!pinMatches && !cityMatches) {
        try {
          const cleanOrderRef = rawDetail.replace(/\s+/g, '').toUpperCase();
          const ordersByClient = await getDocs(
            query(collection(db, ORDERS_COL), where('clientId', '==', matched.id))
          );
          const candidateOrders = ordersByClient.docs.map((d) => d.data() as CustomerOrder);
          if (candidateOrders.length === 0 && phone10) {
            const ordersByPhone = await getDocs(
              query(collection(db, ORDERS_COL), where('normalizedPhone', '==', phone10))
            );
            candidateOrders.push(
              ...ordersByPhone.docs.map((d) => d.data() as CustomerOrder)
            );
          }
          orderMatches = candidateOrders.some(
            (ord) =>
              String(ord.orderNumber || '').trim().toUpperCase() === cleanOrderRef
          );
        } catch {
          orderMatches = false;
        }
      }

      secondaryCheckPassed = pinMatches || cityMatches || orderMatches;
    }

    const now = new Date().toISOString();
    if (!recordPhoneMatches || !recordNameMatches || !secondaryCheckPassed) {
      const nextAttempts = Math.max(0, Number(matched.recoveryFailedAttempts) || 0) + 1;
      const reachedLimit = nextAttempts >= 5;
      const nextLockIso = reachedLimit
        ? new Date(Date.now() + 15 * 60_000).toISOString()
        : undefined;
      try {
        await setDoc(
          doc(db, CLIENTS_COL, matched.id),
          stripUndefinedDeep({
            ...matched,
            recoveryFailedAttempts: reachedLimit ? 0 : nextAttempts,
            recoveryLockedUntil: nextLockIso,
            updatedAt: now,
          })
        );
      } catch {
        // ignore secondary telemetry update failure
      }
      if (reachedLimit) {
        throw new Error(
          'Too many failed verification attempts. Self-service recovery is paused for 15 minutes — please try again later or contact store support.'
        );
      }
      const remaining = 5 - nextAttempts;
      throw new Error(
        `Verification details did not match our records (${remaining} attempt${remaining === 1 ? '' : 's'} remaining).`
      );
    }

    const { salt, hash } = await hashCustomerPassword(cleanNewPassword);
    const updated: Client = stripUndefinedDeep({
      ...matched,
      phone: formattedPhone,
      normalizedPhone: phone10,
      mobile: matched.mobile || formattedPhone,
      passwordSalt: salt,
      passwordHash: hash,
      runningPasswordEnc: '',
      passwordUpdatedAt: now,
      passwordResetAuthPending: true,
      recoveryFailedAttempts: 0,
      recoveryLockedUntil: '',
      recoveryVerifiedAt: now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, CLIENTS_COL, matched.id), updated);
      return { ok: true, phone10 };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${CLIENTS_COL}/${matched.id}`
      );
    }
  },

  async submitNonEmailPasswordRecoveryRequest(payload: {
    clientId?: string;
    phone: string;
    fullName: string;
  }): Promise<{ ok: boolean; phone10: string; whatsappUrl: string }> {
    const phone10 = normalizeIndianPhoneDigits(payload.phone);
    if (!isValidIndianPhone(phone10)) {
      throw new Error('Please enter your valid 10-digit registered mobile number.');
    }
    const cleanInputName = normalizeSecurityAnswer(payload.fullName || '');
    if (cleanInputName.length < 2) {
      throw new Error('Please enter your registered full name.');
    }

    const formattedPhone = `+91${phone10}`;
    let matched: Client | undefined;
    try {
      if (payload.clientId) {
        const directSnap = await getDoc(
          doc(db, CLIENTS_COL, String(payload.clientId).trim())
        );
        if (directSnap.exists()) {
          matched = directSnap.data() as Client;
        }
      }
      if (!matched) {
        const snap = await getDocs(collection(db, CLIENTS_COL));
        const allClients = snap.docs.map((d) => d.data() as Client);
        const matchesPhone = (c: Client) =>
          c.normalizedPhone === phone10 ||
          normalizeIndianPhoneDigits(c.phone || c.mobile) === phone10 ||
          phoneNumbersMatch(c.mobile, formattedPhone) ||
          phoneNumbersMatch(c.whatsapp, formattedPhone);
        matched =
          allClients.find((c) => c.authProvider === 'phone_password' && matchesPhone(c)) ||
          allClients.find(matchesPhone);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    if (!matched) {
      throw new Error('No customer account matches that mobile number.');
    }

    const lockedUntilMs = Date.parse(matched.recoveryLockedUntil || '');
    if (Number.isFinite(lockedUntilMs) && lockedUntilMs > Date.now()) {
      const waitMins = Math.max(1, Math.ceil((lockedUntilMs - Date.now()) / 60_000));
      throw new Error(
        `Too many failed attempts. Please wait ${waitMins} minute${waitMins === 1 ? '' : 's'} or message store WhatsApp directly.`
      );
    }

    const now = new Date().toISOString();
    const nameMatches = normalizeSecurityAnswer(matched.name || '') === cleanInputName;
    if (!nameMatches) {
      const nextAttempts = Math.max(0, Number(matched.recoveryFailedAttempts) || 0) + 1;
      const reachedLimit = nextAttempts >= 5;
      const nextLockIso = reachedLimit
        ? new Date(Date.now() + 15 * 60_000).toISOString()
        : undefined;
      try {
        await setDoc(
          doc(db, CLIENTS_COL, matched.id),
          stripUndefinedDeep({
            ...matched,
            recoveryFailedAttempts: reachedLimit ? 0 : nextAttempts,
            recoveryLockedUntil: nextLockIso,
            updatedAt: now,
          })
        );
      } catch {
        // ignore secondary telemetry update failure
      }
      throw new Error('Registered full name did not match this mobile number.');
    }

    const chatId = `chat-phone-${phone10}`;
    const chatRef = doc(db, SUPPORT_CHATS_COL, chatId);
    const requestMessage: SupportChatMessage = {
      id: `msg-${crypto.randomUUID()}`,
      senderRole: 'customer',
      senderName: matched.name,
      text: `Password Recovery Verification Request (No Email Linked) — Customer confirmed registered phone (${formattedPhone}) and full name (${matched.name}). Please verify and help reset password.`,
      createdAt: now,
    };

    try {
      const existingChat = await getDoc(chatRef);
      if (existingChat.exists()) {
        const data = existingChat.data() as SupportChatThread;
        const msgs = Array.isArray(data.messages) ? [...data.messages, requestMessage] : [requestMessage];
        await setDoc(
          chatRef,
          stripUndefinedDeep({
            ...data,
            clientId: matched.id,
            customerName: matched.name,
            customerPhone: formattedPhone,
            normalizedPhone: phone10,
            lastMessage: requestMessage.text.slice(0, 180),
            lastSenderRole: 'customer',
            unreadForAdmin: (Number(data.unreadForAdmin) || 0) + 1,
            messages: msgs.slice(-80),
            updatedAt: now,
          })
        );
      } else {
        await setDoc(
          chatRef,
          stripUndefinedDeep({
            id: chatId,
            clientId: matched.id,
            customerName: matched.name,
            customerPhone: formattedPhone,
            normalizedPhone: phone10,
            lastMessage: requestMessage.text.slice(0, 180),
            lastSenderRole: 'customer',
            unreadForAdmin: 1,
            unreadForCustomer: 0,
            messages: [requestMessage],
            createdAt: now,
            updatedAt: now,
          })
        );
      }

      await setDoc(
        doc(db, CLIENTS_COL, matched.id),
        stripUndefinedDeep({
          ...matched,
          recoveryFailedAttempts: 0,
          recoveryLockedUntil: '',
          recoveryRequestSubmittedAt: now,
          updatedAt: now,
        })
      );
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${SUPPORT_CHATS_COL}/${chatId}`
      );
    }

    return {
      ok: true,
      phone10,
      whatsappUrl: buildForgotPasswordWhatsAppUrl(formattedPhone, matched.name),
    };
  },

  async updateCustomerRecoverySettings(
    clientId: string,
    payload: {
      recoveryEmail?: string;
      securityQuestion?: string;
      securityAnswer?: string;
    }
  ): Promise<Client> {
    const cleanId = String(clientId || '').trim();
    if (!cleanId) throw new Error('Customer account not found.');

    const cleanRecoveryEmail = normalizeRecoveryEmail(payload.recoveryEmail || '');
    if (
      cleanRecoveryEmail &&
      (!isValidRecoveryEmail(cleanRecoveryEmail) ||
        isInternalCustomerAuthEmail(cleanRecoveryEmail))
    ) {
      throw new Error('Please enter a valid recovery email address or leave it blank.');
    }

    const cleanSecQuestion = String(payload.securityQuestion || '').trim().slice(0, 180);
    const cleanSecAnswer = normalizeSecurityAnswer(payload.securityAnswer || '');
    if (cleanSecAnswer && cleanSecAnswer.length < 2) {
      throw new Error('Security answer must be at least 2 characters long.');
    }

    const ref = doc(db, CLIENTS_COL, cleanId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer account not found.');
      const existing = snap.data() as Client;

      if (cleanRecoveryEmail) {
        const allSnap = await getDocs(collection(db, CLIENTS_COL));
        const taken = allSnap.docs
          .map((d) => d.data() as Client)
          .find(
            (c) =>
              c.id !== cleanId &&
              (c.authProvider === 'phone_password' || Boolean(c.passwordHash)) &&
              (normalizeRecoveryEmail(c.recoveryEmail || '') === cleanRecoveryEmail ||
                normalizeRecoveryEmail(c.email || '') === cleanRecoveryEmail)
          );
        if (taken) {
          throw new Error('This email address is already linked to another customer account.');
        }
      }

      let nextSecQ = existing.securityQuestion;
      let nextSecSalt = existing.securityAnswerSalt;
      let nextSecHash = existing.securityAnswerHash;
      if (cleanSecAnswer && cleanSecQuestion) {
        const hashed = await hashCustomerPassword(cleanSecAnswer);
        nextSecQ = cleanSecQuestion;
        nextSecSalt = hashed.salt;
        nextSecHash = hashed.hash;
      }

      const now = new Date().toISOString();
      const updated: Client = stripUndefinedDeep({
        ...existing,
        recoveryEmail:
          payload.recoveryEmail !== undefined
            ? cleanRecoveryEmail
            : existing.recoveryEmail,
        email:
          payload.recoveryEmail !== undefined
            ? cleanRecoveryEmail || ''
            : existing.email,
        securityQuestion: nextSecQ,
        securityAnswerSalt: nextSecSalt,
        securityAnswerHash: nextSecHash,
        updatedAt: now,
      });

      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('Customer account not found') ||
          error.message.includes('already linked'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${cleanId}`);
    }
  },

  async updateCustomerFavorites(
    clientId: string,
    favoriteProductIds: string[]
  ): Promise<Client> {
    const ref = doc(db, CLIENTS_COL, clientId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer account not found.');
      const existing = snap.data() as Client;
      const cleanIds = Array.from(
        new Set(
          (Array.isArray(favoriteProductIds) ? favoriteProductIds : [])
            .map((id) => String(id || '').trim())
            .filter(Boolean)
        )
      ).slice(0, 200);
      const now = new Date().toISOString();
      const updated: Client = stripUndefinedDeep({
        ...existing,
        favoriteProductIds: cleanIds,
        updatedAt: now,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Customer account not found.') {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${clientId}`);
    }
  },

  async updateCustomerDeliveryAddress(
    clientId: string,
    payload: {
      address: string;
      city?: string;
      state?: string;
      pinCode?: string;
      whatsapp?: string;
    }
  ): Promise<Client> {
    const cleanAddress = String(payload.address || '').trim();
    if (!cleanAddress) {
      throw new Error('Please enter your delivery address.');
    }

    let cleanWhatsapp: string | undefined;
    const rawWa = String(payload.whatsapp || '').trim();
    if (rawWa) {
      const waCheck = normalizeAsianPhone(rawWa);
      if (!waCheck.valid) {
        throw new Error('Please enter a valid WhatsApp number.');
      }
      cleanWhatsapp = waCheck.formatted;
    }

    const ref = doc(db, CLIENTS_COL, clientId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer account not found.');
      const existing = snap.data() as Client;
      const now = new Date().toISOString();
      const updated: Client = stripUndefinedDeep({
        ...existing,
        address: cleanAddress,
        city: String(payload.city || '').trim(),
        state: String(payload.state || '').trim(),
        pinCode: String(payload.pinCode || '').trim(),
        whatsapp: cleanWhatsapp || existing.whatsapp || existing.mobile,
        updatedAt: now,
      });
      await setDoc(ref, updated);
      syncRecordsToGoogleSheetsBackground({ client: updated });
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Customer account not found.') {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${clientId}`);
    }
  },

  async saveCustomerAddressBookEntry(
    clientId: string,
    payload: {
      label?: string;
      fullName: string;
      phone: string;
      whatsapp?: string;
      email?: string;
      address: string;
      city?: string;
      state?: string;
      pinCode?: string;
      setPrimary?: boolean;
    }
  ): Promise<Client> {
    const cleanAddress = String(payload.address || '').trim();
    if (!cleanAddress) {
      throw new Error('Please enter your delivery address.');
    }
    const nameCheck = validateEnglishName(payload.fullName || '', 'Full Name');
    if (!nameCheck.valid) throw new Error(nameCheck.error);
    const phoneCheck = normalizeAsianPhone(payload.phone || '');
    if (!phoneCheck.valid) {
      throw new Error(phoneCheck.error || 'Please enter a valid mobile number.');
    }
    const rawEmail = String(payload.email || '').trim().toLowerCase();
    let cleanEmail: string | undefined;
    if (rawEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        throw new Error('Please enter a valid Gmail/Email address.');
      }
      cleanEmail = rawEmail;
    }
    let cleanWhatsapp = phoneCheck.formatted;
    const rawWa = String(payload.whatsapp || '').trim();
    if (rawWa) {
      const waCheck = normalizeAsianPhone(rawWa);
      if (waCheck.valid) cleanWhatsapp = waCheck.formatted;
    }

    const ref = doc(db, CLIENTS_COL, clientId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer account not found.');
      const existing = snap.data() as Client;
      const now = new Date().toISOString();
      const cleanCity = String(payload.city || '').trim();
      const cleanState = String(payload.state || '').trim();
      const cleanPin = String(payload.pinCode || '').trim();

      const newEntry: SavedAddressEntry = stripUndefinedDeep({
        id: `addr-${crypto.randomUUID()}`,
        label: String(payload.label || '').trim() || undefined,
        name: nameCheck.cleaned,
        fullName: nameCheck.cleaned,
        phone: phoneCheck.formatted,
        whatsapp: cleanWhatsapp,
        email: cleanEmail || existing.email,
        address: cleanAddress,
        city: cleanCity,
        state: cleanState,
        pinCode: cleanPin,
        createdAt: now,
        updatedAt: now,
      });

      const dedupeKey = (a: {
        address?: string;
        city?: string;
        pinCode?: string;
        phone?: string;
      }) =>
        `${String(a.address || '').trim().toLowerCase()}|${String(a.city || '')
          .trim()
          .toLowerCase()}|${String(a.pinCode || '').trim()}|${String(a.phone || '').trim()}`;

      const existingBook = Array.isArray(existing.savedAddresses)
        ? existing.savedAddresses
        : [];
      const mergedBook = [
        newEntry,
        ...existingBook.filter((item) => dedupeKey(item) !== dedupeKey(newEntry)),
      ].slice(0, 10);

      const updated: Client = stripUndefinedDeep({
        ...existing,
        email: existing.email || cleanEmail,
        address: payload.setPrimary || !existing.address ? cleanAddress : existing.address,
        city: payload.setPrimary || !existing.city ? cleanCity : existing.city,
        state: payload.setPrimary || !existing.state ? cleanState : existing.state,
        pinCode: payload.setPrimary || !existing.pinCode ? cleanPin : existing.pinCode,
        whatsapp:
          payload.setPrimary || !existing.whatsapp ? cleanWhatsapp : existing.whatsapp,
        savedAddresses: mergedBook,
        updatedAt: now,
      });

      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Customer account not found.') {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${clientId}`);
    }
  },

  async trackCustomerCategoryActivity(
    clientId: string,
    payload: {
      category: string;
      type: 'search' | 'view' | 'order';
      count?: number;
    }
  ): Promise<void> {
    const cleanClientId = String(clientId || '').trim();
    const cleanCategory = String(payload.category || '').trim();
    if (!cleanClientId || !cleanCategory) return;

    const ref = doc(db, CLIENTS_COL, cleanClientId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const existing = snap.data() as Client;
      const now = new Date().toISOString();
      const { categoryInterests, totalCategoryOrders } = applyCategoryInterestDelta(
        existing.categoryInterests,
        cleanCategory,
        payload.type,
        payload.count || 1,
        now
      );
      await updateDoc(ref, {
        categoryInterests,
        totalCategoryOrders,
        updatedAt: now,
      });
    } catch {
      // Non-blocking engagement analytics update
    }
  },

  async createCustomerOrder(payload: {
    clientId?: string;
    clearCart?: boolean;
    saveAddressToAccount?: boolean;
    customerName: string;
    customerPhone: string;
    customerWhatsapp?: string;
    customerEmail?: string;
    customerAddress: string;
    customerCity?: string;
    customerState?: string;
    customerPinCode?: string;
    items?: CustomerOrderItem[];
    productId?: string;
    productNumber?: string;
    productName: string;
    productCategory?: string;
    productSize?: string;
    productColor?: string;
    imageDataUrl?: string;
    selectedImageUrl?: string;
    sourceUrl?: string;
    sourcePlatform?: Product['sourcePlatform'];
    quantity: number;
    unitPrice: number;
    paymentMethod: CustomerOrderPaymentMethod;
    upiIdUsed?: string;
    sellerId?: string;
    paymentRecipientType?: 'admin' | 'seller' | 'mixed';
    paymentRecipientName?: string;
    paymentScreenshotDataUrl?: string;
    customerNote?: string;
  }): Promise<{ order: CustomerOrder; client: Client }> {
    const nameCheck = validateEnglishName(payload.customerName, 'Full Name');
    const phoneCheck = normalizeAsianPhone(payload.customerPhone);
    const cleanAddress = String(payload.customerAddress || '').trim();

    if (!nameCheck.valid) throw new Error(nameCheck.error);
    const cleanName = nameCheck.cleaned;
    if (!phoneCheck.valid) {
      throw new Error(
        phoneCheck.error || 'Please enter a valid mobile number.'
      );
    }
    if (!cleanAddress) throw new Error('Please enter your delivery address.');

    const cleanPhone = phoneCheck.formatted;
    const normalizedPhone = phoneCheck.nationalDigits;

    let cleanWhatsapp = cleanPhone;
    const rawWa = String(payload.customerWhatsapp || '').trim();
    if (rawWa) {
      const waCheck = normalizeAsianPhone(rawWa);
      if (!waCheck.valid) {
        throw new Error(
          waCheck.error || 'Please enter a valid WhatsApp number.'
        );
      }
      cleanWhatsapp = waCheck.formatted;
    }

    const normalizedItems: CustomerOrderItem[] =
      Array.isArray(payload.items) && payload.items.length > 0
        ? payload.items.map((it, idx) => {
            const qty = Math.max(1, Math.floor(safeNum(it.quantity, 1)));
            const unitPrice = Math.max(
              0,
              Number(safeNum(it.unitPrice, 0).toFixed(2))
            );
            const originalPrice =
              it.originalPrice !== undefined && it.originalPrice > unitPrice
                ? Math.max(0, Number(safeNum(it.originalPrice, 0).toFixed(2)))
                : undefined;
            const chosenImage = String(
              it.selectedImageUrl || it.imageDataUrl || ''
            ).trim();
            return stripUndefinedDeep({
              id: String(it.id || `ord-item-${Date.now()}-${idx}`),
              productId: it.productId ? String(it.productId) : '',
              productNumber: it.productNumber
                ? String(it.productNumber).trim()
                : undefined,
              productName: String(it.productName || '').trim(),
              productCategory: String(it.productCategory || '').trim(),
              productSize: String(it.productSize || '').trim(),
              productColor: String(it.productColor || '').trim(),
              quantity: qty,
              unitPrice,
              originalPrice,
              lineTotal: Number((qty * unitPrice).toFixed(2)),
              imageDataUrl: chosenImage,
              selectedImageUrl: chosenImage || undefined,
              sellerId: it.sellerId ? String(it.sellerId) : '',
              sellerName: it.sellerName ? String(it.sellerName).trim() : '',
              sourceUrl: it.sourceUrl ? String(it.sourceUrl).trim() : undefined,
              sourcePlatform: it.sourcePlatform,
            });
          })
        : [
            (() => {
              const singleImage = String(
                payload.selectedImageUrl || payload.imageDataUrl || ''
              ).trim();
              return stripUndefinedDeep({
                id: `ord-item-${Date.now()}`,
                productId: payload.productId ? String(payload.productId) : '',
                productNumber: payload.productNumber
                  ? String(payload.productNumber).trim()
                  : undefined,
                productName: String(payload.productName || '').trim(),
                productCategory: String(payload.productCategory || '').trim(),
                productSize: String(payload.productSize || '').trim(),
                productColor: String(payload.productColor || '').trim(),
                quantity: Math.max(1, Math.floor(safeNum(payload.quantity, 1))),
                unitPrice: Math.max(
                  0,
                  Number(safeNum(payload.unitPrice, 0).toFixed(2))
                ),
                lineTotal: Number(
                  (
                    Math.max(1, Math.floor(safeNum(payload.quantity, 1))) *
                    Math.max(0, safeNum(payload.unitPrice, 0))
                  ).toFixed(2)
                ),
                imageDataUrl: singleImage,
                selectedImageUrl: singleImage || undefined,
                sellerId: payload.sellerId ? String(payload.sellerId) : '',
                sourceUrl: payload.sourceUrl ? String(payload.sourceUrl).trim() : undefined,
                sourcePlatform: payload.sourcePlatform,
              });
            })(),
          ];

    if (normalizedItems.length === 0 || !normalizedItems[0].productName) {
      throw new Error('Product information is missing.');
    }

    if (normalizedItems.some((it) => !it.productNumber)) {
      try {
        const prodSnap = await getDocs(collection(db, PRODUCTS_COL));
        const catalogProds = prodSnap.docs.map((d) => d.data() as Product);
        for (let i = 0; i < normalizedItems.length; i += 1) {
          const item = normalizedItems[i];
          if (item.productNumber) continue;
          const matchedProd = catalogProds.find(
            (p) =>
              (item.productId && p.id === item.productId) ||
              p.name.trim().toLowerCase() === item.productName.trim().toLowerCase()
          );
          if (matchedProd?.productNumber) {
            normalizedItems[i] = stripUndefinedDeep({
              ...item,
              productNumber: matchedProd.productNumber,
            });
          }
        }
      } catch {
        // Non-blocking catalog lookup fallback
      }
    }

    const paymentMethod: CustomerOrderPaymentMethod =
      payload.paymentMethod === 'UPI' ? 'UPI' : 'COD';
    const totalQty = Math.max(
      1,
      normalizedItems.reduce((s, it) => s + it.quantity, 0)
    );
    const subtotal = Number(
      normalizedItems.reduce((s, it) => s + it.lineTotal, 0).toFixed(2)
    );
    let hasFreeDeliverySub = false;
    if (paymentMethod === 'COD' && payload.clientId) {
      try {
        const subSnap = await getDocs(
          query(
            collection(db, SUBSCRIPTIONS_COL),
            where('userId', '==', payload.clientId)
          )
        );
        const userSubs = subSnap.docs.map((d) => d.data() as DeliverySubscription);
        hasFreeDeliverySub = hasActiveDeliverySubscription(userSubs, payload.clientId);
      } catch {
        hasFreeDeliverySub = false;
      }
    }
    const deliveryCharge =
      paymentMethod === 'COD' && !hasFreeDeliverySub
        ? Number((COD_DELIVERY_CHARGE_PER_ITEM * totalQty).toFixed(2))
        : 0;
    const totalAmount = Number((subtotal + deliveryCharge).toFixed(2));
    const summaryProductName = (
      normalizedItems.length === 1
        ? normalizedItems[0].productName
        : `${normalizedItems[0].productName} + ${normalizedItems.length - 1} more`
    ).slice(0, 195);

    const now = new Date().toISOString();
    const orderDate = todayIsoDate();
    const estimatedDeliveryDate = addDaysIsoDate(orderDate, 5);

    let existingClients: Client[] = [];
    let existingOrders: CustomerOrder[] = [];
    let resolvedAdminUpi = String(payload.upiIdUsed || '').trim();
    try {
      const [cliSnap, ordSnap, paySettingsSnap] = await Promise.all([
        getDocs(collection(db, CLIENTS_COL)),
        getDocs(collection(db, ORDERS_COL)),
        paymentMethod === 'UPI' && !resolvedAdminUpi
          ? getDoc(doc(db, PAYMENT_SETTINGS_COL, PAYMENT_SETTINGS_DOC))
          : Promise.resolve(null),
      ]);
      existingClients = cliSnap.docs.map((d) => d.data() as Client);
      existingOrders = ordSnap.docs.map((d) => d.data() as CustomerOrder);
      if (paySettingsSnap && paySettingsSnap.exists()) {
        const ps = paySettingsSnap.data() as Partial<AdminPaymentSettings>;
        if (ps.upiId && ps.upiId.trim()) {
          resolvedAdminUpi = ps.upiId.trim();
        }
      }
      if (paymentMethod === 'UPI' && !resolvedAdminUpi) {
        const setSnap = await getDoc(doc(db, SETTINGS_COL, SETTINGS_DOC));
        if (setSnap.exists()) {
          const s = setSnap.data() as Partial<BusinessSettings>;
          if (s.upiId && s.upiId.trim()) {
            resolvedAdminUpi = s.upiId.trim();
          }
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, ORDERS_COL);
    }

    const matchedClient =
      (payload.clientId
        ? existingClients.find((c) => c.id === payload.clientId)
        : undefined) ||
      existingClients.find(
        (c) =>
          phoneNumbersMatch(c.mobile, cleanPhone) ||
          phoneNumbersMatch(c.whatsapp, cleanPhone)
      );

    const cleanCity = String(payload.customerCity || '').trim();
    const cleanState = String(payload.customerState || '').trim();
    const cleanPin = String(payload.customerPinCode || '').trim();
    const cleanCustomerEmail = String(
      payload.customerEmail || matchedClient?.email || ''
    )
      .trim()
      .toLowerCase();

    let nextCategoryInterests: Record<string, CategoryInterestEntry> = {
      ...(matchedClient?.categoryInterests || {}),
    };
    let nextTotalCategoryOrders = safeNum(matchedClient?.totalCategoryOrders, 0);
    const orderedCategories = new Map<string, number>();
    for (const item of normalizedItems) {
      const cat = String(item.productCategory || payload.productCategory || '').trim();
      if (cat) {
        orderedCategories.set(cat, (orderedCategories.get(cat) || 0) + 1);
      }
    }
    if (orderedCategories.size > 0) {
      for (const [cat, occurrences] of orderedCategories.entries()) {
        const res = applyCategoryInterestDelta(
          nextCategoryInterests,
          cat,
          'order',
          occurrences,
          now
        );
        nextCategoryInterests = res.categoryInterests;
        nextTotalCategoryOrders = res.totalCategoryOrders;
      }
    }

    const existingSavedAddresses = Array.isArray(matchedClient?.savedAddresses)
      ? matchedClient.savedAddresses
      : [];
    const buildAddrKey = (a: {
      address?: string;
      city?: string;
      pinCode?: string;
      phone?: string;
    }) =>
      `${String(a.address || '').trim().toLowerCase()}|${String(a.city || '')
        .trim()
        .toLowerCase()}|${String(a.pinCode || '').trim()}|${String(a.phone || '').trim()}`;

    const orderAddrEntry: SavedAddressEntry = stripUndefinedDeep({
      id: `addr-${crypto.randomUUID()}`,
      name: cleanName,
      fullName: cleanName,
      phone: cleanPhone,
      whatsapp: cleanWhatsapp,
      email: cleanCustomerEmail || undefined,
      address: cleanAddress,
      city: cleanCity,
      state: cleanState,
      pinCode: cleanPin,
      createdAt: now,
      updatedAt: now,
    });
    const nextSavedAddresses = payload.saveAddressToAccount
      ? [
          orderAddrEntry,
          ...existingSavedAddresses.filter(
            (e) => buildAddrKey(e) !== buildAddrKey(orderAddrEntry)
          ),
        ].slice(0, 10)
      : existingSavedAddresses;

    const client: Client = matchedClient
      ? stripUndefinedDeep({
          ...matchedClient,
          name: matchedClient.name || cleanName,
          email: matchedClient.email || cleanCustomerEmail || undefined,
          mobile: matchedClient.mobile
            ? formatPhoneWithPlus91(matchedClient.mobile)
            : cleanPhone,
          whatsapp: matchedClient.whatsapp
            ? formatPhoneWithPlus91(matchedClient.whatsapp)
            : cleanWhatsapp,
          address: cleanAddress || matchedClient.address,
          city: cleanCity || matchedClient.city,
          state: cleanState || matchedClient.state,
          pinCode: cleanPin || matchedClient.pinCode,
          savedAddresses:
            nextSavedAddresses.length > 0 ? nextSavedAddresses : undefined,
          cart: payload.clearCart
            ? []
            : Array.isArray(matchedClient.cart)
              ? matchedClient.cart
              : [],
          categoryInterests: nextCategoryInterests,
          totalCategoryOrders: nextTotalCategoryOrders,
          updatedAt: now,
        })
      : stripUndefinedDeep({
          id: `cli-${crypto.randomUUID()}`,
          name: cleanName,
          email: cleanCustomerEmail || undefined,
          mobile: cleanPhone,
          whatsapp: cleanWhatsapp,
          address: cleanAddress,
          city: cleanCity,
          state: cleanState,
          pinCode: cleanPin,
          savedAddresses: [orderAddrEntry],
          cart: [],
          categoryInterests: nextCategoryInterests,
          totalCategoryOrders: nextTotalCategoryOrders,
          createdAt: now,
          updatedAt: now,
        });

    let maxOrdNum = 0;
    for (const o of existingOrders) {
      const m = String(o.orderNumber || '').match(/(\d+)\s*$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxOrdNum) maxOrdNum = n;
      }
    }
    const orderNumber = `ORD-${String(maxOrdNum + 1).padStart(3, '0')}`;
    const primaryOrderImage = String(
      payload.selectedImageUrl ||
        normalizedItems[0].selectedImageUrl ||
        normalizedItems[0].imageDataUrl ||
        payload.imageDataUrl ||
        ''
    ).trim();

    const order: CustomerOrder = stripUndefinedDeep({
      id: `ord-${crypto.randomUUID()}`,
      orderNumber,
      orderDate,
      estimatedDeliveryDate,
      clientId: client.id,
      customerName: cleanName,
      customerPhone: cleanPhone,
      normalizedPhone,
      customerWhatsapp: cleanWhatsapp,
      customerEmail: cleanCustomerEmail || undefined,
      customerAddress: cleanAddress,
      customerCity: cleanCity,
      customerState: cleanState,
      customerPinCode: cleanPin,
      items: normalizedItems,
      productId: normalizedItems[0].productId || '',
      productNumber:
        (payload.productNumber ? String(payload.productNumber).trim() : '') ||
        normalizedItems.find((i) => i.productNumber)?.productNumber ||
        undefined,
      productName: summaryProductName,
      productCategory: normalizedItems[0].productCategory || '',
      productSize: normalizedItems[0].productSize || '',
      productColor: normalizedItems[0].productColor || '',
      imageDataUrl: primaryOrderImage || undefined,
      selectedImageUrl: primaryOrderImage || undefined,
      sourceUrl:
        (payload.sourceUrl ? String(payload.sourceUrl).trim() : '') ||
        normalizedItems.find((i) => i.sourceUrl)?.sourceUrl ||
        undefined,
      sourcePlatform:
        payload.sourcePlatform ||
        normalizedItems.find((i) => i.sourcePlatform)?.sourcePlatform,
      quantity: totalQty,
      unitPrice:
        normalizedItems.length === 1 ? normalizedItems[0].unitPrice : subtotal,
      subtotal,
      deliveryCharge,
      totalAmount,
      paymentMethod,
      upiIdUsed:
        paymentMethod === 'UPI' ? resolvedAdminUpi || DEFAULT_ADMIN_UPI_ID : '',
      sellerId: String(
        payload.sellerId ||
          normalizedItems.find((i) => i.sellerId)?.sellerId ||
          ''
      ),
      paymentRecipientType: payload.paymentRecipientType,
      paymentRecipientName: String(payload.paymentRecipientName || '').trim(),
      paymentScreenshotDataUrl:
        paymentMethod === 'UPI' ? String(payload.paymentScreenshotDataUrl || '') : '',
      customerNote: hasFreeDeliverySub
        ? [String(payload.customerNote || '').trim(), 'Free Delivery Subscription Applied']
            .filter(Boolean)
            .join(' · ')
        : String(payload.customerNote || '').trim(),
      status: 'Pending',
      trackingStatus: 'Placed',
      trackingUpdatedDate: todayDDMMYYYY(),
      trackingUpdatedAt: now,
      trackingHistory: [
        {
          status: 'Placed',
          date: todayDDMMYYYY(),
          updatedAt: now,
        },
      ],
      invoiceId: '',
      invoiceNumber: '',
      confirmedAt: '',
      categoryOrdersTracked: orderedCategories.size > 0,
      createdAt: now,
      updatedAt: now,
    });

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, CLIENTS_COL, client.id), client);
      batch.set(doc(db, ORDERS_COL, order.id), order);
      await batch.commit();
      // Best-effort non-blocking popularity update for ordered products
      const qtyByProductId = new Map<string, number>();
      for (const item of normalizedItems) {
        const pid = String(item.productId || '').replace(/^cat-/, '').trim();
        if (pid) {
          qtyByProductId.set(
            pid,
            (qtyByProductId.get(pid) || 0) + Math.max(1, Number(item.quantity) || 1)
          );
        }
      }
      if (qtyByProductId.size > 0) {
        void Promise.allSettled(
          Array.from(qtyByProductId.entries()).map(([pid, qty]) =>
            updateDoc(doc(db, PRODUCTS_COL, pid), {
              orderCount: increment(qty),
            })
          )
        );
      }
      syncRecordsToGoogleSheetsBackground({ client, order });
      void triggerOrderConfirmationEmail(order.id, 'placed');
      return { order, client };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${ORDERS_COL}/${order.id}`);
    }
  },

  async confirmCustomerOrder(orderId: string): Promise<{
    order: CustomerOrder;
    invoice: Invoice;
    client: Client;
    payment: PaymentRecord | null;
    products: Product[];
  }> {
    const orderRef = doc(db, ORDERS_COL, orderId);
    let order: CustomerOrder;
    try {
      const snap = await getDoc(orderRef);
      if (!snap.exists()) throw new Error('Order not found.');
      order = snap.data() as CustomerOrder;
    } catch (error) {
      if (error instanceof Error && error.message === 'Order not found.') throw error;
      handleFirestoreError(error, OperationType.GET, `${ORDERS_COL}/${orderId}`);
    }

    let settings: BusinessSettings = mergeBusinessSettings();
    let clients: Client[] = [];
    let products: Product[] = [];
    let invoices: Invoice[] = [];
    try {
      const [settingsSnap, cliSnap, prodSnap, invSnap] = await Promise.all([
        getDoc(doc(db, SETTINGS_COL, SETTINGS_DOC)),
        getDocs(collection(db, CLIENTS_COL)),
        getDocs(collection(db, PRODUCTS_COL)),
        getDocs(collection(db, INVOICES_COL)),
      ]);
      if (settingsSnap.exists()) {
        settings = mergeBusinessSettings(
          settingsSnap.data() as Partial<BusinessSettings>
        );
      }
      clients = cliSnap.docs.map((d) => d.data() as Client);
      products = prodSnap.docs.map((d) => d.data() as Product);
      invoices = invSnap.docs.map((d) => d.data() as Invoice);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, INVOICES_COL);
    }

    const now = new Date().toISOString();

    // Ensure customer account exists & is linked by phone number
    let client =
      clients.find((c) => c.id === order.clientId) ||
      clients.find(
        (c) =>
          phoneNumbersMatch(c.mobile, order.customerPhone) ||
          phoneNumbersMatch(c.whatsapp, order.customerPhone)
      );

    if (!client) {
      client = stripUndefinedDeep({
        id: `cli-${crypto.randomUUID()}`,
        name: order.customerName,
        mobile: order.customerPhone,
        whatsapp: order.customerWhatsapp || order.customerPhone,
        address: order.customerAddress,
        city: order.customerCity || '',
        state: order.customerState || '',
        pinCode: order.customerPinCode || '',
        createdAt: now,
        updatedAt: now,
      });
    }

    // Return existing invoice cleanly if already confirmed
    if (order.status === 'Confirmed' && order.invoiceId) {
      const existingInvoice = invoices.find((i) => i.id === order.invoiceId);
      if (existingInvoice) {
        return {
          order,
          invoice: existingInvoice,
          client,
          payment: null,
          products: sortDescByCreated(products),
        };
      }
    }

    const orderItems: CustomerOrderItem[] =
      Array.isArray(order.items) && order.items.length > 0
        ? order.items
        : [
            {
              id: `item-${Date.now()}`,
              productId: order.productId,
              productName: order.productName,
              productCategory: order.productCategory,
              productSize: order.productSize,
              productColor: order.productColor,
              quantity: Math.max(1, order.quantity),
              unitPrice: order.unitPrice,
              lineTotal: order.totalAmount,
            },
          ];

    const stockDeductionMap = new Map<string, number>();

    const invoiceItems: InvoiceLineItem[] = orderItems.map((it, idx) => {
      const catalogProduct = it.productId
        ? products.find((p) => p.id === it.productId)
        : products.find(
            (p) =>
              p.name.trim().toLowerCase() === it.productName.trim().toLowerCase()
          );
      const qty = Math.max(1, it.quantity);
      const purchasePrice = catalogProduct
        ? Math.max(0, catalogProduct.purchasePrice)
        : 0;
      const lineTotal = Number((qty * it.unitPrice).toFixed(2));
      const lineCost = Number((qty * purchasePrice).toFixed(2));
      if (catalogProduct) {
        stockDeductionMap.set(
          catalogProduct.id,
          (stockDeductionMap.get(catalogProduct.id) || 0) + qty
        );
      }
      return {
        id: `item-${Date.now()}-${idx}`,
        productId: catalogProduct?.id,
        productName: it.productName,
        size: it.productSize || '',
        color: it.productColor || '',
        quantity: qty,
        originalPrice:
          it.originalPrice !== undefined
            ? it.originalPrice
            : catalogProduct?.originalPrice,
        purchasePrice,
        sellingPrice: it.unitPrice,
        lineTotal,
        lineCost,
        lineProfit: Number((lineTotal - lineCost).toFixed(2)),
      };
    });

    const invoiceNumber = generateNextInvoiceNumber(
      invoices,
      settings.invoicePrefix || 'GG-'
    );
    const cityStatePin = [
      order.customerCity,
      order.customerState,
      order.customerPinCode,
    ]
      .filter(Boolean)
      .join(', ');

    const isPaidUpi = order.paymentMethod === 'UPI';
    const deliveryCharge = Math.max(0, safeNum(order.deliveryCharge, 0));
    const orderDate = order.orderDate || order.createdAt.slice(0, 10) || todayIsoDate();
    const deliveryDate =
      order.estimatedDeliveryDate || addDaysIsoDate(orderDate, 5);

    const baseInvoice = normalizeInvoice({
      id: `inv-${crypto.randomUUID()}`,
      invoiceNumber,
      invoiceDate: orderDate,
      deliveryDate,
      orderVia: isPaidUpi ? 'Online UPI' : 'Online COD',
      clientId: client.id,
      customerName: order.customerName,
      customerMobile: order.customerPhone,
      customerWhatsapp: order.customerWhatsapp || order.customerPhone,
      customerAddress: order.customerAddress,
      customerCityStatePin: cityStatePin,
      items: invoiceItems,
      discount: 0,
      gstPercent: 0,
      deliveryCharge,
      paidAmount: isPaidUpi ? order.totalAmount : 0,
      paymentMethod: isPaidUpi ? 'UPI' : 'Cash',
      courierName: '',
      trackingNumber: '',
      trackingUrl: '',
      deliveryStatus: 'Processing',
      notes: `Auto-generated from customer order ${order.orderNumber}${
        order.customerNote ? ` (${order.customerNote})` : ''
      }`,
    });
    const invoice = baseInvoice;

    let payment: PaymentRecord | null = null;
    if (invoice.paidAmount > 0) {
      payment = stripUndefinedDeep({
        id: `pay-${crypto.randomUUID()}`,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        clientId: client.id,
        customerName: invoice.customerName,
        totalBill: invoice.totalAmount,
        amountPaid: invoice.paidAmount,
        remainingDueAfter: invoice.dueAmount,
        paymentDate: invoice.invoiceDate,
        paymentMethod: 'UPI',
        note: `Online UPI payment for ${order.orderNumber} (${order.upiIdUsed || DEFAULT_ADMIN_UPI_ID})`,
        createdAt: now,
      });
    }

    let nextClient = client;
    if (!order.categoryOrdersTracked) {
      let nextInterests: Record<string, CategoryInterestEntry> = {
        ...(client.categoryInterests || {}),
      };
      let nextTotalOrders = safeNum(client.totalCategoryOrders, 0);
      const trackedCats = new Map<string, number>();
      for (const it of orderItems) {
        const prodMatch = it.productId
          ? products.find((p) => p.id === it.productId)
          : products.find(
              (p) => p.name.trim().toLowerCase() === it.productName.trim().toLowerCase()
            );
        const cat = String(
          it.productCategory || order.productCategory || prodMatch?.category || ''
        ).trim();
        if (cat) {
          trackedCats.set(cat, (trackedCats.get(cat) || 0) + 1);
        }
      }
      for (const [cat, occurrences] of trackedCats.entries()) {
        const res = applyCategoryInterestDelta(
          nextInterests,
          cat,
          'order',
          occurrences,
          now
        );
        nextInterests = res.categoryInterests;
        nextTotalOrders = res.totalCategoryOrders;
      }
      nextClient = stripUndefinedDeep({
        ...client,
        categoryInterests: nextInterests,
        totalCategoryOrders: nextTotalOrders,
        updatedAt: now,
      });
    }

    const existingTrackingStatus = resolveOrderTrackingStatus(order);
    const nextTrackingStatus: OrderTrackingStatus =
      existingTrackingStatus === 'Placed' || existingTrackingStatus === 'Cancelled'
        ? 'Confirmed'
        : existingTrackingStatus;
    const todayDmy = todayDDMMYYYY();
    const baseHistory: OrderTrackingHistoryEntry[] =
      Array.isArray(order.trackingHistory) && order.trackingHistory.length > 0
        ? [...order.trackingHistory]
        : [
            {
              status: 'Placed',
              date: formatDateDDMMYYYY(order.orderDate || order.createdAt) || todayDmy,
              updatedAt: order.createdAt || now,
            },
          ];
    if (!baseHistory.some((h) => h.status === 'Confirmed')) {
      baseHistory.push({
        status: 'Confirmed',
        date: todayDmy,
        updatedAt: now,
      });
    }

    const updatedOrder: CustomerOrder = stripUndefinedDeep({
      ...order,
      clientId: nextClient.id,
      orderDate,
      estimatedDeliveryDate: deliveryDate,
      status: 'Confirmed',
      trackingStatus: nextTrackingStatus,
      trackingUpdatedDate: todayDmy,
      trackingUpdatedAt: now,
      trackingHistory: baseHistory,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      confirmedAt: now,
      categoryOrdersTracked: true,
      updatedAt: now,
    });

    const updatedProducts = products.map((p) => {
      const deduct = stockDeductionMap.get(p.id);
      if (!deduct) return p;
      return {
        ...p,
        stockQty: Math.max(0, safeNum(p.stockQty, 0) - deduct),
        updatedAt: now,
      };
    });

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, CLIENTS_COL, nextClient.id), nextClient);
      batch.set(doc(db, INVOICES_COL, invoice.id), invoice);
      batch.set(orderRef, updatedOrder);
      if (payment) {
        batch.set(doc(db, PAYMENTS_COL, payment.id), payment);
      }
      for (const [prodId] of stockDeductionMap.entries()) {
        const nextProd = updatedProducts.find((p) => p.id === prodId);
        if (nextProd) {
          batch.update(doc(db, PRODUCTS_COL, prodId), {
            stockQty: nextProd.stockQty,
            updatedAt: nextProd.updatedAt,
          });
        }
      }
      await batch.commit();
      syncRecordsToGoogleSheetsBackground({
        client: nextClient,
        order: updatedOrder,
        invoice,
      });
      void triggerOrderConfirmationEmail(updatedOrder.id, 'confirmed');
      return {
        order: updatedOrder,
        invoice,
        client: nextClient,
        payment,
        products: sortDescByCreated(updatedProducts),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${ORDERS_COL}/${order.id}`);
    }
  },

  async cancelCustomerOrder(orderId: string): Promise<CustomerOrder> {
    const orderRef = doc(db, ORDERS_COL, orderId);
    try {
      const snap = await getDoc(orderRef);
      if (!snap.exists()) throw new Error('Order not found.');
      const existing = snap.data() as CustomerOrder;
      const now = new Date().toISOString();
      const todayDmy = todayDDMMYYYY();
      const baseHistory: OrderTrackingHistoryEntry[] =
        Array.isArray(existing.trackingHistory) && existing.trackingHistory.length > 0
          ? [...existing.trackingHistory]
          : [
              {
                status: resolveOrderTrackingStatus(existing),
                date:
                  formatDateDDMMYYYY(existing.orderDate || existing.createdAt) ||
                  todayDmy,
                updatedAt: existing.createdAt || now,
              },
            ];
      if (baseHistory[baseHistory.length - 1]?.status !== 'Cancelled') {
        baseHistory.push({
          status: 'Cancelled',
          date: todayDmy,
          updatedAt: now,
        });
      }
      const updated: CustomerOrder = stripUndefinedDeep({
        ...existing,
        status: 'Cancelled',
        trackingStatus: 'Cancelled',
        trackingUpdatedDate: todayDmy,
        trackingUpdatedAt: now,
        trackingHistory: baseHistory,
        updatedAt: now,
      });
      await setDoc(orderRef, updated);
      syncRecordsToGoogleSheetsBackground({ order: updated });
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Order not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `${ORDERS_COL}/${orderId}`);
    }
  },

  async updateCustomerOrderTracking(
    orderId: string,
    payload: {
      trackingStatus: OrderTrackingStatus;
      trackingId?: string;
      courierPartner?: string;
      dispatchNote?: string;
      trackingUpdatedDate?: string;
    }
  ): Promise<CustomerOrder> {
    if (!ALL_ORDER_TRACKING_STATUSES.includes(payload.trackingStatus)) {
      throw new Error('Please choose a valid order status.');
    }
    const cleanDateInput = String(payload.trackingUpdatedDate || '').trim();
    const updatedDateDmy = cleanDateInput || todayDDMMYYYY();
    if (!isValidDDMMYYYY(updatedDateDmy)) {
      throw new Error('Please enter a valid updated date in DD/MM/YYYY format.');
    }
    const cleanTrackingId = String(payload.trackingId || '').trim().slice(0, 120);
    const cleanCourier = String(payload.courierPartner || '').trim().slice(0, 120);
    const cleanNote = String(payload.dispatchNote || '').trim().slice(0, 500);

    const orderRef = doc(db, ORDERS_COL, orderId);
    try {
      const snap = await getDoc(orderRef);
      if (!snap.exists()) throw new Error('Order not found.');
      const existing = snap.data() as CustomerOrder;
      const now = new Date().toISOString();

      const nextStatus: CustomerOrder['status'] =
        payload.trackingStatus === 'Cancelled'
          ? 'Cancelled'
          : existing.status === 'Cancelled'
            ? existing.invoiceId
              ? 'Confirmed'
              : 'Pending'
            : existing.status;

      const baseHistory: OrderTrackingHistoryEntry[] =
        Array.isArray(existing.trackingHistory) && existing.trackingHistory.length > 0
          ? [...existing.trackingHistory]
          : [
              {
                status: resolveOrderTrackingStatus(existing),
                date:
                  formatDateDDMMYYYY(
                    existing.trackingUpdatedDate ||
                      existing.orderDate ||
                      existing.createdAt
                  ) || updatedDateDmy,
                updatedAt: existing.trackingUpdatedAt || existing.createdAt || now,
              },
            ];

      const nextEntry: OrderTrackingHistoryEntry = stripUndefinedDeep({
        status: payload.trackingStatus,
        date: updatedDateDmy,
        updatedAt: now,
        trackingId: cleanTrackingId || undefined,
        courierPartner: cleanCourier || undefined,
        note: cleanNote || undefined,
      });

      const lastEntry = baseHistory[baseHistory.length - 1];
      if (lastEntry && lastEntry.status === payload.trackingStatus) {
        baseHistory[baseHistory.length - 1] = nextEntry;
      } else {
        baseHistory.push(nextEntry);
      }

      const updated: CustomerOrder = stripUndefinedDeep({
        ...existing,
        status: nextStatus,
        trackingStatus: payload.trackingStatus,
        trackingId: cleanTrackingId,
        courierPartner: cleanCourier,
        dispatchNote: cleanNote,
        trackingUpdatedDate: updatedDateDmy,
        trackingUpdatedAt: now,
        trackingHistory: baseHistory,
        updatedAt: now,
      });

      await setDoc(orderRef, updated);

      // Best-effort sync with linked invoice delivery tracking if one exists
      if (updated.invoiceId) {
        try {
          const invRef = doc(db, INVOICES_COL, updated.invoiceId);
          const invSnap = await getDoc(invRef);
          if (invSnap.exists()) {
            const inv = invSnap.data() as Invoice;
            const mappedDeliveryStatus: DeliveryStatus =
              payload.trackingStatus === 'Delivered'
                ? 'Delivered'
                : payload.trackingStatus === 'Shipped' ||
                    payload.trackingStatus === 'Out for Delivery'
                  ? 'Shipped'
                  : payload.trackingStatus === 'Cancelled'
                    ? 'Returned'
                    : payload.trackingStatus === 'Placed'
                      ? 'Pending'
                      : 'Processing';
            const updatedInv = normalizeInvoice(
              {
                ...inv,
                courierName: cleanCourier || inv.courierName || '',
                trackingNumber: cleanTrackingId || inv.trackingNumber || '',
                deliveryStatus: mappedDeliveryStatus,
              },
              inv
            );
            await setDoc(invRef, updatedInv);
          }
        } catch {
          // Non-fatal if linked invoice sync fails
        }
      }

      syncRecordsToGoogleSheetsBackground({ order: updated });
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Order not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `${ORDERS_COL}/${orderId}`);
    }
  },

  async trackCustomerOrders(params: {
    orderId?: string;
    phone?: string;
  }): Promise<PublicOrderTrackSummary[]> {
    const rawOrderId = String(params.orderId || '')
      .trim()
      .replace(/^#/, '');
    const rawPhone = String(params.phone || '').trim();
    const phoneDigits = normalizePhoneDigits(rawPhone);

    if (!rawOrderId && phoneDigits.length < 6) {
      throw new Error('Please enter an Order ID or a valid phone number.');
    }

    const foundMap = new Map<string, CustomerOrder>();
    const addMatches = (docs: CustomerOrder[]) => {
      for (const ord of docs) {
        if (ord && ord.id) {
          foundMap.set(ord.id, ord);
        }
      }
    };

    try {
      if (rawOrderId) {
        const orderCandidates = new Set<string>([
          rawOrderId,
          rawOrderId.toUpperCase(),
        ]);
        if (/^\d{1,6}$/.test(rawOrderId)) {
          orderCandidates.add(`ORD-${rawOrderId.padStart(3, '0')}`);
        } else if (/^ord[-_ ]?(\d+)$/i.test(rawOrderId)) {
          const m = rawOrderId.match(/^ord[-_ ]?(\d+)$/i);
          if (m) {
            orderCandidates.add(`ORD-${m[1].padStart(3, '0')}`);
          }
        }

        const queries: Array<Promise<void>> = Array.from(orderCandidates).map(
          async (candidate) => {
            const snap = await getDocs(
              query(collection(db, ORDERS_COL), where('orderNumber', '==', candidate))
            );
            addMatches(snap.docs.map((d) => d.data() as CustomerOrder));
          }
        );

        const trackingCandidates = Array.from(
          new Set([rawOrderId, rawOrderId.toUpperCase()])
        );
        for (const tCand of trackingCandidates) {
          queries.push(
            getDocs(
              query(collection(db, ORDERS_COL), where('trackingId', '==', tCand))
            ).then((snap) => addMatches(snap.docs.map((d) => d.data() as CustomerOrder)))
          );
        }

        if (/^[a-zA-Z0-9_-]{4,128}$/.test(rawOrderId)) {
          queries.push(
            getDoc(doc(db, ORDERS_COL, rawOrderId)).then((snap) => {
              if (snap.exists()) {
                addMatches([snap.data() as CustomerOrder]);
              }
            })
          );
        }

        await Promise.all(queries);
      } else if (phoneDigits.length >= 6) {
        const last10 = phoneDigits.length > 10 ? phoneDigits.slice(-10) : phoneDigits;
        const phoneCandidates = Array.from(
          new Set(
            [
              rawPhone,
              phoneDigits,
              last10,
              last10.length === 10 ? `+91 ${last10.slice(0, 5)} ${last10.slice(5)}` : '',
              last10.length === 10 ? `+91${last10}` : '',
              formatPhoneWithPlus91(rawPhone),
            ].filter(Boolean)
          )
        );

        const queries: Array<Promise<void>> = [
          getDocs(
            query(collection(db, ORDERS_COL), where('normalizedPhone', '==', last10))
          ).then((snap) => addMatches(snap.docs.map((d) => d.data() as CustomerOrder))),
          ...(phoneDigits !== last10
            ? [
                getDocs(
                  query(
                    collection(db, ORDERS_COL),
                    where('normalizedPhone', '==', phoneDigits)
                  )
                ).then((snap) =>
                  addMatches(snap.docs.map((d) => d.data() as CustomerOrder))
                ),
              ]
            : []),
          ...phoneCandidates.map((cand) =>
            getDocs(
              query(collection(db, ORDERS_COL), where('customerPhone', '==', cand))
            ).then((snap) => addMatches(snap.docs.map((d) => d.data() as CustomerOrder)))
          ),
        ];

        await Promise.all(queries);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, ORDERS_COL);
    }

    let matched = Array.from(foundMap.values());
    if (phoneDigits.length >= 6) {
      matched = matched.filter(
        (o) =>
          phoneNumbersMatch(o.customerPhone, rawPhone) ||
          phoneNumbersMatch(o.customerWhatsapp, rawPhone) ||
          phoneNumbersMatch(o.normalizedPhone, rawPhone)
      );
    }

    return sortDescByCreated(matched).map((ord): PublicOrderTrackSummary => {
      const resolvedTrackingStatus = resolveOrderTrackingStatus(ord);
      const formattedOrderDate =
        formatDateDDMMYYYY(ord.orderDate || ord.createdAt) || todayDDMMYYYY();
      const formattedUpdatedDate =
        formatDateDDMMYYYY(
          ord.trackingUpdatedDate ||
            ord.trackingUpdatedAt ||
            ord.updatedAt ||
            ord.createdAt
        ) || formattedOrderDate;

      const rawItems =
        Array.isArray(ord.items) && ord.items.length > 0
          ? ord.items
          : [
              {
                id: `${ord.id}-item-0`,
                productName: ord.productName,
                productSize: ord.productSize,
                productColor: ord.productColor,
                quantity: ord.quantity,
                lineTotal: ord.totalAmount,
                selectedImageUrl: ord.selectedImageUrl || ord.imageDataUrl,
                imageDataUrl: ord.imageDataUrl,
              },
            ];

      const rawHistory: OrderTrackingHistoryEntry[] =
        Array.isArray(ord.trackingHistory) && ord.trackingHistory.length > 0
          ? ord.trackingHistory.map((h) => ({
              ...h,
              date: formatDateDDMMYYYY(h.date || h.updatedAt) || formattedUpdatedDate,
            }))
          : [
              {
                status: 'Placed',
                date: formattedOrderDate,
                updatedAt: ord.createdAt || '',
              },
              ...(resolvedTrackingStatus !== 'Placed'
                ? [
                    {
                      status: resolvedTrackingStatus,
                      date: formattedUpdatedDate,
                      updatedAt: ord.trackingUpdatedAt || ord.updatedAt || '',
                      trackingId: ord.trackingId || undefined,
                      courierPartner: ord.courierPartner || undefined,
                      note: ord.dispatchNote || undefined,
                    },
                  ]
                : []),
            ];

      const firstName = String(ord.customerName || '')
        .trim()
        .split(/\s+/)[0];
      const deliveryCityState = [ord.customerCity, ord.customerState]
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .join(', ');

      return {
        id: ord.id,
        orderNumber: ord.orderNumber,
        orderDate: formattedOrderDate,
        estimatedDeliveryDate: ord.estimatedDeliveryDate
          ? formatDateDDMMYYYY(ord.estimatedDeliveryDate)
          : undefined,
        productName: ord.productName,
        quantity: ord.quantity,
        totalAmount: ord.totalAmount,
        paymentMethod: ord.paymentMethod,
        imageDataUrl: ord.selectedImageUrl || ord.imageDataUrl || undefined,
        items: rawItems.map((it, idx) => ({
          id: it.id || `${ord.id}-${idx}`,
          productName: it.productName,
          productSize: it.productSize || undefined,
          productColor: it.productColor || undefined,
          quantity: Math.max(1, Number(it.quantity) || 1),
          lineTotal: Number(it.lineTotal) || 0,
          imageDataUrl: it.selectedImageUrl || it.imageDataUrl || undefined,
        })),
        status: ord.status,
        trackingStatus: resolvedTrackingStatus,
        trackingId: ord.trackingId || undefined,
        courierPartner: ord.courierPartner || undefined,
        dispatchNote: ord.dispatchNote || undefined,
        trackingUpdatedDate: formattedUpdatedDate,
        trackingUpdatedAt: ord.trackingUpdatedAt || ord.updatedAt,
        trackingHistory: rawHistory,
        customerFirstName: firstName || undefined,
        deliveryCityState: deliveryCityState || undefined,
      };
    });
  },

  async deleteCustomerOrder(orderId: string): Promise<{ ok: boolean }> {
    try {
      await deleteDoc(doc(db, ORDERS_COL, orderId));
      return { ok: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${ORDERS_COL}/${orderId}`);
    }
  },

  async lookupCustomerByPhone(phoneQuery: string): Promise<PublicCustomerLookupResult> {
    const cleanDigits = normalizePhoneDigits(phoneQuery);
    if (cleanDigits.length < 6) {
      throw new Error('Please enter a valid phone number (at least 6 digits).');
    }

    let settings: BusinessSettings = mergeBusinessSettings();
    let clients: Client[] = [];
    let orders: CustomerOrder[] = [];
    let invoices: Invoice[] = [];
    try {
      const [settingsSnap, cliSnap, ordSnap, invSnap] = await Promise.all([
        getDoc(doc(db, SETTINGS_COL, SETTINGS_DOC)),
        getDocs(collection(db, CLIENTS_COL)),
        getDocs(collection(db, ORDERS_COL)),
        getDocs(collection(db, INVOICES_COL)),
      ]);
      if (settingsSnap.exists()) {
        settings = mergeBusinessSettings(
          settingsSnap.data() as Partial<BusinessSettings>
        );
      }
      clients = cliSnap.docs.map((d) => d.data() as Client);
      orders = ordSnap.docs.map((d) => d.data() as CustomerOrder);
      invoices = invSnap.docs.map((d) => d.data() as Invoice);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, ORDERS_COL);
    }

    const matchedClient =
      clients.find(
        (c) =>
          phoneNumbersMatch(c.mobile, phoneQuery) ||
          phoneNumbersMatch(c.whatsapp, phoneQuery)
      ) || null;

    const matchedOrders = sortDescByCreated(
      orders.filter(
        (o) =>
          phoneNumbersMatch(o.customerPhone, phoneQuery) ||
          phoneNumbersMatch(o.customerWhatsapp, phoneQuery) ||
          (matchedClient && o.clientId === matchedClient.id)
      )
    );

    const matchedBills = invoices
      .filter(
        (inv) =>
          phoneNumbersMatch(inv.customerMobile, phoneQuery) ||
          phoneNumbersMatch(inv.customerWhatsapp, phoneQuery) ||
          (matchedClient && inv.clientId === matchedClient.id)
      )
      .map((inv) => ({
        invoice: {
          ...inv,
          totalPurchaseCost: 0,
          profitAmount: 0,
          notes: '',
          items: Array.isArray(inv.items)
            ? inv.items.map((item) => ({
                ...item,
                purchasePrice: 0,
                lineCost: 0,
                lineProfit: 0,
              }))
            : [],
        },
        settings,
      }))
      .sort((a, b) =>
        String(b.invoice.invoiceDate || b.invoice.createdAt).localeCompare(
          String(a.invoice.invoiceDate || a.invoice.createdAt)
        )
      );

    return {
      client: matchedClient,
      orders: matchedOrders,
      bills: matchedBills,
    };
  },

  async resolveGoogleSellerAccount(payload: {
    uid: string;
    email?: string | null;
    displayName?: string | null;
    photoURL?: string | null;
  }): Promise<{ seller: SellerApplication | null; needsKyc: boolean }> {
    const cleanUid = String(payload.uid || '').trim();
    const cleanEmail = String(payload.email || '').trim().toLowerCase();
    if (!cleanUid) {
      throw new Error('Google authentication account ID is missing.');
    }

    let matched: SellerApplication | undefined;
    try {
      const byUidSnap = await getDocs(
        query(collection(db, SELLER_APPLICATIONS_COL), where('authUid', '==', cleanUid))
      );
      if (!byUidSnap.empty) {
        matched = byUidSnap.docs[0].data() as SellerApplication;
      }

      if (!matched && cleanEmail) {
        const allSnap = await getDocs(collection(db, SELLER_APPLICATIONS_COL));
        const allSellers = allSnap.docs.map((d) => d.data() as SellerApplication);
        matched = allSellers.find(
          (s) => String(s.email || '').trim().toLowerCase() === cleanEmail
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, SELLER_APPLICATIONS_COL);
    }

    if (!matched) {
      return { seller: null, needsKyc: true };
    }

    const needsSync =
      matched.authUid !== cleanUid ||
      (cleanEmail && String(matched.email || '').trim().toLowerCase() !== cleanEmail);

    if (needsSync) {
      const now = new Date().toISOString();
      const updated: SellerApplication = stripUndefinedDeep({
        ...matched,
        authUid: cleanUid,
        email: cleanEmail || matched.email || '',
        updatedAt: now,
      });
      try {
        await setDoc(doc(db, SELLER_APPLICATIONS_COL, matched.id), updated);
        return { seller: sanitizePublicSeller(updated), needsKyc: false };
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `${SELLER_APPLICATIONS_COL}/${matched.id}`
        );
      }
    }

    return { seller: sanitizePublicSeller(matched), needsKyc: false };
  },

  async submitSellerApplication(payload: {
    existingId?: string;
    clientId?: string;
    authUid?: string;
    name: string;
    email?: string;
    otpId?: string;
    dateOfBirth: string;
    fullAddress: string;
    phone: string;
    panNumber: string;
    aadhaarNumber: string;
    gstNumber?: string;
    password?: string;
    sellerPhotoDataUrl: string;
    sellerCoverPhotoDataUrl?: string;
    panDocDataUrl: string;
    aadhaarDocDataUrl: string;
    gstDocDataUrl?: string;
    bankDocDataUrl: string;
    bankAccountDetails?: string;
  }): Promise<SellerApplication> {
    if (!payload.existingId) {
      const geo = await fetchGeoRegion().catch(() => ({
        isBangladesh: detectClientBangladeshFallback(),
      }));
      if (geo.isBangladesh || detectClientBangladeshFallback()) {
        throw new Error(
          'Seller account registration is currently restricted to India only and is not available in Bangladesh.'
        );
      }
    }

    const cleanAuthUid = String(payload.authUid || '').trim();
    const cleanName = String(payload.name || '').trim();
    const cleanEmail = String(payload.email || '').trim().toLowerCase();
    const dobCheck = validateAdultDateOfBirth(payload.dateOfBirth);
    const cleanAddress = String(payload.fullAddress || '').trim();
    const phoneCheck = normalizeIndianPhone(payload.phone);
    // Flexible validation for PAN & Aadhaar: trim cleanly and accept any non-empty value without format/checksum rejection
    const cleanPan = String(payload.panNumber || '').trim().toUpperCase().slice(0, 40);
    const cleanAadhaar = String(payload.aadhaarNumber || '').trim().slice(0, 40);
    const cleanGst = String(payload.gstNumber || '').trim().toUpperCase().slice(0, 30);
    const cleanPassword = String(payload.password || '').trim();

    if (cleanName.length < 2) {
      throw new Error('Please enter your full name.');
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!dobCheck.valid) {
      throw new Error(dobCheck.error);
    }
    if (!cleanAddress) {
      throw new Error('Please enter your full address.');
    }
    if (!phoneCheck.valid) {
      throw new Error(
        phoneCheck.error || 'Please enter a valid 10-digit Indian mobile number.'
      );
    }
    if (!cleanPan) {
      throw new Error('Please enter your PAN number.');
    }
    if (!cleanAadhaar) {
      throw new Error('Please enter your Aadhaar number.');
    }
    if (cleanPassword && cleanPassword.length < 4) {
      throw new Error('Seller login password must be at least 4 characters.');
    }
    if (!payload.sellerPhotoDataUrl) {
      throw new Error('Please upload your Seller Photo.');
    }
    if (!payload.panDocDataUrl) {
      throw new Error('Please upload your PAN Card document photo.');
    }
    if (!payload.aadhaarDocDataUrl) {
      throw new Error('Please upload your Aadhaar Card document photo.');
    }
    if (!payload.bankDocDataUrl) {
      throw new Error(
        'Please upload your Bank Document / Cancelled Cheque / Passbook in the Payment Section.'
      );
    }

    let matchedExisting: SellerApplication | undefined;
    try {
      if (payload.existingId) {
        const exactSnap = await getDoc(
          doc(db, SELLER_APPLICATIONS_COL, payload.existingId)
        );
        if (exactSnap.exists()) {
          matchedExisting = exactSnap.data() as SellerApplication;
        }
      }
      if (!matchedExisting && cleanAuthUid) {
        const authSnap = await getDocs(
          query(
            collection(db, SELLER_APPLICATIONS_COL),
            where('authUid', '==', cleanAuthUid)
          )
        );
        if (!authSnap.empty) {
          matchedExisting = authSnap.docs[0].data() as SellerApplication;
        }
      }
      if (!matchedExisting && payload.clientId) {
        const cliSnap = await getDocs(
          query(
            collection(db, SELLER_APPLICATIONS_COL),
            where('clientId', '==', payload.clientId)
          )
        );
        if (!cliSnap.empty) {
          matchedExisting = cliSnap.docs[0].data() as SellerApplication;
        }
      }
      if (!matchedExisting) {
        const phoneSnap = await getDocs(
          query(
            collection(db, SELLER_APPLICATIONS_COL),
            where('normalizedPhone', '==', phoneCheck.digits10)
          )
        );
        if (!phoneSnap.empty) {
          matchedExisting = phoneSnap.docs[0].data() as SellerApplication;
        }
      }
      if (!matchedExisting && cleanEmail) {
        const emailSnap = await getDocs(
          query(
            collection(db, SELLER_APPLICATIONS_COL),
            where('email', '==', cleanEmail)
          )
        );
        if (!emailSnap.empty) {
          matchedExisting = emailSnap.docs[0].data() as SellerApplication;
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, SELLER_APPLICATIONS_COL);
    }

    if (matchedExisting && matchedExisting.status === 'approved') {
      throw new Error('Your seller account is already approved. Please sign in to Seller Hub.');
    }

    // Email OTP verification is temporarily disabled on Seller Registration; Google Sign-In replaces separate password creation.
    if (!matchedExisting && !cleanAuthUid && !cleanPassword) {
      throw new Error('Please sign in with Google or create a Seller Login Password (minimum 4 characters).');
    }

    const now = new Date().toISOString();
    let passwordSalt = matchedExisting?.passwordSalt || '';
    let passwordHash = matchedExisting?.passwordHash || '';
    let runningPasswordEnc = matchedExisting?.runningPasswordEnc || '';
    let passwordUpdatedAt = matchedExisting?.passwordUpdatedAt || '';

    if (cleanPassword) {
      const hashed = await hashCustomerPassword(cleanPassword);
      passwordSalt = hashed.salt;
      passwordHash = hashed.hash;
      runningPasswordEnc = encryptRunningPassword(cleanPassword, hashed.salt);
      passwordUpdatedAt = now;
    }

    // Automatically generate unique Pending Seller ID incorporating numbers from the applicant's phone number
    const generatedSellerCode =
      matchedExisting?.sellerCode && matchedExisting.sellerCode.trim()
        ? matchedExisting.sellerCode.trim().toUpperCase()
        : `GGS-${phoneCheck.digits10.slice(-6)}${Math.floor(10 + Math.random() * 90)}`;

    const record: SellerApplication = stripUndefinedDeep({
      id: matchedExisting ? matchedExisting.id : `seller-${crypto.randomUUID()}`,
      clientId: payload.clientId || matchedExisting?.clientId || '',
      authUid: cleanAuthUid || matchedExisting?.authUid || '',
      sellerCode: generatedSellerCode,
      name: cleanName,
      email: cleanEmail || matchedExisting?.email || '',
      dateOfBirth: dobCheck.dob,
      fullAddress: cleanAddress,
      phone: phoneCheck.formatted,
      normalizedPhone: phoneCheck.digits10,
      panNumber: cleanPan,
      aadhaarNumber: cleanAadhaar,
      gstNumber: cleanGst,
      sellerPhotoDataUrl: payload.sellerPhotoDataUrl,
      sellerCoverPhotoDataUrl: String(
        payload.sellerCoverPhotoDataUrl ||
          matchedExisting?.sellerCoverPhotoDataUrl ||
          ''
      ),
      followersCount: Math.max(0, Number(matchedExisting?.followersCount) || 0),
      panDocDataUrl: payload.panDocDataUrl,
      aadhaarDocDataUrl: payload.aadhaarDocDataUrl,
      gstDocDataUrl: String(payload.gstDocDataUrl || ''),
      bankDocDataUrl: payload.bankDocDataUrl,
      bankAccountDetails: String(payload.bankAccountDetails || '').trim(),
      passwordSalt,
      passwordHash,
      runningPasswordEnc,
      passwordUpdatedAt,
      accountActivated: false,
      status: 'pending',
      adminRemarks: '',
      reviewedAt: '',
      createdAt: matchedExisting ? matchedExisting.createdAt : now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, SELLER_APPLICATIONS_COL, record.id), record);
      return sanitizePublicSeller(record);
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${SELLER_APPLICATIONS_COL}/${record.id}`
      );
    }
  },

  async updateSellerApplicationStatus(
    applicationId: string,
    status: SellerAccountStatus,
    adminRemarks?: string,
    credentials?: {
      sellerCode?: string;
      email?: string;
      password?: string;
    }
  ): Promise<SellerApplication> {
    const ref = doc(db, SELLER_APPLICATIONS_COL, applicationId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Seller application not found.');
      const existing = snap.data() as SellerApplication;
      const now = new Date().toISOString();

      let nextSellerCode =
        credentials?.sellerCode?.trim().toUpperCase() || existing.sellerCode || '';
      const nextEmail =
        credentials?.email !== undefined
          ? credentials.email.trim().toLowerCase()
          : existing.email || '';
      let passwordSalt = existing.passwordSalt || '';
      let passwordHash = existing.passwordHash || '';
      let runningPasswordEnc = existing.runningPasswordEnc || '';
      let passwordUpdatedAt = existing.passwordUpdatedAt || '';

      if (status === 'approved') {
        if (!nextSellerCode) {
          const digitsSuffix =
            (existing.normalizedPhone || normalizePhoneDigits(existing.phone)).slice(
              -6
            ) || String(Math.floor(100000 + Math.random() * 900000));
          const randSuffix = Math.floor(10 + Math.random() * 90);
          nextSellerCode = `GGS-${digitsSuffix}${randSuffix}`;
        }

        const requestedPassword = String(credentials?.password || '').trim();
        if (requestedPassword) {
          if (requestedPassword.length < 4) {
            throw new Error('Seller password must be at least 4 characters.');
          }
          const hashed = await hashCustomerPassword(requestedPassword);
          passwordSalt = hashed.salt;
          passwordHash = hashed.hash;
          runningPasswordEnc = encryptRunningPassword(
            requestedPassword,
            hashed.salt
          );
          passwordUpdatedAt = now;
        } else if (!passwordHash) {
          const fallbackDigits = (
            existing.normalizedPhone ||
            normalizePhoneDigits(existing.phone) ||
            '7890'
          ).slice(-4);
          const autoPassword = `GG${fallbackDigits}`;
          const hashed = await hashCustomerPassword(autoPassword);
          passwordSalt = hashed.salt;
          passwordHash = hashed.hash;
          runningPasswordEnc = encryptRunningPassword(autoPassword, hashed.salt);
          passwordUpdatedAt = now;
        }
      }

      const updated: SellerApplication = stripUndefinedDeep({
        ...existing,
        sellerCode: nextSellerCode,
        email: nextEmail,
        passwordSalt,
        passwordHash,
        runningPasswordEnc,
        passwordUpdatedAt,
        accountActivated: status === 'approved',
        status,
        adminRemarks:
          adminRemarks !== undefined
            ? adminRemarks.trim()
            : existing.adminRemarks || '',
        reviewedAt: now,
        updatedAt: now,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === 'Seller application not found.' ||
          error.message === 'Seller password must be at least 4 characters.')
      ) {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${SELLER_APPLICATIONS_COL}/${applicationId}`
      );
    }
  },

  async setSellerPassword(
    applicationId: string,
    newPassword: string
  ): Promise<SellerApplication> {
    const cleanPassword = String(newPassword || '').trim();
    if (cleanPassword.length < 4) {
      throw new Error('Password must be at least 4 characters long.');
    }
    const ref = doc(db, SELLER_APPLICATIONS_COL, applicationId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Seller application not found.');
      const existing = snap.data() as SellerApplication;
      const now = new Date().toISOString();
      const { salt, hash } = await hashCustomerPassword(cleanPassword);
      const runningPasswordEnc = encryptRunningPassword(cleanPassword, salt);
      const updated: SellerApplication = stripUndefinedDeep({
        ...existing,
        passwordSalt: salt,
        passwordHash: hash,
        runningPasswordEnc,
        passwordUpdatedAt: now,
        updatedAt: now,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Seller application not found.') {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${SELLER_APPLICATIONS_COL}/${applicationId}`
      );
    }
  },

  async loginSellerAccount(
    identifier: string,
    password: string
  ): Promise<{ seller: SellerApplication }> {
    const cleanIdentifier = String(identifier || '').trim();
    const cleanPassword = String(password || '').trim();
    if (!cleanIdentifier) {
      throw new Error('Please enter your Seller ID, Email, or Phone number.');
    }
    if (!cleanPassword) {
      throw new Error('Please enter your Seller password.');
    }

    const lowerIdent = cleanIdentifier.toLowerCase();
    const upperIdent = cleanIdentifier.toUpperCase();
    const digits10 = normalizePhoneDigits(cleanIdentifier);

    let matched: SellerApplication | undefined;
    try {
      const queriesToTry = [
        getDocs(
          query(
            collection(db, SELLER_APPLICATIONS_COL),
            where('sellerCode', '==', upperIdent)
          )
        ),
      ];
      if (lowerIdent.includes('@')) {
        queriesToTry.push(
          getDocs(
            query(
              collection(db, SELLER_APPLICATIONS_COL),
              where('email', '==', lowerIdent)
            )
          )
        );
      }
      if (digits10.length >= 10) {
        queriesToTry.push(
          getDocs(
            query(
              collection(db, SELLER_APPLICATIONS_COL),
              where('normalizedPhone', '==', digits10)
            )
          )
        );
      }
      const snaps = await Promise.all(queriesToTry);
      for (const s of snaps) {
        if (!s.empty) {
          matched = s.docs[0].data() as SellerApplication;
          break;
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, SELLER_APPLICATIONS_COL);
    }

    if (!matched) {
      throw new Error('No seller account found matching that Seller ID, Email, or Phone.');
    }

    const valid = await verifyCustomerPassword(
      cleanPassword,
      matched.passwordSalt,
      matched.passwordHash
    );
    if (!valid) {
      throw new Error('Incorrect password. Please try again or contact Admin.');
    }

    return { seller: sanitizePublicSeller(matched) };
  },

  async deleteSellerApplication(applicationId: string): Promise<{ ok: boolean }> {
    try {
      await deleteDoc(doc(db, SELLER_APPLICATIONS_COL, applicationId));
      return { ok: true };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${SELLER_APPLICATIONS_COL}/${applicationId}`
      );
    }
  },

  async updateProductApproval(
    productId: string,
    sellerApprovalStatus: SellerApprovalStatus
  ): Promise<Product> {
    const ref = doc(db, PRODUCTS_COL, productId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Product not found.');
      const existing = snap.data() as Product;
      const updated: Product = stripUndefinedDeep({
        ...existing,
        sellerApprovalStatus,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Product not found.') throw error;
      handleFirestoreError(error, OperationType.UPDATE, `${PRODUCTS_COL}/${productId}`);
    }
  },

  async submitHighlightRequest(payload: {
    sellerId: string;
    productId: string;
    requestType: 'plan' | 'offer_seat';
    planOrSeatId: string;
    transactionRef?: string;
    paymentScreenshotDataUrl?: string;
  }): Promise<HighlightRequest> {
    const sellerRef = doc(db, SELLER_APPLICATIONS_COL, payload.sellerId);
    const productRef = doc(db, PRODUCTS_COL, payload.productId);
    const settingsRef = doc(db, SETTINGS_COL, SETTINGS_DOC);
    const paymentSettingsRef = doc(db, PAYMENT_SETTINGS_COL, PAYMENT_SETTINGS_DOC);

    let seller: SellerApplication;
    let product: Product;
    let settings: BusinessSettings;
    let livePaymentUpi = '';

    try {
      const [sellerSnap, prodSnap, settingsSnap, paySnap] = await Promise.all([
        getDoc(sellerRef),
        getDoc(productRef),
        getDoc(settingsRef),
        getDoc(paymentSettingsRef),
      ]);
      if (!sellerSnap.exists()) throw new Error('Seller account not found.');
      seller = sellerSnap.data() as SellerApplication;
      if (seller.status !== 'approved' || seller.accountActivated === false) {
        throw new Error('Only approved sellers can request paid product highlights.');
      }
      if (!prodSnap.exists()) throw new Error('Selected product not found.');
      product = prodSnap.data() as Product;
      if (product.sellerId !== seller.id) {
        throw new Error('You can only highlight your own products.');
      }
      settings = settingsSnap.exists()
        ? mergeBusinessSettings(settingsSnap.data() as Partial<BusinessSettings>)
        : mergeBusinessSettings();
      if (paySnap.exists()) {
        livePaymentUpi = String(
          (paySnap.data() as Partial<AdminPaymentSettings>).upiId || ''
        ).trim();
      }
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('Seller account') ||
          error.message.includes('Only approved sellers') ||
          error.message.includes('Selected product') ||
          error.message.includes('own products'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.GET, HIGHLIGHT_REQUESTS_COL);
    }

    const config = settings.highlightConfig || DEFAULT_HIGHLIGHT_CONFIG;
    let planTitle = '';
    let durationDays = 7;
    let amount = 0;

    if (payload.requestType === 'offer_seat') {
      const seat = (config.offerSeats || []).find(
        (s) => s.id === payload.planOrSeatId && s.enabled
      );
      if (!seat) {
        throw new Error('This Highlight Offer Seat is no longer active.');
      }
      try {
        const seatSnap = await getDocs(
          query(
            collection(db, HIGHLIGHT_REQUESTS_COL),
            where('planOrSeatId', '==', seat.id)
          )
        );
        const usedCount = seatSnap.docs
          .map((d) => d.data() as HighlightRequest)
          .filter(
            (r) =>
              r.requestType === 'offer_seat' &&
              (r.status === 'pending_approval' ||
                (r.status === 'approved' &&
                  (!r.expiresAt || new Date(r.expiresAt).getTime() > Date.now())))
          ).length;
        if (usedCount >= Math.max(1, seat.totalSeats)) {
          throw new Error(
            'Sorry, all seats for this Highlight Offer have already been claimed!'
          );
        }
      } catch (error) {
        if (error instanceof Error && error.message.includes('all seats')) {
          throw error;
        }
        handleFirestoreError(error, OperationType.LIST, HIGHLIGHT_REQUESTS_COL);
      }
      planTitle = seat.title;
      durationDays = Math.max(1, Number(seat.durationDays) || 7);
      amount = Math.max(0, Number(seat.price) || 0);
    } else {
      const plan = (config.plans || []).find(
        (p) => p.id === payload.planOrSeatId && p.enabled
      );
      if (!plan) {
        throw new Error('This Highlight Plan is no longer available.');
      }
      planTitle = plan.label;
      durationDays = Math.max(1, Number(plan.durationDays) || 7);
      amount = Math.max(0, Number(plan.price) || 0);
    }

    const cleanTxRef = String(payload.transactionRef || '').trim();
    const cleanShot = String(payload.paymentScreenshotDataUrl || '');
    if (amount > 0 && !cleanTxRef && !cleanShot) {
      throw new Error(
        'Please upload your UPI payment screenshot or enter the Transaction / UTR ID.'
      );
    }

    const now = new Date().toISOString();
    const gallery =
      Array.isArray(product.imageDataUrls) && product.imageDataUrls.length > 0
        ? product.imageDataUrls
        : product.imageDataUrl
          ? [product.imageDataUrl]
          : [];

    const request: HighlightRequest = stripUndefinedDeep({
      id: `hlr-${crypto.randomUUID()}`,
      productId: product.id,
      productName: product.name,
      productCategory: product.category || '',
      productImageDataUrl: gallery[0] || '',
      sellerId: seller.id,
      sellerCode: seller.sellerCode || '',
      sellerName: seller.name,
      sellerPhone: seller.phone,
      requestType: payload.requestType,
      planOrSeatId: payload.planOrSeatId,
      planTitle,
      durationDays,
      amount,
      upiIdUsed: livePaymentUpi || config.upiId || HIGHLIGHT_UPI_ID,
      transactionRef: cleanTxRef,
      paymentScreenshotDataUrl: cleanShot,
      placementRule: config.placementRule || 'top_featured',
      status: 'pending_approval',
      adminRemarks: '',
      approvedAt: '',
      expiresAt: '',
      createdAt: now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, HIGHLIGHT_REQUESTS_COL, request.id), request);
      return request;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${HIGHLIGHT_REQUESTS_COL}/${request.id}`
      );
    }
  },

  async updateHighlightRequestStatus(
    requestId: string,
    status: HighlightRequestStatus,
    adminRemarks?: string
  ): Promise<{ request: HighlightRequest; product: Product | null }> {
    const reqRef = doc(db, HIGHLIGHT_REQUESTS_COL, requestId);
    try {
      const snap = await getDoc(reqRef);
      if (!snap.exists()) throw new Error('Highlight request not found.');
      const existing = snap.data() as HighlightRequest;
      const now = new Date().toISOString();

      let approvedAt = existing.approvedAt || '';
      let expiresAt = existing.expiresAt || '';
      if (status === 'approved') {
        approvedAt = now;
        const ms = Math.max(1, existing.durationDays || 7) * 86_400_000;
        expiresAt = new Date(Date.now() + ms).toISOString();
      } else if (status === 'rejected') {
        expiresAt = '';
      }

      const settingsSnap = await getDoc(doc(db, SETTINGS_COL, SETTINGS_DOC));
      const activeConfig = settingsSnap.exists()
        ? mergeBusinessSettings(settingsSnap.data() as Partial<BusinessSettings>)
            .highlightConfig || DEFAULT_HIGHLIGHT_CONFIG
        : DEFAULT_HIGHLIGHT_CONFIG;

      const updatedRequest: HighlightRequest = stripUndefinedDeep({
        ...existing,
        status,
        adminRemarks:
          adminRemarks !== undefined
            ? adminRemarks.trim()
            : existing.adminRemarks || '',
        approvedAt,
        expiresAt,
        placementRule: activeConfig.placementRule || existing.placementRule || 'top_featured',
        updatedAt: now,
      });

      const prodRef = doc(db, PRODUCTS_COL, existing.productId);
      const prodSnap = await getDoc(prodRef);
      let updatedProduct: Product | null = null;

      const batch = writeBatch(db);
      batch.set(reqRef, updatedRequest);

      if (prodSnap.exists()) {
        const prod = prodSnap.data() as Product;
        if (status === 'approved') {
          updatedProduct = stripUndefinedDeep({
            ...prod,
            highlighted: true,
            highlightExpiresAt: expiresAt,
            highlightPlacement:
              activeConfig.placementRule || prod.highlightPlacement || 'top_featured',
            highlightPlanTitle: existing.planTitle,
            updatedAt: now,
          });
          batch.set(prodRef, updatedProduct);
        } else if (status === 'rejected') {
          updatedProduct = stripUndefinedDeep({
            ...prod,
            highlighted: false,
            highlightExpiresAt: '',
            highlightPlanTitle: '',
            updatedAt: now,
          });
          batch.set(prodRef, updatedProduct);
        }
      }

      await batch.commit();
      return { request: updatedRequest, product: updatedProduct };
    } catch (error) {
      if (error instanceof Error && error.message === 'Highlight request not found.') {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${HIGHLIGHT_REQUESTS_COL}/${requestId}`
      );
    }
  },

  async deleteHighlightRequest(requestId: string): Promise<{ ok: boolean }> {
    try {
      await deleteDoc(doc(db, HIGHLIGHT_REQUESTS_COL, requestId));
      return { ok: true };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${HIGHLIGHT_REQUESTS_COL}/${requestId}`
      );
    }
  },

  subscribeSellerHighlightRequests(
    sellerId: string,
    onList: (requests: HighlightRequest[]) => void,
    onError: (err: Error) => void
  ): () => void {
    return onSnapshot(
      query(
        collection(db, HIGHLIGHT_REQUESTS_COL),
        where('sellerId', '==', sellerId)
      ),
      (snap) => {
        onList(
          sortDescByCreated(snap.docs.map((d) => d.data() as HighlightRequest))
        );
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, HIGHLIGHT_REQUESTS_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  async fetchCustomerStorefront(): Promise<{
    settings: BusinessSettings;
    paymentSettings: AdminPaymentSettings;
    products: Product[];
    productsLoaded: boolean;
    approvedSellerIds: string[];
    blockedSellerIds: string[];
    sellersLoaded: boolean;
    sellerPaymentProfiles: Record<string, SellerPublicPaymentProfile>;
    highlightSeatUsage: Record<string, number>;
    sellerFollows: SellerFollowRecord[];
    productReviews: ProductReview[];
  }> {
    let settings: BusinessSettings = mergeBusinessSettings();
    let paymentSettings: AdminPaymentSettings = { ...DEFAULT_ADMIN_PAYMENT_SETTINGS };

    const fetchProductsWithRetry = async () => {
      try {
        return await getDocs(collection(db, PRODUCTS_COL));
      } catch {
        await new Promise((r) => setTimeout(r, 450));
        return getDocs(collection(db, PRODUCTS_COL));
      }
    };

    const [
      settingsRes,
      paymentRes,
      productsRes,
      sellersRes,
      seatsRes,
      followsRes,
      reviewsRes,
    ] = await Promise.allSettled([
      getDoc(doc(db, SETTINGS_COL, SETTINGS_DOC)),
      getDoc(doc(db, PAYMENT_SETTINGS_COL, PAYMENT_SETTINGS_DOC)),
      fetchProductsWithRetry(),
      getDocs(collection(db, SELLER_APPLICATIONS_COL)),
      getDocs(
        query(
          collection(db, HIGHLIGHT_REQUESTS_COL),
          where('requestType', '==', 'offer_seat')
        )
      ),
      getDocs(collection(db, SELLER_FOLLOWS_COL)),
      getDocs(collection(db, PRODUCT_REVIEWS_COL)),
    ]);

    if (settingsRes.status === 'fulfilled' && settingsRes.value.exists()) {
      settings = mergeBusinessSettings(
        settingsRes.value.data() as Partial<BusinessSettings>
      );
    }

    if (paymentRes.status === 'fulfilled' && paymentRes.value.exists()) {
      paymentSettings = mergeAdminPaymentSettings(
        paymentRes.value.data() as Partial<AdminPaymentSettings>,
        settings
      );
    } else {
      paymentSettings = mergeAdminPaymentSettings(undefined, settings);
    }

    const productsLoaded = productsRes.status === 'fulfilled';
    const products: Product[] = productsLoaded
      ? sortDescByCreated(
          productsRes.value.docs.map((d) =>
            normalizeStorefrontProduct(d.data() as Record<string, unknown>, d.id)
          )
        )
      : [];

    const approvedSellerIds: string[] = [];
    const blockedSellerIds: string[] = [];
    const sellerPaymentProfiles: Record<string, SellerPublicPaymentProfile> = {};
    const sellersLoaded = sellersRes.status === 'fulfilled';

    if (sellersLoaded) {
      for (const d of sellersRes.value.docs) {
        const app = d.data() as SellerApplication;
        const sid = String(app.id || d.id).trim();
        if (!sid) continue;
        if (app.status === 'approved' && app.accountActivated !== false) {
          approvedSellerIds.push(sid);
          sellerPaymentProfiles[sid] = extractPublicSellerPaymentProfile({
            ...app,
            id: sid,
          });
        } else if (
          app.status === 'rejected' ||
          app.status === 'suspended' ||
          app.accountActivated === false
        ) {
          blockedSellerIds.push(sid);
        }
      }
    }

    const highlightSeatUsage: Record<string, number> = {};
    if (seatsRes.status === 'fulfilled') {
      for (const d of seatsRes.value.docs) {
        const req = d.data() as HighlightRequest;
        if (
          req.planOrSeatId &&
          (req.status === 'pending_approval' ||
            (req.status === 'approved' &&
              isProductHighlightActive({
                highlighted: true,
                highlightExpiresAt: req.expiresAt,
              })))
        ) {
          highlightSeatUsage[req.planOrSeatId] =
            (highlightSeatUsage[req.planOrSeatId] || 0) + 1;
        }
      }
    }

    const sellerFollows: SellerFollowRecord[] =
      followsRes.status === 'fulfilled'
        ? sortDescByCreated(
            followsRes.value.docs.map((d) => d.data() as SellerFollowRecord)
          )
        : [];

    const productReviews: ProductReview[] =
      reviewsRes.status === 'fulfilled'
        ? sortDescByCreated(
            reviewsRes.value.docs.map((d) => d.data() as ProductReview)
          )
        : [];

    return {
      settings: sanitizePublicSettings(settings),
      paymentSettings,
      products,
      productsLoaded,
      approvedSellerIds,
      blockedSellerIds,
      sellersLoaded,
      sellerPaymentProfiles,
      highlightSeatUsage,
      sellerFollows,
      productReviews,
    };
  },

  subscribeCustomerStorefront(
    onSettings: (settings: BusinessSettings) => void,
    onPaymentSettings: (paymentSettings: AdminPaymentSettings) => void,
    onProducts: (products: Product[]) => void,
    onApprovedSellerIds: (sellerIds: string[]) => void,
    onSellerPaymentProfiles: (
      profiles: Record<string, SellerPublicPaymentProfile>
    ) => void,
    onHighlightSeatUsage: (usage: Record<string, number>) => void,
    onError: (err: Error) => void,
    onSellerFollows?: (follows: SellerFollowRecord[]) => void,
    onProductReviews?: (reviews: ProductReview[]) => void,
    onSellerState?: (state: {
      approvedSellerIds: string[];
      blockedSellerIds: string[];
      sellerPaymentProfiles: Record<string, SellerPublicPaymentProfile>;
      loaded: boolean;
    }) => void
  ): () => void {
    const reportError = (op: OperationType, path: string, err: unknown) => {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    };

    const unsubSettings = onSnapshot(
      doc(db, SETTINGS_COL, SETTINGS_DOC),
      (snap) => {
        if (snap.exists()) {
          const next = mergeBusinessSettings(
            snap.data() as Partial<BusinessSettings>
          );
          onSettings(sanitizePublicSettings(next));
          onPaymentSettings(mergeAdminPaymentSettings(undefined, next));
        }
      },
      (err) => reportError(OperationType.GET, `${SETTINGS_COL}/${SETTINGS_DOC}`, err)
    );

    const unsubPaymentSettings = onSnapshot(
      doc(db, PAYMENT_SETTINGS_COL, PAYMENT_SETTINGS_DOC),
      (snap) => {
        if (snap.exists()) {
          onPaymentSettings(
            mergeAdminPaymentSettings(snap.data() as Partial<AdminPaymentSettings>)
          );
        }
      },
      (err) => {
        if (!isPermissionDeniedError(err)) {
          reportError(
            OperationType.GET,
            `${PAYMENT_SETTINGS_COL}/${PAYMENT_SETTINGS_DOC}`,
            err
          );
        }
      }
    );

    const unsubProducts = onSnapshot(
      collection(db, PRODUCTS_COL),
      (snap) => {
        onProducts(
          sortDescByCreated(
            snap.docs.map((d) =>
              normalizeStorefrontProduct(d.data() as Record<string, unknown>, d.id)
            )
          )
        );
      },
      (err) => reportError(OperationType.LIST, PRODUCTS_COL, err)
    );

    const unsubSellers = onSnapshot(
      collection(db, SELLER_APPLICATIONS_COL),
      (snap) => {
        const approvedIds: string[] = [];
        const blockedIds: string[] = [];
        const profiles: Record<string, SellerPublicPaymentProfile> = {};

        for (const d of snap.docs) {
          const app = d.data() as SellerApplication;
          const sid = String(app.id || d.id).trim();
          if (!sid) continue;
          if (app.status === 'approved' && app.accountActivated !== false) {
            approvedIds.push(sid);
            profiles[sid] = extractPublicSellerPaymentProfile({
              ...app,
              id: sid,
            });
          } else if (
            app.status === 'rejected' ||
            app.status === 'suspended' ||
            app.accountActivated === false
          ) {
            blockedIds.push(sid);
          }
        }

        onApprovedSellerIds(approvedIds);
        onSellerPaymentProfiles(profiles);
        onSellerState?.({
          approvedSellerIds: approvedIds,
          blockedSellerIds: blockedIds,
          sellerPaymentProfiles: profiles,
          loaded: true,
        });
      },
      (err) => {
        if (!isPermissionDeniedError(err)) {
          reportError(OperationType.LIST, SELLER_APPLICATIONS_COL, err);
        }
      }
    );

    const unsubSeatUsage = onSnapshot(
      query(
        collection(db, HIGHLIGHT_REQUESTS_COL),
        where('requestType', '==', 'offer_seat')
      ),
      (snap) => {
        const usage: Record<string, number> = {};
        for (const d of snap.docs) {
          const req = d.data() as HighlightRequest;
          if (
            req.planOrSeatId &&
            (req.status === 'pending_approval' ||
              (req.status === 'approved' &&
                isProductHighlightActive({
                  highlighted: true,
                  highlightExpiresAt: req.expiresAt,
                })))
          ) {
            usage[req.planOrSeatId] = (usage[req.planOrSeatId] || 0) + 1;
          }
        }
        onHighlightSeatUsage(usage);
      },
      (err) => {
        if (!isPermissionDeniedError(err)) {
          reportError(OperationType.LIST, HIGHLIGHT_REQUESTS_COL, err);
        }
      }
    );

    const unsubFollows = onSellerFollows
      ? onSnapshot(
          collection(db, SELLER_FOLLOWS_COL),
          (snap) => {
            onSellerFollows(
              sortDescByCreated(
                snap.docs.map((d) => d.data() as SellerFollowRecord)
              )
            );
          },
          (err) => {
            if (!isPermissionDeniedError(err)) {
              reportError(OperationType.LIST, SELLER_FOLLOWS_COL, err);
            }
          }
        )
      : () => undefined;

    const unsubReviews = onProductReviews
      ? onSnapshot(
          collection(db, PRODUCT_REVIEWS_COL),
          (snap) => {
            onProductReviews(
              sortDescByCreated(snap.docs.map((d) => d.data() as ProductReview))
            );
          },
          (err) => {
            if (!isPermissionDeniedError(err)) {
              reportError(OperationType.LIST, PRODUCT_REVIEWS_COL, err);
            }
          }
        )
      : () => undefined;

    return () => {
      unsubSettings();
      unsubPaymentSettings();
      unsubProducts();
      unsubSellers();
      unsubSeatUsage();
      unsubFollows();
      unsubReviews();
    };
  },

  subscribeCustomerAccount(
    clientId: string,
    onClient: (client: Client | null) => void,
    onOrders: (orders: CustomerOrder[]) => void,
    onInvoices: (invoices: Invoice[]) => void,
    onError: (err: Error) => void
  ): () => void {
    const reportError = (op: OperationType, path: string, err: unknown) => {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    };

    let ordersByClient: CustomerOrder[] = [];
    let ordersByPhone: CustomerOrder[] = [];
    let unsubOrdersPhone: (() => void) | undefined;
    let activePhoneDigits = '';

    const emitOrders = () => {
      const merged = new Map<string, CustomerOrder>();
      for (const o of [...ordersByClient, ...ordersByPhone]) {
        merged.set(o.id, o);
      }
      onOrders(sortDescByCreated(Array.from(merged.values())));
    };

    const unsubClient = onSnapshot(
      doc(db, CLIENTS_COL, clientId),
      (snap) => {
        if (!snap.exists()) {
          onClient(null);
          return;
        }
        const safeClient = sanitizePublicClient(snap.data() as Client);
        onClient(safeClient);

        const nextDigits = normalizePhoneDigits(safeClient.mobile);
        if (nextDigits && nextDigits !== activePhoneDigits) {
          activePhoneDigits = nextDigits;
          if (unsubOrdersPhone) unsubOrdersPhone();
          unsubOrdersPhone = onSnapshot(
            query(
              collection(db, ORDERS_COL),
              where('normalizedPhone', '==', nextDigits)
            ),
            (ordSnap) => {
              ordersByPhone = ordSnap.docs.map((d) => d.data() as CustomerOrder);
              emitOrders();
            },
            (err) => reportError(OperationType.LIST, ORDERS_COL, err)
          );
        }
      },
      (err) => reportError(OperationType.GET, `${CLIENTS_COL}/${clientId}`, err)
    );

    const unsubOrdersClient = onSnapshot(
      query(collection(db, ORDERS_COL), where('clientId', '==', clientId)),
      (snap) => {
        ordersByClient = snap.docs.map((d) => d.data() as CustomerOrder);
        emitOrders();
      },
      (err) => reportError(OperationType.LIST, ORDERS_COL, err)
    );

    const unsubInvoices = onSnapshot(
      query(collection(db, INVOICES_COL), where('clientId', '==', clientId)),
      (snap) => {
        const list = sortDescByCreated(
          snap.docs.map((d) => sanitizePublicInvoice(d.data() as Invoice))
        );
        onInvoices(list);
      },
      (err) => reportError(OperationType.LIST, INVOICES_COL, err)
    );

    return () => {
      unsubClient();
      unsubOrdersClient();
      if (unsubOrdersPhone) unsubOrdersPhone();
      unsubInvoices();
    };
  },

  subscribeSingleSellerApplication(
    sellerId: string,
    onSeller: (seller: SellerApplication | null) => void,
    onError: (err: Error) => void
  ): () => void {
    return onSnapshot(
      doc(db, SELLER_APPLICATIONS_COL, sellerId),
      (snap) => {
        if (!snap.exists()) {
          onSeller(null);
          return;
        }
        onSeller(sanitizePublicSeller(snap.data() as SellerApplication));
      },
      (err) => {
        try {
          handleFirestoreError(
            err,
            OperationType.GET,
            `${SELLER_APPLICATIONS_COL}/${sellerId}`
          );
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  async fetchSupportThreadForClient(
    clientId: string,
    phone?: string
  ): Promise<SupportChatThread | null> {
    try {
      const byClientSnap = await getDocs(
        query(collection(db, SUPPORT_CHATS_COL), where('clientId', '==', clientId))
      );
      if (!byClientSnap.empty) {
        const threads = sortDescByUpdated(
          byClientSnap.docs.map((d) => d.data() as SupportChatThread)
        );
        return threads[0];
      }

      const digits10 = normalizePhoneDigits(phone);
      if (digits10.length >= 10) {
        const byPhoneSnap = await getDocs(
          query(
            collection(db, SUPPORT_CHATS_COL),
            where('normalizedPhone', '==', digits10)
          )
        );
        const match = sortDescByUpdated(
          byPhoneSnap.docs.map((d) => d.data() as SupportChatThread)
        ).find((t) => !t.clientId || t.clientId === clientId);
        if (match) return match;
      }

      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, SUPPORT_CHATS_COL);
    }
  },

  async resolveGuestSupportThread(
    name: string,
    phone: string
  ): Promise<SupportChatThread | null> {
    const nameCheck = validateEnglishName(name, 'Your Name');
    if (!nameCheck.valid) {
      throw new Error(nameCheck.error);
    }
    const cleanName = nameCheck.cleaned;
    const phoneCheck = normalizeIndianPhone(phone);
    if (!phoneCheck.valid) {
      throw new Error(
        phoneCheck.error || 'Please enter a valid 10-digit Indian mobile number.'
      );
    }

    try {
      const snap = await getDocs(
        query(
          collection(db, SUPPORT_CHATS_COL),
          where('normalizedPhone', '==', phoneCheck.digits10)
        )
      );
      if (snap.empty) return null;

      const threads = sortDescByUpdated(
        snap.docs.map((d) => d.data() as SupportChatThread)
      );
      const exactMatch = threads.find(
        (t) => normalizeSupportName(t.customerName) === normalizeSupportName(cleanName)
      );
      if (exactMatch) {
        return exactMatch;
      }

      throw new Error(
        'A support chat for this mobile number exists under a different name. Please enter the exact Name & Phone Number used previously, or Sign In.'
      );
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('different name') ||
          error.message.includes('valid 10-digit') ||
          error.message.includes('English'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.LIST, SUPPORT_CHATS_COL);
    }
  },

  subscribeSingleSupportThread(
    chatId: string,
    onThread: (thread: SupportChatThread | null) => void,
    onError: (err: Error) => void
  ): () => void {
    return onSnapshot(
      doc(db, SUPPORT_CHATS_COL, chatId),
      (snap) => {
        if (!snap.exists()) {
          onThread(null);
          return;
        }
        onThread(snap.data() as SupportChatThread);
      },
      (err) => {
        try {
          handleFirestoreError(
            err,
            OperationType.GET,
            `${SUPPORT_CHATS_COL}/${chatId}`
          );
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  async sendSupportMessage(payload: {
    chatId?: string;
    clientId?: string;
    customerName: string;
    customerPhone: string;
    senderRole: SupportSenderRole;
    senderName: string;
    text: string;
  }): Promise<SupportChatThread> {
    const cleanText = String(payload.text || '').trim();
    if (!cleanText) {
      throw new Error('Please type a message before sending.');
    }

    let cleanName = String(payload.customerName || '').trim() || 'Customer';
    if (payload.senderRole === 'customer') {
      const nameCheck = validateEnglishName(payload.customerName, 'Customer Name');
      if (!nameCheck.valid) {
        throw new Error(nameCheck.error);
      }
      cleanName = nameCheck.cleaned;
    }
    const phoneCheck = normalizeIndianPhone(payload.customerPhone);
    const formattedPhone = phoneCheck.valid
      ? phoneCheck.formatted
      : String(payload.customerPhone || '').trim();
    const digits10 = phoneCheck.valid
      ? phoneCheck.digits10
      : normalizePhoneDigits(payload.customerPhone);

    if (!payload.chatId && payload.senderRole === 'customer' && !phoneCheck.valid) {
      throw new Error(
        phoneCheck.error || 'Please enter a valid 10-digit mobile number to start chat.'
      );
    }

    let matched: SupportChatThread | undefined;
    try {
      if (payload.chatId) {
        const exactSnap = await getDoc(doc(db, SUPPORT_CHATS_COL, payload.chatId));
        if (exactSnap.exists()) {
          matched = exactSnap.data() as SupportChatThread;
        }
      }

      if (!matched && payload.clientId) {
        const cliSnap = await getDocs(
          query(
            collection(db, SUPPORT_CHATS_COL),
            where('clientId', '==', payload.clientId)
          )
        );
        if (!cliSnap.empty) {
          matched = sortDescByUpdated(
            cliSnap.docs.map((d) => d.data() as SupportChatThread)
          )[0];
        }
      }

      if (!matched && digits10.length >= 10) {
        const phoneSnap = await getDocs(
          query(
            collection(db, SUPPORT_CHATS_COL),
            where('normalizedPhone', '==', digits10)
          )
        );
        if (!phoneSnap.empty) {
          const threads = sortDescByUpdated(
            phoneSnap.docs.map((d) => d.data() as SupportChatThread)
          );
          if (payload.senderRole === 'customer' && !payload.clientId) {
            const nameMatch = threads.find(
              (t) =>
                normalizeSupportName(t.customerName) ===
                normalizeSupportName(cleanName)
            );
            if (!nameMatch) {
              throw new Error(
                'A support chat for this mobile number exists under a different name. Please enter the exact Name & Phone Number used previously, or Sign In.'
              );
            }
            matched = nameMatch;
          } else {
            matched = threads[0];
          }
        }
      }

      if (matched && payload.senderRole === 'customer') {
        if (payload.clientId) {
          if (matched.clientId && matched.clientId !== payload.clientId) {
            throw new Error('You can only send messages in your own support chat.');
          }
        } else if (
          normalizeSupportName(matched.customerName) !==
          normalizeSupportName(cleanName)
        ) {
          throw new Error(
            'Support chat identity mismatch. Please re-enter your exact Name & Phone Number.'
          );
        }
      }
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('different name') ||
          error.message.includes('own support chat') ||
          error.message.includes('identity mismatch'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.LIST, SUPPORT_CHATS_COL);
    }

    const now = new Date().toISOString();
    const msg: SupportChatMessage = {
      id: `msg-${crypto.randomUUID()}`,
      senderRole: payload.senderRole,
      senderName:
        String(payload.senderName || '').trim() ||
        (payload.senderRole === 'admin' ? 'Glamour Galleria Support' : cleanName),
      text: cleanText.slice(0, 1500),
      createdAt: now,
    };

    const nextMessages = [
      ...(matched && Array.isArray(matched.messages) ? matched.messages : []),
      msg,
    ].slice(-150);

    const threadId = matched
      ? matched.id
      : payload.chatId ||
        (payload.clientId ? `chat-${payload.clientId}` : `chat-${crypto.randomUUID()}`);

    const thread: SupportChatThread = stripUndefinedDeep({
      id: threadId,
      clientId: payload.clientId || matched?.clientId || '',
      customerName:
        payload.senderRole === 'customer'
          ? cleanName
          : matched?.customerName || cleanName,
      customerPhone:
        payload.senderRole === 'customer'
          ? formattedPhone || matched?.customerPhone || ''
          : matched?.customerPhone || formattedPhone,
      normalizedPhone:
        digits10 || matched?.normalizedPhone || '',
      lastMessage: msg.text.slice(0, 180),
      lastSenderRole: payload.senderRole,
      unreadForAdmin:
        payload.senderRole === 'customer'
          ? (matched?.unreadForAdmin || 0) + 1
          : 0,
      unreadForCustomer:
        payload.senderRole === 'admin'
          ? (matched?.unreadForCustomer || 0) + 1
          : 0,
      messages: nextMessages,
      createdAt: matched ? matched.createdAt : now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, SUPPORT_CHATS_COL, thread.id), thread);
      return thread;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${SUPPORT_CHATS_COL}/${thread.id}`
      );
    }
  },

  async markSupportChatRead(
    chatId: string,
    readerRole: SupportSenderRole
  ): Promise<void> {
    const ref = doc(db, SUPPORT_CHATS_COL, chatId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const patch =
        readerRole === 'admin' ? { unreadForAdmin: 0 } : { unreadForCustomer: 0 };
      await updateDoc(ref, patch);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${SUPPORT_CHATS_COL}/${chatId}`);
    }
  },

  async sendEmailOtp(
    email: string,
    purpose: EmailOtpPurpose
  ): Promise<{
    otpId: string;
    email: string;
    expiresAt: string;
    resendAvailableAt: string;
    challengeToken: string;
  }> {
    let targetEmail = ADMIN_OTP_EMAIL;
    if (
      purpose === 'customer_forgot_password' ||
      purpose === 'gg_kyc_verify' ||
      purpose === 'gg_phone_login'
    ) {
      const cleanEmail = normalizeRecoveryEmail(email);
      if (
        !isValidRecoveryEmail(cleanEmail) ||
        isInternalCustomerAuthEmail(cleanEmail)
      ) {
        throw new Error(
          purpose === 'customer_forgot_password'
            ? 'Please enter a valid recovery email address for OTP verification.'
            : 'Please enter a valid Email / Gmail address for OTP verification.'
        );
      }
      targetEmail = cleanEmail;
    } else if (purpose !== 'admin_login') {
      const check = validateGmailAddress(email);
      if (!check.valid) {
        throw new Error(check.error);
      }
      targetEmail = check.email;
    }

    if (purpose === 'customer_register') {
      const snap = await getDocs(
        query(collection(db, CLIENTS_COL), where('email', '==', targetEmail))
      );
      const existing = snap.docs
        .map((d) => d.data() as Client)
        .find((c) => Boolean(c.passwordHash));
      if (existing) {
        throw new Error(
          'A customer account with this Gmail already exists. Please Sign In or use Forgot Password.'
        );
      }
    } else if (purpose === 'seller_register') {
      const snap = await getDocs(
        query(
          collection(db, SELLER_APPLICATIONS_COL),
          where('email', '==', targetEmail)
        )
      );
      const approved = snap.docs
        .map((d) => d.data() as SellerApplication)
        .find((s) => s.status === 'approved');
      if (approved) {
        throw new Error(
          'A verified Seller account already uses this Gmail. Please use Seller Login.'
        );
      }
    } else if (purpose === 'customer_forgot_password') {
      const snap = await getDocs(collection(db, CLIENTS_COL));
      const hasMatch = snap.docs
        .map((d) => d.data() as Client)
        .some(
          (c) =>
            normalizeRecoveryEmail(c.recoveryEmail || '') === targetEmail ||
            normalizeRecoveryEmail(c.email || '') === targetEmail ||
            normalizeRecoveryEmail(c.authEmail || '') === targetEmail
        );
      if (!hasMatch) {
        throw new Error(
          'No customer account found with this recovery email. Please contact Glamour Galleria support.'
        );
      }
    } else if (purpose === 'seller_forgot_password') {
      const snap = await getDocs(
        query(
          collection(db, SELLER_APPLICATIONS_COL),
          where('email', '==', targetEmail)
        )
      );
      if (snap.empty) {
        throw new Error(
          'No Seller account found registered with this Gmail address.'
        );
      }
    }

    // Enforce 30-second cooldown across refreshes via Firestore
    try {
      const existingOtps = await getDocs(
        query(collection(db, EMAIL_OTPS_COL), where('email', '==', targetEmail))
      );
      const latestCooldownMs = existingOtps.docs
        .map((d) => d.data() as EmailOtpRecord)
        .filter((o) => (o.targetPurpose || o.purpose) === purpose && !o.verified)
        .reduce((max, o) => {
          const ts = Date.parse(o.resendAvailableAt || '');
          return Number.isNaN(ts) ? max : Math.max(max, ts);
        }, 0);
      if (latestCooldownMs > Date.now()) {
        const waitSec = Math.ceil((latestCooldownMs - Date.now()) / 1000);
        throw new Error(
          `Please wait ${waitSec}s before requesting another OTP.`
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Please wait ')) {
        throw err;
      }
      // ignore non-blocking cooldown read fallback; server also checks cooldown
    }

    const { ok, status, data: payload } = await postOtpApiJson<{
      otpId?: string;
      email?: string;
      otpHash?: string;
      expiresAt?: string;
      resendAvailableAt?: string;
      challengeToken?: string;
    }>('/api/otp?action=send', '/api/otp/send', {
      action: 'send',
      email: targetEmail,
      purpose,
    });

    if (
      !ok ||
      !payload.otpId ||
      !payload.email ||
      !payload.otpHash ||
      !payload.expiresAt ||
      !payload.resendAvailableAt ||
      !payload.challengeToken
    ) {
      const baseError = String(payload.error || '').trim();
      const hint = String(payload.hint || '').trim();
      const detail = baseError
        ? hint && !baseError.includes(hint)
          ? `${baseError} ${hint}`
          : baseError
        : `Could not send 6-digit Email OTP (HTTP ${status || 'error'}). Please check your email and server SMTP settings.`;
      throw new Error(detail);
    }

    const now = new Date().toISOString();
    const record: EmailOtpRecord = stripUndefinedDeep({
      id: payload.otpId,
      email: payload.email,
      purpose,
      otpHash: payload.otpHash,
      expiresAt: payload.expiresAt,
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      verified: false,
      used: false,
      resendAvailableAt: payload.resendAvailableAt,
      createdAt: now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, EMAIL_OTPS_COL, record.id), record);
    } catch (error) {
      const isPermDenied =
        (error instanceof Error && error.message.toLowerCase().includes('permission')) ||
        (typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          String((error as { code?: string }).code || '').includes('permission-denied'));
      if (
        isPermDenied &&
        (purpose === 'gg_kyc_verify' || purpose === 'gg_phone_login')
      ) {
        try {
          await setDoc(doc(db, EMAIL_OTPS_COL, record.id), {
            ...record,
            purpose: 'customer_forgot_password',
            targetPurpose: purpose,
          });
        } catch (fallbackErr) {
          handleFirestoreError(
            fallbackErr,
            OperationType.CREATE,
            `${EMAIL_OTPS_COL}/${record.id}`
          );
        }
      } else {
        handleFirestoreError(
          error,
          OperationType.CREATE,
          `${EMAIL_OTPS_COL}/${record.id}`
        );
      }
    }

    return {
      otpId: payload.otpId,
      email: payload.email,
      expiresAt: payload.expiresAt,
      resendAvailableAt: payload.resendAvailableAt,
      challengeToken: payload.challengeToken,
    };
  },

  async verifyEmailOtp(params: {
    otpId: string;
    email: string;
    purpose: EmailOtpPurpose;
    code: string;
    challengeToken: string;
  }): Promise<{ verified: true; otpId: string; email: string }> {
    const cleanOtpId = String(params.otpId || '').trim();
    const cleanCode = String(params.code || '').trim();
    const targetEmail =
      params.purpose === 'admin_login'
        ? ADMIN_OTP_EMAIL
        : normalizeRecoveryEmail(params.email || '');

    if (!cleanOtpId || !params.challengeToken) {
      throw new Error('Please send an Email OTP first before verifying.');
    }
    if (!/^\d{6}$/.test(cleanCode)) {
      throw new Error('Please enter the 6-digit OTP sent to your email.');
    }

    const ref = doc(db, EMAIL_OTPS_COL, cleanOtpId);
    let record: EmailOtpRecord;
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        throw new Error(
          'OTP session expired or not found. Please request a new OTP.'
        );
      }
      record = snap.data() as EmailOtpRecord;
    } catch (error) {
      if (error instanceof Error && error.message.includes('OTP session')) {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.GET,
        `${EMAIL_OTPS_COL}/${cleanOtpId}`
      );
    }

    if (record.used) {
      throw new Error(
        'This OTP has already been used. Please request a new OTP.'
      );
    }
    if (record.verified) {
      return { verified: true, otpId: cleanOtpId, email: targetEmail };
    }
    const expiryMinutes =
      params.purpose === 'customer_forgot_password' ? 10 : 5;
    const expMs = Date.parse(record.expiresAt);
    if (!Number.isNaN(expMs) && Date.now() > expMs) {
      throw new Error(
        `This OTP has expired (${expiryMinutes}-minute limit). Please click Resend OTP.`
      );
    }
    if (record.attempts >= record.maxAttempts) {
      throw new Error(
        'Maximum verification attempts (5) exceeded. Please click Resend OTP for a new code.'
      );
    }

    const { ok, status, data: resData } = await postOtpApiJson<{
      verified?: boolean;
    }>('/api/otp?action=verify', '/api/otp/verify', {
      action: 'verify',
      otpId: cleanOtpId,
      email: targetEmail,
      purpose: params.purpose,
      code: cleanCode,
      challengeToken: params.challengeToken,
    });

    const now = new Date().toISOString();
    if (!ok || !resData.verified) {
      const nextAttempts = record.attempts + 1;
      try {
        await updateDoc(ref, {
          attempts: nextAttempts,
          updatedAt: now,
        });
      } catch {
        // ignore secondary update error
      }
      const remaining = Math.max(0, record.maxAttempts - nextAttempts);
      const suffix =
        remaining > 0
          ? ` (${remaining} attempt${remaining === 1 ? '' : 's'} remaining)`
          : ' (Attempt limit reached — please Resend OTP)';
      throw new Error(
        (resData.error || `Incorrect 6-digit OTP code (HTTP ${status || 'error'}).`) +
          suffix
      );
    }

    try {
      await updateDoc(ref, {
        verified: true,
        verifiedAt: now,
        updatedAt: now,
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${EMAIL_OTPS_COL}/${cleanOtpId}`
      );
    }

    return { verified: true, otpId: cleanOtpId, email: targetEmail };
  },

  async resetCustomerPasswordWithOtp(payload: {
    clientId?: string;
    email: string;
    otpId: string;
    newPassword: string;
  }): Promise<{ ok: boolean; phone10?: string }> {
    const cleanEmail = normalizeRecoveryEmail(payload.email || '');
    if (
      !isValidRecoveryEmail(cleanEmail) ||
      isInternalCustomerAuthEmail(cleanEmail)
    ) {
      throw new Error('Please enter a valid recovery email address.');
    }
    const cleanPassword = String(payload.newPassword || '').trim();
    if (cleanPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.');
    }

    await assertVerifiedEmailOtp(
      payload.otpId,
      cleanEmail,
      'customer_forgot_password',
      { disallowFallbackTarget: true }
    );

    let matched: Client | undefined;
    try {
      if (payload.clientId) {
        const directSnap = await getDoc(
          doc(db, CLIENTS_COL, String(payload.clientId).trim())
        );
        if (directSnap.exists()) {
          const candidate = directSnap.data() as Client;
          if (
            normalizeRecoveryEmail(candidate.recoveryEmail || '') ===
              cleanEmail ||
            normalizeRecoveryEmail(candidate.email || '') === cleanEmail ||
            normalizeRecoveryEmail(candidate.authEmail || '') === cleanEmail
          ) {
            matched = candidate;
          }
        }
      }
      if (!matched) {
        const snap = await getDocs(collection(db, CLIENTS_COL));
        const allClients = snap.docs.map((d) => d.data() as Client);
        matched =
          allClients.find(
            (c) =>
              c.authProvider === 'phone_password' &&
              (normalizeRecoveryEmail(c.recoveryEmail || '') === cleanEmail ||
                normalizeRecoveryEmail(c.email || '') === cleanEmail ||
                normalizeRecoveryEmail(c.authEmail || '') === cleanEmail)
          ) ||
          allClients.find(
            (c) =>
              normalizeRecoveryEmail(c.recoveryEmail || '') === cleanEmail ||
              normalizeRecoveryEmail(c.email || '') === cleanEmail ||
              normalizeRecoveryEmail(c.authEmail || '') === cleanEmail
          );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    if (!matched) {
      throw new Error('No customer account found with this recovery email.');
    }

    const { salt, hash } = await hashCustomerPassword(cleanPassword);
    const now = new Date().toISOString();

    const updated: Client = stripUndefinedDeep({
      ...matched,
      recoveryEmail: matched.recoveryEmail || cleanEmail,
      email:
        matched.email && !isInternalCustomerAuthEmail(matched.email)
          ? matched.email
          : cleanEmail,
      passwordSalt: salt,
      passwordHash: hash,
      runningPasswordEnc: '',
      passwordUpdatedAt: now,
      passwordResetAuthPending: true,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, CLIENTS_COL, matched.id), updated);
      await updateDoc(doc(db, EMAIL_OTPS_COL, String(payload.otpId).trim()), {
        used: true,
        usedAt: now,
        updatedAt: now,
      }).catch(() => undefined);
      const phone10 = normalizeIndianPhoneDigits(
        matched.phone || matched.mobile || ''
      );
      return {
        ok: true,
        phone10: isValidIndianPhone(phone10) ? phone10 : '',
      };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${CLIENTS_COL}/${matched.id}`
      );
    }
  },

  async resetSellerPasswordWithOtp(payload: {
    email: string;
    otpId: string;
    newPassword: string;
  }): Promise<{ ok: boolean }> {
    const gmailCheck = validateGmailAddress(payload.email);
    if (!gmailCheck.valid) {
      throw new Error(gmailCheck.error);
    }
    const cleanPassword = String(payload.newPassword || '').trim();
    if (cleanPassword.length < 4) {
      throw new Error('New password must be at least 4 characters long.');
    }

    await assertVerifiedEmailOtp(
      payload.otpId,
      gmailCheck.email,
      'seller_forgot_password',
      { disallowFallbackTarget: true }
    );

    let matched: SellerApplication | undefined;
    try {
      const snap = await getDocs(
        query(
          collection(db, SELLER_APPLICATIONS_COL),
          where('email', '==', gmailCheck.email)
        )
      );
      if (!snap.empty) {
        matched = snap.docs[0].data() as SellerApplication;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, SELLER_APPLICATIONS_COL);
    }

    if (!matched) {
      throw new Error('No Seller account found registered with this Gmail address.');
    }

    const { salt, hash } = await hashCustomerPassword(cleanPassword);
    const runningPasswordEnc = encryptRunningPassword(cleanPassword, salt);
    const now = new Date().toISOString();

    const updated: SellerApplication = stripUndefinedDeep({
      ...matched,
      passwordSalt: salt,
      passwordHash: hash,
      runningPasswordEnc,
      passwordUpdatedAt: now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, SELLER_APPLICATIONS_COL, matched.id), updated);
      return { ok: true };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${SELLER_APPLICATIONS_COL}/${matched.id}`
      );
    }
  },

  async completeClientEmailKyc(payload: {
    clientId: string;
    email: string;
    otpId: string;
  }): Promise<Client> {
    const cleanClientId = String(payload.clientId || '').trim();
    const cleanEmail = normalizeRecoveryEmail(payload.email || '');
    const cleanOtpId = String(payload.otpId || '').trim();
    if (!cleanClientId) {
      throw new Error('Customer account is missing.');
    }
    if (!isValidRecoveryEmail(cleanEmail) || isInternalCustomerAuthEmail(cleanEmail)) {
      throw new Error('Please enter a valid Email / Gmail address for KYC verification.');
    }

    await assertVerifiedEmailOtp(cleanOtpId, cleanEmail, 'gg_kyc_verify');

    const ref = doc(db, CLIENTS_COL, cleanClientId);
    let existing: Client | null = null;
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        throw new Error('Customer account not found.');
      }
      existing = snap.data() as Client;
    } catch (error) {
      if (error instanceof Error && error.message === 'Customer account not found.') {
        throw error;
      }
      handleFirestoreError(error, OperationType.GET, `${CLIENTS_COL}/${cleanClientId}`);
    }

    const now = new Date().toISOString();
    const existingEmail = String(existing.email || '').trim();
    const existingRecovery = String(existing.recoveryEmail || '').trim();
    const updated: Client = stripUndefinedDeep({
      ...existing,
      kycVerified: true,
      kycEmail: cleanEmail,
      kycVerifiedAt: now,
      email:
        existingEmail && !isInternalCustomerAuthEmail(existingEmail)
          ? existingEmail
          : cleanEmail,
      recoveryEmail:
        existingRecovery && !isInternalCustomerAuthEmail(existingRecovery)
          ? existingRecovery
          : cleanEmail,
      updatedAt: now,
    });

    try {
      await setDoc(ref, updated);
      await updateDoc(doc(db, EMAIL_OTPS_COL, cleanOtpId), {
        used: true,
        usedAt: now,
        updatedAt: now,
      }).catch(() => undefined);
      syncRecordsToGoogleSheetsBackground({ client: updated });
      return sanitizePublicClient(updated);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${cleanClientId}`);
    }
  },

  async recordAdminOtpVerified(otpId: string): Promise<{ verifiedAt: string }> {
    await assertVerifiedEmailOtp(otpId, ADMIN_OTP_EMAIL, 'admin_login');

    const now = new Date().toISOString();
    const ref = doc(db, SETTINGS_COL, SETTINGS_DOC);
    try {
      const snap = await getDoc(ref);
      const current = snap.exists()
        ? mergeBusinessSettings(snap.data() as Partial<BusinessSettings>)
        : mergeBusinessSettings();
      const updated = stripUndefinedDeep({
        ...current,
        lastAdminOtpVerifiedAt: now,
      });
      await setDoc(ref, updated);
      return { verifiedAt: now };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${SETTINGS_COL}/${SETTINGS_DOC}`);
    }
  },

  async fetchSentMailHistory(): Promise<SentMailRecord[]> {
    const local = readLocalSentMails();
    try {
      const snap = await getDoc(doc(db, SETTINGS_COL, SENT_MAIL_BOX_DOC));
      const remoteRaw = snap.exists() ? (snap.data() as { items?: unknown }).items : [];
      const remote = Array.isArray(remoteRaw) ? (remoteRaw as SentMailRecord[]) : [];
      const merged = mergeSentMailRecords(remote, local);
      writeLocalSentMails(merged);
      return merged;
    } catch {
      return local;
    }
  },

  async appendSentMailHistory(entries: SentMailRecord[]): Promise<SentMailRecord[]> {
    const cleanEntries = entries.map((e) =>
      stripUndefinedDeep({
        ...e,
        messagePreview: String(e.messagePreview || '').slice(0, 400),
      })
    );
    const local = readLocalSentMails();
    const optimistic = mergeSentMailRecords(cleanEntries, local);
    writeLocalSentMails(optimistic);

    try {
      const ref = doc(db, SETTINGS_COL, SENT_MAIL_BOX_DOC);
      const snap = await getDoc(ref);
      const remoteRaw = snap.exists() ? (snap.data() as { items?: unknown }).items : [];
      const remote = Array.isArray(remoteRaw) ? (remoteRaw as SentMailRecord[]) : [];
      const merged = mergeSentMailRecords(optimistic, remote);
      writeLocalSentMails(merged);
      await setDoc(
        ref,
        stripUndefinedDeep({
          businessName: 'Glamour Galleria',
          currencySymbol: '₹',
          currencyCode: 'INR',
          invoicePrefix: 'GG-',
          items: merged,
          updatedAt: new Date().toISOString(),
        })
      );
      return merged;
    } catch {
      return optimistic;
    }
  },

  subscribeCustomerSubscriptions(
    userId: string,
    onList: (subs: DeliverySubscription[]) => void,
    onError: (err: Error) => void
  ): () => void {
    return onSnapshot(
      query(collection(db, SUBSCRIPTIONS_COL), where('userId', '==', userId)),
      (snap) => {
        const list = sortDescByCreated(
          snap.docs.map((d) => d.data() as DeliverySubscription)
        );
        onList(list);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onList([]);
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, SUBSCRIPTIONS_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  async createDeliverySubscription(payload: {
    userId: string;
    userName: string;
    userPhone: string;
    userEmail?: string;
    paymentScreenshotUrl: string;
    transactionId?: string;
    upiIdUsed?: string;
  }): Promise<DeliverySubscription> {
    const cleanUserId = String(payload.userId || '').trim();
    const cleanUserName = String(payload.userName || '').trim() || 'Customer';
    const cleanUserPhone = String(payload.userPhone || '').trim();
    const cleanUserEmail = String(payload.userEmail || '').trim().toLowerCase();
    const screenshotUrl = String(payload.paymentScreenshotUrl || '').trim();

    if (!cleanUserId) {
      throw new Error('Please sign in to purchase the Free Delivery Subscription.');
    }
    if (!screenshotUrl) {
      throw new Error(
        'Payment screenshot proof is mandatory for the ₹99 subscription.'
      );
    }

    try {
      const existingSnap = await getDocs(
        query(collection(db, SUBSCRIPTIONS_COL), where('userId', '==', cleanUserId))
      );
      const existingSubs = existingSnap.docs.map(
        (d) => d.data() as DeliverySubscription
      );
      const nowMs = Date.now();
      const activeSub = existingSubs.find(
        (s) => resolveSubscriptionEffectiveStatus(s, nowMs) === 'active'
      );
      if (activeSub) {
        throw new Error(
          'You already have an active Free Delivery Subscription.'
        );
      }
      const pendingSub = existingSubs.find(
        (s) => resolveSubscriptionEffectiveStatus(s, nowMs) === 'pending'
      );
      if (pendingSub) {
        throw new Error(
          'Your subscription payment is already under verification by the Admin.'
        );
      }
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('already have an active') ||
          err.message.includes('already under verification'))
      ) {
        throw err;
      }
    }

    const now = new Date().toISOString();
    const paymentDetails: DeliverySubscriptionPaymentDetails = stripUndefinedDeep({
      paymentScreenshotUrl: screenshotUrl,
      transactionId: String(payload.transactionId || '').trim() || undefined,
      upiIdUsed: String(payload.upiIdUsed || '').trim() || undefined,
    });

    const subscription: DeliverySubscription = stripUndefinedDeep({
      id: `sub-${crypto.randomUUID()}`,
      userId: cleanUserId,
      userName: cleanUserName,
      userPhone: cleanUserPhone || 'Not provided',
      userEmail: cleanUserEmail || undefined,
      planPrice: SUBSCRIPTION_PLAN_PRICE,
      durationDays: SUBSCRIPTION_DURATION_DAYS,
      paymentMethod: 'online',
      paymentDetails,
      status: 'pending' as SubscriptionStatus,
      createdAt: now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, SUBSCRIPTIONS_COL, subscription.id), subscription);
      return subscription;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${SUBSCRIPTIONS_COL}/${subscription.id}`
      );
    }
  },

  async updateDeliverySubscriptionStatus(
    subscriptionId: string,
    action: 'approve' | 'reject' | 'cancel' | 'extend',
    adminRemarks?: string
  ): Promise<DeliverySubscription> {
    const ref = doc(db, SUBSCRIPTIONS_COL, subscriptionId);
    let existing: DeliverySubscription;
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        throw new Error('Subscription record not found.');
      }
      existing = snap.data() as DeliverySubscription;
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'Subscription record not found.'
      ) {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.GET,
        `${SUBSCRIPTIONS_COL}/${subscriptionId}`
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const cleanRemarks = String(adminRemarks || '').trim();
    const durationMs =
      Math.max(1, Number(existing.durationDays) || SUBSCRIPTION_DURATION_DAYS) *
      86_400_000;

    let nextStatus: SubscriptionStatus = existing.status;
    let nextApprovedAt = existing.approvedAt;
    let nextExpiresAt = existing.expiresAt;

    if (action === 'approve') {
      nextStatus = 'active';
      nextApprovedAt = nowIso;
      nextExpiresAt = new Date(nowMs + durationMs).toISOString();
    } else if (action === 'extend') {
      nextStatus = 'active';
      nextApprovedAt = existing.approvedAt || nowIso;
      const existingExpMs = resolveSubscriptionExpiresAtMs(existing);
      const baseMs =
        existingExpMs !== null && existingExpMs > nowMs ? existingExpMs : nowMs;
      nextExpiresAt = new Date(baseMs + durationMs).toISOString();
    } else if (action === 'reject') {
      nextStatus = 'rejected';
    } else if (action === 'cancel') {
      nextStatus = 'expired';
      nextExpiresAt = nowIso;
    }

    const updated: DeliverySubscription = stripUndefinedDeep({
      ...existing,
      status: nextStatus,
      approvedAt: nextApprovedAt,
      expiresAt: nextExpiresAt,
      adminRemarks: cleanRemarks || existing.adminRemarks,
      updatedAt: nowIso,
    });

    try {
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${SUBSCRIPTIONS_COL}/${subscriptionId}`
      );
    }
  },

  async deleteDeliverySubscription(subscriptionId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, SUBSCRIPTIONS_COL, subscriptionId));
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${SUBSCRIPTIONS_COL}/${subscriptionId}`
      );
    }
  },

  async updateProductBoost(
    productId: string,
    payload: {
      boosted: boolean;
      boostPercentage?: number;
      boostLevel?: number;
      boostExpiresAt?: string;
      boostSource?: 'admin' | 'seller';
    }
  ): Promise<Product> {
    const cleanId = String(productId || '').trim();
    if (!cleanId) throw new Error('Invalid product ID.');
    const ref = doc(db, PRODUCTS_COL, cleanId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Product not found.');
      const existing = snap.data() as Product;
      const nowIso = new Date().toISOString();

      const fallbackPct =
        existing.boostPercentage && existing.boostPercentage > 0
          ? existing.boostPercentage
          : existing.boostLevel && existing.boostLevel > 0
            ? existing.boostLevel * 20
            : 50;
      const requestedPct =
        payload.boostPercentage !== undefined
          ? payload.boostPercentage
          : payload.boostLevel !== undefined && payload.boostLevel > 0
            ? payload.boostLevel * 20
            : fallbackPct;
      const clampedPct = payload.boosted
        ? clampBoostPercentage(requestedPct, 50)
        : 0;
      const derivedLevel = payload.boosted
        ? Math.min(5, Math.max(1, Math.ceil(clampedPct / 20)))
        : 0;

      const updated: Product = stripUndefinedDeep({
        ...existing,
        boosted: Boolean(payload.boosted),
        boostPercentage: payload.boosted ? clampedPct : undefined,
        boostLevel: payload.boosted ? derivedLevel : undefined,
        boostExpiresAt: payload.boosted
          ? String(payload.boostExpiresAt || '').trim() || undefined
          : undefined,
        boostSource: payload.boosted
          ? payload.boostSource || existing.boostSource || 'admin'
          : undefined,
        activeBoostRequestId: payload.boosted
          ? existing.activeBoostRequestId
          : undefined,
        boostUpdatedAt: nowIso,
        updatedAt: nowIso,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Product not found.') {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `${PRODUCTS_COL}/${cleanId}`);
    }
  },

  async submitBoostRequest(payload: {
    sellerId: string;
    productId: string;
    boostPercentage: number;
    durationDays: number;
    transactionRef?: string;
    paymentScreenshotDataUrl?: string;
  }): Promise<BoostRequest> {
    const sellerRef = doc(db, SELLER_APPLICATIONS_COL, payload.sellerId);
    const productRef = doc(db, PRODUCTS_COL, payload.productId);
    const settingsRef = doc(db, SETTINGS_COL, SETTINGS_DOC);
    const paymentSettingsRef = doc(db, PAYMENT_SETTINGS_COL, PAYMENT_SETTINGS_DOC);

    let seller: SellerApplication;
    let product: Product;
    let settings: BusinessSettings;
    let livePaymentUpi = '';

    try {
      const [sellerSnap, prodSnap, settingsSnap, paySnap] = await Promise.all([
        getDoc(sellerRef),
        getDoc(productRef),
        getDoc(settingsRef),
        getDoc(paymentSettingsRef),
      ]);
      if (!sellerSnap.exists()) throw new Error('Seller account not found.');
      seller = sellerSnap.data() as SellerApplication;
      if (seller.status !== 'approved' || seller.accountActivated === false) {
        throw new Error('Only approved sellers can submit paid boost requests.');
      }
      if (!prodSnap.exists()) throw new Error('Selected product not found.');
      product = prodSnap.data() as Product;
      if (product.sellerId !== seller.id) {
        throw new Error('You can only boost your own products.');
      }
      settings = settingsSnap.exists()
        ? mergeBusinessSettings(settingsSnap.data() as Partial<BusinessSettings>)
        : mergeBusinessSettings();
      if (paySnap.exists()) {
        livePaymentUpi = String(
          (paySnap.data() as Partial<AdminPaymentSettings>).upiId || ''
        ).trim();
      }
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('Seller account') ||
          error.message.includes('Only approved sellers') ||
          error.message.includes('Selected product') ||
          error.message.includes('own products'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.GET, BOOST_REQUESTS_COL);
    }

    const pct = clampBoostPercentage(payload.boostPercentage, 10);
    const durationDays = Math.min(
      365,
      Math.max(1, Math.round(Number(payload.durationDays) || 1))
    );
    const amount = calculateSellerBoostFee(pct, durationDays);

    const cleanTxRef = String(payload.transactionRef || '').trim();
    const cleanShot = String(payload.paymentScreenshotDataUrl || '').trim();
    if (!cleanShot && !cleanTxRef) {
      throw new Error(
        'Please upload your payment screenshot or enter the Transaction / UTR ID.'
      );
    }
    if (cleanShot && !/^https?:\/\//i.test(cleanShot)) {
      throw new Error('Payment screenshot must be uploaded securely first.');
    }

    const now = new Date().toISOString();
    const gallery =
      Array.isArray(product.imageDataUrls) && product.imageDataUrls.length > 0
        ? product.imageDataUrls
        : product.imageDataUrl
          ? [product.imageDataUrl]
          : [];

    const request: BoostRequest = stripUndefinedDeep({
      id: `bst-${crypto.randomUUID()}`,
      productId: product.id,
      productName: product.name,
      productCategory: product.category || '',
      productImageDataUrl: gallery[0] || '',
      sellerId: seller.id,
      sellerCode: seller.sellerCode || '',
      sellerName: seller.name,
      sellerPhone: seller.phone,
      boostPercentage: pct,
      durationDays,
      amount,
      upiIdUsed:
        livePaymentUpi ||
        settings.highlightConfig?.upiId ||
        settings.upiId ||
        HIGHLIGHT_UPI_ID,
      transactionRef: cleanTxRef,
      paymentScreenshotDataUrl: cleanShot,
      status: 'pending_approval',
      adminRemarks: '',
      approvedAt: '',
      expiresAt: '',
      createdAt: now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, BOOST_REQUESTS_COL, request.id), request);
      return request;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${BOOST_REQUESTS_COL}/${request.id}`
      );
    }
  },

  async updateBoostRequestStatus(
    requestId: string,
    status: BoostRequestStatus,
    adminRemarks?: string
  ): Promise<{ request: BoostRequest; product: Product | null }> {
    const reqRef = doc(db, BOOST_REQUESTS_COL, requestId);
    try {
      const snap = await getDoc(reqRef);
      if (!snap.exists()) throw new Error('Boost request not found.');
      const existing = snap.data() as BoostRequest;
      const now = new Date().toISOString();

      let approvedAt = existing.approvedAt || '';
      let expiresAt = existing.expiresAt || '';
      if (status === 'approved') {
        approvedAt = now;
        const ms = Math.max(1, existing.durationDays || 1) * 86_400_000;
        expiresAt = new Date(Date.now() + ms).toISOString();
      } else if (status === 'rejected') {
        expiresAt = '';
      }

      const pct = clampBoostPercentage(existing.boostPercentage, 10);
      const updatedRequest: BoostRequest = stripUndefinedDeep({
        ...existing,
        boostPercentage: pct,
        status,
        adminRemarks:
          adminRemarks !== undefined
            ? adminRemarks.trim()
            : existing.adminRemarks || '',
        approvedAt,
        expiresAt,
        updatedAt: now,
      });

      const prodRef = doc(db, PRODUCTS_COL, existing.productId);
      const prodSnap = await getDoc(prodRef);
      let updatedProduct: Product | null = null;

      const batch = writeBatch(db);
      batch.set(reqRef, updatedRequest);

      if (prodSnap.exists()) {
        const prod = prodSnap.data() as Product;
        if (status === 'approved') {
          updatedProduct = stripUndefinedDeep({
            ...prod,
            boosted: true,
            boostPercentage: pct,
            boostLevel: Math.min(5, Math.max(1, Math.ceil(pct / 20))),
            boostExpiresAt: expiresAt,
            boostSource: 'seller',
            activeBoostRequestId: existing.id,
            boostUpdatedAt: now,
            updatedAt: now,
          });
          batch.set(prodRef, updatedProduct);
        } else if (
          status === 'rejected' &&
          prod.activeBoostRequestId === existing.id
        ) {
          updatedProduct = stripUndefinedDeep({
            ...prod,
            boosted: false,
            boostPercentage: undefined,
            boostLevel: undefined,
            boostExpiresAt: undefined,
            boostSource: undefined,
            activeBoostRequestId: undefined,
            boostUpdatedAt: now,
            updatedAt: now,
          });
          batch.set(prodRef, updatedProduct);
        }
      }

      await batch.commit();
      return { request: updatedRequest, product: updatedProduct };
    } catch (error) {
      if (error instanceof Error && error.message === 'Boost request not found.') {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${BOOST_REQUESTS_COL}/${requestId}`
      );
    }
  },

  async deleteBoostRequest(requestId: string): Promise<{ ok: boolean }> {
    try {
      await deleteDoc(doc(db, BOOST_REQUESTS_COL, requestId));
      return { ok: true };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${BOOST_REQUESTS_COL}/${requestId}`
      );
    }
  },

  subscribeSellerBoostRequests(
    sellerId: string,
    onList: (requests: BoostRequest[]) => void,
    onError: (err: Error) => void
  ): () => void {
    return onSnapshot(
      query(
        collection(db, BOOST_REQUESTS_COL),
        where('sellerId', '==', sellerId)
      ),
      (snap) => {
        onList(
          sortDescByCreated(snap.docs.map((d) => d.data() as BoostRequest))
        );
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, BOOST_REQUESTS_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  async incrementProductPopularity(
    productId: string,
    field: 'viewCount' | 'wishlistCount' | 'orderCount',
    delta = 1
  ): Promise<void> {
    const cleanId = String(productId || '').replace(/^cat-/, '').trim();
    const step = Math.round(Number(delta) || 0);
    if (!cleanId || step === 0) return;
    try {
      await updateDoc(doc(db, PRODUCTS_COL, cleanId), {
        [field]: increment(step),
      });
    } catch {
      // Non-blocking popularity telemetry
    }
  },

  async recordSiteAnalyticsVisit(payload: {
    guestDelta: number;
    loggedInDelta: number;
    totalVisitorDelta: number;
    pageViewDelta: number;
    productViewDelta?: number;
  }): Promise<void> {
    const guestDelta = Math.max(0, Math.round(Number(payload.guestDelta) || 0));
    const loggedInDelta = Math.max(
      0,
      Math.round(Number(payload.loggedInDelta) || 0)
    );
    const totalVisitorDelta = Math.max(
      0,
      Math.round(Number(payload.totalVisitorDelta) || 0)
    );
    const pageViewDelta = Math.max(
      0,
      Math.round(Number(payload.pageViewDelta) || 0)
    );
    const productViewDelta = Math.max(
      0,
      Math.round(Number(payload.productViewDelta) || 0)
    );
    if (
      guestDelta === 0 &&
      loggedInDelta === 0 &&
      totalVisitorDelta === 0 &&
      pageViewDelta === 0 &&
      productViewDelta === 0
    ) {
      return;
    }

    const { dateKey, docId, isoDate } = getTodayAnalyticsDateParts();
    const nowIso = new Date().toISOString();
    try {
      await setDoc(
        doc(db, SITE_ANALYTICS_DAILY_COL, docId),
        {
          id: docId,
          dateKey,
          isoDate,
          guestVisitors: increment(guestDelta),
          loggedInVisitors: increment(loggedInDelta),
          totalVisitors: increment(totalVisitorDelta),
          totalViews: increment(pageViewDelta),
          productViews: increment(productViewDelta),
          updatedAt: nowIso,
        },
        { merge: true }
      );
    } catch {
      // Non-blocking site analytics tracking
    }
  },

  async recordProductViewStat(payload: {
    productId: string;
    title: string;
    thumbnailUrl?: string;
    category?: string;
  }): Promise<void> {
    const rawId = String(payload.productId || '')
      .replace(/^cat-/, '')
      .trim();
    const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    if (!safeId) return;

    const safeTitle = String(payload.title || 'Product')
      .trim()
      .slice(0, 240) || 'Product';
    const safeCategory = String(payload.category || 'Other')
      .trim()
      .slice(0, 120) || 'Other';
    const rawThumb = String(payload.thumbnailUrl || '').trim();
    const safeThumb =
      rawThumb &&
      !rawThumb.startsWith('blob:') &&
      !rawThumb.startsWith('data:') &&
      rawThumb.length <= 1000
        ? rawThumb
        : '';

    const nowIso = new Date().toISOString();
    const { dateKey, docId, isoDate } = getTodayAnalyticsDateParts();
    try {
      await Promise.all([
        setDoc(
          doc(db, PRODUCT_VIEW_STATS_COL, safeId),
          {
            id: safeId,
            productId: rawId.slice(0, 128),
            title: safeTitle,
            thumbnailUrl: safeThumb,
            category: safeCategory,
            viewCount: increment(1),
            lastViewedAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        ),
        setDoc(
          doc(db, SITE_ANALYTICS_DAILY_COL, docId),
          {
            id: docId,
            dateKey,
            isoDate,
            guestVisitors: increment(0),
            loggedInVisitors: increment(0),
            totalVisitors: increment(0),
            totalViews: increment(0),
            productViews: increment(1),
            updatedAt: nowIso,
          },
          { merge: true }
        ),
      ]);
    } catch {
      // Non-blocking product view telemetry
    }
  },

  async syncCustomerEngagementProfile(
    clientId: string,
    profile: CustomerEngagementProfile
  ): Promise<void> {
    const cleanClientId = String(clientId || '').trim();
    if (!cleanClientId) return;
    try {
      await updateDoc(doc(db, CLIENTS_COL, cleanClientId), {
        engagementProfile: stripUndefinedDeep(profile),
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // Non-blocking engagement sync
    }
  },

  async createOrderExchangeRequest(payload: {
    type: OrderExchangeRequestType;
    orderId: string;
    orderNumber: string;
    clientId: string;
    customerName: string;
    customerPhone: string;
    customerWhatsapp: string;
    customerEmail?: string;
    productId?: string;
    productName?: string;
    productSize?: string;
    selectedImageUrl?: string;
    sellerId?: string;
    sellerName?: string;
    reason: string;
    photoUrls?: string[];
  }): Promise<OrderExchangeRequest> {
    const cleanReason = String(payload.reason || '').trim();
    if (!cleanReason) {
      throw new Error(
        payload.type === 'exchange'
          ? 'Please describe the reason for exchange.'
          : 'Please describe the help or issue you need.'
      );
    }

    const waCheck = normalizeAsianPhone(
      payload.customerWhatsapp || payload.customerPhone || ''
    );
    if (!waCheck.valid) {
      throw new Error('Please enter a valid WhatsApp number.');
    }

    const orderRef = doc(db, ORDERS_COL, payload.orderId);
    const orderSnap = await getDoc(orderRef);
    if (!orderSnap.exists()) {
      throw new Error('Order not found.');
    }
    const orderData = orderSnap.data() as CustomerOrder;
    if (
      payload.type === 'exchange' &&
      !isOrderWithinExchangeWindow(
        orderData.createdAt,
        orderData.orderDate,
        orderData.status
      )
    ) {
      throw new Error('The 8-day exchange window for this order has expired.');
    }

    const cleanPhotos = Array.isArray(payload.photoUrls)
      ? payload.photoUrls
          .map((u) => String(u || '').trim())
          .filter(Boolean)
          .slice(0, 5)
      : [];

    const derivedSellerId = String(
      payload.sellerId ||
        orderData.sellerId ||
        orderData.items?.find((it) => it.sellerId && it.sellerId !== 'admin')
          ?.sellerId ||
        ''
    ).trim();
    const isSellerRouted = Boolean(derivedSellerId && derivedSellerId !== 'admin');
    const now = new Date().toISOString();

    const record: OrderExchangeRequest = stripUndefinedDeep({
      id: `oex-${crypto.randomUUID()}`,
      type: payload.type,
      orderId: payload.orderId,
      orderNumber: payload.orderNumber || orderData.orderNumber || '',
      orderCreatedAt: orderData.createdAt || orderData.orderDate || undefined,
      clientId: payload.clientId || orderData.clientId || '',
      customerName: String(payload.customerName || orderData.customerName || '').trim(),
      customerPhone: String(payload.customerPhone || orderData.customerPhone || '').trim(),
      customerWhatsapp: waCheck.formatted,
      customerEmail:
        String(payload.customerEmail || orderData.customerEmail || '')
          .trim()
          .toLowerCase() || undefined,
      productId: String(payload.productId || orderData.productId || '').trim() || undefined,
      productName:
        String(payload.productName || orderData.productName || '').trim() ||
        'Order Item',
      productSize:
        String(payload.productSize || orderData.productSize || '').trim() || undefined,
      selectedImageUrl:
        String(
          payload.selectedImageUrl ||
            orderData.selectedImageUrl ||
            orderData.imageDataUrl ||
            ''
        ).trim() || undefined,
      sellerId: isSellerRouted ? derivedSellerId : undefined,
      sellerName:
        String(
          payload.sellerName ||
            orderData.items?.find((it) => it.sellerId === derivedSellerId)?.sellerName ||
            ''
        ).trim() || undefined,
      routeTarget: isSellerRouted ? 'seller' : 'admin',
      reason: cleanReason,
      photoUrls: cleanPhotos,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, ORDER_EXCHANGES_COL, record.id), record);
      return record;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${ORDER_EXCHANGES_COL}/${record.id}`
      );
    }
  },

  async updateOrderExchangeRequestStatus(
    requestId: string,
    status: OrderExchangeRequestStatus,
    resolutionNote?: string,
    handledBy?: string
  ): Promise<OrderExchangeRequest> {
    const ref = doc(db, ORDER_EXCHANGES_COL, requestId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Request not found.');
      const existing = snap.data() as OrderExchangeRequest;
      const now = new Date().toISOString();
      const updated: OrderExchangeRequest = stripUndefinedDeep({
        ...existing,
        status,
        resolutionNote:
          resolutionNote !== undefined
            ? String(resolutionNote).trim()
            : existing.resolutionNote,
        handledBy: handledBy || existing.handledBy,
        updatedAt: now,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === 'Request not found.') throw error;
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${ORDER_EXCHANGES_COL}/${requestId}`
      );
    }
  },

  async deleteOrderExchangeRequest(requestId: string): Promise<{ ok: boolean }> {
    try {
      await deleteDoc(doc(db, ORDER_EXCHANGES_COL, requestId));
      return { ok: true };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${ORDER_EXCHANGES_COL}/${requestId}`
      );
    }
  },

  subscribeCustomerOrderExchanges(
    clientId: string,
    onList: (requests: OrderExchangeRequest[]) => void,
    onError: (err: Error) => void
  ): () => void {
    return onSnapshot(
      query(collection(db, ORDER_EXCHANGES_COL), where('clientId', '==', clientId)),
      (snap) => {
        onList(
          sortDescByCreated(snap.docs.map((d) => d.data() as OrderExchangeRequest))
        );
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onList([]);
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, ORDER_EXCHANGES_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  subscribeSellerOrderExchanges(
    sellerId: string,
    onList: (requests: OrderExchangeRequest[]) => void,
    onError: (err: Error) => void
  ): () => void {
    return onSnapshot(
      query(collection(db, ORDER_EXCHANGES_COL), where('sellerId', '==', sellerId)),
      (snap) => {
        onList(
          sortDescByCreated(snap.docs.map((d) => d.data() as OrderExchangeRequest))
        );
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onList([]);
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, ORDER_EXCHANGES_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  subscribeSellerOrders(
    sellerId: string,
    onList: (orders: CustomerOrder[]) => void,
    onError: (err: Error) => void
  ): () => void {
    return onSnapshot(
      collection(db, ORDERS_COL),
      (snap) => {
        const all = sortDescByCreated(
          snap.docs.map((d) => d.data() as CustomerOrder)
        );
        const filtered = all.filter(
          (ord) =>
            ord.sellerId === sellerId ||
            (Array.isArray(ord.items) &&
              ord.items.some((it) => it.sellerId === sellerId))
        );
        onList(filtered);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onList([]);
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, ORDERS_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  parseExactGgPhoneQuery(rawInput: string): {
    isCompletePhone: boolean;
    displayPhone: string;
    exactStrings: string[];
    digitsCandidates: string[];
    explicitCountryCode: string;
    last10: string;
  } {
    const raw = String(rawInput || '').trim();
    if (!raw || /[a-zA-Z@]/.test(raw)) {
      return {
        isCompletePhone: false,
        displayPhone: '',
        exactStrings: [],
        digitsCandidates: [],
        explicitCountryCode: '',
        last10: '',
      };
    }

    const stripped = raw.replace(/[\s().-]/g, '');
    if (!/^\+?\d+$/.test(stripped)) {
      return {
        isCompletePhone: false,
        displayPhone: '',
        exactStrings: [],
        digitsCandidates: [],
        explicitCountryCode: '',
        last10: '',
      };
    }

    const hasPlus = stripped.startsWith('+');
    const digits = stripped.replace(/\D/g, '');
    const core = extractCoreSubscriberDigits(stripped);
    if (!core || core.length < 7 || digits.length > 15) {
      return {
        isCompletePhone: false,
        displayPhone: '',
        exactStrings: [],
        digitsCandidates: [],
        explicitCountryCode: '',
        last10: '',
      };
    }

    const exactSet = new Set<string>();
    const digitsSet = new Set<string>();
    let displayPhone = '';
    let explicitCountryCode = '';

    if (hasPlus) {
      const asian = normalizeAsianPhone(`+${digits}`);
      if (asian.valid && asian.formatted) {
        displayPhone = asian.formatted;
        exactSet.add(asian.formatted);
        if (asian.dialCode === '+91') {
          explicitCountryCode = '91';
        } else if (asian.dialCode === '+880') {
          explicitCountryCode = '880';
        }
      } else {
        displayPhone = stripped;
        if (stripped.startsWith('+880')) explicitCountryCode = '880';
        else if (stripped.startsWith('+91')) explicitCountryCode = '91';
      }
    } else if (digits.startsWith('880') && digits.length >= 11) {
      explicitCountryCode = '880';
      displayPhone = `+880${core}`;
    } else if (digits.startsWith('91') && digits.length >= 11) {
      explicitCountryCode = '91';
      displayPhone = `+91${core}`;
    } else if (digits.startsWith('01') || (core.length === 10 && core.startsWith('1'))) {
      displayPhone = `+880${core}`;
    } else {
      displayPhone = `+91${core}`;
    }

    exactSet.add(raw);
    exactSet.add(stripped);
    exactSet.add(digits);
    exactSet.add(core);
    exactSet.add(`0${core}`);
    exactSet.add(`+91${core}`);
    exactSet.add(`91${core}`);
    exactSet.add(`+880${core}`);
    exactSet.add(`880${core}`);
    exactSet.add(`+8800${core}`);

    digitsSet.add(digits);
    digitsSet.add(core);
    digitsSet.add(`0${core}`);
    digitsSet.add(`91${core}`);
    digitsSet.add(`880${core}`);

    return {
      isCompletePhone: true,
      displayPhone,
      exactStrings: Array.from(exactSet).filter(Boolean),
      digitsCandidates: Array.from(digitsSet).filter(Boolean),
      explicitCountryCode,
      last10: core,
    };
  },

  async findExactGgPeerByPhone(
    excludeClientId: string,
    rawInput: string
  ): Promise<CustomerChatPeer | null> {
    const cleanExcludeId = String(excludeClientId || '').trim();
    const parsed = this.parseExactGgPhoneQuery(rawInput);
    if (!parsed.isCompletePhone || parsed.exactStrings.length === 0) {
      return null;
    }

    const digitsMatchClient = (data: Client): boolean => {
      const rawFields = [
        data.normalizedPhone,
        data.mobile,
        data.whatsapp,
        data.phone,
      ]
        .map((v) => String(v || '').trim())
        .filter(Boolean);

      for (const fieldVal of rawFields) {
        if (parsed.exactStrings.includes(fieldVal)) {
          return true;
        }
        const fDigits = fieldVal.replace(/\D/g, '');
        if (!fDigits) continue;
        if (parsed.digitsCandidates.includes(fDigits)) {
          return true;
        }
        const fCore = extractCoreSubscriberDigits(fieldVal);
        if (parsed.last10 && fCore && fCore === parsed.last10) {
          return true;
        }
      }
      return false;
    };

    const candidates: Client[] = [];
    const seenIds = new Set<string>();
    const pushCandidate = (docId: string, data: Client) => {
      const cid = String(data.id || docId || '').trim();
      if (!cid || cid === cleanExcludeId || seenIds.has(cid)) return;
      if (!String(data.name || '').trim()) return;
      if (!digitsMatchClient(data)) return;
      seenIds.add(cid);
      candidates.push({ ...data, id: cid });
    };

    try {
      const chunks: string[][] = [];
      for (let i = 0; i < parsed.exactStrings.length; i += 10) {
        chunks.push(parsed.exactStrings.slice(i, i + 10));
      }

      await Promise.all(
        chunks.flatMap((chunk) => [
          getDocs(
            query(
              collection(db, CLIENTS_COL),
              where('normalizedPhone', 'in', chunk),
              limit(10)
            )
          )
            .then((snap) =>
              snap.docs.forEach((d) => pushCandidate(d.id, d.data() as Client))
            )
            .catch(() => undefined),
          getDocs(
            query(
              collection(db, CLIENTS_COL),
              where('mobile', 'in', chunk),
              limit(10)
            )
          )
            .then((snap) =>
              snap.docs.forEach((d) => pushCandidate(d.id, d.data() as Client))
            )
            .catch(() => undefined),
          getDocs(
            query(
              collection(db, CLIENTS_COL),
              where('whatsapp', 'in', chunk),
              limit(10)
            )
          )
            .then((snap) =>
              snap.docs.forEach((d) => pushCandidate(d.id, d.data() as Client))
            )
            .catch(() => undefined),
        ])
      );

      // Legacy formatting fallback (e.g. saved with spaces or hyphens in mobile)
      if (candidates.length === 0) {
        const legacySnap = await getDocs(
          query(collection(db, CLIENTS_COL), limit(500))
        ).catch(() => null);
        if (legacySnap) {
          for (const d of legacySnap.docs) {
            pushCandidate(d.id, d.data() as Client);
          }
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }

    if (candidates.length === 0) return null;

    const sorted = [...candidates].sort((a, b) => {
      const score = (c: Client) =>
        (c.normalizedPhone === parsed.displayPhone ? 8 : 0) +
        (c.kycVerified && c.kycEmail ? 6 : 0) +
        (!c.isGuest ? 4 : 0) +
        (c.profilePhotoDataUrl ? 2 : 0) +
        (c.name ? 1 : 0);
      return score(b) - score(a);
    });

    const winner = sorted[0];
    return clientToCustomerChatPeer(winner.id, winner, undefined, {
      includePhone: true,
      isSavedContact: false,
    });
  },

  async searchGgMessagePeers(
    excludeClientId: string,
    searchQuery = ''
  ): Promise<CustomerChatPeer[]> {
    const cleanExcludeId = String(excludeClientId || '').trim();
    const raw = String(searchQuery || '').trim();
    if (!raw) return [];
    const exactMatch = await this.findExactGgPeerByPhone(cleanExcludeId, raw);
    return exactMatch ? [exactMatch] : [];
  },

  async matchGgMessageContactsByPhones(
    excludeClientId: string,
    entries: Array<{ name?: string; phone: string }>
  ): Promise<CustomerChatPeer[]> {
    const cleanExcludeId = String(excludeClientId || '').trim();
    const keyToSavedName = new Map<string, string>();
    for (const entry of entries) {
      const coreKey = extractCoreSubscriberDigits(entry.phone);
      const rawDigits = String(entry.phone || '').replace(/\D/g, '');
      const normalizedKey = coreKey || rawDigits;
      if (normalizedKey.length < 6) continue;
      const savedName = String(entry.name || '').trim().slice(0, 120);
      if (!keyToSavedName.has(normalizedKey) || savedName) {
        keyToSavedName.set(normalizedKey, savedName);
      }
      if (rawDigits.length >= 6 && (!keyToSavedName.has(rawDigits) || savedName)) {
        keyToSavedName.set(rawDigits, savedName);
      }
    }

    if (keyToSavedName.size === 0) {
      return [];
    }

    try {
      const snap = await getDocs(
        query(collection(db, CLIENTS_COL), limit(500))
      );
      const matchedMap = new Map<string, CustomerChatPeer>();
      const matchedKeys = new Set<string>();

      const inspectClient = (docId: string, data: Client) => {
        const cid = String(data.id || docId || '').trim();
        if (!cid || cid === cleanExcludeId) return;
        const name = String(data.name || '').trim();
        if (!name) return;

        const phoneList = collectClientPhoneDigitsList(data);
        let matchedSavedName: string | undefined;
        let hasMatch = false;

        for (const digits of phoneList) {
          const core = extractCoreSubscriberDigits(digits) || digits;
          if (core && keyToSavedName.has(core)) {
            hasMatch = true;
            matchedKeys.add(core);
            matchedSavedName = keyToSavedName.get(core) || undefined;
            break;
          }
          if (keyToSavedName.has(digits)) {
            hasMatch = true;
            matchedKeys.add(digits);
            matchedSavedName = keyToSavedName.get(digits) || undefined;
            break;
          }
        }

        if (!hasMatch || matchedMap.has(cid)) return;
        matchedMap.set(
          cid,
          clientToCustomerChatPeer(docId, data, matchedSavedName, {
            includePhone: true,
            isSavedContact: true,
          })
        );
      };

      for (const docSnap of snap.docs) {
        inspectClient(docSnap.id, docSnap.data() as Client);
      }

      // Check remaining unmatched core keys directly via indexed lookup (covering +91, +880, trunk 0, and raw core)
      const remainingKeys = Array.from(
        new Set(
          Array.from(keyToSavedName.keys())
            .map((k) => extractCoreSubscriberDigits(k) || k)
            .filter((k) => k.length >= 6 && !matchedKeys.has(k))
        )
      ).slice(0, 60);

      if (remainingKeys.length > 0) {
        const lookupStrings = new Set<string>();
        for (const key of remainingKeys) {
          lookupStrings.add(key);
          lookupStrings.add(`+91${key}`);
          lookupStrings.add(`+880${key}`);
          lookupStrings.add(`91${key}`);
          lookupStrings.add(`880${key}`);
          lookupStrings.add(`0${key}`);
        }
        const allCandidates = Array.from(lookupStrings);
        const chunks: string[][] = [];
        for (let i = 0; i < allCandidates.length; i += 30) {
          chunks.push(allCandidates.slice(i, i + 30));
        }
        await Promise.all(
          chunks.flatMap((chunk) => [
            getDocs(
              query(
                collection(db, CLIENTS_COL),
                where('normalizedPhone', 'in', chunk),
                limit(30)
              )
            )
              .then((extraSnap) =>
                extraSnap.docs.forEach((d) =>
                  inspectClient(d.id, d.data() as Client)
                )
              )
              .catch(() => undefined),
            getDocs(
              query(
                collection(db, CLIENTS_COL),
                where('mobile', 'in', chunk),
                limit(30)
              )
            )
              .then((extraSnap) =>
                extraSnap.docs.forEach((d) =>
                  inspectClient(d.id, d.data() as Client)
                )
              )
              .catch(() => undefined),
          ])
        );
      }

      return Array.from(matchedMap.values()).sort((a, b) =>
        (a.savedContactName || a.name).localeCompare(
          b.savedContactName || b.name
        )
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, CLIENTS_COL);
    }
  },

  async findGgMessagePeerByHandleOrId(
    excludeClientId: string,
    rawInput: string
  ): Promise<CustomerChatPeer | null> {
    const cleanExclude = String(excludeClientId || '').trim();
    const raw = String(rawInput || '').trim();
    if (!raw) return null;

    let candidateId = '';
    let candidateHandle = '';

    // 1. Try JSON payload
    if (raw.startsWith('{')) {
      try {
        const parsed = JSON.parse(raw) as { id?: string; handle?: string };
        if (parsed.id) candidateId = String(parsed.id).trim();
        if (parsed.handle) candidateHandle = String(parsed.handle).trim().toLowerCase();
      } catch {
        // ignore invalid json
      }
    }

    // 2. Try URL (?gg_chat=<id>&handle=<handle>)
    if (!candidateId && !candidateHandle && /^https?:\/\//i.test(raw)) {
      try {
        const url = new URL(raw);
        candidateId = String(url.searchParams.get('gg_chat') || url.searchParams.get('id') || '').trim();
        candidateHandle = String(url.searchParams.get('handle') || '').trim().toLowerCase();
      } catch {
        // ignore invalid url
      }
    }

    // 3. Fallback plain ID or @handle.gg (with backward-compatible .top normalization)
    if (!candidateId && !candidateHandle) {
      const lowRaw = raw.toLowerCase();
      if (raw.startsWith('@') || lowRaw.endsWith('.gg') || lowRaw.endsWith('.top')) {
        candidateHandle = formatGgHandle(raw).toLowerCase();
      } else {
        candidateId = raw;
      }
    }

    const toPeer = (d: Client, docId: string): CustomerChatPeer =>
      clientToCustomerChatPeer(docId, d, undefined, {
        includePhone: false,
        isSavedContact: false,
      });

    if (candidateId && candidateId !== cleanExclude) {
      try {
        const snap = await getDoc(doc(db, CLIENTS_COL, candidateId));
        if (snap.exists()) {
          return toPeer(snap.data() as Client, snap.id);
        }
      } catch {
        // continue to exact handle / phone checks
      }
    }

    if (candidateHandle) {
      try {
        const normalizedGg = formatGgHandle(candidateHandle).toLowerCase();
        const legacyTop = normalizedGg.endsWith('.gg')
          ? `${normalizedGg.slice(0, -3)}.top`
          : normalizedGg;
        const handleVariants = Array.from(
          new Set([candidateHandle, normalizedGg, legacyTop].filter(Boolean))
        ).slice(0, 10);
        const exactSnap = await getDocs(
          query(
            collection(db, CLIENTS_COL),
            where('ggHandle', 'in', handleVariants),
            limit(5)
          )
        );
        for (const d of exactSnap.docs) {
          const data = d.data() as Client;
          if ((data.id || d.id) !== cleanExclude) {
            return toPeer(data, d.id);
          }
        }
      } catch {
        // continue to exact phone lookup if numeric
      }
    }

    return this.findExactGgPeerByPhone(cleanExclude, raw);
  },

  async searchGgCustomersByHandleOrName(
    excludeClientId: string,
    rawQuery: string,
    maxResults = 12
  ): Promise<CustomerChatPeer[]> {
    const cleanExclude = String(excludeClientId || '').trim();
    const raw = String(rawQuery || '').trim();
    if (raw.length < 2) return [];
    const safeLimit = Math.min(20, Math.max(1, Math.floor(maxResults)));
    const low = raw.toLowerCase();
    const isHandleStyle =
      raw.startsWith('@') || low.endsWith('.gg') || low.endsWith('.top');

    const toPublicPeer = (docId: string, data: Client): CustomerChatPeer =>
      clientToCustomerChatPeer(docId, data, undefined, {
        includePhone: false,
        isSavedContact: false,
      });

    const resultsMap = new Map<string, CustomerChatPeer>();
    const pushDoc = (docId: string, data: Client) => {
      const cid = String(data.id || docId || '').trim();
      if (!cid || cid === cleanExclude || resultsMap.has(cid)) return;
      if (!String(data.name || '').trim()) return;
      resultsMap.set(cid, toPublicPeer(docId, data));
    };

    try {
      const cleanHandlePrefix = `@${low
        .replace(/^@+/, '')
        .replace(/\.(gg|top)$/, '')
        .replace(/[^a-z0-9._]+/g, '_')
        .replace(/^[._]+|[._]+$/g, '')}`;

      const queriesToRun: Promise<void>[] = [];

      if (cleanHandlePrefix.length >= 2) {
        const exactGg = formatGgHandle(raw).toLowerCase();
        const exactTop = exactGg.endsWith('.gg')
          ? `${exactGg.slice(0, -3)}.top`
          : exactGg;
        queriesToRun.push(
          getDocs(
            query(
              collection(db, CLIENTS_COL),
              where('ggHandle', 'in', Array.from(new Set([exactGg, exactTop]))),
              limit(6)
            )
          )
            .then((snap) => snap.docs.forEach((d) => pushDoc(d.id, d.data() as Client)))
            .catch(() => undefined),
          getDocs(
            query(
              collection(db, CLIENTS_COL),
              where('ggHandle', '>=', cleanHandlePrefix),
              where('ggHandle', '<=', `${cleanHandlePrefix}\uf8ff`),
              limit(safeLimit)
            )
          )
            .then((snap) => snap.docs.forEach((d) => pushDoc(d.id, d.data() as Client)))
            .catch(() => undefined)
        );
      }

      if (!isHandleStyle) {
        const capPrefix =
          raw.charAt(0).toUpperCase() + raw.slice(1).trim();
        queriesToRun.push(
          getDocs(
            query(
              collection(db, CLIENTS_COL),
              where('name', '>=', capPrefix),
              where('name', '<=', `${capPrefix}\uf8ff`),
              limit(safeLimit)
            )
          )
            .then((snap) => snap.docs.forEach((d) => pushDoc(d.id, d.data() as Client)))
            .catch(() => undefined)
        );
        if (raw !== capPrefix) {
          queriesToRun.push(
            getDocs(
              query(
                collection(db, CLIENTS_COL),
                where('name', '>=', raw),
                where('name', '<=', `${raw}\uf8ff`),
                limit(safeLimit)
              )
            )
              .then((snap) => snap.docs.forEach((d) => pushDoc(d.id, d.data() as Client)))
              .catch(() => undefined)
          );
        }
      }

      await Promise.all(queriesToRun);

      // Bounded scan fallback (max 150) for derived handles or case-insensitive substrings when few indexed hits exist
      if (resultsMap.size < 4) {
        const fallbackSnap = await getDocs(
          query(collection(db, CLIENTS_COL), limit(150))
        ).catch(() => null);
        if (fallbackSnap) {
          const handleSlugQ = cleanHandlePrefix.replace(/^@/, '');
          for (const d of fallbackSnap.docs) {
            if (resultsMap.size >= safeLimit) break;
            const data = d.data() as Client;
            const cid = String(data.id || d.id || '').trim();
            if (!cid || cid === cleanExclude || resultsMap.has(cid)) continue;
            const derivedHandle = deriveDefaultGgHandle({
              id: cid,
              name: data.name,
              ggHandle: data.ggHandle,
            }).toLowerCase();
            const nameLower = String(data.name || '').toLowerCase();
            if (
              (isHandleStyle &&
                handleSlugQ.length >= 2 &&
                derivedHandle.includes(handleSlugQ)) ||
              (!isHandleStyle &&
                (nameLower.includes(low) ||
                  (handleSlugQ.length >= 2 && derivedHandle.includes(handleSlugQ))))
            ) {
              pushDoc(d.id, data);
            }
          }
        }
      }
    } catch {
      // Non-fatal search lookup
    }

    return Array.from(resultsMap.values()).slice(0, safeLimit);
  },

  async updateClientPresence(
    clientId: string,
    isOnline: boolean
  ): Promise<void> {
    const cleanId = String(clientId || '').trim();
    if (!cleanId) return;
    const nowIso = new Date().toISOString();
    try {
      await updateDoc(doc(db, CLIENTS_COL, cleanId), {
        isOnline: Boolean(isOnline),
        lastSeen: nowIso,
        updatedAt: nowIso,
      });
    } catch {
      // Presence update is best-effort and must never interrupt user actions offline
    }
  },

  subscribeGgPrivatePeers(params: {
    excludeClientId: string;
    knownPeerIds: string[];
    savedContacts: Array<{ name?: string; phone: string }>;
    onPeers: (peers: CustomerChatPeer[]) => void;
    onError: (err: Error) => void;
  }): () => void {
    const cleanExclude = String(params.excludeClientId || '').trim();
    const knownIdSet = new Set(
      (params.knownPeerIds || [])
        .map((id) => String(id || '').trim())
        .filter((id) => Boolean(id) && id !== cleanExclude)
    );
    const keyToSavedName = new Map<string, string>();
    for (const entry of params.savedContacts || []) {
      const digits = String(entry.phone || '').replace(/\D/g, '');
      const core = extractCoreSubscriberDigits(entry.phone) || digits;
      if (core.length < 6) continue;
      const savedName = String(entry.name || '').trim().slice(0, 120);
      if (!keyToSavedName.has(core) || savedName) {
        keyToSavedName.set(core, savedName);
      }
      if (digits.length >= 6 && (!keyToSavedName.has(digits) || savedName)) {
        keyToSavedName.set(digits, savedName);
      }
    }

    if (knownIdSet.size === 0 && keyToSavedName.size === 0) {
      params.onPeers([]);
      return () => undefined;
    }

    const q = query(collection(db, CLIENTS_COL), limit(500));
    return onSnapshot(
      q,
      (snap) => {
        const seen = new Set<string>();
        const list: CustomerChatPeer[] = [];
        for (const d of snap.docs) {
          const data = d.data() as Client;
          const cid = String(data.id || d.id || '').trim();
          if (!cid || cid === cleanExclude || seen.has(cid)) continue;
          const name = String(data.name || '').trim();
          if (!name) continue;

          const phoneList = collectClientPhoneDigitsList(data);
          let matchedSavedName: string | undefined;
          let matchesSavedPhone = false;
          for (const digits of phoneList) {
            const core = extractCoreSubscriberDigits(digits) || digits;
            if (core && keyToSavedName.has(core)) {
              matchesSavedPhone = true;
              matchedSavedName = keyToSavedName.get(core) || undefined;
              break;
            }
            if (keyToSavedName.has(digits)) {
              matchesSavedPhone = true;
              matchedSavedName = keyToSavedName.get(digits) || undefined;
              break;
            }
          }

          if (!matchesSavedPhone && !knownIdSet.has(cid)) {
            continue;
          }

          seen.add(cid);
          list.push(
            clientToCustomerChatPeer(d.id, data, matchedSavedName, {
              includePhone: matchesSavedPhone,
              isSavedContact: matchesSavedPhone,
            })
          );
        }
        list.sort((a, b) =>
          (a.savedContactName || a.name).localeCompare(
            b.savedContactName || b.name
          )
        );
        params.onPeers(list);
      },
      (err) => {
        params.onError(err instanceof Error ? err : new Error(String(err)));
      }
    );
  },

  subscribeGgDirectoryPeers(
    _excludeClientId: string,
    onPeers: (peers: CustomerChatPeer[]) => void
  ): () => void {
    // Public directory listing is disabled to keep registered users private like WhatsApp.
    onPeers([]);
    return () => undefined;
  },

  subscribeGgPeerPresence(
    peerId: string,
    onUpdate: (peer: CustomerChatPeer | null) => void
  ): () => void {
    const cleanId = String(peerId || '').trim();
    if (!cleanId) return () => undefined;
    if (isDemoEntityId(cleanId)) {
      onUpdate(getDemoProfileById(cleanId));
      return () => undefined;
    }
    return onSnapshot(
      doc(db, CLIENTS_COL, cleanId),
      (snap) => {
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        const data = snap.data() as Client;
        onUpdate(
          clientToCustomerChatPeer(snap.id, data, undefined, {
            includePhone: false,
            isSavedContact: false,
          })
        );
      },
      () => undefined
    );
  },

  async fetchGgPeersPublicByIds(ids: string[]): Promise<CustomerChatPeer[]> {
    const cleanIds = Array.from(
      new Set(ids.map((id) => String(id || '').trim()).filter(Boolean))
    ).slice(0, 60);
    if (cleanIds.length === 0) return [];
    const results: CustomerChatPeer[] = [];
    const realIds: string[] = [];
    for (const id of cleanIds) {
      if (isDemoEntityId(id)) {
        const demoPeer = getDemoProfileById(id);
        if (demoPeer) results.push(demoPeer);
      } else {
        realIds.push(id);
      }
    }
    if (realIds.length === 0) return results;

    const chunks: string[][] = [];
    for (let i = 0; i < realIds.length; i += 30) {
      chunks.push(realIds.slice(i, i + 30));
    }
    try {
      await Promise.all(
        chunks.map(async (chunk) => {
          const snap = await getDocs(
            query(collection(db, CLIENTS_COL), where('id', 'in', chunk), limit(30))
          );
          for (const d of snap.docs) {
            const data = d.data() as Client;
            results.push(
              clientToCustomerChatPeer(d.id, data, undefined, {
                includePhone: false,
                isSavedContact: false,
              })
            );
          }
        })
      );
      const foundIds = new Set(results.map((r) => r.id));
      const missingIds = realIds.filter((id) => !foundIds.has(id)).slice(0, 30);
      if (missingIds.length > 0) {
        await Promise.all(
          missingIds.map(async (mid) => {
            const docSnap = await getDoc(doc(db, CLIENTS_COL, mid)).catch(() => null);
            if (docSnap && docSnap.exists()) {
              results.push(
                clientToCustomerChatPeer(docSnap.id, docSnap.data() as Client, undefined, {
                  includePhone: false,
                  isSavedContact: false,
                })
              );
            }
          })
        );
      }
    } catch {
      // Non-blocking fallback
    }
    return results;
  },

  async fetchAcceptedFriendsForPeer(
    targetUserId: string,
    demoEnabled = true
  ): Promise<CustomerChatPeer[]> {
    const cleanTarget = String(targetUserId || '').trim();
    if (!cleanTarget) return [];
    if (isDemoEntityId(cleanTarget)) {
      return demoEnabled ? getDemoFriendsPreviewForProfile(cleanTarget, 8) : [];
    }
    try {
      const snap = await getDocs(
        query(
          collection(db, GG_CONNECTIONS_COL),
          where('participantIds', 'array-contains', cleanTarget),
          limit(150)
        )
      );
      const friendIds: string[] = [];
      const fallbackById = new Map<string, CustomerChatPeer>();
      for (const d of snap.docs) {
        const conn = d.data() as GgConnectionRecord;
        if (conn.status !== 'accepted') continue;
        const targetIsReq = conn.requesterId === cleanTarget;
        const friendId = targetIsReq ? conn.receiverId : conn.requesterId;
        if (friendId && friendId !== cleanTarget) {
          friendIds.push(friendId);
          if (!fallbackById.has(friendId)) {
            fallbackById.set(friendId, {
              id: friendId,
              name: (targetIsReq ? conn.receiverName : conn.requesterName) || 'GG User',
              profilePhotoDataUrl: targetIsReq ? conn.receiverAvatar : conn.requesterAvatar,
            });
          }
        }
      }
      if (friendIds.length === 0) return [];
      const peers = await this.fetchGgPeersPublicByIds(friendIds);
      const byId = new Map(peers.map((p) => [p.id, p]));
      return Array.from(new Set(friendIds))
        .map((fid) => byId.get(fid) || fallbackById.get(fid))
        .filter((p): p is CustomerChatPeer => Boolean(p))
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      return [];
    }
  },

  async blockGgUser(myId: string, targetUserId: string): Promise<Client> {
    const cleanMyId = String(myId || '').trim();
    const cleanTarget = String(targetUserId || '').trim();
    if (!cleanMyId || !cleanTarget || cleanMyId === cleanTarget) {
      throw new Error('Invalid account to block.');
    }
    const ref = doc(db, CLIENTS_COL, cleanMyId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer account not found.');
      const existing = snap.data() as Client;
      const merged = Array.from(
        new Set([
          ...(Array.isArray(existing.blockedUserIds) ? existing.blockedUserIds : []),
          ...(Array.isArray(existing.ggBlockedPeerIds) ? existing.ggBlockedPeerIds : []),
          cleanTarget,
        ].filter((id) => id && id !== cleanMyId))
      ).slice(0, 300);
      const updated: Client = stripUndefinedDeep({
        ...existing,
        blockedUserIds: merged,
        ggBlockedPeerIds: merged,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, updated);
      return sanitizePublicClient(updated);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${cleanMyId}`);
    }
  },

  async unblockGgUser(myId: string, targetUserId: string): Promise<Client> {
    const cleanMyId = String(myId || '').trim();
    const cleanTarget = String(targetUserId || '').trim();
    if (!cleanMyId || !cleanTarget) {
      throw new Error('Invalid account to unblock.');
    }
    const ref = doc(db, CLIENTS_COL, cleanMyId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Customer account not found.');
      const existing = snap.data() as Client;
      const merged = Array.from(
        new Set([
          ...(Array.isArray(existing.blockedUserIds) ? existing.blockedUserIds : []),
          ...(Array.isArray(existing.ggBlockedPeerIds) ? existing.ggBlockedPeerIds : []),
        ])
      ).filter((id) => Boolean(id) && id !== cleanTarget && id !== cleanMyId);
      const updated: Client = stripUndefinedDeep({
        ...existing,
        blockedUserIds: merged,
        ggBlockedPeerIds: merged,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, updated);
      return sanitizePublicClient(updated);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${CLIENTS_COL}/${cleanMyId}`);
    }
  },

  async fetchBoostedProducts(): Promise<Product[]> {
    try {
      const snap = await getDocs(
        query(collection(db, PRODUCTS_COL), where('boosted', '==', true), limit(100))
      );
      const normalized = snap.docs
        .map((d) =>
          normalizeStorefrontProduct(d.data() as Record<string, unknown>, d.id)
        )
        .filter(
          (p) =>
            isProductBoostActive(p) &&
            p.sellerApprovalStatus !== 'rejected'
        )
        .sort((a, b) => {
          const pctDiff =
            (Number(b.boostPercentage) || 0) - (Number(a.boostPercentage) || 0);
          if (pctDiff !== 0) return pctDiff;
          const lvlDiff =
            (Number(b.boostLevel) || 0) - (Number(a.boostLevel) || 0);
          if (lvlDiff !== 0) return lvlDiff;
          return coerceIsoString(b.updatedAt).localeCompare(
            coerceIsoString(a.updatedAt)
          );
        });
      return normalized;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, PRODUCTS_COL);
    }
  },

  async submitGgPeerReport(payload: {
    reporter: Client;
    peer: CustomerChatPeer;
    reason: string;
  }): Promise<void> {
    const cleanReason = String(payload.reason || '').trim().slice(0, 600);
    if (!cleanReason) {
      throw new Error('Please enter a reason for reporting this contact.');
    }
    const nowIso = new Date().toISOString();
    const reportChatId = `report-${payload.reporter.id}-${payload.peer.id}`.slice(0, 120);
    const ref = doc(db, SUPPORT_CHATS_COL, reportChatId);
    const existingSnap = await getDoc(ref).catch(() => null);
    const prevMessages: SupportChatMessage[] =
      existingSnap && existingSnap.exists()
        ? ((existingSnap.data() as SupportChatThread).messages || [])
        : [];
    const newEntry: SupportChatMessage = {
      id: `rep-${Date.now()}`,
      senderRole: 'customer',
      senderName: payload.reporter.name || 'Customer',
      text: `[GG MESSAGE Safety Report against ${payload.peer.name} (${payload.peer.id})]: ${cleanReason}`,
      createdAt: nowIso,
    };
    const nextThread: SupportChatThread = stripUndefinedDeep({
      id: reportChatId,
      clientId: payload.reporter.id,
      customerName: payload.reporter.name || 'Customer',
      customerPhone: payload.reporter.mobile || payload.reporter.id,
      normalizedPhone: payload.reporter.normalizedPhone || payload.reporter.id,
      lastMessage: newEntry.text.slice(0, 300),
      lastSenderRole: 'customer',
      unreadForAdmin: 1,
      unreadForCustomer: 0,
      messages: [...prevMessages.slice(-40), newEntry],
      createdAt:
        existingSnap && existingSnap.exists()
          ? (existingSnap.data() as SupportChatThread).createdAt || nowIso
          : nowIso,
      updatedAt: nowIso,
    });
    await setDoc(ref, nextThread);
  },

  subscribeGgConnections(
    clientId: string,
    onConnections: (connections: GgConnectionRecord[]) => void,
    onError: (err: Error) => void
  ): () => void {
    const cleanId = String(clientId || '').trim();
    if (!cleanId) {
      onConnections([]);
      return () => undefined;
    }
    return onSnapshot(
      query(
        collection(db, GG_CONNECTIONS_COL),
        where('participantIds', 'array-contains', cleanId),
        limit(120)
      ),
      (snap) => {
        const list = sortDescByUpdated(
          snap.docs.map((d) => d.data() as GgConnectionRecord)
        );
        onConnections(list);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onConnections([]);
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, GG_CONNECTIONS_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  async sendGgConnectionRequest(payload: {
    requester: { id: string; name: string; profilePhotoDataUrl?: string };
    receiver: { id: string; name: string; profilePhotoDataUrl?: string };
  }): Promise<GgConnectionRecord> {
    const reqId = String(payload.requester.id || '').trim();
    const recId = String(payload.receiver.id || '').trim();
    if (!reqId || !recId) {
      throw new Error('Both customers must have valid customer IDs.');
    }
    if (reqId === recId) {
      throw new Error('You cannot send a connection request to yourself.');
    }

    const connId = buildGgConnectionId(reqId, recId);
    const ref = doc(db, GG_CONNECTIONS_COL, connId);
    const sortedPair = [reqId, recId].sort((a, b) => a.localeCompare(b));

    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        const existing = existingSnap.data() as GgConnectionRecord;
        if (existing.status === 'accepted' || existing.status === 'pending') {
          return existing;
        }
      }

      const nowIso = new Date().toISOString();
      const createdAt = existingSnap.exists()
        ? (existingSnap.data() as GgConnectionRecord).createdAt || nowIso
        : nowIso;
      const record: GgConnectionRecord = stripUndefinedDeep({
        id: connId,
        participantIds: sortedPair,
        requesterId: reqId,
        requesterName:
          String(payload.requester.name || 'Customer').trim().slice(0, 160) ||
          'Customer',
        requesterAvatar: safeHttpsAvatarUrl(payload.requester.profilePhotoDataUrl),
        receiverId: recId,
        receiverName:
          String(payload.receiver.name || 'Customer').trim().slice(0, 160) ||
          'Customer',
        receiverAvatar: safeHttpsAvatarUrl(payload.receiver.profilePhotoDataUrl),
        status: 'pending' as GgConnectionStatus,
        createdAt,
        updatedAt: nowIso,
      });
      await setDoc(ref, record);
      void this.createGgNotification({
        recipientId: recId,
        actor: payload.requester,
        type: 'friend_request',
        connectionId: connId,
        previewText: 'Sent you a friend request',
      });
      return record;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${GG_CONNECTIONS_COL}/${connId}`
      );
    }
  },

  async respondGgConnectionRequest(payload: {
    connectionId: string;
    responderId: string;
    decision: 'accepted' | 'rejected';
  }): Promise<GgConnectionRecord> {
    const connId = String(payload.connectionId || '').trim();
    const responderId = String(payload.responderId || '').trim();
    if (!connId || !responderId) {
      throw new Error('Connection request details are missing.');
    }
    const ref = doc(db, GG_CONNECTIONS_COL, connId);

    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        throw new Error('Connection request no longer exists.');
      }
      const existing = snap.data() as GgConnectionRecord;
      if (!existing.participantIds?.includes(responderId)) {
        throw new Error('You do not have permission to update this connection.');
      }
      if (payload.decision === 'accepted' && existing.receiverId !== responderId) {
        throw new Error('Only the recipient can accept a connection request.');
      }
      if (existing.status === 'accepted') {
        return existing;
      }

      const nowIso = new Date().toISOString();
      const updated: GgConnectionRecord = stripUndefinedDeep({
        ...existing,
        status: payload.decision,
        respondedAt: nowIso,
        updatedAt: nowIso,
      });

      if (payload.decision === 'accepted') {
        const sortedUsers = [
          {
            id: existing.requesterId,
            name: existing.requesterName,
            avatar: existing.requesterAvatar,
          },
          {
            id: existing.receiverId,
            name: existing.receiverName,
            avatar: existing.receiverAvatar,
          },
        ].sort((a, b) => a.id.localeCompare(b.id));
        const threadId = buildGgChatThreadId(sortedUsers[0].id, sortedUsers[1].id);
        const threadRef = doc(db, GG_CHAT_THREADS_COL, threadId);
        const threadSnap = await getDoc(threadRef);

        const batch = writeBatch(db);
        batch.set(ref, updated);
        if (!threadSnap.exists()) {
          const newThread: GgChatThread = stripUndefinedDeep({
            id: threadId,
            connectionId: connId,
            participantIds: [sortedUsers[0].id, sortedUsers[1].id],
            participantAId: sortedUsers[0].id,
            participantAName: sortedUsers[0].name,
            participantAAvatar: sortedUsers[0].avatar,
            participantBId: sortedUsers[1].id,
            participantBName: sortedUsers[1].name,
            participantBAvatar: sortedUsers[1].avatar,
            lastMessageText: '',
            lastMessageType: 'text',
            lastSenderId: existing.requesterId,
            unreadCountByUser: {
              [sortedUsers[0].id]: 0,
              [sortedUsers[1].id]: 0,
            },
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          batch.set(threadRef, newThread);
        } else {
          const prevThread = threadSnap.data() as GgChatThread;
          batch.set(
            threadRef,
            stripUndefinedDeep({
              ...prevThread,
              connectionId: connId,
              updatedAt: nowIso,
            })
          );
        }
        await batch.commit();
        void this.createGgNotification({
          recipientId: existing.requesterId,
          actor: {
            id: existing.receiverId,
            name: existing.receiverName,
            profilePhotoDataUrl: existing.receiverAvatar,
          },
          type: 'friend_accepted',
          connectionId: connId,
          previewText: 'Accepted your friend request',
        });
      } else {
        await setDoc(ref, updated);
      }

      return updated;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('permission') ||
          error.message.includes('recipient') ||
          error.message.includes('no longer exists'))
      ) {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${GG_CONNECTIONS_COL}/${connId}`
      );
    }
  },

  async cancelOrRemoveGgConnection(
    connectionId: string,
    requesterId: string
  ): Promise<{ ok: boolean }> {
    const connId = String(connectionId || '').trim();
    const cleanReq = String(requesterId || '').trim();
    if (!connId || !cleanReq) return { ok: true };
    const ref = doc(db, GG_CONNECTIONS_COL, connId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return { ok: true };
      const existing = snap.data() as GgConnectionRecord;
      if (!existing.participantIds?.includes(cleanReq)) {
        throw new Error('You do not have permission to update this connection.');
      }
      await deleteDoc(ref);
      return { ok: true };
    } catch (error) {
      if (error instanceof Error && error.message.includes('permission')) {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${GG_CONNECTIONS_COL}/${connId}`
      );
    }
  },

  async ensureDirectGgConnection(
    currentCustomer: { id: string; name: string; profilePhotoDataUrl?: string },
    peer: { id: string; name: string; profilePhotoDataUrl?: string }
  ): Promise<GgConnectionRecord> {
    const myId = String(currentCustomer.id || '').trim();
    const peerId = String(peer.id || '').trim();
    if (!myId || !peerId) {
      throw new Error('Both customers must have valid customer IDs.');
    }
    if (myId === peerId) {
      throw new Error('Cannot start a chat with your own account.');
    }

    const connId = buildGgConnectionId(myId, peerId);
    const ref = doc(db, GG_CONNECTIONS_COL, connId);
    const sortedPair = [myId, peerId].sort((a, b) => a.localeCompare(b));

    try {
      const existingSnap = await getDoc(ref);
      const nowIso = new Date().toISOString();

      if (existingSnap.exists()) {
        const existing = existingSnap.data() as GgConnectionRecord;
        if (existing.status === 'accepted') {
          return existing;
        }
        const updated: GgConnectionRecord = stripUndefinedDeep({
          ...existing,
          status: 'accepted' as GgConnectionStatus,
          respondedAt: nowIso,
          updatedAt: nowIso,
        });
        await setDoc(ref, updated);
        return updated;
      }

      // Live firestore.rules requires create with status='pending', followed by accept update
      const pendingRecord: GgConnectionRecord = stripUndefinedDeep({
        id: connId,
        participantIds: sortedPair,
        requesterId: myId,
        requesterName:
          String(currentCustomer.name || 'Customer').trim().slice(0, 160) ||
          'Customer',
        requesterAvatar: safeHttpsAvatarUrl(currentCustomer.profilePhotoDataUrl),
        receiverId: peerId,
        receiverName:
          String(peer.name || 'Customer').trim().slice(0, 160) || 'Customer',
        receiverAvatar: safeHttpsAvatarUrl(peer.profilePhotoDataUrl),
        status: 'pending' as GgConnectionStatus,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      try {
        await setDoc(ref, pendingRecord);
      } catch (createErr) {
        const racedSnap = await getDoc(ref);
        if (racedSnap.exists()) {
          const existing = racedSnap.data() as GgConnectionRecord;
          if (existing.status === 'accepted') {
            return existing;
          }
          const acceptedRaced: GgConnectionRecord = stripUndefinedDeep({
            ...existing,
            status: 'accepted' as GgConnectionStatus,
            respondedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
          await setDoc(ref, acceptedRaced);
          return acceptedRaced;
        }
        throw createErr;
      }

      const acceptedIso = new Date().toISOString();
      const acceptedRecord: GgConnectionRecord = stripUndefinedDeep({
        ...pendingRecord,
        status: 'accepted' as GgConnectionStatus,
        respondedAt: acceptedIso,
        updatedAt: acceptedIso,
      });
      await setDoc(ref, acceptedRecord);
      return acceptedRecord;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${GG_CONNECTIONS_COL}/${connId}`
      );
    }
  },

  async getOrCreateGgChatThread(
    currentCustomer: { id: string; name: string; profilePhotoDataUrl?: string },
    peer: { id: string; name: string; profilePhotoDataUrl?: string }
  ): Promise<GgChatThread> {
    const myId = String(currentCustomer.id || '').trim();
    const peerId = String(peer.id || '').trim();
    if (!myId || !peerId) {
      throw new Error('Both customers must have valid customer IDs.');
    }
    if (myId === peerId) {
      throw new Error('Cannot start a chat with your own account.');
    }
    if (isDemoEntityId(peerId)) {
      throw new Error('Demo chat threads are managed locally.');
    }

    const sortedPair = [
      {
        id: myId,
        name: String(currentCustomer.name || 'Customer').trim().slice(0, 160) || 'Customer',
        avatar: safeHttpsAvatarUrl(currentCustomer.profilePhotoDataUrl),
      },
      {
        id: peerId,
        name: String(peer.name || 'Customer').trim().slice(0, 160) || 'Customer',
        avatar: safeHttpsAvatarUrl(peer.profilePhotoDataUrl),
      },
    ].sort((a, b) => a.id.localeCompare(b.id));

    const threadId = buildGgChatThreadId(sortedPair[0].id, sortedPair[1].id);
    const existingInFlight = inFlightGgThreadCreations.get(threadId);
    if (existingInFlight) {
      return existingInFlight;
    }

    const run = (async (): Promise<GgChatThread> => {
      const conn = await this.ensureDirectGgConnection(currentCustomer, peer);
      const connId = conn.id;
      const ref = doc(db, GG_CHAT_THREADS_COL, threadId);

      try {
        const existingSnap = await getDoc(ref);
        if (existingSnap.exists()) {
          const existing = existingSnap.data() as GgChatThread;
          if (existing.connectionId === connId) {
            return existing;
          }
          const migrated: GgChatThread = stripUndefinedDeep({
            ...existing,
            connectionId: connId,
          });
          await setDoc(ref, migrated);
          return migrated;
        }

        const nowIso = new Date().toISOString();
        const thread: GgChatThread = stripUndefinedDeep({
          id: threadId,
          connectionId: connId,
          participantIds: [sortedPair[0].id, sortedPair[1].id],
          participantAId: sortedPair[0].id,
          participantAName: sortedPair[0].name,
          participantAAvatar: sortedPair[0].avatar,
          participantBId: sortedPair[1].id,
          participantBName: sortedPair[1].name,
          participantBAvatar: sortedPair[1].avatar,
          lastMessageText: '',
          lastMessageType: 'text',
          lastSenderId: myId,
          unreadCountByUser: {
            [sortedPair[0].id]: 0,
            [sortedPair[1].id]: 0,
          },
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        await setDoc(ref, thread);
        return thread;
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `${GG_CHAT_THREADS_COL}/${threadId}`
        );
      }
    })().finally(() => {
      inFlightGgThreadCreations.delete(threadId);
    });

    inFlightGgThreadCreations.set(threadId, run);
    return run;
  },

  subscribeGgChatThreads(
    clientId: string,
    onThreads: (threads: GgChatThread[]) => void,
    onError: (err: Error) => void
  ): () => void {
    const cleanId = String(clientId || '').trim();
    if (!cleanId) {
      onThreads([]);
      return () => undefined;
    }
    return onSnapshot(
      query(
        collection(db, GG_CHAT_THREADS_COL),
        where('participantIds', 'array-contains', cleanId),
        limit(60)
      ),
      (snap) => {
        const list = sortDescByUpdated(
          snap.docs.map((d) => d.data() as GgChatThread)
        );
        onThreads(list);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onThreads([]);
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, GG_CHAT_THREADS_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  subscribeGgChatMessages(
    threadId: string,
    onMessages: (messages: GgChatMessage[]) => void,
    onError: (err: Error) => void
  ): () => void {
    const cleanThreadId = String(threadId || '').trim();
    if (!cleanThreadId) {
      onMessages([]);
      return () => undefined;
    }
    const messagesPath = `${GG_CHAT_THREADS_COL}/${cleanThreadId}/${GG_CHAT_MESSAGES_SUBCOL}`;
    return onSnapshot(
      query(
        collection(db, GG_CHAT_THREADS_COL, cleanThreadId, GG_CHAT_MESSAGES_SUBCOL),
        orderBy('createdAt', 'asc'),
        limit(150)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as GgChatMessage)
          .sort((a, b) =>
            coerceIsoString(a.createdAt).localeCompare(coerceIsoString(b.createdAt))
          );
        onMessages(list);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onMessages([]);
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, messagesPath);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  async sendGgChatMessage(payload: {
    threadId?: string;
    sender: { id: string; name: string; profilePhotoDataUrl?: string };
    receiver: { id: string; name: string; profilePhotoDataUrl?: string };
    type: GgChatMessageType;
    text?: string;
    mediaUrl?: string;
    mediaType?: MediaResourceType;
    cloudinaryPublicId?: string;
    callMode?: GgCallMode;
    callStatus?: 'missed' | 'ended' | 'declined';
    callDurationSec?: number;
  }): Promise<{ thread: GgChatThread; message: GgChatMessage }> {
    const cleanText = String(payload.text || '').trim().slice(0, 2000);
    const cleanMediaUrl = String(payload.mediaUrl || '').trim();
    const isVoiceAudio = payload.type === 'audio';
    const isMediaMessage =
      payload.type === 'image' || payload.type === 'video' || isVoiceAudio;

    if (payload.type === 'text' && !cleanText) {
      throw new Error('Please enter a message before sending.');
    }

    if (isMediaMessage) {
      if (
        !cleanMediaUrl ||
        !cleanMediaUrl.startsWith('https://') ||
        cleanMediaUrl.startsWith('data:') ||
        cleanMediaUrl.startsWith('blob:')
      ) {
        throw new Error(
          'Media must be uploaded to Cloudinary first before saving in chat.'
        );
      }
    }

    const thread = await this.getOrCreateGgChatThread(
      payload.sender,
      payload.receiver
    );

    const nowIso = new Date().toISOString();
    const msgId = `msg-${crypto.randomUUID()}`;
    // Store voice notes under firestore.rules-compliant type:'video' + callMode:'audio'
    const storedType: GgChatMessageType = isVoiceAudio ? 'video' : payload.type;
    const storedMediaType: MediaResourceType | undefined = isMediaMessage
      ? isVoiceAudio
        ? 'video'
        : payload.mediaType || (payload.type === 'image' ? 'image' : 'video')
      : undefined;
    const voiceDurationSec = isVoiceAudio
      ? Math.max(0, Math.round(Number(payload.callDurationSec) || 0))
      : payload.callDurationSec;
    const storedText = isVoiceAudio
      ? cleanText || formatVoicePreviewDuration(voiceDurationSec)
      : cleanText;

    const previewText = isVoiceAudio
      ? formatVoicePreviewDuration(voiceDurationSec)
      : payload.type === 'image'
        ? cleanText || 'Sent a photo'
        : payload.type === 'video'
          ? cleanText || 'Sent a video'
          : payload.type === 'call'
            ? cleanText || `${payload.callMode === 'video' ? 'Video' : 'Audio'} call`
            : cleanText;

    const message: GgChatMessage = stripUndefinedDeep({
      id: msgId,
      threadId: thread.id,
      senderId: payload.sender.id,
      receiverId: payload.receiver.id,
      senderName:
        String(payload.sender.name || 'Customer').trim().slice(0, 160) || 'Customer',
      type: storedType,
      text: storedText,
      mediaUrl: isMediaMessage ? cleanMediaUrl.slice(0, 1000) : undefined,
      mediaType: storedMediaType,
      cloudinaryPublicId:
        payload.cloudinaryPublicId
          ? String(payload.cloudinaryPublicId).trim().slice(0, 300)
          : undefined,
      callMode: isVoiceAudio ? 'audio' : payload.callMode,
      callStatus: payload.callStatus,
      callDurationSec: voiceDurationSec,
      createdAt: nowIso,
    });

    const prevUnread = thread.unreadCountByUser || {};
    const nextUnread: Record<string, number> = {
      ...prevUnread,
      [payload.sender.id]: 0,
      [payload.receiver.id]: Math.max(0, Number(prevUnread[payload.receiver.id]) || 0) + 1,
    };

    const updatedThread: GgChatThread = stripUndefinedDeep({
      ...thread,
      participantAName:
        thread.participantAId === payload.sender.id
          ? String(payload.sender.name || thread.participantAName).trim().slice(0, 160)
          : String(payload.receiver.name || thread.participantAName).trim().slice(0, 160),
      participantAAvatar:
        thread.participantAId === payload.sender.id
          ? safeHttpsAvatarUrl(payload.sender.profilePhotoDataUrl) ?? thread.participantAAvatar
          : safeHttpsAvatarUrl(payload.receiver.profilePhotoDataUrl) ?? thread.participantAAvatar,
      participantBName:
        thread.participantBId === payload.sender.id
          ? String(payload.sender.name || thread.participantBName).trim().slice(0, 160)
          : String(payload.receiver.name || thread.participantBName).trim().slice(0, 160),
      participantBAvatar:
        thread.participantBId === payload.sender.id
          ? safeHttpsAvatarUrl(payload.sender.profilePhotoDataUrl) ?? thread.participantBAvatar
          : safeHttpsAvatarUrl(payload.receiver.profilePhotoDataUrl) ?? thread.participantBAvatar,
      lastMessageText: previewText.slice(0, 1000),
      lastMessageType: storedType,
      lastSenderId: payload.sender.id,
      unreadCountByUser: nextUnread,
      typingByUser: {
        ...(thread.typingByUser || {}),
        [payload.sender.id]: '',
      },
      updatedAt: nowIso,
    });

    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, GG_CHAT_THREADS_COL, thread.id, GG_CHAT_MESSAGES_SUBCOL, msgId),
        message
      );
      batch.set(doc(db, GG_CHAT_THREADS_COL, thread.id), updatedThread);
      await batch.commit();
      return { thread: updatedThread, message };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${GG_CHAT_THREADS_COL}/${thread.id}/${GG_CHAT_MESSAGES_SUBCOL}/${msgId}`
      );
    }
  },

  async updateGgThreadTypingStatus(
    threadId: string,
    clientId: string,
    isTyping: boolean
  ): Promise<void> {
    const cleanThreadId = String(threadId || '').trim();
    const cleanClientId = String(clientId || '').trim();
    if (!cleanThreadId || !cleanClientId) return;
    try {
      await updateDoc(doc(db, GG_CHAT_THREADS_COL, cleanThreadId), {
        [`typingByUser.${cleanClientId}`]: isTyping ? new Date().toISOString() : '',
      });
    } catch {
      // Typing indicator updates are best-effort
    }
  },

  async markGgChatThreadRead(threadId: string, clientId: string): Promise<void> {
    const cleanThreadId = String(threadId || '').trim();
    const cleanClientId = String(clientId || '').trim();
    if (!cleanThreadId || !cleanClientId) return;
    const ref = doc(db, GG_CHAT_THREADS_COL, cleanThreadId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const existing = snap.data() as GgChatThread;
      const prevUnread = existing.unreadCountByUser || {};
      if ((Number(prevUnread[cleanClientId]) || 0) === 0) return;
      const updated: GgChatThread = stripUndefinedDeep({
        ...existing,
        unreadCountByUser: {
          ...prevUnread,
          [cleanClientId]: 0,
        },
        updatedAt: existing.updatedAt || new Date().toISOString(),
      });
      await setDoc(ref, updated);
    } catch {
      // Non-blocking unread badge sync
    }
  },

  async deleteGgChatMessage(
    threadId: string,
    messageId: string,
    requesterId: string
  ): Promise<void> {
    const cleanThreadId = String(threadId || '').trim();
    const cleanMessageId = String(messageId || '').trim();
    const cleanRequesterId = String(requesterId || '').trim();
    if (!cleanThreadId || !cleanMessageId || !cleanRequesterId) {
      throw new Error('Missing message identifier.');
    }

    const msgRef = doc(
      db,
      GG_CHAT_THREADS_COL,
      cleanThreadId,
      GG_CHAT_MESSAGES_SUBCOL,
      cleanMessageId
    );
    const threadRef = doc(db, GG_CHAT_THREADS_COL, cleanThreadId);

    try {
      const msgSnap = await getDoc(msgRef);
      if (!msgSnap.exists()) {
        return;
      }
      const msgData = msgSnap.data() as GgChatMessage;
      if (msgData.senderId !== cleanRequesterId) {
        throw new Error('You can only delete messages you sent.');
      }

      await deleteDoc(msgRef);

      const threadSnap = await getDoc(threadRef);
      if (!threadSnap.exists()) return;
      const thread = threadSnap.data() as GgChatThread;

      // Refresh thread preview from latest remaining message
      let nextPreviewText = '';
      let nextMessageType: GgChatMessageType = 'text';
      let nextLastSenderId = thread.lastSenderId;

      try {
        const latestSnap = await getDocs(
          query(
            collection(db, GG_CHAT_THREADS_COL, cleanThreadId, GG_CHAT_MESSAGES_SUBCOL),
            orderBy('createdAt', 'desc'),
            limit(1)
          )
        );
        if (!latestSnap.empty) {
          const latestMsg = latestSnap.docs[0].data() as GgChatMessage;
          const isVoice =
            latestMsg.type === 'audio' ||
            (latestMsg.type === 'video' && latestMsg.callMode === 'audio');
          nextMessageType = latestMsg.type;
          nextLastSenderId = latestMsg.senderId || thread.lastSenderId;
          nextPreviewText = isVoice
            ? latestMsg.text || 'Voice message'
            : latestMsg.type === 'image'
              ? latestMsg.text || 'Sent a photo'
              : latestMsg.type === 'video'
                ? latestMsg.text || 'Sent a video'
                : latestMsg.text || 'Message';
        } else {
          nextPreviewText = 'This message was deleted';
          nextMessageType = 'text';
        }
      } catch {
        nextPreviewText = 'This message was deleted';
        nextMessageType = 'text';
      }

      if (nextPreviewText !== thread.lastMessageText) {
        let connectionId = thread.connectionId;
        if (!connectionId) {
          const conn = await this.ensureDirectGgConnection(
            {
              id: thread.participantAId,
              name: thread.participantAName,
              profilePhotoDataUrl: thread.participantAAvatar,
            },
            {
              id: thread.participantBId,
              name: thread.participantBName,
              profilePhotoDataUrl: thread.participantBAvatar,
            }
          );
          connectionId = conn.id;
        }
        const updatedThread: GgChatThread = stripUndefinedDeep({
          ...thread,
          connectionId,
          lastMessageText: nextPreviewText.slice(0, 1000),
          lastMessageType: nextMessageType,
          lastSenderId: nextLastSenderId,
          updatedAt: new Date().toISOString(),
        });
        await setDoc(threadRef, updatedThread);
      }
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('only delete') ||
          error.message.includes('Missing message'))
      ) {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${GG_CHAT_THREADS_COL}/${cleanThreadId}/${GG_CHAT_MESSAGES_SUBCOL}/${cleanMessageId}`
      );
    }
  },

  async createGgCallSession(payload: {
    threadId: string;
    caller: { id: string; name: string; profilePhotoDataUrl?: string };
    callee: { id: string; name: string; profilePhotoDataUrl?: string };
    mode: GgCallMode;
    offer: GgCallSdpPayload;
  }): Promise<GgCallSession> {
    const conn = await this.ensureDirectGgConnection(
      payload.caller,
      payload.callee
    );
    const connId = conn.id;

    const callId = `call-${crypto.randomUUID()}`;
    const nowIso = new Date().toISOString();
    const session: GgCallSession = stripUndefinedDeep({
      id: callId,
      threadId: payload.threadId,
      connectionId: connId,
      callerId: payload.caller.id,
      callerName:
        String(payload.caller.name || 'Customer').trim().slice(0, 160) || 'Customer',
      callerAvatar: safeHttpsAvatarUrl(payload.caller.profilePhotoDataUrl),
      calleeId: payload.callee.id,
      calleeName:
        String(payload.callee.name || 'Customer').trim().slice(0, 160) || 'Customer',
      calleeAvatar: safeHttpsAvatarUrl(payload.callee.profilePhotoDataUrl),
      mode: payload.mode,
      status: 'ringing',
      offer: {
        type: String(payload.offer.type || 'offer'),
        sdp: String(payload.offer.sdp || ''),
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, GG_CALLS_COL, callId), session);
      return session;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${GG_CALLS_COL}/${callId}`
      );
    }
  },

  async updateGgCallSession(
    callId: string,
    patch: {
      status?: GgCallStatus;
      offer?: GgCallSdpPayload;
      answer?: GgCallSdpPayload;
      answeredAt?: string;
      endedAt?: string;
    }
  ): Promise<GgCallSession | null> {
    const cleanId = String(callId || '').trim();
    if (!cleanId) return null;
    const ref = doc(db, GG_CALLS_COL, cleanId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return null;
      const existing = snap.data() as GgCallSession;
      const terminalStatuses: GgCallStatus[] = ['ended', 'rejected', 'missed', 'busy'];
      if (terminalStatuses.includes(existing.status)) {
        return existing;
      }
      const nowIso = new Date().toISOString();
      const updated: GgCallSession = stripUndefinedDeep({
        ...existing,
        status: patch.status ?? existing.status,
        offer: patch.offer
          ? {
              type: String(patch.offer.type || 'offer'),
              sdp: String(patch.offer.sdp || ''),
            }
          : existing.offer,
        answer: patch.answer
          ? {
              type: String(patch.answer.type || 'answer'),
              sdp: String(patch.answer.sdp || ''),
            }
          : existing.answer,
        answeredAt: patch.answeredAt ?? existing.answeredAt,
        endedAt: patch.endedAt ?? existing.endedAt,
        updatedAt: nowIso,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${GG_CALLS_COL}/${cleanId}`
      );
    }
  },

  async addGgCallIceCandidate(
    callId: string,
    role: 'caller' | 'callee',
    candidate: {
      candidate: string;
      sdpMid?: string | null;
      sdpMLineIndex?: number | null;
      senderId: string;
    }
  ): Promise<void> {
    const cleanCallId = String(callId || '').trim();
    if (!cleanCallId || !candidate.candidate) return;
    const subcol =
      role === 'caller'
        ? GG_CALL_CALLER_CANDIDATES_SUBCOL
        : GG_CALL_CALLEE_CANDIDATES_SUBCOL;
    const candId = `cand-${crypto.randomUUID()}`;
    const record: GgCallIceCandidate = {
      id: candId,
      candidate: String(candidate.candidate).slice(0, 2000),
      sdpMid: candidate.sdpMid ?? null,
      sdpMLineIndex:
        typeof candidate.sdpMLineIndex === 'number'
          ? candidate.sdpMLineIndex
          : null,
      senderId: candidate.senderId,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, GG_CALLS_COL, cleanCallId, subcol, candId), record);
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${GG_CALLS_COL}/${cleanCallId}/${subcol}/${candId}`
      );
    }
  },

  subscribeGgCallSession(
    callId: string,
    onSession: (session: GgCallSession | null) => void,
    onError: (err: Error) => void
  ): () => void {
    const cleanId = String(callId || '').trim();
    if (!cleanId) {
      onSession(null);
      return () => undefined;
    }
    return onSnapshot(
      doc(db, GG_CALLS_COL, cleanId),
      (snap) => {
        onSession(snap.exists() ? (snap.data() as GgCallSession) : null);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `${GG_CALLS_COL}/${cleanId}`);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  subscribeGgCallIceCandidates(
    callId: string,
    remoteRole: 'caller' | 'callee',
    onCandidate: (cand: GgCallIceCandidate) => void,
    onError: (err: Error) => void
  ): () => void {
    const cleanCallId = String(callId || '').trim();
    if (!cleanCallId) return () => undefined;
    const subcol =
      remoteRole === 'caller'
        ? GG_CALL_CALLER_CANDIDATES_SUBCOL
        : GG_CALL_CALLEE_CANDIDATES_SUBCOL;
    const seenIds = new Set<string>();
    return onSnapshot(
      collection(db, GG_CALLS_COL, cleanCallId, subcol),
      (snap) => {
        for (const change of snap.docChanges()) {
          if (change.type === 'added') {
            const data = change.doc.data() as GgCallIceCandidate;
            if (data && data.id && !seenIds.has(data.id)) {
              seenIds.add(data.id);
              onCandidate(data);
            }
          }
        }
      },
      (err) => {
        if (isPermissionDeniedError(err)) return;
        try {
          handleFirestoreError(
            err,
            OperationType.LIST,
            `${GG_CALLS_COL}/${cleanCallId}/${subcol}`
          );
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  subscribeIncomingGgCalls(
    calleeId: string,
    onCalls: (calls: GgCallSession[]) => void,
    onError: (err: Error) => void
  ): () => void {
    const cleanId = String(calleeId || '').trim();
    if (!cleanId) {
      onCalls([]);
      return () => undefined;
    }
    return onSnapshot(
      query(
        collection(db, GG_CALLS_COL),
        where('calleeId', '==', cleanId),
        where('status', '==', 'ringing'),
        limit(10)
      ),
      (snap) => {
        const list = sortDescByCreated(
          snap.docs.map((d) => d.data() as GgCallSession)
        );
        onCalls(list);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onCalls([]);
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, GG_CALLS_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  subscribeGgCallHistory(
    clientId: string,
    onCalls: (calls: GgCallSession[]) => void,
    onError: (err: Error) => void
  ): () => void {
    const cleanId = String(clientId || '').trim();
    if (!cleanId) {
      onCalls([]);
      return () => undefined;
    }
    let callerCalls: GgCallSession[] = [];
    let calleeCalls: GgCallSession[] = [];

    const emitMerged = () => {
      const byId = new Map<string, GgCallSession>();
      for (const c of callerCalls) {
        if (c?.id) byId.set(c.id, c);
      }
      for (const c of calleeCalls) {
        if (c?.id) byId.set(c.id, c);
      }
      onCalls(sortDescByCreated(Array.from(byId.values())));
    };

    const unsubCaller = onSnapshot(
      query(
        collection(db, GG_CALLS_COL),
        where('callerId', '==', cleanId),
        limit(40)
      ),
      (snap) => {
        callerCalls = snap.docs.map((d) => d.data() as GgCallSession);
        emitMerged();
      },
      (err) => {
        if (isPermissionDeniedError(err)) return;
        try {
          handleFirestoreError(err, OperationType.LIST, GG_CALLS_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const unsubCallee = onSnapshot(
      query(
        collection(db, GG_CALLS_COL),
        where('calleeId', '==', cleanId),
        limit(40)
      ),
      (snap) => {
        calleeCalls = snap.docs.map((d) => d.data() as GgCallSession);
        emitMerged();
      },
      (err) => {
        if (isPermissionDeniedError(err)) return;
        try {
          handleFirestoreError(err, OperationType.LIST, GG_CALLS_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return () => {
      unsubCaller();
      unsubCallee();
    };
  },

  async createGgStory(payload: {
    author: { id: string; name: string; profilePhotoDataUrl?: string };
    mediaType: GgStoryMediaType;
    mediaUrl: string;
    cloudinaryPublicId?: string;
    caption?: string;
    durationSec?: number;
    audioUrl?: string;
    audioPublicId?: string;
    audioTitle?: string;
    audioStartSec?: number;
    audioEndSec?: number;
    audioDurationSec?: number;
  }): Promise<GgStory> {
    const cleanAuthorId = sanitizeGgDocIdSegment(payload.author.id);
    const cleanMediaUrl = String(payload.mediaUrl || '').trim();
    if (!cleanAuthorId) {
      throw new Error('Please sign in to post a story.');
    }
    if (!cleanMediaUrl.startsWith('https://')) {
      throw new Error('Story media must be uploaded securely first.');
    }

    const cleanAudioUrl = payload.audioUrl ? String(payload.audioUrl).trim() : '';
    const hasValidAudio = cleanAudioUrl.startsWith('https://');
    const cleanAudioStart =
      hasValidAudio && typeof payload.audioStartSec === 'number' && Number.isFinite(payload.audioStartSec)
        ? Math.max(0, Math.min(36000, Math.round(payload.audioStartSec * 10) / 10))
        : undefined;
    const cleanAudioEnd =
      hasValidAudio && typeof payload.audioEndSec === 'number' && Number.isFinite(payload.audioEndSec)
        ? Math.max(
            cleanAudioStart ?? 0,
            Math.min(36000, Math.round(payload.audioEndSec * 10) / 10)
          )
        : undefined;
    const cleanAudioDuration =
      hasValidAudio && typeof payload.audioDurationSec === 'number' && Number.isFinite(payload.audioDurationSec)
        ? Math.max(0, Math.min(36000, Math.round(payload.audioDurationSec * 10) / 10))
        : undefined;

    const nowMs = Date.now();
    const createdAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + 24 * 60 * 60 * 1000).toISOString();
    const story: GgStory = stripUndefinedDeep({
      id: `sty-${crypto.randomUUID()}`,
      authorId: cleanAuthorId,
      authorName: String(payload.author.name || '').trim().slice(0, 160) || 'Customer',
      authorAvatar: safeHttpsAvatarUrl(payload.author.profilePhotoDataUrl),
      mediaType: payload.mediaType,
      mediaUrl: cleanMediaUrl.slice(0, 1000),
      cloudinaryPublicId: payload.cloudinaryPublicId
        ? String(payload.cloudinaryPublicId).trim().slice(0, 300)
        : undefined,
      caption: payload.caption
        ? String(payload.caption).trim().slice(0, 500)
        : undefined,
      durationSec:
        typeof payload.durationSec === 'number' && Number.isFinite(payload.durationSec)
          ? Math.max(0, Math.min(60, Math.round(payload.durationSec * 10) / 10))
          : undefined,
      audioUrl: hasValidAudio ? cleanAudioUrl.slice(0, 1000) : undefined,
      audioPublicId:
        hasValidAudio && payload.audioPublicId
          ? String(payload.audioPublicId).trim().slice(0, 300)
          : undefined,
      audioTitle:
        hasValidAudio && payload.audioTitle
          ? String(payload.audioTitle).trim().slice(0, 160)
          : undefined,
      audioStartSec: cleanAudioStart,
      audioEndSec: cleanAudioEnd,
      audioDurationSec: cleanAudioDuration,
      viewedByIds: [],
      viewCount: 0,
      createdAt,
      expiresAt,
    });

    try {
      await setDoc(doc(db, GG_STORIES_COL, story.id), story);
      return story;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${GG_STORIES_COL}/${story.id}`);
    }
  },

  subscribeGgStories(
    allowedAuthorIds: string[],
    onStories: (stories: GgStory[]) => void,
    onError: (err: Error) => void
  ): () => void {
    const cleanIds = Array.from(
      new Set(
        allowedAuthorIds
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      )
    ).slice(0, 300);

    if (cleanIds.length === 0) {
      onStories([]);
      return () => undefined;
    }

    const allowedSet = new Set(cleanIds);
    const chunks: string[][] = [];
    for (let i = 0; i < cleanIds.length; i += 30) {
      chunks.push(cleanIds.slice(i, i + 30));
    }

    const chunkBuckets = new Map<number, GgStory[]>();
    const emitMerged = () => {
      const nowIso = new Date().toISOString();
      const byId = new Map<string, GgStory>();
      for (const bucket of chunkBuckets.values()) {
        for (const s of bucket) {
          if (
            s?.id &&
            s.authorId &&
            allowedSet.has(s.authorId) &&
            String(s.expiresAt || '') > nowIso
          ) {
            byId.set(s.id, s);
          }
        }
      }
      const list = Array.from(byId.values()).sort((a, b) =>
        String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
      );
      onStories(list);
    };

    const unsubs = chunks.map((chunk, idx) =>
      onSnapshot(
        query(
          collection(db, GG_STORIES_COL),
          where('authorId', 'in', chunk),
          limit(45)
        ),
        (snap) => {
          chunkBuckets.set(
            idx,
            snap.docs.map((d) => d.data() as GgStory)
          );
          emitMerged();
        },
        (err) => {
          if (isPermissionDeniedError(err)) {
            chunkBuckets.set(idx, []);
            emitMerged();
            return;
          }
          try {
            handleFirestoreError(err, OperationType.LIST, GG_STORIES_COL);
          } catch (wrapped) {
            onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      )
    );

    return () => {
      for (const unsub of unsubs) unsub();
    };
  },

  async markGgStoryViewed(storyId: string, viewerId: string): Promise<void> {
    const cleanStoryId = String(storyId || '').trim();
    const cleanViewerId = String(viewerId || '').trim();
    if (!cleanStoryId || !cleanViewerId) return;
    try {
      const ref = doc(db, GG_STORIES_COL, cleanStoryId);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const story = snap.data() as GgStory;
      if (story.authorId === cleanViewerId) return;
      const existing = Array.isArray(story.viewedByIds) ? story.viewedByIds : [];
      if (existing.includes(cleanViewerId)) return;
      const nextViewed = Array.from(new Set([...existing, cleanViewerId])).slice(0, 500);
      await updateDoc(ref, {
        viewedByIds: nextViewed,
        viewCount: nextViewed.length,
      });
    } catch {
      // Non-blocking story view count tracking
    }
  },

  async deleteGgStory(storyId: string, requesterId: string): Promise<void> {
    const cleanId = String(storyId || '').trim();
    const cleanReq = String(requesterId || '').trim();
    if (!cleanId || !cleanReq) return;
    try {
      const ref = doc(db, GG_STORIES_COL, cleanId);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const story = snap.data() as GgStory;
      if (story.authorId !== cleanReq) {
        throw new Error('You can only delete your own story.');
      }
      await deleteDoc(ref);
    } catch (error) {
      if (error instanceof Error && error.message.includes('only delete')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.DELETE, `${GG_STORIES_COL}/${cleanId}`);
    }
  },

  async createGgFeedPost(payload: {
    author: { id: string; name: string; profilePhotoDataUrl?: string };
    kind: GgFeedPostKind;
    text?: string;
    privacy?: GgFeedPostPrivacy;
    mediaUrl?: string;
    mediaType?: 'image' | 'video';
    cloudinaryPublicId?: string;
    mediaWidth?: number;
    mediaHeight?: number;
    mediaBytes?: number;
    mediaDurationSec?: number;
  }): Promise<GgFeedPost> {
    const cleanAuthorId = sanitizeGgDocIdSegment(payload.author.id);
    if (!cleanAuthorId) {
      throw new Error('Please sign in to publish a post.');
    }
    const cleanText = String(payload.text || '').trim().slice(0, 3000);
    const cleanMediaUrl = payload.mediaUrl ? String(payload.mediaUrl).trim() : '';
    const cleanPrivacy: GgFeedPostPrivacy =
      payload.privacy === 'public' ||
      payload.privacy === 'friends' ||
      payload.privacy === 'only_me' ||
      payload.privacy === 'contacts'
        ? payload.privacy
        : 'contacts';

    if (payload.kind === 'text' && !cleanText) {
      throw new Error("Write something before posting to your Feed.");
    }
    if ((payload.kind === 'photo' || payload.kind === 'reel') && !cleanMediaUrl.startsWith('https://')) {
      throw new Error('Uploaded media URL is required for Photo or Reels posts.');
    }

    const now = new Date().toISOString();
    const post: GgFeedPost = stripUndefinedDeep({
      id: `fdp-${crypto.randomUUID()}`,
      authorId: cleanAuthorId,
      authorName: String(payload.author.name || '').trim().slice(0, 160) || 'Customer',
      authorAvatar: safeHttpsAvatarUrl(payload.author.profilePhotoDataUrl),
      kind: payload.kind,
      text: cleanText,
      privacy: cleanPrivacy,
      mediaUrl: cleanMediaUrl ? cleanMediaUrl.slice(0, 1000) : undefined,
      mediaType: payload.mediaType,
      cloudinaryPublicId: payload.cloudinaryPublicId
        ? String(payload.cloudinaryPublicId).trim().slice(0, 300)
        : undefined,
      mediaWidth:
        typeof payload.mediaWidth === 'number' && Number.isFinite(payload.mediaWidth)
          ? Math.max(0, Math.round(payload.mediaWidth))
          : undefined,
      mediaHeight:
        typeof payload.mediaHeight === 'number' && Number.isFinite(payload.mediaHeight)
          ? Math.max(0, Math.round(payload.mediaHeight))
          : undefined,
      mediaBytes:
        typeof payload.mediaBytes === 'number' && Number.isFinite(payload.mediaBytes)
          ? Math.max(0, Math.round(payload.mediaBytes))
          : undefined,
      mediaDurationSec:
        typeof payload.mediaDurationSec === 'number' && Number.isFinite(payload.mediaDurationSec)
          ? Math.max(0, Math.round(payload.mediaDurationSec * 10) / 10)
          : undefined,
      likedByIds: [],
      reactionsByUser: {},
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, GG_FEED_POSTS_COL, post.id), post);
      return post;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${GG_FEED_POSTS_COL}/${post.id}`);
    }
  },

  async updateGgFeedPost(
    postId: string,
    requesterId: string,
    payload: { text?: string; privacy?: GgFeedPostPrivacy }
  ): Promise<GgFeedPost> {
    const cleanPostId = String(postId || '').trim();
    const cleanReq = String(requesterId || '').trim();
    if (!cleanPostId || !cleanReq) {
      throw new Error('Post identifier is missing.');
    }
    const ref = doc(db, GG_FEED_POSTS_COL, cleanPostId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Post no longer exists.');
      const existing = snap.data() as GgFeedPost;
      if (existing.authorId !== cleanReq) {
        throw new Error('You can only edit your own posts.');
      }
      const nextText =
        payload.text !== undefined
          ? String(payload.text).trim().slice(0, 3000)
          : existing.text || '';
      if (existing.kind === 'text' && !nextText) {
        throw new Error('Text post cannot be empty.');
      }
      const nextPrivacy: GgFeedPostPrivacy | undefined =
        payload.privacy !== undefined
          ? payload.privacy === 'public' ||
            payload.privacy === 'friends' ||
            payload.privacy === 'only_me' ||
            payload.privacy === 'contacts'
            ? payload.privacy
            : 'contacts'
          : existing.privacy;
      const nowIso = new Date().toISOString();
      const updated: GgFeedPost = stripUndefinedDeep({
        ...existing,
        text: nextText,
        privacy: nextPrivacy,
        editedAt: nowIso,
        updatedAt: nowIso,
      });
      await setDoc(ref, updated);
      return updated;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('edit') ||
          error.message.includes('empty') ||
          error.message.includes('exists'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `${GG_FEED_POSTS_COL}/${cleanPostId}`);
    }
  },

  subscribeGgFeedPosts(
    allowedAuthorIds: string[],
    onPosts: (posts: GgFeedPost[]) => void,
    onError: (err: Error) => void
  ): () => void {
    const cleanIds = Array.from(
      new Set(
        allowedAuthorIds
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      )
    ).slice(0, 300);

    const allowedSet = new Set(cleanIds);
    const chunks: string[][] = [];
    for (let i = 0; i < cleanIds.length; i += 30) {
      chunks.push(cleanIds.slice(i, i + 30));
    }

    const chunkBuckets = new Map<number, GgFeedPost[]>();
    let publicBucket: GgFeedPost[] = [];
    const emitMerged = () => {
      const byId = new Map<string, GgFeedPost>();
      for (const bucket of chunkBuckets.values()) {
        for (const p of bucket) {
          if (p?.id && p.authorId && (allowedSet.has(p.authorId) || p.privacy === 'public')) {
            byId.set(p.id, p);
          }
        }
      }
      for (const p of publicBucket) {
        if (p?.id && p.authorId && p.privacy === 'public') {
          byId.set(p.id, p);
        }
      }
      onPosts(sortDescByCreated(Array.from(byId.values())));
    };

    const unsubs = chunks.map((chunk, idx) =>
      onSnapshot(
        query(
          collection(db, GG_FEED_POSTS_COL),
          where('authorId', 'in', chunk),
          limit(45)
        ),
        (snap) => {
          chunkBuckets.set(
            idx,
            snap.docs.map((d) => d.data() as GgFeedPost)
          );
          emitMerged();
        },
        (err) => {
          if (isPermissionDeniedError(err)) {
            chunkBuckets.set(idx, []);
            emitMerged();
            return;
          }
          try {
            handleFirestoreError(err, OperationType.LIST, GG_FEED_POSTS_COL);
          } catch (wrapped) {
            onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      )
    );

    const unsubPublic = onSnapshot(
      query(
        collection(db, GG_FEED_POSTS_COL),
        where('privacy', '==', 'public'),
        limit(60)
      ),
      (snap) => {
        publicBucket = snap.docs.map((d) => d.data() as GgFeedPost);
        emitMerged();
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          publicBucket = [];
          emitMerged();
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, GG_FEED_POSTS_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return () => {
      for (const unsub of unsubs) unsub();
      unsubPublic();
    };
  },

  async fetchGgFeedPostsByAuthor(
    authorId: string,
    limitCount = 12
  ): Promise<GgFeedPost[]> {
    const cleanAuthor = String(authorId || '').trim();
    if (!cleanAuthor || isDemoEntityId(cleanAuthor)) return [];
    const safeLimit = Math.min(20, Math.max(1, Math.floor(limitCount)));
    try {
      const snap = await getDocs(
        query(
          collection(db, GG_FEED_POSTS_COL),
          where('authorId', '==', cleanAuthor),
          limit(safeLimit)
        )
      );
      return sortDescByCreated(snap.docs.map((d) => d.data() as GgFeedPost));
    } catch {
      return [];
    }
  },

  async setGgFeedPostReaction(
    postId: string,
    userId: string,
    reaction: GgReactionType | null,
    actor?: { id: string; name: string; profilePhotoDataUrl?: string }
  ): Promise<void> {
    const cleanPostId = String(postId || '').trim();
    const cleanUserId = String(userId || '').trim();
    if (!cleanPostId || !cleanUserId) return;
    const ref = doc(db, GG_FEED_POSTS_COL, cleanPostId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const post = snap.data() as GgFeedPost;
      const existingLiked = Array.isArray(post.likedByIds) ? post.likedByIds : [];
      const wasReacted =
        existingLiked.includes(cleanUserId) ||
        Boolean(post.reactionsByUser && post.reactionsByUser[cleanUserId]);

      const nextReactions: Record<string, GgReactionType> = {
        ...(post.reactionsByUser || {}),
      };
      let nextLiked: string[];
      if (reaction === null) {
        delete nextReactions[cleanUserId];
        nextLiked = existingLiked.filter((id) => id !== cleanUserId);
      } else {
        nextReactions[cleanUserId] = reaction;
        nextLiked = Array.from(new Set([...existingLiked, cleanUserId])).slice(0, 500);
      }

      await updateDoc(ref, {
        likedByIds: nextLiked,
        reactionsByUser: nextReactions,
        likesCount: nextLiked.length,
        updatedAt: new Date().toISOString(),
      });

      if (!wasReacted && reaction !== null && post.authorId !== cleanUserId && actor?.id) {
        void this.createGgNotification({
          recipientId: post.authorId,
          actor,
          type: 'post_like',
          postId: cleanPostId,
          postKind: post.kind,
          previewText:
            String(post.text || '').trim().slice(0, 140) ||
            (post.kind === 'reel' ? 'Reacted to your Reel' : 'Reacted to your post'),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${GG_FEED_POSTS_COL}/${cleanPostId}`);
    }
  },

  async toggleGgFeedPostLike(
    postId: string,
    userId: string,
    actor?: { id: string; name: string; profilePhotoDataUrl?: string }
  ): Promise<void> {
    const cleanPostId = String(postId || '').trim();
    const cleanUserId = String(userId || '').trim();
    if (!cleanPostId || !cleanUserId) return;
    const ref = doc(db, GG_FEED_POSTS_COL, cleanPostId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const post = snap.data() as GgFeedPost;
      const existing = Array.isArray(post.likedByIds) ? post.likedByIds : [];
      const alreadyLiked = existing.includes(cleanUserId);
      const nextLiked = alreadyLiked
        ? existing.filter((id) => id !== cleanUserId)
        : Array.from(new Set([...existing, cleanUserId])).slice(0, 500);
      const nextReactions: Record<string, GgReactionType> = {
        ...(post.reactionsByUser || {}),
      };
      if (alreadyLiked) {
        delete nextReactions[cleanUserId];
      } else {
        nextReactions[cleanUserId] = 'like';
      }
      await updateDoc(ref, {
        likedByIds: nextLiked,
        reactionsByUser: nextReactions,
        likesCount: nextLiked.length,
        updatedAt: new Date().toISOString(),
      });
      if (!alreadyLiked && post.authorId !== cleanUserId && actor?.id) {
        void this.createGgNotification({
          recipientId: post.authorId,
          actor,
          type: 'post_like',
          postId: cleanPostId,
          postKind: post.kind,
          previewText:
            String(post.text || '').trim().slice(0, 140) ||
            (post.kind === 'reel' ? 'Liked your Reel' : 'Liked your post'),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${GG_FEED_POSTS_COL}/${cleanPostId}`);
    }
  },

  async incrementGgFeedPostShare(postId: string): Promise<void> {
    const cleanPostId = String(postId || '').trim();
    if (!cleanPostId) return;
    try {
      await updateDoc(doc(db, GG_FEED_POSTS_COL, cleanPostId), {
        sharesCount: increment(1),
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // Non-blocking share counter update
    }
  },

  async deleteGgFeedPost(postId: string, requesterId: string): Promise<void> {
    const cleanPostId = String(postId || '').trim();
    const cleanReq = String(requesterId || '').trim();
    if (!cleanPostId || !cleanReq) return;
    const ref = doc(db, GG_FEED_POSTS_COL, cleanPostId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const post = snap.data() as GgFeedPost;
      if (post.authorId !== cleanReq) {
        throw new Error('You can only delete your own posts.');
      }
      await deleteDoc(ref);
    } catch (error) {
      if (error instanceof Error && error.message.includes('only delete')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.DELETE, `${GG_FEED_POSTS_COL}/${cleanPostId}`);
    }
  },

  subscribeGgFeedComments(
    postId: string,
    onComments: (comments: GgFeedComment[]) => void,
    onError: (err: Error) => void
  ): () => void {
    const cleanPostId = String(postId || '').trim();
    if (!cleanPostId) {
      onComments([]);
      return () => undefined;
    }
    return onSnapshot(
      query(
        collection(db, GG_FEED_POSTS_COL, cleanPostId, GG_FEED_COMMENTS_SUBCOL),
        orderBy('createdAt', 'asc'),
        limit(80)
      ),
      (snap) => {
        onComments(snap.docs.map((d) => d.data() as GgFeedComment));
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onComments([]);
          return;
        }
        try {
          handleFirestoreError(
            err,
            OperationType.LIST,
            `${GG_FEED_POSTS_COL}/${cleanPostId}/${GG_FEED_COMMENTS_SUBCOL}`
          );
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  async addGgFeedComment(
    postId: string,
    author: {
      id: string;
      name: string;
      profilePhotoDataUrl?: string;
      kycVerified?: boolean;
    },
    text: string,
    replyTo?: { parentCommentId: string; replyToAuthorName: string }
  ): Promise<GgFeedComment> {
    const cleanPostId = String(postId || '').trim();
    const cleanAuthorId = sanitizeGgDocIdSegment(author.id);
    const cleanText = String(text || '').trim().slice(0, 1000);
    if (!cleanPostId || !cleanAuthorId || !cleanText) {
      throw new Error('Comment text cannot be empty.');
    }

    const cleanParentId = replyTo?.parentCommentId
      ? sanitizeGgDocIdSegment(replyTo.parentCommentId)
      : undefined;
    const cleanReplyName = replyTo?.replyToAuthorName
      ? String(replyTo.replyToAuthorName).trim().slice(0, 160)
      : undefined;

    const now = new Date().toISOString();
    const comment: GgFeedComment = stripUndefinedDeep({
      id: `cmt-${crypto.randomUUID()}`,
      postId: cleanPostId,
      authorId: cleanAuthorId,
      authorName: String(author.name || '').trim().slice(0, 160) || 'Customer',
      authorAvatar: safeHttpsAvatarUrl(author.profilePhotoDataUrl),
      kycVerified: Boolean(author.kycVerified),
      parentCommentId: cleanParentId,
      replyToAuthorName: cleanReplyName,
      text: cleanText,
      createdAt: now,
    });

    try {
      const batch = writeBatch(db);
      const postRef = doc(db, GG_FEED_POSTS_COL, cleanPostId);
      const commentRef = doc(
        db,
        GG_FEED_POSTS_COL,
        cleanPostId,
        GG_FEED_COMMENTS_SUBCOL,
        comment.id
      );
      batch.set(commentRef, comment);
      batch.update(postRef, {
        commentsCount: increment(1),
        updatedAt: now,
      });
      await batch.commit();
      try {
        const postSnap = await getDoc(postRef);
        if (postSnap.exists()) {
          const postData = postSnap.data() as GgFeedPost;
          if (postData.authorId && postData.authorId !== cleanAuthorId) {
            void this.createGgNotification({
              recipientId: postData.authorId,
              actor: author,
              type: 'post_comment',
              postId: cleanPostId,
              postKind: postData.kind,
              previewText: cleanText.slice(0, 160),
            });
          }
        }
      } catch {
        // Non-blocking notification
      }
      return comment;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${GG_FEED_POSTS_COL}/${cleanPostId}/${GG_FEED_COMMENTS_SUBCOL}/${comment.id}`
      );
    }
  },

  async deleteGgFeedComment(
    postId: string,
    commentId: string,
    requesterId: string
  ): Promise<void> {
    const cleanPostId = String(postId || '').trim();
    const cleanCommentId = String(commentId || '').trim();
    const cleanReq = String(requesterId || '').trim();
    if (!cleanPostId || !cleanCommentId || !cleanReq) return;

    const postRef = doc(db, GG_FEED_POSTS_COL, cleanPostId);
    const commentRef = doc(
      db,
      GG_FEED_POSTS_COL,
      cleanPostId,
      GG_FEED_COMMENTS_SUBCOL,
      cleanCommentId
    );
    try {
      const commentSnap = await getDoc(commentRef);
      if (!commentSnap.exists()) return;
      const commentData = commentSnap.data() as GgFeedComment;
      if (commentData.authorId !== cleanReq) {
        throw new Error('You can only delete your own comments.');
      }
      const postSnap = await getDoc(postRef);
      const batch = writeBatch(db);
      batch.delete(commentRef);
      if (postSnap.exists()) {
        const postData = postSnap.data() as GgFeedPost;
        const nextCount = Math.max(0, Number(postData.commentsCount || 1) - 1);
        batch.update(postRef, {
          commentsCount: nextCount,
          updatedAt: new Date().toISOString(),
        });
      }
      await batch.commit();
    } catch (error) {
      if (error instanceof Error && error.message.includes('only delete')) {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${GG_FEED_POSTS_COL}/${cleanPostId}/${GG_FEED_COMMENTS_SUBCOL}/${cleanCommentId}`
      );
    }
  },

  async createGgNotification(payload: {
    recipientId: string;
    actor: { id: string; name: string; profilePhotoDataUrl?: string };
    type: GgNotificationType;
    postId?: string;
    postKind?: GgFeedPostKind;
    connectionId?: string;
    previewText?: string;
  }): Promise<void> {
    const recipientId = String(payload.recipientId || '').trim();
    const actorId = sanitizeGgDocIdSegment(payload.actor.id);
    if (!recipientId || !actorId || recipientId === actorId) return;
    const notifId = `ntf-${crypto.randomUUID()}`;
    const record: GgNotification = stripUndefinedDeep({
      id: notifId,
      recipientId,
      actorId,
      actorName:
        String(payload.actor.name || 'Customer').trim().slice(0, 160) || 'Customer',
      actorAvatar: safeHttpsAvatarUrl(payload.actor.profilePhotoDataUrl),
      type: payload.type,
      postId: payload.postId ? String(payload.postId).trim() : undefined,
      postKind: payload.postKind,
      connectionId: payload.connectionId ? String(payload.connectionId).trim() : undefined,
      previewText: payload.previewText
        ? String(payload.previewText).trim().slice(0, 300)
        : undefined,
      read: false,
      createdAt: new Date().toISOString(),
    });
    try {
      await setDoc(doc(db, GG_NOTIFICATIONS_COL, notifId), record);
    } catch {
      // Non-blocking social notification creation
    }
  },

  subscribeGgNotifications(
    recipientId: string,
    onNotifications: (notifications: GgNotification[]) => void,
    onError: (err: Error) => void
  ): () => void {
    const cleanId = String(recipientId || '').trim();
    if (!cleanId) {
      onNotifications([]);
      return () => undefined;
    }
    return onSnapshot(
      query(
        collection(db, GG_NOTIFICATIONS_COL),
        where('recipientId', '==', cleanId),
        limit(80)
      ),
      (snap) => {
        onNotifications(
          sortDescByCreated(snap.docs.map((d) => d.data() as GgNotification))
        );
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onNotifications([]);
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, GG_NOTIFICATIONS_COL);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  },

  async markGgNotificationRead(notificationId: string): Promise<void> {
    const cleanId = String(notificationId || '').trim();
    if (!cleanId) return;
    try {
      await updateDoc(doc(db, GG_NOTIFICATIONS_COL, cleanId), { read: true });
    } catch {
      // Non-blocking
    }
  },

  async markAllGgNotificationsRead(recipientId: string): Promise<void> {
    const cleanId = String(recipientId || '').trim();
    if (!cleanId) return;
    try {
      const snap = await getDocs(
        query(
          collection(db, GG_NOTIFICATIONS_COL),
          where('recipientId', '==', cleanId),
          where('read', '==', false),
          limit(60)
        )
      );
      if (snap.empty) return;
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.update(d.ref, { read: true });
      }
      await batch.commit();
    } catch {
      // Non-blocking
    }
  },

  getCachedDemoModeConfig(): GgDemoModeConfig {
    const cached = readCachedDemoModeConfig();
    return cached?.config ?? { demoEnabled: true };
  },

  async fetchDemoModeConfig(forceFresh = false): Promise<GgDemoModeConfig> {
    const cached = !forceFresh ? readCachedDemoModeConfig() : null;
    if (cached && cached.fresh) {
      return cached.config;
    }
    try {
      const snap = await getDoc(doc(db, SETTINGS_COL, GG_DEMO_CONFIG_DOC));
      const raw = snap.exists() ? (snap.data() as Partial<GgDemoModeConfig>) : null;
      const resolved: GgDemoModeConfig = {
        demoEnabled: typeof raw?.demoEnabled === 'boolean' ? raw.demoEnabled : true,
        updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : undefined,
        updatedBy: typeof raw?.updatedBy === 'string' ? raw.updatedBy : undefined,
      };
      writeCachedDemoModeConfig(resolved);
      return resolved;
    } catch {
      return cached?.config ?? { demoEnabled: true };
    }
  },

  subscribeDemoModeConfig(
    onConfig: (config: GgDemoModeConfig) => void,
    onError?: (err: Error) => void
  ): () => void {
    const cached = readCachedDemoModeConfig();
    if (cached) {
      onConfig(cached.config);
    }
    return onSnapshot(
      doc(db, SETTINGS_COL, GG_DEMO_CONFIG_DOC),
      (snap) => {
        const raw = snap.exists() ? (snap.data() as Partial<GgDemoModeConfig>) : null;
        const resolved: GgDemoModeConfig = {
          demoEnabled: typeof raw?.demoEnabled === 'boolean' ? raw.demoEnabled : true,
          updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : undefined,
          updatedBy: typeof raw?.updatedBy === 'string' ? raw.updatedBy : undefined,
        };
        writeCachedDemoModeConfig(resolved);
        onConfig(resolved);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onConfig(cached?.config ?? { demoEnabled: true });
          return;
        }
        if (onError) {
          onError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    );
  },

  async updateDemoModeEnabled(
    demoEnabled: boolean,
    updatedBy?: string
  ): Promise<GgDemoModeConfig> {
    const updatedAt = new Date().toISOString();
    const cleanActor = updatedBy ? String(updatedBy).trim().slice(0, 120) : undefined;
    const payload = stripUndefinedDeep({
      businessName: DEFAULT_SETTINGS.businessName || 'Glamour Galleria',
      currencySymbol: DEFAULT_SETTINGS.currencySymbol || '₹',
      currencyCode: DEFAULT_SETTINGS.currencyCode || 'INR',
      invoicePrefix: DEFAULT_SETTINGS.invoicePrefix || 'GG',
      demoEnabled: Boolean(demoEnabled),
      updatedAt,
      updatedBy: cleanActor,
    });
    try {
      await setDoc(doc(db, SETTINGS_COL, GG_DEMO_CONFIG_DOC), payload, {
        merge: true,
      });
      const resolved: GgDemoModeConfig = {
        demoEnabled: Boolean(demoEnabled),
        updatedAt,
        updatedBy: cleanActor,
      };
      writeCachedDemoModeConfig(resolved);
      return resolved;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${SETTINGS_COL}/${GG_DEMO_CONFIG_DOC}`
      );
    }
  },

  fetchDemoProfilesPage(params: {
    offset?: number;
    limit?: number;
    gender?: GgDemoGender | 'all';
    excludeIds?: Set<string>;
    demoEnabled: boolean;
  }): {
    items: CustomerChatPeer[];
    nextOffset: number | null;
    hasMore: boolean;
  } {
    if (!params.demoEnabled) {
      return { items: [], nextOffset: null, hasMore: false };
    }
    return getDemoProfilesPage({
      offset: params.offset,
      limit: Math.min(30, Math.max(1, Math.floor(params.limit ?? 12))),
      gender: params.gender,
      excludeIds: params.excludeIds,
    });
  },

  fetchDemoFeedPostsPage(params: {
    cursorIndex?: number;
    limit?: number;
    excludeIds?: Set<string>;
    demoEnabled: boolean;
  }): {
    posts: GgFeedPost[];
    authors: CustomerChatPeer[];
    nextCursor: number | null;
    hasMore: boolean;
  } {
    if (!params.demoEnabled) {
      return { posts: [], authors: [], nextCursor: null, hasMore: false };
    }
    return getDemoFeedPostsPage({
      cursorIndex: params.cursorIndex,
      limit: Math.min(20, Math.max(1, Math.floor(params.limit ?? 10))),
      excludeIds: params.excludeIds,
    });
  },

  fetchDemoStoriesSlice(params: {
    limit?: number;
    offset?: number;
    excludeIds?: Set<string>;
    demoEnabled: boolean;
  }): GgStory[] {
    if (!params.demoEnabled) return [];
    return getDemoStoriesSlice({
      limit: Math.min(18, Math.max(1, Math.floor(params.limit ?? 12))),
      offset: params.offset,
      excludeIds: params.excludeIds,
    });
  },

  fetchDemoProfileById(
    profileId: string,
    demoEnabled: boolean
  ): CustomerChatPeer | null {
    if (!demoEnabled || !isDemoEntityId(profileId)) return null;
    return getDemoProfileById(profileId);
  },

  searchDemoProfiles(
    rawQuery: string,
    params: { limit?: number; excludeIds?: Set<string>; demoEnabled: boolean }
  ): CustomerChatPeer[] {
    if (!params.demoEnabled) return [];
    return searchDemoProfiles(rawQuery, {
      limit: params.limit,
      excludeIds: params.excludeIds,
    });
  },
};

