export type AppRoute =
  | 'dashboard'
  | 'new-client'
  | 'client-list'
  | 'client-bill'
  | 'sales-report'
  | 'products'
  | 'payment-history'
  | 'delivery-tracking'
  | 'profit-loss'
  | 'settings'
  | 'view-panel-control'
  | 'orders'
  | 'seller-hub-manage'
  | 'seller-products'
  | 'customer-seller-contacts'
  | 'help-chat'
  | 'smart-offers-mail'
  | 'bangladesh-control'
  | 'subscriptions'
  | 'boost-controller'
  | 'order-exchanges';

export type PaymentMethod = 'Cash' | 'UPI' | 'Bank Transfer';

export type DeliveryStatus =
  | 'Pending'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Returned';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export type MediaAppSource = 'glamour-galleria' | 'ggadminpanel';
export type MediaUploaderRole = 'customer' | 'seller' | 'admin';
export type MediaResourceType = 'image' | 'video';
export type MediaEntityType =
  | 'product'
  | 'advertisement'
  | 'featured_item'
  | 'review'
  | 'payment_qr'
  | 'order_payment'
  | 'highlight_payment'
  | 'boost_payment'
  | 'subscription_payment'
  | 'order_exchange'
  | 'seller_kyc'
  | 'seller_profile'
  | 'customer_avatar'
  | 'gg_chat'
  | 'gg_story'
  | 'gg_feed'
  | 'branding';

export interface CloudinaryMediaRecord {
  id: string;
  appSource: MediaAppSource;
  uploadedByRole: MediaUploaderRole;
  uploadedByUid?: string;
  relatedEntityType: MediaEntityType;
  relatedEntityId?: string;
  folder: string;
  publicId: string;
  secureUrl: string;
  resourceType: MediaResourceType;
  format?: string;
  width?: number;
  height?: number;
  bytes?: number;
  duration?: number;
  createdAt: string;
}

export interface ViewPanelDiscountOffer {
  id: string;
  title: string;
  discountLabel: string;
  promoCode?: string;
  validTill?: string;
  description: string;
}

export interface ViewPanelShoppingItem {
  id: string;
  productNumber?: string;
  name: string;
  category: string;
  subCategory?: string;
  price: number;
  originalPrice?: number;
  size?: string;
  color?: string;
  imageDataUrl?: string;
  imageDataUrls?: string[];
  videoUrl?: string;
  mediaRecords?: CloudinaryMediaRecord[];
  description?: string;
  highlighted?: boolean;
  isGold?: boolean;
  sellerId?: string;
  sellerName?: string;
  highlightPlacement?: HighlightPlacementRule;
  sellerPaymentUpiId?: string;
  sellerPaymentBankAccountName?: string;
  sellerPaymentBankName?: string;
  sellerPaymentBankAccountNo?: string;
  sellerPaymentBankIfscBranch?: string;
  sellerPaymentQrDataUrl?: string;
}

export interface ViewPanelConfig {
  advertisement: {
    enabled: boolean;
    imageDataUrl: string;
    videoUrl?: string;
    mediaType?: MediaResourceType;
    mediaRecord?: CloudinaryMediaRecord;
    title: string;
    subtitle: string;
    linkUrl: string;
    subscriptionAdMode?: boolean;
    autoCycleSubscriptionAd?: boolean;
  };
  discount: {
    enabled: boolean;
    sectionTitle: string;
    headline: string;
    offers: ViewPanelDiscountOffer[];
  };
  shopping: {
    enabled: boolean;
    sectionTitle: string;
    subtitle: string;
    includeCatalogProducts: boolean;
    items: ViewPanelShoppingItem[];
  };
  updatedAt?: string;
}

export type HighlightPlacementRule =
  | 'top_featured'
  | 'priority_category'
  | 'featured_badge_only';

export interface HighlightPlan {
  id: string;
  label: string;
  durationDays: number;
  price: number;
  enabled: boolean;
}

export interface HighlightOfferSeat {
  id: string;
  title: string;
  durationDays: number;
  price: number;
  originalPrice?: number;
  totalSeats: number;
  badgeText?: string;
  enabled: boolean;
}

