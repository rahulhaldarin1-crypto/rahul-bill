import React, { createContext, useContext } from 'react';

export type AppLanguage = 'en' | 'hi' | 'bn';

export interface AppLanguageOption {
  code: AppLanguage;
  label: string;
  shortLabel: string;
}

export const APP_LANGUAGE_OPTIONS: AppLanguageOption[] = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'hi', label: 'हिंदी', shortLabel: 'हिंदी' },
  { code: 'bn', label: 'বাংলা', shortLabel: 'বাংলা' },
];

const ADMIN_LANGUAGE_STORAGE_KEY = 'gg_admin_language_v1';
const STOREFRONT_LANGUAGE_STORAGE_KEY = 'gg_storefront_language_v1';

export function isValidAppLanguage(val: unknown): val is AppLanguage {
  return val === 'en' || val === 'hi' || val === 'bn';
}

export function getStoredAppLanguage(scope: 'admin' | 'storefront'): AppLanguage {
  try {
    const key =
      scope === 'admin'
        ? ADMIN_LANGUAGE_STORAGE_KEY
        : STOREFRONT_LANGUAGE_STORAGE_KEY;
    const raw = window.localStorage.getItem(key);
    return isValidAppLanguage(raw) ? raw : 'en';
  } catch {
    return 'en';
  }
}

export function setStoredAppLanguage(
  scope: 'admin' | 'storefront',
  lang: AppLanguage
): void {
  try {
    const key =
      scope === 'admin'
        ? ADMIN_LANGUAGE_STORAGE_KEY
        : STOREFRONT_LANGUAGE_STORAGE_KEY;
    window.localStorage.setItem(key, lang);
  } catch {
    // ignore storage restrictions
  }
}

export interface AppTranslations {
  common: {
    back: string;
    close: string;
    clear: string;
    clearAll: string;
    copy: string;
    copied: string;
    saving: string;
    languageLabel: string;
  };
  adminNav: {
    dashboard: string;
    orders: string;
    clients: string;
    productListing: string;
    reports: string;
    settings: string;
    home: string;
    products: string;
    ggMail: string;
    helpChat: string;
    logout: string;
  };
  adminDash: {
    sellerHubManage: string;
    sellerProducts: string;
    addPanelControl: string;
    customerSellerContact: string;
    bangladesh: string;
    subscriptions: string;
    boostController: string;
    pending: string;
    on: string;
    off: string;
    lowStockAlert: string;
    productNeeds: string;
    productsNeed: string;
    restocking: string;
    viewProductListing: string;
    todaysSales: string;
    totalRevenue: string;
    pendingPayments: string;
    netProfit: string;
    visitorAndProductViews: string;
    liveStorefrontTraffic: string;
    dayTracked: string;
    daysTracked: string;
    todaysGuestVisitors: string;
    todaysTotalVisitors: string;
    todaysProductViews: string;
    allTimeTotalVisitors: string;
    totalDailyViewList: string;
    newestFirst: string;
    noDailyVisits: string;
    date: string;
    guest: string;
    totalVisitors: string;
    productViews: string;
    today: string;
    mostViewedProducts: string;
    productsCount: string;
    noProductViews: string;
    views: string;
    businessMenu: string;
    clientsLabel: string;
    productsLabel: string;
    ordersLabel: string;
    menu: {
      newClientTitle: string;
      newClientSub: string;
      quickEntry: string;
      clientListTitle: string;
      clientListSub: string;
      saved: string;
      chatUnread: string;
      sellerHubManageTitle: string;
      sellerHubManageSub: string;
      sellers: string;
      helpChatTitle: string;
      helpChatSub: string;
      unread: string;
      chats: string;
      clientBillTitle: string;
      clientBillSub: string;
      bills: string;
      salesReportTitle: string;
      salesReportSub: string;
      ordersTitle: string;
      ordersSub: string;
      orderExchangesTitle: string;
      orderExchangesSub: string;
      open: string;
      requests: string;
      productListingTitle: string;
      productListingSub: string;
      items: string;
      paymentHistoryTitle: string;
      paymentHistorySub: string;
      due: string;
      allSettled: string;
      deliveryTrackingTitle: string;
      deliveryTrackingSub: string;
      inProgress: string;
      profitLossTitle: string;
      profitLossSub: string;
      settingsTitle: string;
      settingsSub: string;
      viewPanelTitle: string;
      viewPanelSub: string;
      active: string;
      subscriptionsTitle: string;
      subscriptionsSub: string;
      smartOffersMailTitle: string;
      smartOffersMailSub: string;
      top20Mail: string;
      boostControllerTitle: string;
      boostControllerSub: string;
      boosted: string;
      standardFeed: string;
    };
  };
  adminPages: {
    customerOrders: string;
    customerOrdersSub: string;
    orderExchangeHelp: string;
    pending: string;
    confirmed: string;
    settingsBackupTitle: string;
    settingsBackupSub: string;
    readOnlySettingsNotice: string;
    addProduct: string;
    allCategories: string;
    searchProductsPlaceholder: string;
    noProductsYet: string;
    noMatchingProducts: string;
    addFirstProduct: string;
    customersTab: string;
    supportChatReplyTab: string;
    newClientBtn: string;
    searchClientsPlaceholder: string;
    noCustomersYet: string;
    noMatchingCustomers: string;
    addFirstClient: string;
    sellerHubManageSub: string;
    sellerApplicationsTab: string;
    sellerProductsTab: string;
    highlightSeatsTab: string;
    customerStorefrontSellerHub: string;
    allClients: string;
    editProfile: string;
    createBill: string;
  };
  storefront: {
    trackOrder: string;
    downloadApp: string;
    favorites: string;
    savedFavorites: string;
    signIn: string;
    continueShopping: string;
    backToHome: string;
    backToShop: string;
    backToStore: string;
    favoritesEmptyTitle: string;
    favoritesEmptySub: string;
    exploreProducts: string;
    itemSaved: string;
    itemsSaved: string;
    searchPlaceholder: string;
    searchByPhoto: string;
    searchingPhotos: string;
    photoSearchActive: string;
    sort: string;
    category: string;
    gender: string;
    filters: string;
    women: string;
    men: string;
    unisex: string;
    welcome: string;
    orders: string;
    bills: string;
    allOffersAndShop: string;
    discount: string;
    shopping: string;
    specialDiscountsDefault: string;
    limitedTimeOffer: string;
    all: string;
    allCategories: string;
    subCategories: string;
    showing: string;
    product: string;
    products: string;
    smartTypoMatch: string;
    resetFilters: string;
    resetAllFilters: string;
    retryLoadingProducts: string;
    loadProductsError: string;
    noProductsInCatalog: string;
    noProductsMatch: string;
    trendingPicks: string;
    keepExploring: string;
    morePicks: string;
    recentlyViewed: string;
    jumpBackIn: string;
    addToCart: string;
    addToCartShort: string;
    adding: string;
    buyNow: string;
    orderOnWhatsapp: string;
    whatsappOrder: string;
    featured: string;
    video: string;
    photos: string;
    size: string;
    freeDeliveryEligible: string;
    saveToFavorites: string;
    removeFromFavorites: string;
    savedInFavorites: string;
    notAvailable: string;
    sellerHubDisabledNotice: string;
    verifiedSellerStore: string;
    followers: string;
    following: string;
    followStore: string;
    productsBy: string;
    sellerNoProducts: string;
    menu: string;
    sellerHub: string;
    sellerHubDesc: string;
    trackOrderDesc: string;
    helpCenter: string;
    helpCenterDesc: string;
    referEarn: string;
    referEarnDesc: string;
    productCategories: string;
    sortBy: string;
    sortFeatured: string;
    sortPriceAsc: string;
    sortPriceDesc: string;
    sortDiscountDesc: string;
    sortRatingDesc: string;
    allStyles: string;
    womenAndGirls: string;
    unisexAndGifts: string;
    priceRange: string;
    anyPrice: string;
    under: string;
    minimumDiscount: string;
    anyDiscount: string;
    off: string;
    customerRating: string;
    allRatings: string;
    starsAndAbove: string;
    inStockOnly: string;
    done: string;
    home: string;
    categories: string;
    cart: string;
    myOrders: string;
    shareProductTitle: string;
    productLink: string;
    copyLink: string;
    copyLinkAndAll: string;
  };
  customerAccount: {
    cart: string;
    orders: string;
    bills: string;
    signOut: string;
    changePhoto: string;
    uploadPhoto: string;
    removePhoto: string;
    editDeliveryAddress: string;
    addDeliveryAddress: string;
    cancelAddressEdit: string;
    saveAddress: string;
    savedDeliveryAddressTitle: string;
    freeDeliveryPass: string;
    activePass: string;
    verificationPending: string;
    expired: string;
    rejectedReapply: string;
    freeDeliveryPassActive: string;
    backToAccount: string;
    printBill: string;
    downloadPdf: string;
    creatingPdf: string;
  };
  trackOrder: {
    title: string;
    subtitle: string;
    orderIdLabel: string;
    orderIdPlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    trackBtn: string;
    checkingBtn: string;
    notFoundTitle: string;
    notFoundDesc: string;
    customer: string;
    payment: string;
    updated: string;
    orderDate: string;
    lastUpdated: string;
    estDelivery: string;
    cancelled: string;
    timelineTitle: string;
    orderCancelled: string;
    updatedOn: string;
    current: string;
    shipmentTitle: string;
    courierPartner: string;
    trackingId: string;
    courier: string;
    note: string;
    itemsTitle: string;
    qty: string;
    size: string;
  };
}

const EN_TRANSLATIONS: AppTranslations = {
  common: {
    back: 'Back',
    close: 'Close',
    clear: 'Clear',
    clearAll: 'Clear All',
    copy: 'Copy',
    copied: 'Copied',
    saving: 'Saving...',
    languageLabel: 'Language',
  },
  adminNav: {
    dashboard: 'Dashboard',
    orders: 'Orders',
    clients: 'Clients',
    productListing: 'Product Listing',
    reports: 'Reports',
    settings: 'Settings',
    home: 'Home',
    products: 'Products',
    ggMail: 'GG Mail',
    helpChat: 'Help Chat',
    logout: 'Logout',
  },
  adminDash: {
    sellerHubManage: 'Seller Hub Manage',
    sellerProducts: 'Seller Products',
    addPanelControl: 'ADD Panel Control',
    customerSellerContact: 'Customer Seller Contact',
    bangladesh: 'Bangladesh',
    subscriptions: 'Subscriptions',
    boostController: 'Boost Controller',
    pending: 'Pending',
    on: 'ON',
    off: 'OFF',
    lowStockAlert: 'Low stock alert:',
    productNeeds: 'product needs',
    productsNeed: 'products need',
    restocking: 'restocking.',
    viewProductListing: 'View Product Listing',
    todaysSales: "Today's Sales",
    totalRevenue: 'Total Revenue',
    pendingPayments: 'Pending Payments',
    netProfit: 'Net Profit',
    visitorAndProductViews: 'Visitor & Product Views',
    liveStorefrontTraffic: 'Live storefront traffic & product engagement',
    dayTracked: 'Day Tracked',
    daysTracked: 'Days Tracked',
    todaysGuestVisitors: "Today's Guest Visitors",
    todaysTotalVisitors: "Today's Total Visitors",
    todaysProductViews: "Today's Product Views",
    allTimeTotalVisitors: 'All-Time Total Visitors',
    totalDailyViewList: 'Total Daily View List',
    newestFirst: 'Newest First',
    noDailyVisits:
      'No daily storefront visits recorded yet. Visits will appear here automatically.',
    date: 'Date',
    guest: 'Guest',
    totalVisitors: 'Total Visitors',
    productViews: 'Product Views',
    today: 'Today',
    mostViewedProducts: 'Most Viewed Products',
    productsCount: 'Products',
    noProductViews:
      'No product views recorded yet. Product modal views will rank here automatically.',
    views: 'views',
    businessMenu: 'Business Menu',
    clientsLabel: 'Clients',
    productsLabel: 'Products',
    ordersLabel: 'Orders',
    menu: {
      newClientTitle: 'New Client',
      newClientSub: 'Add customer profile, WhatsApp & delivery address',
      quickEntry: 'Quick Entry',
      clientListTitle: 'Client List & Support',
      clientListSub:
        'Search customers, order history & live Help Center Support Chat Reply',
      saved: 'Saved',
      chatUnread: 'Chat Unread',
      sellerHubManageTitle: 'Seller Hub Manage',
      sellerHubManageSub:
        'Approve/reject/suspend sellers, manage credentials, KYC/bank docs & seller products',
      sellers: 'Sellers',
      helpChatTitle: 'Help Chat',
      helpChatSub: 'Live customer support chat inbox synced with Help Center',
      unread: 'Unread',
      chats: 'Chats',
      clientBillTitle: 'Client Bill',
      clientBillSub: 'Auto invoices, PDF download & WhatsApp share',
      bills: 'Bills',
      salesReportTitle: 'Sales Report',
      salesReportSub: 'Daily, weekly, monthly & yearly analytics charts',
      ordersTitle: 'Orders',
      ordersSub:
        'Review COD & UPI orders, payment screenshots & confirm to generate bills',
      orderExchangesTitle: 'Order Exchange & Help',
      orderExchangesSub:
        'Review 8-day exchange photos, customer WhatsApp numbers & help tickets',
      open: 'Open',
      requests: 'Requests',
      productListingTitle: 'Product Listing',
      productListingSub:
        'Add & edit listed products with multiple compressed photos & categories',
      items: 'Items',
      paymentHistoryTitle: 'Payment History',
      paymentHistorySub: 'Track paid bills, pending dues & UPI/Cash logs',
      due: 'Due',
      allSettled: 'All Settled',
      deliveryTrackingTitle: 'Delivery Tracking',
      deliveryTrackingSub: 'Manage courier AWB & update order statuses',
      inProgress: 'In Progress',
      profitLossTitle: 'Profit & Loss',
      profitLossSub: 'Product margins, expenses & monthly net profit',
      settingsTitle: 'Settings',
      settingsSub: 'Logo, background photo, business details & backup',
      viewPanelTitle: 'View Panel Control',
      viewPanelSub:
        'Manage top advertisement banner, discount offers & shopping showcase',
      active: 'Active',
      subscriptionsTitle: 'Subscriptions (₹99 Pass)',
      subscriptionsSub:
        'Verify online ₹99 payment proofs & manage 28-day Free Delivery subscribers',
      smartOffersMailTitle: 'Smart Offers Mail',
      smartOffersMailSub:
        'Target top-ordering & interested category shoppers with custom offer emails',
      top20Mail: 'Top 20 Mail',
      boostControllerTitle: 'Boost Controller',
      boostControllerSub:
        'Control 1%–100% product boost power, review seller boost payments & durations',
      boosted: 'Boosted',
      standardFeed: 'Standard Feed',
    },
  },
  adminPages: {
    customerOrders: 'Customer Orders',
    customerOrdersSub:
      'Review incoming COD & UPI orders, inspect screenshots, and confirm to auto-generate bills.',
    orderExchangeHelp: 'Order Exchange & Help',
    pending: 'Pending',
    confirmed: 'Confirmed',
    settingsBackupTitle: 'Settings & Backup',
    settingsBackupSub:
      'Customize branding, invoice defaults, UPI/bank details, currency, and backup/restore.',
    readOnlySettingsNotice:
      'Read-Only Access: You can view settings, but editing, uploading, or restoring backups is disabled for your account.',
    addProduct: 'Add Product',
    allCategories: 'All Categories',
    searchProductsPlaceholder: 'Search products, number, size, or color...',
    noProductsYet: 'No products in catalog yet',
    noMatchingProducts: 'No matching products',
    addFirstProduct: 'Add First Product',
    customersTab: 'Customers',
    supportChatReplyTab: 'Support Chat Reply',
    newClientBtn: 'New Client',
    searchClientsPlaceholder:
      'Search customers by name, email, mobile, city, or PIN...',
    noCustomersYet: 'No customers added yet',
    noMatchingCustomers: 'No matching customers found',
    addFirstClient: 'Add First Client',
    sellerHubManageSub:
      'Inspect KYC & bank payout documents, approve or suspend seller accounts, and approve seller-listed products.',
    sellerApplicationsTab: 'Seller Applications',
    sellerProductsTab: 'Seller Products',
    highlightSeatsTab: 'Highlight & Offer Seats',
    customerStorefrontSellerHub: 'Customer Storefront Seller Hub',
    allClients: 'All Clients',
    editProfile: 'Edit Profile',
    createBill: 'Create Bill',
  },
  storefront: {
    trackOrder: 'Track Order',
    downloadApp: 'Download App',
    favorites: 'Favorites',
    savedFavorites: 'Saved Favorites',
    signIn: 'Sign in or create account',
    continueShopping: 'Continue Shopping',
    backToHome: 'Back to home',
    backToShop: 'Back to Shop',
    backToStore: 'Back to Store',
    favoritesEmptyTitle: 'Your Favorites list is empty',
    favoritesEmptySub:
      'Tap the heart icon on any product to save items here for quick access later.',
    exploreProducts: 'Explore Products',
    itemSaved: 'item saved',
    itemsSaved: 'items saved',
    searchPlaceholder: 'Search by Keyword, Product ID or Photo',
    searchByPhoto: 'Search by Photo',
    searchingPhotos: 'Searching matching products...',
    photoSearchActive: 'Photo Search Active',
    sort: 'Sort',
    category: 'Category',
    gender: 'Gender',
    filters: 'Filters',
    women: 'Women',
    men: 'Men',
    unisex: 'Unisex',
    welcome: 'Welcome,',
    orders: 'Orders',
    bills: 'Bills',
    allOffersAndShop: 'All Offers & Shop',
    discount: 'Discount',
    shopping: 'Shopping',
    specialDiscountsDefault: 'Special Discounts & Offers',
    limitedTimeOffer: 'Limited time offer',
    all: 'All',
    allCategories: 'All Categories',
    subCategories: 'Sub-Categories',
    showing: 'Showing',
    product: 'product',
    products: 'products',
    smartTypoMatch: 'Smart typo match active',
    resetFilters: 'Reset Filters',
    resetAllFilters: 'Reset All Filters',
    retryLoadingProducts: 'Retry Loading Products',
    loadProductsError:
      'Could not load products right now. Please check your connection and try again.',
    noProductsInCatalog: 'No products are currently available in the catalog.',
    noProductsMatch: 'No products match your current search or filter selection.',
    trendingPicks: 'Trending / Picks for You',
    keepExploring: 'Keep exploring top picks',
    morePicks: 'More picks you may like',
    recentlyViewed: 'Recently Viewed',
    jumpBackIn: 'Jump back in',
    addToCart: 'Add to Cart',
    addToCartShort: '+ Add to Cart',
    adding: 'Adding...',
    buyNow: 'Buy Now',
    orderOnWhatsapp: 'Order on WhatsApp',
    whatsappOrder: 'WhatsApp Order',
    featured: 'Featured',
    video: 'Video',
    photos: 'photos',
    size: 'Size',
    freeDeliveryEligible: 'Free Delivery Eligible',
    saveToFavorites: 'Save to Favorites',
    removeFromFavorites: 'Remove from Favorites',
    savedInFavorites: 'Saved in Favorites',
    notAvailable: 'Not Available',
    sellerHubDisabledNotice:
      'Seller Hub is currently not available. Please check back later or return to the store.',
    verifiedSellerStore: 'Verified Seller Store',
    followers: 'Followers',
    following: 'Following',
    followStore: 'Follow Store',
    productsBy: 'Products by',
    sellerNoProducts: 'This seller currently has no live approved products listed.',
    menu: 'Menu',
    sellerHub: 'Seller Hub',
    sellerHubDesc: 'Become a seller or manage your storefront products',
    trackOrderDesc: 'Check live order status, courier & tracking ID',
    helpCenter: 'Help Center',
    helpCenterDesc: 'Chat with customer support & track inquiries',
    referEarn: 'Refer & Earn',
    referEarnDesc: 'Share your personal referral code and earn rewards',
    productCategories: 'Product Categories',
    sortBy: 'Sort By',
    sortFeatured: 'For You · Smart Mix',
    sortPriceAsc: 'Price: Low to High',
    sortPriceDesc: 'Price: High to Low',
    sortDiscountDesc: 'Highest Discount',
    sortRatingDesc: 'Customer Rating',
    allStyles: 'All Styles',
    womenAndGirls: 'Women & Girls',
    unisexAndGifts: 'Unisex & Gifts',
    priceRange: 'Price Range',
    anyPrice: 'Any Price',
    under: 'Under',
    minimumDiscount: 'Minimum Discount',
    anyDiscount: 'Any Discount',
    off: 'OFF',
    customerRating: 'Customer Rating',
    allRatings: 'All Ratings',
    starsAndAbove: '★ & above',
    inStockOnly: 'In Stock Items Only',
    done: 'Done',
    home: 'Home',
    categories: 'Categories',
    cart: 'Cart',
    myOrders: 'My Orders',
    shareProductTitle: 'Share Product & Images',
    productLink: 'Product Link',
    copyLink: 'Copy Link',
    copyLinkAndAll: 'Copy Link & All',
  },
  customerAccount: {
    cart: 'Cart',
    orders: 'Orders',
    bills: 'Bills',
    signOut: 'Sign Out',
    changePhoto: 'Change Photo',
    uploadPhoto: 'Upload Photo',
    removePhoto: 'Remove Photo',
    editDeliveryAddress: 'Edit Delivery Address',
    addDeliveryAddress: 'Add Delivery Address',
    cancelAddressEdit: 'Cancel Address Edit',
    saveAddress: 'Save Address',
    savedDeliveryAddressTitle: 'Saved Delivery Address (for Faster Checkout)',
    freeDeliveryPass: 'Free Delivery Pass',
    activePass: 'Active Pass',
    verificationPending: 'Verification Pending',
    expired: 'Expired',
    rejectedReapply: 'Rejected — Re-apply',
    freeDeliveryPassActive: 'Free Delivery Pass Active!',
    backToAccount: 'Back to Account',
    printBill: 'Print Bill',
    downloadPdf: 'Download PDF',
    creatingPdf: 'Creating PDF...',
  },
  trackOrder: {
    title: 'Track Your Order',
    subtitle: 'Enter your Order ID and/or checkout phone number',
    orderIdLabel: 'Order ID',
    orderIdPlaceholder: 'e.g. ORD-001',
    phoneLabel: 'Phone Number',
    phonePlaceholder: 'e.g. 9876543210',
    trackBtn: 'Track Order',
    checkingBtn: 'Checking Order...',
    notFoundTitle: 'Order not found',
    notFoundDesc:
      "We couldn't find a matching order. Please double-check your Order ID (like ORD-001) or the phone number used while placing the order.",
    customer: 'Customer:',
    payment: 'Payment:',
    updated: 'Updated:',
    orderDate: 'Order Date',
    lastUpdated: 'Last Updated',
    estDelivery: 'Est. Delivery',
    cancelled: 'Cancelled',
    timelineTitle: 'Order Status Timeline',
    orderCancelled: 'Order Cancelled',
    updatedOn: 'Updated on',
    current: '(Current)',
    shipmentTitle: 'Shipment & Dispatch Details',
    courierPartner: 'Courier Partner',
    trackingId: 'Tracking ID',
    courier: 'Courier',
    note: 'Note:',
    itemsTitle: 'Items',
    qty: 'Qty:',
    size: 'Size:',
  },
};