export interface HighlightConfig {
  upiId: string;
  placementRule: HighlightPlacementRule;
  plans: HighlightPlan[];
  offerSeats: HighlightOfferSeat[];
  updatedAt?: string;
}

export interface AdminPaymentSettings {
  upiId: string;
  upiNumber?: string;
  bankAccountName?: string;
  bankName?: string;
  bankAccountNo?: string;
  bankIfscBranch?: string;
  qrDataUrl?: string;
  updatedAt?: string;
}

export interface SellerPublicPaymentProfile {
  sellerId: string;
  sellerName: string;
  sellerPhotoDataUrl?: string;
  sellerCoverPhotoDataUrl?: string;
  followersCount?: number;
  upiId?: string;
  bankAccountName?: string;
  bankName?: string;
  bankAccountNo?: string;
  bankIfscBranch?: string;
  qrDataUrl?: string;
}

export type SellerPublicStoreProfile = SellerPublicPaymentProfile;

export interface BangladeshConfig {
  enabled?: boolean;
  inrToBdtRate: number;
  whatsappNumber: string;
  updatedAt?: string;
}

export interface AdminAccountPermissions {
  viewOnly: boolean;
  manageOrders: boolean;
  manageClientsAndBilling: boolean;
  manageProducts: boolean;
  manageSellerHub: boolean;
  manageSupportAndMail: boolean;
  manageStoreControls: boolean;
  allowDelete: boolean;
}

export interface AdminAccessAccount {
  id: string;
  email: string;
  enabled: boolean;
  isMaster?: boolean;
  permissions: AdminAccountPermissions;
  addedAt?: string;
  updatedAt?: string;
}