const HI_TRANSLATIONS: AppTranslations = {
  common: {
    back: 'वापस',
    close: 'बंद करें',
    clear: 'साफ़ करें',
    clearAll: 'सभी हटाएं',
    copy: 'कॉपी',
    copied: 'कॉपी हुआ',
    saving: 'सेव हो रहा है...',
    languageLabel: 'भाषा',
  },
  adminNav: {
    dashboard: 'डैशबोर्ड',
    orders: 'ऑर्डर',
    clients: 'ग्राहक',
    productListing: 'प्रोडक्ट लिस्टिंग',
    reports: 'रिपोर्ट्स',
    settings: 'सेटिंग्स',
    home: 'होम',
    products: 'प्रोडक्ट्स',
    ggMail: 'GG मेल',
    helpChat: 'हेल्प चैट',
    logout: 'लॉगआउट',
  },
  adminDash: {
    sellerHubManage: 'सेलर हब मैनेज',
    sellerProducts: 'सेलर प्रोडक्ट्स',
    addPanelControl: 'ADD पैनल कंट्रोल',
    customerSellerContact: 'कस्टमर सेलर संपर्क',
    bangladesh: 'बांग्लादेश',
    subscriptions: 'सब्सक्रिप्शन',
    boostController: 'बूस्ट कंट्रोलर',
    pending: 'लंबित',
    on: 'चालू',
    off: 'बंद',
    lowStockAlert: 'कम स्टॉक अलर्ट:',
    productNeeds: 'प्रोडक्ट को',
    productsNeed: 'प्रोडक्ट्स को',
    restocking: 'रीस्टॉक की आवश्यकता है।',
    viewProductListing: 'प्रोडक्ट लिस्टिंग देखें',
    todaysSales: 'आज की बिक्री',
    totalRevenue: 'कुल आय',
    pendingPayments: 'बकाया भुगतान',
    netProfit: 'शुद्ध लाभ',
    visitorAndProductViews: 'विज़िटर और प्रोडक्ट व्यूज़',
    liveStorefrontTraffic: 'लाइव स्टोरफ्रंट ट्रैफ़िक और प्रोडक्ट व्यू डेटा',
    dayTracked: 'दिन ट्रैक किया गया',
    daysTracked: 'दिन ट्रैक किए गए',
    todaysGuestVisitors: 'आज के गेस्ट विज़िटर',
    todaysTotalVisitors: 'आज के कुल विज़िटर',
    todaysProductViews: 'आज के प्रोडक्ट व्यू',
    allTimeTotalVisitors: 'कुल विज़िटर (सभी समय)',
    totalDailyViewList: 'दैनिक व्यू सूची',
    newestFirst: 'नवीनतम पहले',
    noDailyVisits: 'अभी तक कोई दैनिक विज़िट दर्ज नहीं हुई है।',
    date: 'तारीख',
    guest: 'गेस्ट',
    totalVisitors: 'कुल विज़िटर',
    productViews: 'प्रोडक्ट व्यू',
    today: 'आज',
    mostViewedProducts: 'सबसे अधिक देखे गए प्रोडक्ट्स',
    productsCount: 'प्रोडक्ट्स',
    noProductViews: 'अभी तक कोई प्रोडक्ट व्यू दर्ज नहीं हुआ है।',
    views: 'व्यूज़',
    businessMenu: 'बिज़नेस मेनू',
    clientsLabel: 'ग्राहक',
    productsLabel: 'प्रोडक्ट्स',
    ordersLabel: 'ऑर्डर',
    menu: {
      newClientTitle: 'नया ग्राहक',
      newClientSub: 'ग्राहक प्रोफ़ाइल, व्हाट्सएप और डिलीवरी पता जोड़ें',
      quickEntry: 'त्वरित एंट्री',
      clientListTitle: 'ग्राहक सूची और सहायता',
      clientListSub: 'ग्राहक खोजें, ऑर्डर इतिहास और लाइव हेल्प चैट उत्तर',
      saved: 'सहेजे गए',
      chatUnread: 'अपठित चैट',
      sellerHubManageTitle: 'सेलर हब मैनेज',
      sellerHubManageSub:
        'सेलर्स को मंज़ूरी/अस्वीकार/निलंबित करें, KYC और सेलर प्रोडक्ट्स प्रबंधित करें',
      sellers: 'सेलर्स',
      helpChatTitle: 'हेल्प चैट',
      helpChatSub: 'हेल्प सेंटर से सिंक लाइव कस्टमर सपोर्ट इनबॉक्स',
      unread: 'अपठित',
      chats: 'चैट्स',
      clientBillTitle: 'ग्राहक बिल',
      clientBillSub: 'ऑटो इनवॉइस, PDF डाउनलोड और व्हाट्सएप शेयर',
      bills: 'बिल्स',
      salesReportTitle: 'बिक्री रिपोर्ट',
      salesReportSub: 'दैनिक, साप्ताहिक, मासिक और वार्षिक विश्लेषण चार्ट',
      ordersTitle: 'ऑर्डर',
      ordersSub:
        'COD व UPI ऑर्डर और पेमेंट स्क्रीनशॉट देखें और बिल बनाने की पुष्टि करें',
      orderExchangesTitle: 'ऑर्डर एक्सचेंज और सहायता',
      orderExchangesSub:
        '8-दिन की एक्सचेंज फ़ोटो, व्हाट्सएप नंबर और सहायता टिकट देखें',
      open: 'खुले',
      requests: 'अनुरोध',
      productListingTitle: 'प्रोडक्ट लिस्टिंग',
      productListingSub: 'फ़ोटो और श्रेणियों के साथ प्रोडक्ट्स जोड़ें और संपादित करें',
      items: 'आइटम',
      paymentHistoryTitle: 'भुगतान इतिहास',
      paymentHistorySub: 'भुगतान किए गए बिल, बकाया और UPI/नकद लॉग ट्रैक करें',
      due: 'बकाया',
      allSettled: 'सभी चुकता',
      deliveryTrackingTitle: 'डिलीवरी ट्रैकिंग',
      deliveryTrackingSub: 'कूरियर AWB और ऑर्डर स्टेटस अपडेट करें',
      inProgress: 'प्रगति पर',
      profitLossTitle: 'लाभ और हानि',
      profitLossSub: 'प्रोडक्ट मार्जिन, खर्च और मासिक शुद्ध लाभ',
      settingsTitle: 'सेटिंग्स',
      settingsSub: 'लोगो, बैकग्राउंड फ़ोटो, व्यवसाय विवरण और बैकअप',
      viewPanelTitle: 'व्यू पैनल कंट्रोल',
      viewPanelSub: 'शीर्ष विज्ञापन बैनर, डिस्काउंट ऑफ़र और शॉपिंग शोकेस प्रबंधित करें',
      active: 'सक्रिय',
      subscriptionsTitle: 'सब्सक्रिप्शन (₹99 पास)',
      subscriptionsSub:
        'ऑनलाइन ₹99 भुगतान सत्यापित करें और 28-दिन फ्री डिलीवरी पास प्रबंधित करें',
      smartOffersMailTitle: 'स्मार्ट ऑफ़र मेल',
      smartOffersMailSub: 'शीर्ष ग्राहकों को कस्टम ऑफ़र ईमेल भेजें',
      top20Mail: 'टॉप 20 मेल',
      boostControllerTitle: 'बूस्ट कंट्रोलर',
      boostControllerSub:
        '1%–100% प्रोडक्ट बूस्ट पावर, सेलर बूस्ट भुगतान और अवधि नियंत्रित करें',
      boosted: 'बूस्टेड',
      standardFeed: 'सामान्य फ़ीड',
    },
  },
  adminPages: {
    customerOrders: 'ग्राहक ऑर्डर',
    customerOrdersSub:
      'आने वाले COD और UPI ऑर्डर देखें, स्क्रीनशॉट जांचें और बिल बनाने की पुष्टि करें।',
    orderExchangeHelp: 'ऑर्डर एक्सचेंज और सहायता',
    pending: 'लंबित',
    confirmed: 'पुष्ट',
    settingsBackupTitle: 'सेटिंग्स और बैकअप',
    settingsBackupSub:
      'ब्रांडिंग, इनवॉइस डिफ़ॉल्ट, UPI/बैंक विवरण, मुद्रा और बैकअप/रीस्टोर प्रबंधित करें।',
    readOnlySettingsNotice:
      'केवल देखने की अनुमति: आप सेटिंग्स देख सकते हैं, लेकिन बदलाव या बैकअप रीस्टोर अक्षम है।',
    addProduct: 'प्रोडक्ट जोड़ें',
    allCategories: 'सभी श्रेणियां',
    searchProductsPlaceholder: 'प्रोडक्ट, नंबर, साइज या रंग खोजें...',
    noProductsYet: 'कैटलॉग में अभी कोई प्रोडक्ट नहीं है',
    noMatchingProducts: 'कोई मेल खाने वाला प्रोडक्ट नहीं मिला',
    addFirstProduct: 'पहला प्रोडक्ट जोड़ें',
    customersTab: 'ग्राहक',
    supportChatReplyTab: 'सपोर्ट चैट उत्तर',
    newClientBtn: 'नया ग्राहक',
    searchClientsPlaceholder: 'नाम, ईमेल, मोबाइल, शहर या पिन से खोजें...',
    noCustomersYet: 'अभी कोई ग्राहक नहीं जोड़ा गया',
    noMatchingCustomers: 'कोई मेल खाने वाला ग्राहक नहीं मिला',
    addFirstClient: 'पहला ग्राहक जोड़ें',
    sellerHubManageSub:
      'KYC व बैंक दस्तावेज़ जांचें, सेलर खातों को मंज़ूरी/निलंबित करें और सेलर प्रोडक्ट्स स्वीकृत करें।',
    sellerApplicationsTab: 'सेलर आवेदन',
    sellerProductsTab: 'सेलर प्रोडक्ट्स',
    highlightSeatsTab: 'हाइलाइट और ऑफ़र सीट्स',
    customerStorefrontSellerHub: 'कस्टमर स्टोरफ्रंट सेलर हब',
    allClients: 'सभी ग्राहक',
    editProfile: 'प्रोफ़ाइल संपादित करें',
    createBill: 'बिल बनाएं',
  },
  storefront: {
    trackOrder: 'ऑर्डर ट्रैक करें',
    downloadApp: 'ऐप डाउनलोड करें',
    favorites: 'पसंदीदा',
    savedFavorites: 'पसंदीदा आइटम',
    signIn: 'साइन इन या नया खाता बनाएं',
    continueShopping: 'शॉपिंग जारी रखें',
    backToHome: 'होम पर वापस जाएं',
    backToShop: 'शॉप पर वापस',
    backToStore: 'स्टोर पर वापस',
    favoritesEmptyTitle: 'आपकी पसंदीदा सूची खाली है',
    favoritesEmptySub: 'किसी भी प्रोडक्ट पर दिल के आइकन पर टैप करके यहाँ सेव करें।',
    exploreProducts: 'प्रोडक्ट्स देखें',
    itemSaved: 'आइटम सेव',
    itemsSaved: 'आइटम सेव',
    searchPlaceholder: 'कीवर्ड, प्रोडक्ट ID या फ़ोटो से खोजें',
    searchByPhoto: 'फ़ोटो से खोजें',
    searchingPhotos: 'मिलते-जुलते प्रोडक्ट खोजे जा रहे हैं...',
    photoSearchActive: 'फ़ोटो खोज सक्रिय',
    sort: 'सॉर्ट',
    category: 'श्रेणी',
    gender: 'जेंडर',
    filters: 'फ़िल्टर',
    women: 'महिलाएं',
    men: 'पुरुष',
    unisex: 'यूनिसेक्स',
    welcome: 'स्वागत है,',
    orders: 'ऑर्डर',
    bills: 'बिल्स',
    allOffersAndShop: 'सभी ऑफ़र और शॉप',
    discount: 'डिस्काउंट',
    shopping: 'शॉपिंग',
    specialDiscountsDefault: 'विशेष छूट और ऑफ़र',
    limitedTimeOffer: 'सीमित समय का ऑफ़र',
    all: 'सभी',
    allCategories: 'सभी श्रेणियां',
    subCategories: 'उप-श्रेणियां',
    showing: 'दिखा रहा है',
    product: 'प्रोडक्ट',
    products: 'प्रोडक्ट्स',
    smartTypoMatch: 'स्मार्ट टाइपिंग मिलान सक्रिय',
    resetFilters: 'फ़िल्टर रीसेट करें',
    resetAllFilters: 'सभी फ़िल्टर रीसेट करें',
    retryLoadingProducts: 'फिर से लोड करें',
    loadProductsError:
      'अभी प्रोडक्ट लोड नहीं हो सके। कृपया अपना इंटरनेट जांचें और फिर प्रयास करें।',
    noProductsInCatalog: 'कैटलॉग में अभी कोई प्रोडक्ट उपलब्ध नहीं है।',
    noProductsMatch: 'आपकी वर्तमान खोज या फ़िल्टर से कोई प्रोडक्ट मेल नहीं खाता।',
    trendingPicks: 'ट्रेंडिंग / आपके लिए ख़ास',
    keepExploring: 'शीर्ष प्रोडक्ट्स देखते रहें',
    morePicks: 'आपके लिए और सुझाव',
    recentlyViewed: 'हाल ही में देखे गए',
    jumpBackIn: 'फिर से देखें',
    addToCart: 'कार्ट में जोड़ें',
    addToCartShort: '+ कार्ट में जोड़ें',
    adding: 'जोड़ रहे हैं...',
    buyNow: 'अभी खरीदें',
    orderOnWhatsapp: 'व्हाट्सएप पर ऑर्डर करें',
    whatsappOrder: 'व्हाट्सएप ऑर्डर',
    featured: 'फ़ीचर्ड',
    video: 'वीडियो',
    photos: 'फ़ोटो',
    size: 'साइज',
    freeDeliveryEligible: 'फ्री डिलीवरी योग्य',
    saveToFavorites: 'पसंदीदा में सेव करें',
    removeFromFavorites: 'पसंदीदा से हटाएं',
    savedInFavorites: 'पसंदीदा में सेव',
    notAvailable: 'उपलब्ध नहीं है',
    sellerHubDisabledNotice:
      'सेलर हब अभी उपलब्ध नहीं है। कृपया बाद में देखें या स्टोर पर वापस जाएं।',
    verifiedSellerStore: 'सत्यापित सेलर स्टोर',
    followers: 'फ़ॉलोअर्स',
    following: 'फ़ॉलो कर रहे हैं',
    followStore: 'स्टोर फ़ॉलो करें',
    productsBy: 'प्रोडक्ट्स —',
    sellerNoProducts: 'इस सेलर के पास अभी कोई लाइव स्वीकृत प्रोडक्ट नहीं है।',
    menu: 'मेनू',
    sellerHub: 'सेलर हब',
    sellerHubDesc: 'सेलर बनें या अपने स्टोर के प्रोडक्ट्स प्रबंधित करें',
    trackOrderDesc: 'लाइव ऑर्डर स्टेटस, कूरियर और ट्रैकिंग ID देखें',
    helpCenter: 'हेल्प सेंटर',
    helpCenterDesc: 'कस्टमर सपोर्ट से चैट करें और सहायता पाएं',
    referEarn: 'रेफ़र करें और कमाएं',
    referEarnDesc: 'अपना रेफ़रल कोड साझा करें और इनाम पाएं',
    productCategories: 'प्रोडक्ट श्रेणियां',
    sortBy: 'इसके अनुसार क्रमबद्ध करें',
    sortFeatured: 'आपके लिए · स्मार्ट मिक्स',
    sortPriceAsc: 'कीमत: कम से ज़्यादा',
    sortPriceDesc: 'कीमत: ज़्यादा से कम',
    sortDiscountDesc: 'सबसे ज़्यादा छूट',
    sortRatingDesc: 'ग्राहक रेटिंग',
    allStyles: 'सभी स्टाइल',
    womenAndGirls: 'महिलाएं और लड़कियां',
    unisexAndGifts: 'यूनिसेक्स और गिफ्ट्स',
    priceRange: 'कीमत सीमा',
    anyPrice: 'कोई भी कीमत',
    under: 'से कम',
    minimumDiscount: 'न्यूनतम छूट',
    anyDiscount: 'कोई भी छूट',
    off: 'छूट',
    customerRating: 'ग्राहक रेटिंग',
    allRatings: 'सभी रेटिंग',
    starsAndAbove: '★ और ऊपर',
    inStockOnly: 'केवल स्टॉक में उपलब्ध आइटम',
    done: 'हो गया',
    home: 'होम',
    categories: 'श्रेणियां',
    cart: 'कार्ट',
    myOrders: 'मेरे ऑर्डर',
    shareProductTitle: 'प्रोडक्ट और इमेज साझा करें',
    productLink: 'प्रोडक्ट लिंक',
    copyLink: 'लिंक कॉपी करें',
    copyLinkAndAll: 'लिंक और सभी कॉपी करें',
  },
  customerAccount: {
    cart: 'कार्ट',
    orders: 'ऑर्डर',
    bills: 'बिल्स',
    signOut: 'साइन आउट',
    changePhoto: 'फ़ोटो बदलें',
    uploadPhoto: 'फ़ोटो अपलोड करें',
    removePhoto: 'फ़ोटो हटाएं',
    editDeliveryAddress: 'डिलीवरी पता बदलें',
    addDeliveryAddress: 'डिलीवरी पता जोड़ें',
    cancelAddressEdit: 'संपादन रद्द करें',
    saveAddress: 'पता सेव करें',
    savedDeliveryAddressTitle: 'सहेजा गया डिलीवरी पता (तेज़ चेकआउट के लिए)',
    freeDeliveryPass: 'फ्री डिलीवरी पास',
    activePass: 'सक्रिय पास',
    verificationPending: 'सत्यापन लंबित',
    expired: 'समाप्त',
    rejectedReapply: 'अस्वीकृत — पुनः आवेदन करें',
    freeDeliveryPassActive: 'फ्री डिलीवरी पास सक्रिय है!',
    backToAccount: 'खाते पर वापस',
    printBill: 'बिल प्रिंट करें',
    downloadPdf: 'PDF डाउनलोड करें',
    creatingPdf: 'PDF बन रही है...',
  },
  trackOrder: {
    title: 'अपना ऑर्डर ट्रैक करें',
    subtitle: 'अपना ऑर्डर ID और/या चेकआउट फ़ोन नंबर दर्ज करें',
    orderIdLabel: 'ऑर्डर ID',
    orderIdPlaceholder: 'जैसे ORD-001',
    phoneLabel: 'फ़ोन नंबर',
    phonePlaceholder: 'जैसे 9876543210',
    trackBtn: 'ऑर्डर ट्रैक करें',
    checkingBtn: 'जांच हो रही है...',
    notFoundTitle: 'ऑर्डर नहीं मिला',
    notFoundDesc:
      'कोई मेल खाने वाला ऑर्डर नहीं मिला। कृपया अपना ऑर्डर ID (जैसे ORD-001) या ऑर्डर वाला फ़ोन नंबर दोबारा जांचें।',
    customer: 'ग्राहक:',
    payment: 'भुगतान:',
    updated: 'अपडेट:',
    orderDate: 'ऑर्डर तिथि',
    lastUpdated: 'अंतिम अपडेट',
    estDelivery: 'अनुमानित डिलीवरी',
    cancelled: 'रद्द',
    timelineTitle: 'ऑर्डर स्टेटस टाइमलाइन',
    orderCancelled: 'ऑर्डर रद्द',
    updatedOn: 'अपडेट तिथि',
    current: '(वर्तमान)',
    shipmentTitle: 'शिपमेंट और डिस्पैच विवरण',
    courierPartner: 'कूरियर पार्टनर',
    trackingId: 'ट्रैकिंग ID',
    courier: 'कूरियर',
    note: 'नोट:',
    itemsTitle: 'आइटम',
    qty: 'मात्रा:',
    size: 'साइज:',
  },
};

const BN_TRANSLATIONS: AppTranslations = {
  common: {
    back: 'ফিরে যান',
    close: 'বন্ধ করুন',
    clear: 'মুছুন',
    clearAll: 'সব মুছুন',
    copy: 'কপি',
    copied: 'কপি হয়েছে',
    saving: 'সেভ হচ্ছে...',
    languageLabel: 'ভাষা',
  },
  adminNav: {
    dashboard: 'ড্যাশবোর্ড',
    orders: 'অর্ডার',
    clients: 'গ্রাহক',
    productListing: 'প্রোডাক্ট লিস্টিং',
    reports: 'রিপোর্টস',
    settings: 'সেটিংস',
    home: 'হোম',
    products: 'প্রোডাক্টস',
    ggMail: 'GG মেইল',
    helpChat: 'হেল্প চ্যাট',
    logout: 'লগআউট',
  },
  adminDash: {
    sellerHubManage: 'সেলার হাব ম্যানেজ',
    sellerProducts: 'সেলার প্রোডাক্টস',
    addPanelControl: 'ADD প্যানেল কন্ট্রোল',
    customerSellerContact: 'কাস্টমার সেলার যোগাযোগ',
    bangladesh: 'বাংলাদেশ',
    subscriptions: 'সাবস্ক্রিপশন',
    boostController: 'বুস্ট কন্ট্রোলার',
    pending: 'অপেক্ষমাণ',
    on: 'চালু',
    off: 'বন্ধ',
    lowStockAlert: 'কম স্টক সতর্কতা:',
    productNeeds: 'টি প্রোডাক্টের',
    productsNeed: 'টি প্রোডাক্টের',
    restocking: 'স্টক বাড়ানো প্রয়োজন।',
    viewProductListing: 'প্রোডাক্ট লিস্টিং দেখুন',
    todaysSales: 'আজকের বিক্রি',
    totalRevenue: 'মোট আয়',
    pendingPayments: 'বাকি পেমেন্ট',
    netProfit: 'নিট লাভ',
    visitorAndProductViews: 'ভিজিটর ও প্রোডাক্ট ভিউ',
    liveStorefrontTraffic: 'লাইভ স্টোরফ্রন্ট ট্র্যাফিক ও প্রোডাক্ট এনগেজমেন্ট',
    dayTracked: 'দিন ট্র্যাকড',
    daysTracked: 'দিন ট্র্যাকড',
    todaysGuestVisitors: 'আজকের গেস্ট ভিজিটর',
    todaysTotalVisitors: 'আজকের মোট ভিজিটর',
    todaysProductViews: 'আজকের প্রোডাক্ট ভিউ',
    allTimeTotalVisitors: 'সর্বমোট ভিজিটর',
    totalDailyViewList: 'দৈনিক ভিউ তালিকা',
    newestFirst: 'নতুন আগে',
    noDailyVisits: 'এখনও কোনো দৈনিক ভিজিট রেকর্ড হয়নি।',
    date: 'তারিখ',
    guest: 'গেস্ট',
    totalVisitors: 'মোট ভিজিটর',
    productViews: 'প্রোডাক্ট ভিউ',
    today: 'আজ',
    mostViewedProducts: 'সর্বাধিক দেখা প্রোডাক্টস',
    productsCount: 'প্রোডাক্টস',
    noProductViews: 'এখনও কোনো প্রোডাক্ট ভিউ রেকর্ড হয়নি।',
    views: 'ভিউ',
    businessMenu: 'বিজনেস মেনু',
    clientsLabel: 'গ্রাহক',
    productsLabel: 'প্রোডাক্টস',
    ordersLabel: 'অর্ডার',
    menu: {
      newClientTitle: 'নতুন গ্রাহক',
      newClientSub: 'গ্রাহকের প্রোফাইল, হোয়াটসঅ্যাপ ও ডেলিভারি ঠিকানা যোগ করুন',
      quickEntry: 'দ্রুত এন্ট্রি',
      clientListTitle: 'গ্রাহক তালিকা ও সাপোর্ট',
      clientListSub: 'গ্রাহক খুঁজুন, অর্ডার ইতিহাস ও লাইভ হেল্প চ্যাট উত্তর',
      saved: 'সেভড',
      chatUnread: 'অপঠিত চ্যাট',
      sellerHubManageTitle: 'সেলার হাব ম্যানেজ',
      sellerHubManageSub:
        'সেলার অনুমোদন/বাতিল/সাসপেন্ড, KYC ও সেলার প্রোডাক্ট পরিচালনা করুন',
      sellers: 'সেলার',
      helpChatTitle: 'হেল্প চ্যাট',
      helpChatSub: 'হেল্প সেন্টারের সাথে যুক্ত লাইভ কাস্টমার সাপোর্ট ইনবক্স',
      unread: 'অপঠিত',
      chats: 'চ্যাট',
      clientBillTitle: 'ক্লায়েন্ট বিল',
      clientBillSub: 'অটো ইনভয়েস, PDF ডাউনলোড ও হোয়াটসঅ্যাপ শেয়ার',
      bills: 'বিল',
      salesReportTitle: 'বিক্রির রিপোর্ট',
      salesReportSub: 'দৈনিক, সাপ্তাহিক, মাসিক ও বার্ষিক অ্যানালিটিক্স চার্ট',
      ordersTitle: 'অর্ডার',
      ordersSub:
        'COD ও UPI অর্ডার, পেমেন্ট স্ক্রিনশট দেখুন এবং বিল তৈরি নিশ্চিত করুন',
      orderExchangesTitle: 'অর্ডার এক্সচেঞ্জ ও হেল্প',
      orderExchangesSub:
        '৮-দিনের এক্সচেঞ্জ ফটো, গ্রাহকের হোয়াটসঅ্যাপ ও হেল্প টিকিট দেখুন',
      open: 'খোলা',
      requests: 'অনুরোধ',
      productListingTitle: 'প্রোডাক্ট লিস্টিং',
      productListingSub: 'একাধিক ছবি ও ক্যাটাগরিসহ প্রোডাক্ট যোগ ও এডিট করুন',
      items: 'আইটেম',
      paymentHistoryTitle: 'পেমেন্ট ইতিহাস',
      paymentHistorySub: 'পরিশোধিত বিল, বকেয়া ও UPI/ক্যাশ লগ ট্র্যাক করুন',
      due: 'বকেয়া',
      allSettled: 'সব পরিশোধিত',
      deliveryTrackingTitle: 'ডেলিভারি ট্র্যাকিং',
      deliveryTrackingSub: 'কুরিয়ার AWB ও অর্ডার স্ট্যাটাস আপডেট করুন',
      inProgress: 'চলমান',
      profitLossTitle: 'লাভ ও ক্ষতি',
      profitLossSub: 'প্রোডাক্ট মার্জিন, খরচ ও মাসিক নিট লাভ',
      settingsTitle: 'সেটিংস',
      settingsSub: 'লোগো, ব্যাকগ্রাউন্ড ফটো, ব্যবসার তথ্য ও ব্যাকআপ',
      viewPanelTitle: 'ভিউ প্যানেল কন্ট্রোল',
      viewPanelSub: 'টপ বিজ্ঞাপন ব্যানার, ডিসকাউন্ট অফার ও শপিং শোকেস পরিচালনা',
      active: 'সক্রিয়',
      subscriptionsTitle: 'সাবস্ক্রিপশন (₹৯৯ পাস)',
      subscriptionsSub:
        'অনলাইন ₹৯৯ পেমেন্ট যাচাই করুন এবং ২৮-দিনের ফ্রি ডেলিভারি পাস পরিচালনা করুন',
      smartOffersMailTitle: 'স্মার্ট অফার মেইল',
      smartOffersMailSub: 'শীর্ষ গ্রাহকদের কাস্টম অফার ইমেইল পাঠান',
      top20Mail: 'টপ ২০ মেইল',
      boostControllerTitle: 'বুস্ট কন্ট্রোলার',
      boostControllerSub:
        '১%–১০০% প্রোডাক্ট বুস্ট পাওয়ার, সেলার বুস্ট পেমেন্ট ও সময়সীমা নিয়ন্ত্রণ',
      boosted: 'বুস্টেড',
      standardFeed: 'স্ট্যান্ডার্ড ফিড',
    },
  },
  adminPages: {
    customerOrders: 'কাস্টমার অর্ডার',
    customerOrdersSub:
      'আগত COD ও UPI অর্ডার দেখুন, স্ক্রিনশট পরীক্ষা করুন এবং বিল তৈরি নিশ্চিত করুন।',
    orderExchangeHelp: 'অর্ডার এক্সচেঞ্জ ও হেল্প',
    pending: 'অপেক্ষমাণ',
    confirmed: 'নিশ্চিত',
    settingsBackupTitle: 'সেটিংস ও ব্যাকআপ',
    settingsBackupSub:
      'ব্র্যান্ডিং, ইনভয়েস ডিফল্ট, UPI/ব্যাংক তথ্য, কারেন্সি ও ব্যাকআপ/রিস্টোর সেট করুন।',
    readOnlySettingsNotice:
      'শুধুমাত্র দেখার অনুমতি: আপনি সেটিংস দেখতে পারেন, কিন্তু পরিবর্তন বা ব্যাকআপ রিস্টোর বন্ধ রয়েছে।',
    addProduct: 'প্রোডাক্ট যোগ করুন',
    allCategories: 'সব ক্যাটাগরি',
    searchProductsPlaceholder: 'প্রোডাক্ট, নম্বর, সাইজ বা রঙ খুঁজুন...',
    noProductsYet: 'ক্যাটালগে এখনও কোনো প্রোডাক্ট নেই',
    noMatchingProducts: 'কোনো মিল পাওয়া যায়নি',
    addFirstProduct: 'প্রথম প্রোডাক্ট যোগ করুন',
    customersTab: 'গ্রাহক',
    supportChatReplyTab: 'সাপোর্ট চ্যাট উত্তর',
    newClientBtn: 'নতুন গ্রাহক',
    searchClientsPlaceholder: 'নাম, ইমেইল, মোবাইল, শহর বা পিন দিয়ে খুঁজুন...',
    noCustomersYet: 'এখনও কোনো গ্রাহক যোগ করা হয়নি',
    noMatchingCustomers: 'কোনো মিল পাওয়া যায়নি',
    addFirstClient: 'প্রথম গ্রাহক যোগ করুন',
    sellerHubManageSub:
      'KYC ও ব্যাংক ডকুমেন্ট দেখুন, সেলার অ্যাকাউন্ট অনুমোদন/সাসপেন্ড করুন এবং সেলার প্রোডাক্ট অনুমোদন করুন।',
    sellerApplicationsTab: 'সেলার আবেদন',
    sellerProductsTab: 'সেলার প্রোডাক্টস',
    highlightSeatsTab: 'হাইলাইট ও অফার সিট',
    customerStorefrontSellerHub: 'কাস্টমার স্টোরফ্রন্ট সেলার হাব',
    allClients: 'সব গ্রাহক',
    editProfile: 'প্রোফাইল এডিট',
    createBill: 'বিল তৈরি করুন',
  },
  storefront: {
    trackOrder: 'অর্ডার ট্র্যাক',
    downloadApp: 'অ্যাপ ডাউনলোড',
    favorites: 'পছন্দ',
    savedFavorites: 'পছন্দের তালিকা',
    signIn: 'সাইন ইন বা অ্যাকাউন্ট খুলুন',
    continueShopping: 'শপিং চালিয়ে যান',
    backToHome: 'হোমে ফিরুন',
    backToShop: 'শপে ফিরুন',
    backToStore: 'স্টোরে ফিরুন',
    favoritesEmptyTitle: 'আপনার পছন্দের তালিকা খালি',
    favoritesEmptySub: 'যেকোনো প্রোডাক্টের হার্ট আইকনে ট্যাপ করে এখানে সেভ করুন।',
    exploreProducts: 'প্রোডাক্ট দেখুন',
    itemSaved: 'টি আইটেম সেভড',
    itemsSaved: 'টি আইটেম সেভড',
    searchPlaceholder: 'কীওয়ার্ড, প্রোডাক্ট ID বা ছবি দিয়ে খুঁজুন',
    searchByPhoto: 'ছবি দিয়ে খুঁজুন',
    searchingPhotos: 'মিল থাকা প্রোডাক্ট খোঁজা হচ্ছে...',
    photoSearchActive: 'ফটো সার্চ চালু',
    sort: 'সাজান',
    category: 'ক্যাটাগরি',
    gender: 'জেন্ডার',
    filters: 'ফিল্টার',
    women: 'মহিলা',
    men: 'পুরুষ',
    unisex: 'ইউনিসেক্স',
    welcome: 'স্বাগতম,',
    orders: 'অর্ডার',
    bills: 'বিল',
    allOffersAndShop: 'সব অফার ও শপ',
    discount: 'ডিসকাউন্ট',
    shopping: 'শপিং',
    specialDiscountsDefault: 'বিশেষ ছাড় ও অফার',
    limitedTimeOffer: 'সীমিত সময়ের অফার',
    all: 'সব',
    allCategories: 'সব ক্যাটাগরি',
    subCategories: 'সাব-ক্যাটাগরি',
    showing: 'দেখানো হচ্ছে',
    product: 'টি প্রোডাক্ট',
    products: 'টি প্রোডাক্ট',
    smartTypoMatch: 'স্মার্ট টাইপো ম্যাচ চালু',
    resetFilters: 'ফিল্টার রিসেট',
    resetAllFilters: 'সব ফিল্টার রিসেট করুন',
    retryLoadingProducts: 'আবার চেষ্টা করুন',
    loadProductsError:
      'এই মুহূর্তে প্রোডাক্ট লোড করা যাচ্ছে না। অনুগ্রহ করে ইন্টারনেট পরীক্ষা করে আবার চেষ্টা করুন।',
    noProductsInCatalog: 'ক্যাটালগে বর্তমানে কোনো প্রোডাক্ট নেই।',
    noProductsMatch: 'আপনার খোঁজা বা ফিল্টারের সাথে কোনো প্রোডাক্ট মেলেনি।',
    trendingPicks: 'ট্রেন্ডিং / আপনার জন্য সেরা',
    keepExploring: 'সেরা প্রোডাক্টগুলো দেখুন',
    morePicks: 'আপনার পছন্দের আরও কিছু',
    recentlyViewed: 'সম্প্রতি দেখা হয়েছে',
    jumpBackIn: 'আবার দেখুন',
    addToCart: 'কার্টে যোগ করুন',
    addToCartShort: '+ কার্টে যোগ করুন',
    adding: 'যোগ হচ্ছে...',
    buyNow: 'এখনই কিনুন',
    orderOnWhatsapp: 'হোয়াটসঅ্যাপে অর্ডার',
    whatsappOrder: 'হোয়াটসঅ্যাপ অর্ডার',
    featured: 'ফিচার্ড',
    video: 'ভিডিও',
    photos: 'ছবি',
    size: 'সাইজ',
    freeDeliveryEligible: 'ফ্রি ডেলিভারি প্রযোজ্য',
    saveToFavorites: 'পছন্দে সেভ করুন',
    removeFromFavorites: 'পছন্দ থেকে সরান',
    savedInFavorites: 'পছন্দে সেভ করা আছে',
    notAvailable: 'উপলব্ধ নয়',
    sellerHubDisabledNotice:
      'সেলার হাব বর্তমানে উপলব্ধ নয়। অনুগ্রহ করে পরে আবার দেখুন বা স্টোরে ফিরে যান।',
    verifiedSellerStore: 'ভেরিফায়েড সেলার স্টোর',
    followers: 'ফলোয়ার্স',
    following: 'ফলো করছেন',
    followStore: 'স্টোর ফলো করুন',
    productsBy: 'প্রোডাক্টস —',
    sellerNoProducts: 'এই সেলারের কাছে বর্তমানে কোনো অনুমোদিত প্রোডাক্ট নেই।',
    menu: 'মেনু',
    sellerHub: 'সেলার হাব',
    sellerHubDesc: 'সেলার হন বা আপনার স্টোরের প্রোডাক্ট পরিচালনা করুন',
    trackOrderDesc: 'লাইভ অর্ডার স্ট্যাটাস, কুরিয়ার ও ট্র্যাকিং ID দেখুন',
    helpCenter: 'হেল্প সেন্টার',
    helpCenterDesc: 'কাস্টমার সাপোর্টের সাথে চ্যাট ও সহায়তা নিন',
    referEarn: 'রেফার ও আয়',
    referEarnDesc: 'আপনার রেফারেল কোড শেয়ার করে রিওয়ার্ড জিতুন',
    productCategories: 'প্রোডাক্ট ক্যাটাগরি',
    sortBy: 'সাজানোর ধরন',
    sortFeatured: 'আপনার জন্য · স্মার্ট মিক্স',
    sortPriceAsc: 'দাম: কম থেকে বেশি',
    sortPriceDesc: 'দাম: বেশি থেকে কম',
    sortDiscountDesc: 'সর্বোচ্চ ছাড়',
    sortRatingDesc: 'গ্রাহক রেটিং',
    allStyles: 'সব স্টাইল',
    womenAndGirls: 'মহিলা ও মেয়েদের',
    unisexAndGifts: 'ইউনিসেক্স ও গিফটস',
    priceRange: 'দামের সীমা',
    anyPrice: 'যেকোনো দাম',
    under: 'এর নিচে',
    minimumDiscount: 'সর্বনিম্ন ছাড়',
    anyDiscount: 'যেকোনো ছাড়',
    off: 'ছাড়',
    customerRating: 'গ্রাহক রেটিং',
    allRatings: 'সব রেটিং',
    starsAndAbove: '★ এবং উপরে',
    inStockOnly: 'শুধুমাত্র স্টকে থাকা আইটেম',
    done: 'সম্পন্ন',
    home: 'হোম',
    categories: 'ক্যাটাগরি',
    cart: 'কার্ট',
    myOrders: 'আমার অর্ডার',
    shareProductTitle: 'প্রোডাক্ট ও ছবি শেয়ার করুন',
    productLink: 'প্রোডাক্ট লিংক',
    copyLink: 'লিংক কপি',
    copyLinkAndAll: 'লিংক ও সব ছবি কপি করুন',
  },
  customerAccount: {
    cart: 'কার্ট',
    orders: 'অর্ডার',
    bills: 'বিল',
    signOut: 'সাইন আউট',
    changePhoto: 'ছবি বদলান',
    uploadPhoto: 'ছবি আপলোড',
    removePhoto: 'ছবি সরান',
    editDeliveryAddress: 'ডেলিভারি ঠিকানা বদলান',
    addDeliveryAddress: 'ডেলিভারি ঠিকানা যোগ করুন',
    cancelAddressEdit: 'বাতিল করুন',
    saveAddress: 'ঠিকানা সেভ করুন',
    savedDeliveryAddressTitle: 'সেভ করা ডেলিভারি ঠিকানা (দ্রুত চেকআউটের জন্য)',
    freeDeliveryPass: 'ফ্রি ডেলিভারি পাস',
    activePass: 'সক্রিয় পাস',
    verificationPending: 'যাচাই বাকি',
    expired: 'মেয়াদ শেষ',
    rejectedReapply: 'বাতিল — আবার আবেদন করুন',
    freeDeliveryPassActive: 'ফ্রি ডেলিভারি পাস সক্রিয়!',
    backToAccount: 'অ্যাকাউন্টে ফিরুন',
    printBill: 'বিল প্রিন্ট',
    downloadPdf: 'PDF ডাউনলোড',
    creatingPdf: 'PDF তৈরি হচ্ছে...',
  },
  trackOrder: {
    title: 'আপনার অর্ডার ট্র্যাক করুন',
    subtitle: 'আপনার অর্ডার ID এবং/অথবা চেকআউট ফোন নম্বর দিন',
    orderIdLabel: 'অর্ডার ID',
    orderIdPlaceholder: 'যেমন ORD-001',
    phoneLabel: 'ফোন নম্বর',
    phonePlaceholder: 'যেমন 9876543210',
    trackBtn: 'অর্ডার ট্র্যাক করুন',
    checkingBtn: 'খোঁজা হচ্ছে...',
    notFoundTitle: 'অর্ডার পাওয়া যায়নি',
    notFoundDesc:
      'কোনো অর্ডার মেলেনি। অনুগ্রহ করে আপনার অর্ডার ID (যেমন ORD-001) বা অর্ডারের ফোন নম্বর আবার যাচাই করুন।',
    customer: 'গ্রাহক:',
    payment: 'পেমেন্ট:',
    updated: 'আপডেট:',
    orderDate: 'অর্ডারের তারিখ',
    lastUpdated: 'সর্বশেষ আপডেট',
    estDelivery: 'সম্ভাব্য ডেলিভারি',
    cancelled: 'বাতিল',
    timelineTitle: 'অর্ডার স্ট্যাটাস টাইমলাইন',
    orderCancelled: 'অর্ডার বাতিল হয়েছে',
    updatedOn: 'আপডেটের তারিখ',
    current: '(বর্তমান)',
    shipmentTitle: 'শিপমেন্ট ও ডিসপ্যাচ বিবরণ',
    courierPartner: 'কুরিয়ার পার্টনার',
    trackingId: 'ট্র্যাকিং ID',
    courier: 'কুরিয়ার',
    note: 'নোট:',
    itemsTitle: 'আইটেম',
    qty: 'পরিমাণ:',
    size: 'সাইজ:',
  },
};

export const APP_TRANSLATIONS_MAP: Record<AppLanguage, AppTranslations> = {
  en: EN_TRANSLATIONS,
  hi: HI_TRANSLATIONS,
  bn: BN_TRANSLATIONS,
};

export function getAppTranslations(lang: AppLanguage): AppTranslations {
  return APP_TRANSLATIONS_MAP[lang] || EN_TRANSLATIONS;
}

interface AppLanguageContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  t: AppTranslations;
}

const AppLanguageContext = createContext<AppLanguageContextValue>({
  lang: 'en',
  setLang: () => undefined,
  t: EN_TRANSLATIONS,
});

export const AppLanguageProvider: React.FC<{
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  children: React.ReactNode;
}> = ({ lang, setLang, children }) => {
  return React.createElement(
    AppLanguageContext.Provider,
    {
      value: {
        lang,
        setLang,
        t: getAppTranslations(lang),
      },
    },
    children
  );
};

export function useAppLanguage(): AppLanguageContextValue {
  return useContext(AppLanguageContext);
}