export interface AdminPanelControlConfig {
  accounts: AdminAccessAccount[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface BusinessSettings {
  businessName: string;
  tagline: string;
  logoDataUrl: string;
  backgroundImageDataUrl?: string;
  address: string;
  mobile: string;
  whatsapp: string;
  gstin: string;
  currencySymbol: string;
  currencyCode: string;
  invoicePrefix: string;
  upiId: string;
  upiNumber?: string;
  bankAccountName?: string;
  bankName?: string;
  bankAccountNo?: string;
  bankIfscBranch?: string;
  paymentQrDataUrl?: string;
  invoiceFooterNote: string;
  socialTagLine?: string;
  lowStockThreshold: number;
  viewPanel?: ViewPanelConfig;
  highlightConfig?: HighlightConfig;
  bangladeshConfig?: BangladeshConfig;
  sellerHubEnabled?: boolean;
  adminPanelControl?: AdminPanelControlConfig;
  googleSheetsWebhookUrl?: string;
  lastAdminOtpVerifiedAt?: string;
}

export interface CustomerCartItem {
  id: string;
  productId?: string;
  productNumber?: string;
  name: string;
  category?: string;
  size?: string;
  color?: string;
  price: number;
  originalPrice?: number;
  quantity: number;
  imageDataUrl?: string;
  selectedImageUrl?: string;
  sellerId?: string;
  sellerName?: string;
  sourceUrl?: string;
  sourcePlatform?: ProductSourcePlatform;
}

export interface SavedAddressEntry {
  id: string;
  label?: string;
  name: string;
  fullName?: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryInterestEntry {
  searches: number;
  views: number;
  orders: number;
  score: number;
  lastActivityAt: string;
}

export interface CustomerEngagementProfile {
  categoryScores: Record<string, number>;
  productScores: Record<string, number>;
  priceAvg: number;
  priceCount: number;
  updatedAt: string;
}

export type GgProfileRoleType = 'student' | 'working';
export type GgProfileInfoVisibility = 'everyone' | 'friends' | 'only_me';
export type GgDemoGender = 'male' | 'female';

export interface GgDemoModeConfig {
  demoEnabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface Client {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  normalizedPhone?: string;
  recoveryEmail?: string;
  authEmail?: string;
  authProvider?: 'google' | 'phone_password' | 'guest' | string;
  authUid?: string;
  deviceId?: string;
  isGuest?: boolean;
  isDemo?: boolean;
  demoGender?: GgDemoGender;
  profileCompleted?: boolean;
  mobile: string;
  whatsapp: string;
  address: string;
  state: string;
  city: string;
  pinCode: string;
  detectedCountry?: string;
  profilePhotoDataUrl?: string;
  coverPhotoDataUrl?: string;
  bio?: string;
  age?: number;
  birthday?: string;
  country?: string;
  district?: string;
  roleType?: GgProfileRoleType;
  schoolName?: string;
  workTitle?: string;
  infoVisibility?: GgProfileInfoVisibility;
  profileLocked?: boolean;
  workplace?: string;
  education?: string;
  hometown?: string;
  ggHandle?: string;
  ggBlockedPeerIds?: string[];
  blockedUserIds?: string[];
  ggMutedPeerIds?: string[];
  isOnline?: boolean;
  lastSeen?: string;
  kycVerified?: boolean;
  kycEmail?: string;
  kycVerifiedAt?: string;
  passwordHash?: string;
  passwordSalt?: string;
  runningPasswordEnc?: string;
  passwordUpdatedAt?: string;
  passwordResetAuthPending?: boolean;
  securityQuestion?: string;
  securityAnswerSalt?: string;
  securityAnswerHash?: string;
  recoveryFailedAttempts?: number;
  recoveryLockedUntil?: string;
  recoveryRequestSubmittedAt?: string;
  recoveryVerifiedAt?: string;
  cart?: CustomerCartItem[];
  favoriteProductIds?: string[];
  referralCode?: string;
  referredBy?: string;
  categoryInterests?: Record<string, CategoryInterestEntry>;
  totalCategoryOrders?: number;
  engagementProfile?: CustomerEngagementProfile;
  savedAddresses?: SavedAddressEntry[];
  createdAt: string;
  updatedAt: string;
}

export type SellerApprovalStatus = 'pending' | 'approved' | 'rejected';
export type ProductSourcePlatform = 'meesho' | 'flipkart' | 'other';
export type ProductAudience = 'Women' | 'Men' | 'Both / Unisex';

export interface Product {
  id: string;
  productNumber?: string;
  name: string;
  audience?: ProductAudience;
  imageDataUrl: string;
  imageDataUrls?: string[];
  videoUrl?: string;
  mediaRecords?: CloudinaryMediaRecord[];
  category: string;
  subCategory?: string;
  purchasePrice: number;
  sellingPrice: number;
  originalPrice?: number;
  highlighted?: boolean;
  highlightExpiresAt?: string;
  highlightPlacement?: HighlightPlacementRule;
  highlightPlanTitle?: string;
  boosted?: boolean;
  boostPercentage?: number;
  boostLevel?: number;
  boostExpiresAt?: string;
  boostUpdatedAt?: string;
  boostSource?: 'admin' | 'seller';
  activeBoostRequestId?: string;
  viewCount?: number;
  wishlistCount?: number;
  orderCount?: number;
  stockQty: number;
  lowStockAlert: number;
  size: string;
  color: string;
  isGold?: boolean;
  description?: string;
  sourceUrl?: string;
  sourcePlatform?: ProductSourcePlatform;
  sellerId?: string;
  sellerName?: string;
  sellerPhone?: string;
  sellerApprovalStatus?: SellerApprovalStatus;
  sellerPaymentUpiId?: string;
  sellerPaymentBankAccountName?: string;
  sellerPaymentBankName?: string;
  sellerPaymentBankAccountNo?: string;
  sellerPaymentBankIfscBranch?: string;
  sellerPaymentQrDataUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceLineItem {
  id: string;
  productId?: string;
  productName: string;
  size?: string;
  color?: string;
  quantity: number;
  originalPrice?: number;
  purchasePrice: number;
  sellingPrice: number;
  lineTotal: number;
  lineCost: number;
  lineProfit: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  deliveryDate?: string;
  orderVia?: string;
  clientId: string;
  customerName: string;
  customerMobile: string;
  customerWhatsapp: string;
  customerAddress: string;
  customerCityStatePin: string;
  items: InvoiceLineItem[];
  subtotal: number;
  discount: number;
  gstPercent?: number;
  gstAmount?: number;
  deliveryCharge: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  totalPurchaseCost: number;
  profitAmount: number;
  paymentMethod: PaymentMethod;
  courierName: string;
  trackingNumber: string;
  trackingUrl?: string;
  deliveryStatus: DeliveryStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  clientId: string;
  customerName: string;
  totalBill: number;
  amountPaid: number;
  remainingDueAfter: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  note: string;
  createdAt: string;
}

export type ExpenseCategory =
  | 'Delivery'
  | 'Packaging'
  | 'Marketing'
  | 'Rent & Utilities'
  | 'Staff'
  | 'Other';

export interface ExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  note: string;
  createdAt: string;
}

export type CustomerOrderStatus = 'Pending' | 'Confirmed' | 'Cancelled';
export type OrderTrackingStatus =
  | 'Placed'
  | 'Confirmed'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';
export type CustomerOrderPaymentMethod = 'COD' | 'UPI';

export interface OrderTrackingHistoryEntry {
  status: OrderTrackingStatus;
  date: string; // DD/MM/YYYY
  updatedAt: string;
  trackingId?: string;
  courierPartner?: string;
  note?: string;
}

export interface CustomerOrderItem {
  id: string;
  productId?: string;
  productNumber?: string;
  productName: string;
  productCategory?: string;
  productSize?: string;
  productColor?: string;
  quantity: number;
  unitPrice: number;
  originalPrice?: number;
  lineTotal: number;
  imageDataUrl?: string;
  selectedImageUrl?: string;
  sellerId?: string;
  sellerName?: string;
  sourceUrl?: string;
  sourcePlatform?: ProductSourcePlatform;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  orderDate?: string;
  estimatedDeliveryDate?: string;
  clientId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  normalizedPhone: string;
  customerWhatsapp: string;
  customerAddress: string;
  customerCity: string;
  customerState: string;
  customerPinCode: string;
  items?: CustomerOrderItem[];
  productId?: string;
  productNumber?: string;
  productName: string;
  productCategory?: string;
  productSize?: string;
  productColor?: string;
  selectedImageUrl?: string;
  imageDataUrl?: string;
  sourceUrl?: string;
  sourcePlatform?: ProductSourcePlatform;
  quantity: number;
  unitPrice: number;
  subtotal?: number;
  deliveryCharge?: number;
  totalAmount: number;
  paymentMethod: CustomerOrderPaymentMethod;
  upiIdUsed?: string;
  sellerId?: string;
  paymentRecipientType?: 'admin' | 'seller' | 'mixed';
  paymentRecipientName?: string;
  paymentScreenshotDataUrl?: string;
  customerNote?: string;
  status: CustomerOrderStatus;
  trackingStatus?: OrderTrackingStatus;
  trackingId?: string;
  courierPartner?: string;
  dispatchNote?: string;
  trackingUpdatedDate?: string; // DD/MM/YYYY
  trackingUpdatedAt?: string;
  trackingHistory?: OrderTrackingHistoryEntry[];
  invoiceId?: string;
  invoiceNumber?: string;
  confirmedAt?: string;
  categoryOrdersTracked?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicOrderTrackSummary {
  id: string;
  orderNumber: string;
  orderDate: string; // DD/MM/YYYY
  estimatedDeliveryDate?: string; // DD/MM/YYYY
  productName: string;
  quantity: number;
  totalAmount: number;
  paymentMethod: CustomerOrderPaymentMethod;
  imageDataUrl?: string;
  items: Array<{
    id: string;
    productName: string;
    productSize?: string;
    productColor?: string;
    quantity: number;
    lineTotal: number;
    imageDataUrl?: string;
  }>;
  status: CustomerOrderStatus;
  trackingStatus: OrderTrackingStatus;
  trackingId?: string;
  courierPartner?: string;
  dispatchNote?: string;
  trackingUpdatedDate: string; // DD/MM/YYYY
  trackingUpdatedAt?: string;
  trackingHistory: OrderTrackingHistoryEntry[];
  customerFirstName?: string;
  deliveryCityState?: string;
}

export type OrderExchangeRequestType = 'exchange' | 'help';
export type OrderExchangeRequestStatus =
  | 'pending'
  | 'in_review'
  | 'approved'
  | 'resolved'
  | 'rejected';

export interface OrderExchangeRequest {
  id: string;
  type: OrderExchangeRequestType;
  orderId: string;
  orderNumber: string;
  orderCreatedAt?: string;
  clientId: string;
  customerName: string;
  customerPhone: string;
  customerWhatsapp: string;
  customerEmail?: string;
  productId?: string;
  productName: string;
  productSize?: string;
  selectedImageUrl?: string;
  sellerId?: string;
  sellerName?: string;
  routeTarget: 'seller' | 'admin';
  reason: string;
  photoUrls?: string[];
  status: OrderExchangeRequestStatus;
  resolutionNote?: string;
  handledBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type SellerAccountStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface SellerApplication {
  id: string;
  clientId?: string;
  authUid?: string;
  sellerCode?: string;
  name: string;
  email?: string;
  dateOfBirth?: string;
  fullAddress: string;
  phone: string;
  normalizedPhone: string;
  panNumber: string;
  aadhaarNumber: string;
  gstNumber?: string;
  sellerPhotoDataUrl: string;
  sellerCoverPhotoDataUrl?: string;
  followersCount?: number;
  panDocDataUrl: string;
  aadhaarDocDataUrl: string;
  gstDocDataUrl?: string;
  bankDocDataUrl: string;
  bankAccountDetails?: string;
  sellerUpiId?: string;
  sellerBankAccountName?: string;
  sellerBankName?: string;
  sellerBankAccountNo?: string;
  sellerBankIfscBranch?: string;
  sellerQrDataUrl?: string;
  passwordSalt?: string;
  passwordHash?: string;
  runningPasswordEnc?: string;
  passwordUpdatedAt?: string;
  accountActivated?: boolean;
  status: SellerAccountStatus;
  adminRemarks?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SellerFollowRecord {
  id: string;
  sellerId: string;
  clientId: string;
  customerName?: string;
  createdAt: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  sellerId?: string;
  clientId: string;
  customerName: string;
  rating: number;
  comment: string;
  mediaUrl?: string;
  mediaType?: MediaResourceType;
  mediaRecord?: CloudinaryMediaRecord;
  createdAt: string;
  updatedAt: string;
}

export type HighlightRequestStatus = 'pending_approval' | 'approved' | 'rejected';

export interface HighlightRequest {
  id: string;
  productId: string;
  productName: string;
  productCategory?: string;
  productImageDataUrl?: string;
  sellerId: string;
  sellerCode?: string;
  sellerName: string;
  sellerPhone: string;
  requestType: 'plan' | 'offer_seat';
  planOrSeatId: string;
  planTitle: string;
  durationDays: number;
  amount: number;
  upiIdUsed: string;
  transactionRef?: string;
  paymentScreenshotDataUrl?: string;
  placementRule?: HighlightPlacementRule;
  status: HighlightRequestStatus;
  adminRemarks?: string;
  approvedAt?: string;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type BoostRequestStatus = 'pending_approval' | 'approved' | 'rejected';

export interface BoostRequest {
  id: string;
  productId: string;
  productName: string;
  productCategory?: string;
  productImageDataUrl?: string;
  sellerId: string;
  sellerCode?: string;
  sellerName: string;
  sellerPhone: string;
  boostPercentage: number;
  durationDays: number;
  amount: number;
  upiIdUsed: string;
  transactionRef?: string;
  paymentScreenshotDataUrl?: string;
  status: BoostRequestStatus;
  adminRemarks?: string;
  approvedAt?: string;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type SupportSenderRole = 'customer' | 'admin';

export interface SupportChatMessage {
  id: string;
  senderRole: SupportSenderRole;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface SupportChatThread {
  id: string;
  clientId?: string;
  customerName: string;
  customerPhone: string;
  normalizedPhone: string;
  lastMessage: string;
  lastSenderRole: SupportSenderRole;
  unreadForAdmin: number;
  unreadForCustomer: number;
  messages: SupportChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicCustomerLookupResult {
  client: Client | null;
  orders: CustomerOrder[];
  bills: Array<{ invoice: Invoice; settings: BusinessSettings }>;
}

export type EmailOtpPurpose =
  | 'customer_register'
  | 'seller_register'
  | 'customer_forgot_password'
  | 'seller_forgot_password'
  | 'admin_login'
  | 'gg_kyc_verify'
  | 'gg_phone_login';

export interface EmailOtpRecord {
  id: string;
  email: string;
  purpose: EmailOtpPurpose;
  targetPurpose?: EmailOtpPurpose;
  otpHash: string;
  expiresAt: string;
  attempts: number;
  maxAttempts: number;
  verified: boolean;
  verifiedAt?: string;
  used?: boolean;
  usedAt?: string;
  resendAvailableAt: string;
  createdAt: string;
  updatedAt: string;
}

export type SubscriptionStatus = 'pending' | 'active' | 'expired' | 'rejected';

export interface DeliverySubscriptionPaymentDetails {
  paymentScreenshotUrl: string;
  transactionId?: string;
  upiIdUsed?: string;
}

export interface DeliverySubscription {
  id: string;
  userId: string;
  userName: string;
  userPhone: string;
  userEmail?: string;
  planPrice: number;
  durationDays: number;
  paymentMethod: 'online';
  paymentDetails: DeliverySubscriptionPaymentDetails;
  status: SubscriptionStatus;
  adminRemarks?: string;
  createdAt: string;
  updatedAt?: string;
  approvedAt?: string;
  expiresAt?: string;
}

export interface SiteAnalyticsDailyRecord {
  id: string;
  dateKey: string; // DD/MM/YYYY
  isoDate: string; // YYYY-MM-DD
  guestVisitors: number;
  loggedInVisitors: number;
  totalVisitors: number;
  totalViews: number;
  productViews: number;
  createdAt?: string;
  updatedAt: string;
}

export interface ProductViewStatRecord {
  id: string;
  productId: string;
  title: string;
  thumbnailUrl?: string;
  category: string;
  viewCount: number;
  lastViewedAt?: string;
  createdAt?: string;
  updatedAt: string;
}

export interface WorkspaceData {
  settings: BusinessSettings;
  paymentSettings?: AdminPaymentSettings;
  clients: Client[];
  products: Product[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  orders: CustomerOrder[];
  sellerApplications: SellerApplication[];
  supportChats: SupportChatThread[];
  highlightRequests: HighlightRequest[];
  boostRequests?: BoostRequest[];
  sellerFollows?: SellerFollowRecord[];
  productReviews?: ProductReview[];
  subscriptions?: DeliverySubscription[];
  orderExchanges?: OrderExchangeRequest[];
  siteAnalyticsDaily?: SiteAnalyticsDailyRecord[];
  productViewStats?: ProductViewStatRecord[];
}

export type SentMailRecipientType =
  | 'Customer'
  | 'Direct Client'
  | 'Random / External';

export interface SmartOfferRecipient {
  email: string;
  name?: string;
  clientId?: string;
  orderCount?: number;
  interestScore?: number;
  recipientType?: SentMailRecipientType;
}

export interface SmartOffersSendDeliveryItem {
  email: string;
  name?: string;
  status: 'sent' | 'failed';
  error?: string;
}

export interface SmartOffersSendResult {
  totalRequested: number;
  sentCount: number;
  failedCount: number;
  senderDisplay: string;
  logs: SmartOffersSendDeliveryItem[];
}

export interface SentMailRecord {
  id: string;
  recipientEmail: string;
  recipientName: string;
  recipientType: SentMailRecipientType;
  subject: string;
  messagePreview: string;
  category?: string;
  status: 'sent' | 'failed';
  error?: string;
  sentAt: string;
}

export interface CustomerChatPeer {
  id: string;
  name: string;
  ggHandle?: string;
  profilePhotoDataUrl?: string;
  address?: string;
  city?: string;
  state?: string;
  phoneTail?: string;
  email?: string;
  savedContactName?: string;
  isSavedContact?: boolean;
  isDemo?: boolean;
  demoGender?: GgDemoGender;
  isOnline?: boolean;
  lastSeen?: string;
  normalizedPhone?: string;
  fullPhone?: string;
  phoneDigitsList?: string[];
  kycVerified?: boolean;
  coverPhotoDataUrl?: string;
  bio?: string;
  age?: number;
  birthday?: string;
  country?: string;
  district?: string;
  roleType?: GgProfileRoleType;
  schoolName?: string;
  workTitle?: string;
  infoVisibility?: GgProfileInfoVisibility;
  profileLocked?: boolean;
  blockedUserIds?: string[];
  workplace?: string;
  education?: string;
  hometown?: string;
}

export type GgConnectionStatus = 'pending' | 'accepted' | 'rejected';

export interface GgConnectionRecord {
  id: string;
  participantIds: string[];
  requesterId: string;
  requesterName: string;
  requesterAvatar?: string;
  receiverId: string;
  receiverName: string;
  receiverAvatar?: string;
  status: GgConnectionStatus;
  respondedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type GgChatMessageType = 'text' | 'image' | 'video' | 'audio' | 'call';

export interface GgChatThread {
  id: string;
  connectionId?: string;
  participantIds: string[];
  participantAId: string;
  participantAName: string;
  participantAAvatar?: string;
  participantBId: string;
  participantBName: string;
  participantBAvatar?: string;
  lastMessageText: string;
  lastMessageType: GgChatMessageType;
  lastSenderId: string;
  unreadCountByUser?: Record<string, number>;
  typingByUser?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface GgChatMessage {
  id: string;
  threadId: string;
  senderId: string;
  receiverId: string;
  senderName: string;
  type: GgChatMessageType;
  text: string;
  mediaUrl?: string;
  mediaType?: MediaResourceType;
  cloudinaryPublicId?: string;
  callMode?: GgCallMode;
  callStatus?: 'missed' | 'ended' | 'declined';
  callDurationSec?: number;
  createdAt: string;
}

export type GgCallMode = 'audio' | 'video';

export type GgCallStatus =
  | 'ringing'
  | 'accepted'
  | 'rejected'
  | 'ended'
  | 'missed'
  | 'busy';

export interface GgCallSdpPayload {
  type: string;
  sdp: string;
}

export interface GgCallIceCandidate {
  id: string;
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  senderId: string;
  createdAt: string;
}

export interface GgCallSession {
  id: string;
  threadId: string;
  connectionId?: string;
  callerId: string;
  callerName: string;
  callerAvatar?: string;
  calleeId: string;
  calleeName: string;
  calleeAvatar?: string;
  mode: GgCallMode;
  status: GgCallStatus;
  offer?: GgCallSdpPayload;
  answer?: GgCallSdpPayload;
  answeredAt?: string;
  endedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type GgStoryMediaType = 'image' | 'video';

export interface GgStory {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  isDemo?: boolean;
  demoGender?: GgDemoGender;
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
  viewedByIds?: string[];
  viewCount?: number;
  createdAt: string;
  expiresAt: string;
}

export type GgFeedPostKind = 'text' | 'photo' | 'reel';
export type GgFeedPostPrivacy = 'public' | 'friends' | 'contacts' | 'only_me';
export type GgReactionType = 'like' | 'love' | 'haha' | 'wow' | 'sad';

export interface GgFeedPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  isDemo?: boolean;
  demoGender?: GgDemoGender;
  kind: GgFeedPostKind;
  text: string;
  privacy?: GgFeedPostPrivacy;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  cloudinaryPublicId?: string;
  mediaWidth?: number;
  mediaHeight?: number;
  mediaBytes?: number;
  mediaDurationSec?: number;
  likedByIds?: string[];
  reactionsByUser?: Record<string, GgReactionType>;
  likesCount?: number;
  commentsCount?: number;
  sharesCount?: number;
  editedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GgFeedComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  kycVerified?: boolean;
  parentCommentId?: string;
  replyToAuthorName?: string;
  text: string;
  createdAt: string;
}

export type GgNotificationType =
  | 'friend_request'
  | 'friend_accepted'
  | 'post_like'
  | 'post_comment';

export interface GgNotification {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  actorAvatar?: string;
  type: GgNotificationType;
  postId?: string;
  postKind?: GgFeedPostKind;
  connectionId?: string;
  previewText?: string;
  read: boolean;
  createdAt: string;
}
