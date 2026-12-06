import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  ArrowLeft,
  Bell,
  Briefcase,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  CreditCard,
  Crown,
  Database,
  Eye,
  Globe,
  HardDrive,
  HelpCircle,
  KeyRound,
  Laptop,
  ListFilter,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  Palette,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PlusCircle,
  QrCode,
  Search,
  Share2,
  Shield,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  Client,
  CustomerChatPeer,
  GgCallMode,
  GgCallSession,
  GgChatThread,
  GgConnectionRecord,
} from '../types/business';
import { api, formatApiError } from '../utils/api';
import {
  dataUrlToFile,
  formatDateDDMMYYYY,
  resizeImageFileToDataUrl,
  stripPlus91Prefix,
} from '../utils/calculations';
import { uploadMediaToCloudinary } from '../utils/cloudinary';
import {
  playGgMessageTapSound,
  requestGgNotificationPermission,
  unlockGgAudio,
} from '../utils/ggRingtone';
import { CustomerAvatar } from './CustomerAvatar';
import { PWAInstallButton } from './PWAInstallButton';

export type GgOverflowMenuAction =
  | 'advertise'
  | 'new-group'
  | 'communities'
  | 'lists'
  | 'linked-devices'
  | 'starred'
  | 'events'
  | 'settings';

export type GgSettingsSectionId =
  | 'payments'
  | 'subscriptions'
  | 'linked-devices'
  | 'account'
  | 'privacy'
  | 'lists'
  | 'chats'
  | 'appearance'
  | 'events'
  | 'notifications'
  | 'storage'
  | 'social'
  | 'accessibility'
  | 'language'
  | 'help'
  | 'invite';

export interface GgMessageUserPrefs {
  wallpaper: 'classic' | 'pearl' | 'slate';
  textSize: 'compact' | 'default' | 'large';
  enterToSend: boolean;
  hidePhoneTail: boolean;
  highContrastCalls: boolean;
  language: 'en' | 'bn' | 'hi';
}

export const DEFAULT_GG_USER_PREFS: GgMessageUserPrefs = {
  wallpaper: 'classic',
  textSize: 'default',
  enterToSend: true,
  hidePhoneTail: false,
  highContrastCalls: false,
  language: 'en',
};

export interface GgStarredMessageItem {
  id: string;
  threadId: string;
  peerId: string;
  peerName: string;
  text: string;
  mediaUrl?: string;
  createdAt: string;
}

const PREFS_STORAGE_KEY = 'gg_message_user_prefs_v1';

export function readGgUserPrefs(): GgMessageUserPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_GG_USER_PREFS;
    const parsed = JSON.parse(raw) as Partial<GgMessageUserPrefs>;
    return {
      ...DEFAULT_GG_USER_PREFS,
      ...parsed,
    };
  } catch {
    return DEFAULT_GG_USER_PREFS;
  }
}

export function writeGgUserPrefs(prefs: GgMessageUserPrefs): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

/* ---------------- SCREEN 2: THREE-DOT OVERFLOW MENU ---------------- */

interface GgOverflowMenuProps {
  open: boolean;
  onClose: () => void;
  onSelect: (action: GgOverflowMenuAction) => void;
}

const OVERFLOW_ITEMS: Array<{
  id: GgOverflowMenuAction;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'advertise', label: 'Advertise', icon: Megaphone },
  { id: 'new-group', label: 'New group', icon: Users },
  { id: 'communities', label: 'Communities', icon: Globe },
  { id: 'lists', label: 'Lists', icon: ListFilter },
  { id: 'linked-devices', label: 'Linked devices', icon: Laptop },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'events', label: 'Events', icon: CalendarDays },
  { id: 'settings', label: 'Settings', icon: Shield },
];

export const GgOverflowMenu: React.FC<GgOverflowMenuProps> = ({
  open,
  onClose,
  onSelect,
}) => {
  if (!open) return null;
  return (
    <>
      <div
        className="fixed inset-0 z-40"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        role="menu"
        aria-label="GG MESSAGE options"
        className="absolute right-2 top-13 z-50 w-56 rounded-2xl border border-[#E5E7EB] bg-white py-1.5 shadow-xl"
      >
        {OVERFLOW_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              onClick={() => {
                void unlockGgAudio();
                playGgMessageTapSound();
                onClose();
                onSelect(item.id);
              }}
              className="w-full min-h-[44px] px-4 py-2.5 flex items-center gap-3 text-left text-sm font-medium text-[#111b21] hover:bg-[#F3F4F6] active:bg-[#E5E7EB] transition-colors cursor-pointer"
            >
              <Icon className="w-4 h-4 text-[#0F4C5C] shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
};

/* ---------------- CUSTOMER QR / ID SHARE MODAL ---------------- */

interface GgQrCardModalProps {
  open: boolean;
  customer: Client;
  messengerUrl: string;
  onClose: () => void;
  onShareFeedback?: (msg: string) => void;
}

export const GgQrCardModal: React.FC<GgQrCardModalProps> = ({
  open,
  customer,
  messengerUrl,
  onClose,
  onShareFeedback,
}) => {
  const [copiedId, setCopiedId] = useState(false);

  // Deterministic visual QR matrix seeded from customer.id (pure SVG, zero external API)
  const qrCells = useMemo(() => {
    const seed = String(customer.id || 'gg-customer');
    const size = 21;
    const cells: Array<{ r: number; c: number }> = [];
    const inFinder = (r: number, c: number) =>
      (r < 7 && c < 7) ||
      (r < 7 && c >= size - 7) ||
      (r >= size - 7 && c < 7);

    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (inFinder(r, c)) {
          const lr = r >= size - 7 ? r - (size - 7) : r;
          const lc = c >= size - 7 ? c - (size - 7) : c;
          const onOuter = lr === 0 || lr === 6 || lc === 0 || lc === 6;
          const onInner = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
          if (onOuter || onInner) cells.push({ r, c });
        } else {
          const mix = Math.imul(hash ^ (r * 31 + c * 17), 2654435761) >>> 0;
          if (mix % 5 < 2) cells.push({ r, c });
        }
      }
    }
    return cells;
  }, [customer.id]);

  if (!open) return null;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(customer.id);
      setCopiedId(true);
      onShareFeedback?.('Customer ID copied.');
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      onShareFeedback?.(`Your ID: ${customer.id}`);
    }
  };

  const handleShareCard = async () => {
    const shareText = `Connect with me on GG MESSAGE (${messengerUrl}). Search my Customer ID: ${customer.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'GG MESSAGE Contact Card',
          text: shareText,
          url: messengerUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareText);
      onShareFeedback?.('Invite card text copied to clipboard.');
    } catch {
      // cancelled share
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Customer QR Code"
      onClick={onClose}
      className="fixed inset-0 z-[10010] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl space-y-5 text-center"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-left">
            <h3 className="text-base font-bold text-[#111b21]">GG MESSAGE QR Card</h3>
            <p className="text-xs text-[#667781]">Share your ID so friends can connect</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR card"
            className="w-10 h-10 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-5">
          <CustomerAvatar
            photoDataUrl={customer.profilePhotoDataUrl}
            name={customer.name}
            size={56}
          />
          <div>
            <div className="text-sm font-bold text-[#111b21]">{customer.name}</div>
            <div className="text-xs font-mono-num text-[#0F4C5C] mt-0.5">
              ID: {customer.id}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white border border-[#E5E7EB] shadow-xs">
            <svg
              viewBox="0 0 21 21"
              className="w-40 h-40 text-[#0F4C5C]"
              aria-hidden="true"
            >
              <rect width="21" height="21" fill="#ffffff" />
              {qrCells.map((cell) => (
                <rect
                  key={`${cell.r}-${cell.c}`}
                  x={cell.c}
                  y={cell.r}
                  width="0.92"
                  height="0.92"
                  rx="0.15"
                  fill="currentColor"
                />
              ))}
            </svg>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopyId()}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-4 py-2 text-xs font-bold text-[#111b21] hover:bg-[#F9FAFB] cursor-pointer"
          >
            {copiedId ? (
              <>
                <Check className="w-4 h-4 text-[#0F4C5C]" />
                <span>Copied ID</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy ID</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleShareCard()}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F4C5C] px-4 py-2 text-xs font-bold text-white hover:bg-[#0c3e4b] cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- SCREEN 3: FULL SETTINGS SCREEN ---------------- */

interface GgSettingsScreenProps {
  customer: Client;
  soundsMuted: boolean;
  notifPermission: NotificationPermission | 'unsupported';
  prefs: GgMessageUserPrefs;
  starredCount: number;
  connectedCount: number;
  onBack: () => void;
  onOpenCustomerProfile: () => void;
  onOpenQrCard: () => void;
  onOpenNewContact: () => void;
  onSelectSection: (section: GgSettingsSectionId) => void;
}

export const GgSettingsScreen: React.FC<GgSettingsScreenProps> = ({
  customer,
  soundsMuted,
  notifPermission,
  prefs,
  starredCount,
  connectedCount,
  onBack,
  onOpenCustomerProfile,
  onOpenQrCard,
  onOpenNewContact,
  onSelectSection,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterText, setFilterText] = useState('');

  const settingsRows: Array<{
    id: GgSettingsSectionId;
    label: string;
    subtitle: string;
    icon: React.FC<{ className?: string }>;
  }> = useMemo(
    () => [
      {
        id: 'payments',
        label: 'Payments',
        subtitle: 'Orders, UPI details & checkout bills',
        icon: CreditCard,
      },
      {
        id: 'subscriptions',
        label: 'Subscriptions',
        subtitle: 'Glamour Galleria ₹99 Free Delivery Pass',
        icon: Crown,
      },
      {
        id: 'linked-devices',
        label: 'Linked devices',
        subtitle: 'Manage active browser & PWA app sessions',
        icon: Laptop,
      },
      {
        id: 'account',
        label: 'Account',
        subtitle: `Customer ID: ${customer.id}`,
        icon: KeyRound,
      },
      {
        id: 'privacy',
        label: 'Privacy',
        subtitle: prefs.hidePhoneTail
          ? 'Phone digits hidden · Approval required'
          : 'Connection approval required for chats & calls',
        icon: Lock,
      },
      {
        id: 'lists',
        label: 'Lists',
        subtitle: `${connectedCount} connected contacts · Starred (${starredCount})`,
        icon: ListFilter,
      },
      {
        id: 'chats',
        label: 'Chats',
        subtitle: prefs.enterToSend
          ? 'Enter sends message · Compressed media'
          : 'Send via button · Compressed media',
        icon: MessageSquare,
      },
      {
        id: 'appearance',
        label: 'Appearance',
        subtitle: `Wallpaper: ${prefs.wallpaper} · Text: ${prefs.textSize}`,
        icon: Palette,
      },
      {
        id: 'events',
        label: 'Events',
        subtitle: 'Call history logs & connection activity',
        icon: CalendarDays,
      },
      {
        id: 'notifications',
        label: 'Notifications',
        subtitle: `${soundsMuted ? 'Sounds muted' : 'Sounds on'} · Alerts: ${
          notifPermission === 'granted' ? 'Allowed' : notifPermission
        }`,
        icon: Bell,
      },
      {
        id: 'storage',
        label: 'Storage and data',
        subtitle: 'Cloudinary ~80–100KB image optimization',
        icon: Database,
      },
      {
        id: 'social',
        label: 'Facebook & Instagram',
        subtitle: 'Storefront links & GG MESSAGE social sharing',
        icon: Globe,
      },
      {
        id: 'accessibility',
        label: 'Accessibility',
        subtitle: prefs.highContrastCalls
          ? 'High-contrast call controls enabled'
          : 'Display contrast & readable bubble sizing',
        icon: Accessibility,
      },
      {
        id: 'language',
        label: 'App language',
        subtitle:
          prefs.language === 'bn'
            ? 'বাংলা (Bengali)'
            : prefs.language === 'hi'
              ? 'हिन्दी (Hindi)'
              : 'English (device default)',
        icon: Sparkles,
      },
      {
        id: 'help',
        label: 'Help and feedback',
        subtitle: 'Help Center, FAQ & customer support',
        icon: HelpCircle,
      },
      {
        id: 'invite',
        label: 'Invite a contact',
        subtitle: 'Share message.glamourgalleria.top link',
        icon: UserPlus,
      },
    ],
    [
      customer.id,
      prefs,
      soundsMuted,
      notifPermission,
      connectedCount,
      starredCount,
    ]
  );

  const visibleRows = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return settingsRows;
    return settingsRows.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q)
    );
  }, [settingsRows, filterText]);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white overflow-hidden">
      {/* Settings Header */}
      <header className="shrink-0 h-14 px-2 sm:px-4 border-b border-[#E5E7EB] bg-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to GG MESSAGE inbox"
            className="w-11 h-11 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#111b21] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-[#111b21] truncate">Settings</h2>
        </div>

        <button
          type="button"
          onClick={() => {
            setSearchOpen((prev) => {
              if (prev) setFilterText('');
              return !prev;
            });
          }}
          aria-label="Search settings"
          className="w-11 h-11 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer shrink-0"
        >
          {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
        </button>
      </header>

      {searchOpen && (
        <div className="shrink-0 px-4 py-2.5 border-b border-[#F1F5F9] bg-[#F8FAFC]">
          <input
            type="search"
            autoFocus
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Search settings..."
            className="w-full rounded-full border border-[#D1D5DB] bg-white px-4 py-2 text-xs text-[#111b21] placeholder:text-[#667781] focus:border-[#0F4C5C] focus:outline-none"
          />
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {/* Top User Profile Card (Tap to open Customer Profile keyed by customerId) */}
        <div className="px-4 py-3.5 border-b border-[#E5E7EB] bg-white flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              void unlockGgAudio();
              playGgMessageTapSound();
              onOpenCustomerProfile();
            }}
            className="flex items-center gap-3.5 min-w-0 flex-1 text-left group cursor-pointer"
          >
            <CustomerAvatar
              photoDataUrl={customer.profilePhotoDataUrl}
              name={customer.name}
              size={56}
            />
            <div className="min-w-0 flex-1">
              <div className="text-base font-bold text-[#111b21] truncate group-hover:text-[#0F4C5C] transition-colors">
                {customer.name}
              </div>
              <div className="text-xs font-mono-num text-[#0F4C5C] truncate mt-0.5">
                ID: {customer.id}
              </div>
              <div className="text-xs text-[#667781] truncate mt-0.5">
                {[customer.city, customer.mobile].filter(Boolean).join(' · ') ||
                  (customer.isGuest || customer.authProvider === 'guest'
                    ? 'Guest profile · Tap to edit name & photo'
                    : 'Tap to view & manage profile')}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenQrCard}
              aria-label="Show Customer QR Code"
              title="Show Customer QR Code"
              className="w-11 h-11 rounded-full hover:bg-[#F0FDFA] flex items-center justify-center text-[#0F4C5C] cursor-pointer"
            >
              <QrCode className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenNewContact}
              aria-label="Add or find contact"
              title="Find customers"
              className="w-11 h-11 rounded-full hover:bg-[#F0FDFA] flex items-center justify-center text-[#0F4C5C] cursor-pointer"
            >
              <PlusCircle className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Structured Settings List */}
        <div className="divide-y divide-[#F1F5F9]">
          {visibleRows.map((row) => {
            const Icon = row.icon;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  void unlockGgAudio();
                  playGgMessageTapSound();
                  onSelectSection(row.id);
                }}
                className="w-full min-h-[60px] px-4 py-3 flex items-center gap-4 text-left hover:bg-[#F8FAFC] active:bg-[#F1F5F9] transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-[#F0FDFA] text-[#0F4C5C] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#111b21] truncate">
                    {row.label}
                  </div>
                  <div className="text-xs text-[#667781] truncate mt-0.5">
                    {row.subtitle}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
              </button>
            );
          })}
          {visibleRows.length === 0 && (
            <div className="p-8 text-center text-xs text-[#667781]">
              No matching settings found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------------- SCREEN 4: CUSTOMER PROFILE VIEW (BY customerId) ---------------- */

interface GgCustomerProfileScreenProps {
  customer: Client;
  connectedPeers: CustomerChatPeer[];
  incomingRequests: GgConnectionRecord[];
  directoryById: Map<string, CustomerChatPeer>;
  busyPeerId: string | null;
  onBack: () => void;
  onClientUpdated?: (updated: Client) => void;
  onOpenPeerChat: (peer: CustomerChatPeer) => void;
  onStartPeerCall: (peer: CustomerChatPeer, mode: GgCallMode) => void;
  onRespondConnection: (
    conn: GgConnectionRecord,
    decision: 'accepted' | 'rejected',
    peer?: CustomerChatPeer
  ) => void;
  onOpenDirectory: () => void;
  onOpenQrCard: () => void;
  onOpenStoreOrders?: () => void;
  onSignOut?: () => void;
}

export const GgCustomerProfileScreen: React.FC<GgCustomerProfileScreenProps> = ({
  customer,
  connectedPeers,
  incomingRequests,
  directoryById,
  busyPeerId,
  onBack,
  onClientUpdated,
  onOpenPeerChat,
  onStartPeerCall,
  onRespondConnection,
  onOpenDirectory,
  onOpenQrCard,
  onOpenStoreOrders,
  onSignOut,
}) => {
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [nameDraft, setNameDraft] = useState(customer.name || '');
  const [whatsappDraft, setWhatsappDraft] = useState(() =>
    stripPlus91Prefix(customer.whatsapp || customer.mobile || '')
  );
  const [addressDraft, setAddressDraft] = useState(customer.address || '');
  const [cityDraft, setCityDraft] = useState(customer.city || '');
  const [stateDraft, setStateDraft] = useState(customer.state || '');
  const [pinDraft, setPinDraft] = useState(customer.pinCode || '');

  const [photoUploading, setPhotoUploading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [profileError, setProfileError] = useState('');
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    setNameDraft(customer.name || '');
    setWhatsappDraft(stripPlus91Prefix(customer.whatsapp || customer.mobile || ''));
    setAddressDraft(customer.address || '');
    setCityDraft(customer.city || '');
    setStateDraft(customer.state || '');
    setPinDraft(customer.pinCode || '');
  }, [
    customer.id,
    customer.name,
    customer.whatsapp,
    customer.mobile,
    customer.address,
    customer.city,
    customer.state,
    customer.pinCode,
  ]);

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileError('');
    setProfileNotice('');
    setPhotoUploading(true);
    try {
      const compressedDataUrl = await resizeImageFileToDataUrl(file, 800, {
        quality: 0.86,
      });
      const compressedFile = dataUrlToFile(
        compressedDataUrl,
        `gg-avatar-${Date.now()}.jpg`
      );
      const record = await uploadMediaToCloudinary(compressedFile, {
        role: 'customer',
        appSource: 'glamour-galleria',
        folder: 'glamour-galleria/customer/avatars',
        relatedEntityType: 'customer_avatar',
        relatedEntityId: customer.id,
        uploadedByUid: customer.id,
        allowedTypes: ['image'],
      });
      const updated = await api.updateCustomerProfilePhoto(
        customer.id,
        record.secureUrl
      );
      onClientUpdated?.(updated);
      setProfileNotice('Profile photo updated across GG MESSAGE & store.');
    } catch (err) {
      setProfileError(
        formatApiError(err, 'Could not upload profile photo right now.')
      );
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setProfileError('');
    setProfileNotice('');
    setPhotoUploading(true);
    try {
      const updated = await api.updateCustomerProfilePhoto(customer.id, '');
      onClientUpdated?.(updated);
      setProfileNotice('Profile photo removed.');
    } catch (err) {
      setProfileError(formatApiError(err, 'Could not remove profile photo.'));
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileNotice('');
    setSavingProfile(true);
    try {
      const updated = await api.updateCustomerDisplayProfile(customer.id, {
        name: nameDraft,
        whatsapp: whatsappDraft,
        address: addressDraft,
        city: cityDraft,
        state: stateDraft,
        pinCode: pinDraft,
      });
      onClientUpdated?.(updated);
      setProfileNotice('Profile details saved to Firestore.');
    } catch (err) {
      setProfileError(formatApiError(err, 'Could not save profile changes.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCopyCustomerId = async () => {
    try {
      await navigator.clipboard.writeText(customer.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F8FAFC] overflow-hidden">
      <header className="shrink-0 h-14 px-2 sm:px-4 border-b border-[#E5E7EB] bg-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-11 h-11 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#111b21] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#111b21] truncate">
              Customer Profile
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenQrCard}
          aria-label="Customer QR Card"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs font-semibold text-[#0F4C5C] hover:bg-[#F0FDFA] cursor-pointer shrink-0"
        >
          <QrCode className="w-4 h-4" />
          <span>QR Card</span>
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
        {/* Identity & Avatar Card */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative shrink-0">
              <CustomerAvatar
                photoDataUrl={customer.profilePhotoDataUrl}
                name={customer.name}
                size={72}
              />
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleAvatarSelected(e)}
                className="sr-only"
              />
              <button
                type="button"
                disabled={photoUploading}
                onClick={() => avatarInputRef.current?.click()}
                aria-label="Upload profile photo"
                title="Change photo"
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#0F4C5C] text-white border-2 border-white flex items-center justify-center shadow-sm hover:bg-[#0c3e4b] cursor-pointer disabled:opacity-60"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="min-w-0 space-y-1">
              <h3 className="text-lg font-bold text-[#111b21] truncate">
                {customer.name}
              </h3>
              <div className="text-xs font-mono-num text-[#0F4C5C] truncate">
                Customer ID: {customer.id}
              </div>
              <div className="text-xs text-[#667781] truncate">
                {[customer.mobile, customer.email].filter(Boolean).join(' · ') ||
                  (customer.isGuest || customer.authProvider === 'guest'
                    ? 'Guest account · Edit your display name or photo anytime'
                    : '')}
              </div>
              {customer.profilePhotoDataUrl && (
                <button
                  type="button"
                  disabled={photoUploading}
                  onClick={() => void handleRemoveAvatar()}
                  className="text-[11px] font-semibold text-[#BE123C] hover:underline cursor-pointer"
                >
                  Remove photo
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyCustomerId()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-[#F8FAFC] px-3.5 py-2 text-xs font-bold text-[#111b21] hover:bg-[#F1F5F9] cursor-pointer"
            >
              {copiedId ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#0F4C5C]" />
                  <span>Copied ID</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy ID</span>
                </>
              )}
            </button>
            {onOpenStoreOrders && (
              <button
                type="button"
                onClick={onOpenStoreOrders}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0c3e4b] cursor-pointer"
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Orders &amp; Bills</span>
              </button>
            )}
          </div>
        </section>

        {(profileNotice || profileError) && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2 ${
              profileError
                ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
            }`}
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{profileError || profileNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setProfileError('');
                setProfileNotice('');
              }}
              className="cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Editable Customer Details (synced to clients/{customerId}) */}
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#111b21]">
                Profile Details
              </h4>
              <p className="text-xs text-[#667781]">
                Synced directly to your Glamour Galleria customer account ({customer.id})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1">
                Display Name
              </label>
              <input
                type="text"
                required
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1">
                WhatsApp / Contact Number
              </label>
              <input
                type="tel"
                value={whatsappDraft}
                onChange={(e) => setWhatsappDraft(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-mono-num text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#374151] mb-1">
                Address
              </label>
              <input
                type="text"
                value={addressDraft}
                onChange={(e) => setAddressDraft(e.target.value)}
                placeholder="Street, area, landmark"
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1">
                City
              </label>
              <input
                type="text"
                value={cityDraft}
                onChange={(e) => setCityDraft(e.target.value)}
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  State
                </label>
                <input
                  type="text"
                  value={stateDraft}
                  onChange={(e) => setStateDraft(e.target.value)}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">
                  PIN Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={pinDraft}
                  onChange={(e) => setPinDraft(e.target.value)}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-mono-num text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0F4C5C] px-5 py-2 text-xs font-bold text-white hover:bg-[#0c3e4b] cursor-pointer disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              <span>{savingProfile ? 'Saving...' : 'Save Profile Changes'}</span>
            </button>
          </div>
        </form>

        {/* Connected Contacts & Pending Requests */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#F1F5F9] flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#111b21]">
                Contacts ({connectedPeers.length})
              </h4>
              <p className="text-xs text-[#667781]">
                Connected shoppers &amp; incoming requests
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenDirectory}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D1D5DB] px-3 py-2 text-xs font-semibold text-[#0F4C5C] hover:bg-[#F0FDFA] cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Find Contacts</span>
            </button>
          </div>

          {incomingRequests.length > 0 && (
            <div className="p-3.5 bg-[#F0FDFA]/60 border-b border-[#E5E7EB] space-y-2">
              <div className="text-xs font-bold text-[#0F4C5C]">
                Pending Requests ({incomingRequests.length})
              </div>
              {incomingRequests.map((req) => {
                const peer = directoryById.get(req.requesterId) || {
                  id: req.requesterId,
                  name: req.requesterName,
                  profilePhotoDataUrl: req.requesterAvatar,
                };
                const busy = busyPeerId === req.requesterId;
                return (
                  <div
                    key={req.id}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CustomerAvatar
                        photoDataUrl={peer.profilePhotoDataUrl}
                        name={peer.name}
                        size={36}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#111b21] truncate">
                          {peer.name}
                        </div>
                        <div className="text-[11px] font-mono-num text-[#667781] truncate">
                          ID: {peer.id}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onRespondConnection(req, 'accepted', peer)
                        }
                        className="rounded-lg bg-[#0F4C5C] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0c3e4b] cursor-pointer disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRespondConnection(req, 'rejected')}
                        className="rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-2.5 py-1.5 text-xs font-bold text-[#BE123C] cursor-pointer disabled:opacity-50"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {connectedPeers.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#667781] space-y-2">
              <Users className="w-8 h-8 text-[#94A3B8] mx-auto" />
              <p>No contacts listed yet. Search or sync phone contacts to start chatting.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {connectedPeers.map((peer) => (
                <div
                  key={peer.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenPeerChat(peer)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <CustomerAvatar
                      photoDataUrl={peer.profilePhotoDataUrl}
                      name={peer.name}
                      size={40}
                    />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-[#111b21] truncate">
                        {peer.name}
                      </div>
                      <div className="text-[11px] font-mono-num text-[#667781] truncate">
                        ID: {peer.id}
                        {peer.city ? ` · ${peer.city}` : ''}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartPeerCall(peer, 'audio')}
                      aria-label={`Audio call ${peer.name}`}
                      className="w-10 h-10 rounded-full hover:bg-[#F0FDFA] text-[#0F4C5C] flex items-center justify-center cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartPeerCall(peer, 'video')}
                      aria-label={`Video call ${peer.name}`}
                      className="w-10 h-10 rounded-full hover:bg-[#F0FDFA] text-[#0F4C5C] flex items-center justify-center cursor-pointer"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {onSignOut && (
          <div className="flex justify-center pt-1 pb-4">
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#FECDD3] bg-white px-5 py-2.5 text-xs font-bold text-[#BE123C] hover:bg-[#FFF1F2] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out of GG MESSAGE</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- SETTINGS & MENU FEATURE DETAIL MODAL ---------------- */

export type GgFeaturePanelKey = GgOverflowMenuAction | GgSettingsSectionId | null;

interface GgFeaturePanelModalProps {
  panelKey: GgFeaturePanelKey;
  customer: Client;
  storefrontUrl: string;
  messengerUrl: string;
  prefs: GgMessageUserPrefs;
  soundsMuted: boolean;
  notifPermission: NotificationPermission | 'unsupported';
  starredMessages: GgStarredMessageItem[];
  callHistory: GgCallSession[];
  connectedPeers: CustomerChatPeer[];
  threads: GgChatThread[];
  onClose: () => void;
  onUpdatePrefs: (patch: Partial<GgMessageUserPrefs>) => void;
  onToggleSoundsMuted: () => void;
  onUpdateNotifPermission: (p: NotificationPermission | 'unsupported') => void;
  onOpenProfile: () => void;
  onOpenDirectory: () => void;
  onOpenPeerChat: (peer: CustomerChatPeer) => void;
  onUnstarMessage: (msgId: string) => void;
  onOpenStoreOrders?: () => void;
  onSignOut?: () => void;
}

export const GgFeaturePanelModal: React.FC<GgFeaturePanelModalProps> = ({
  panelKey,
  customer,
  storefrontUrl,
  messengerUrl,
  prefs,
  soundsMuted,
  notifPermission,
  starredMessages,
  callHistory,
  connectedPeers,
  threads,
  onClose,
  onUpdatePrefs,
  onToggleSoundsMuted,
  onUpdateNotifPermission,
  onOpenProfile,
  onOpenDirectory,
  onOpenPeerChat,
  onUnstarMessage,
  onOpenStoreOrders,
  onSignOut,
}) => {
  const [notice, setNotice] = useState('');

  if (!panelKey || panelKey === 'settings') return null;

  const titleMap: Record<Exclude<GgFeaturePanelKey, null | 'settings'>, string> = {
    advertise: 'Advertise & Promote',
    'new-group': 'New Chat & Broadcast',
    communities: 'Shopper Communities',
    lists: 'Contact Lists',
    'linked-devices': 'Linked Devices',
    starred: 'Starred Messages',
    events: 'Events & Call Schedule',
    payments: 'Payments & Billing',
    subscriptions: 'Subscriptions (GG Pass)',
    account: 'Account',
    privacy: 'Privacy Controls',
    chats: 'Chat Settings',
    appearance: 'Appearance & Wallpaper',
    notifications: 'Notifications & Sounds',
    storage: 'Storage and Data',
    social: 'Facebook & Instagram',
    accessibility: 'Accessibility',
    language: 'App Language',
    help: 'Help and Feedback',
    invite: 'Invite a Contact',
  };

  const handleCopyLink = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`${label} copied.`);
    } catch {
      setNotice(text);
    }
  };

  const mediaMessageCount = threads.reduce(
    (sum, t) =>
      sum + (t.lastMessageType === 'image' || t.lastMessageType === 'video' ? 1 : 0),
    0
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titleMap[panelKey]}
      onClick={onClose}
      className="fixed inset-0 z-[10010] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[85dvh] rounded-t-3xl sm:rounded-3xl border border-[#E5E7EB] bg-white shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="shrink-0 px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#111b21]">
            {titleMap[panelKey]}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="w-10 h-10 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-sm text-[#111b21]">
          {notice && (
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2 text-xs font-semibold text-[#15803D]">
              {notice}
            </div>
          )}

          {(panelKey === 'advertise' || panelKey === 'social' || panelKey === 'invite') && (
            <div className="space-y-3">
              <p className="text-xs text-[#54656f] leading-relaxed">
                Share Glamour Galleria and GG MESSAGE with friends, shoppers, or on Facebook &amp; Instagram.
              </p>
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-2.5">
                <div className="text-xs font-bold text-[#111b21]">
                  GG MESSAGE App Link
                </div>
                <div className="text-xs font-mono-num text-[#0F4C5C] break-all">
                  {messengerUrl}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyLink(
                        `Chat & call with me on GG MESSAGE (${messengerUrl}). Search Customer ID: ${customer.id}`,
                        'Invite message'
                      )
                    }
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Invite Link &amp; ID</span>
                  </button>
                  <a
                    href={storefrontUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-4 py-2 text-xs font-bold text-[#111b21]"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Open Storefront</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {(panelKey === 'new-group' || panelKey === 'communities' || panelKey === 'lists') && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#54656f]">
                  Connected contacts ({connectedPeers.length})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDirectory();
                  }}
                  className="rounded-xl bg-[#0F4C5C] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Find More Customers
                </button>
              </div>
              {connectedPeers.length === 0 ? (
                <div className="rounded-2xl border border-[#E5E7EB] p-5 text-center text-xs text-[#667781]">
                  Connect with registered Glamour Galleria customers first to start chats or build lists.
                </div>
              ) : (
                <div className="divide-y divide-[#F1F5F9] rounded-2xl border border-[#E5E7EB]">
                  {connectedPeers.map((peer) => (
                    <button
                      key={peer.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPeerChat(peer);
                      }}
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-2 hover:bg-[#F8FAFC] text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CustomerAvatar
                          photoDataUrl={peer.profilePhotoDataUrl}
                          name={peer.name}
                          size={36}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#111b21] truncate">
                            {peer.name}
                          </div>
                          <div className="text-[11px] font-mono-num text-[#667781] truncate">
                            ID: {peer.id}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {panelKey === 'linked-devices' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#111b21]">
                  <Laptop className="w-4 h-4 text-[#0F4C5C]" />
                  <span>Current Browser Session</span>
                </div>
                <p className="text-xs text-[#54656f]">
                  Signed in as {customer.name} ({customer.id}). Real-time Firestore messaging &amp; WebRTC calling active.
                </p>
              </div>
              <PWAInstallButton variant="menu-card" />
            </div>
          )}

          {panelKey === 'starred' && (
            <div className="space-y-3">
              {starredMessages.length === 0 ? (
                <div className="rounded-2xl border border-[#E5E7EB] p-6 text-center space-y-2">
                  <Star className="w-8 h-8 text-[#CBD5E1] mx-auto" />
                  <div className="text-xs font-bold text-[#111b21]">
                    No starred messages yet
                  </div>
                  <p className="text-xs text-[#667781]">
                    Tap the star icon on any message inside a conversation to save it here.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {starredMessages.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#E5E7EB] p-3 flex items-start justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPeerChat({
                            id: item.peerId,
                            name: item.peerName,
                          });
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#0F4C5C] truncate">
                          {item.peerName}
                        </div>
                        <div className="text-xs text-[#111b21] mt-0.5 break-words">
                          {item.text || 'Media attachment'}
                        </div>
                        <div className="text-[10px] font-mono-num text-[#667781] mt-1">
                          {formatDateDDMMYYYY(new Date(item.createdAt))}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUnstarMessage(item.id)}
                        aria-label="Remove star"
                        className="w-8 h-8 rounded-full hover:bg-[#FFF1F2] text-[#BE123C] flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {panelKey === 'events' && (
            <div className="space-y-2.5">
              <div className="text-xs text-[#54656f]">
                Recent voice &amp; video call activity ({callHistory.length})
              </div>
              {callHistory.length === 0 ? (
                <div className="rounded-2xl border border-[#E5E7EB] p-5 text-center text-xs text-[#667781]">
                  No recent call events recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-[#F1F5F9] rounded-2xl border border-[#E5E7EB]">
                  {callHistory.slice(0, 12).map((c) => {
                    const isOut = c.callerId === customer.id;
                    const peerName = isOut ? c.calleeName : c.callerName;
                    return (
                      <div
                        key={c.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {c.status === 'missed' || c.status === 'rejected' ? (
                            <PhoneMissed className="w-4 h-4 text-[#BE123C] shrink-0" />
                          ) : (
                            <PhoneIncoming className="w-4 h-4 text-[#0F4C5C] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-bold truncate">{peerName}</div>
                            <div className="text-[11px] text-[#667781]">
                              {isOut ? 'Outgoing' : 'Incoming'} {c.mode} · {c.status}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-mono-num text-[#667781] shrink-0">
                          {formatDateDDMMYYYY(new Date(c.createdAt))}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {(panelKey === 'payments' || panelKey === 'subscriptions') && (
            <div className="space-y-3">
              <p className="text-xs text-[#54656f] leading-relaxed">
                {panelKey === 'payments'
                  ? 'View your Glamour Galleria orders, bills, and UPI payment confirmations directly inside your customer account.'
                  : 'Check or activate your ₹99 Glamour Galleria 28-Day Free Delivery Pass directly in your customer account.'}
              </p>
              {onOpenStoreOrders ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStoreOrders();
                  }}
                  className="min-h-[44px] w-full rounded-xl bg-[#0F4C5C] px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                >
                  Open Customer Orders &amp; Subscriptions
                </button>
              ) : (
                <a
                  href={storefrontUrl}
                  className="min-h-[44px] w-full inline-flex items-center justify-center rounded-xl bg-[#0F4C5C] px-4 py-2.5 text-xs font-bold text-white"
                >
                  Go to Glamour Galleria
                </a>
              )}
            </div>
          )}

          {panelKey === 'account' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-1">
                <div className="text-xs font-bold text-[#111b21]">{customer.name}</div>
                <div className="text-xs font-mono-num text-[#0F4C5C]">
                  ID: {customer.id}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProfile();
                }}
                className="min-h-[44px] w-full rounded-xl bg-[#0F4C5C] px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                Manage Customer Profile &amp; Contacts
              </button>
              {onSignOut && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignOut();
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-xs font-bold text-[#BE123C] cursor-pointer"
                >
                  Sign Out
                </button>
              )}
            </div>
          )}

          {panelKey === 'privacy' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#E5E7EB] p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#111b21]">
                    Hide masked phone tail in directory
                  </div>
                  <div className="text-[11px] text-[#667781]">
                    Only display your name, ID, and city when customers search
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePrefs({ hidePhoneTail: !prefs.hidePhoneTail })
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    prefs.hidePhoneTail
                      ? 'bg-[#0F4C5C] text-white'
                      : 'bg-[#F1F5F9] text-[#111b21]'
                  }`}
                >
                  {prefs.hidePhoneTail ? 'Hidden' : 'Visible'}
                </button>
              </div>
              <div className="rounded-2xl border border-[#E5E7EB] p-4 flex items-start gap-2.5">
                <UserCheck className="w-4 h-4 text-[#0F4C5C] shrink-0 mt-0.5" />
                <div className="text-xs text-[#54656f]">
                  Connection requests are always enforced: other customers must be accepted by you before sending messages or starting audio/video calls.
                </div>
              </div>
            </div>
          )}

          {(panelKey === 'chats' || panelKey === 'appearance' || panelKey === 'accessibility') && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#111b21]">
                  Chat Wallpaper
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['classic', 'pearl', 'slate'] as const).map((wp) => (
                    <button
                      key={wp}
                      type="button"
                      onClick={() => onUpdatePrefs({ wallpaper: wp })}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold capitalize cursor-pointer ${
                        prefs.wallpaper === wp
                          ? 'border-[#0F4C5C] bg-[#F0FDFA] text-[#0F4C5C]'
                          : 'border-[#E5E7EB] bg-white text-[#54656f]'
                      }`}
                    >
                      {wp}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold text-[#111b21]">
                  Message Text Size
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['compact', 'default', 'large'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onUpdatePrefs({ textSize: sz })}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold capitalize cursor-pointer ${
                        prefs.textSize === sz
                          ? 'border-[#0F4C5C] bg-[#F0FDFA] text-[#0F4C5C]'
                          : 'border-[#E5E7EB] bg-white text-[#54656f]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] p-3.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold">Enter key sends message</div>
                  <div className="text-[11px] text-[#667781]">
                    Press Enter in chat box to send immediately
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePrefs({ enterToSend: !prefs.enterToSend })
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    prefs.enterToSend
                      ? 'bg-[#0F4C5C] text-white'
                      : 'bg-[#F1F5F9] text-[#111b21]'
                  }`}
                >
                  {prefs.enterToSend ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          )}

          {panelKey === 'notifications' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#E5E7EB] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold">In-App Sounds &amp; Ringtone</div>
                  <div className="text-[11px] text-[#667781]">
                    Message chimes and incoming call ringtones
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleSoundsMuted}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    soundsMuted
                      ? 'bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]'
                      : 'bg-[#0F4C5C] text-white'
                  }`}
                >
                  {soundsMuted ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5" />
                      <span>Muted</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Sound On</span>
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold">Browser Call Notifications</div>
                  <div className="text-[11px] text-[#667781]">
                    Status: {notifPermission}
                  </div>
                </div>
                {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={() =>
                      void requestGgNotificationPermission().then(
                        onUpdateNotifPermission
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#0F4C5C] text-xs font-bold text-white cursor-pointer"
                  >
                    Allow Alerts
                  </button>
                )}
              </div>
            </div>
          )}

          {panelKey === 'storage' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <HardDrive className="w-4 h-4 text-[#0F4C5C]" />
                  <span>Media &amp; Call Policy</span>
                </div>
                <ul className="text-xs text-[#54656f] space-y-1.5 list-disc pl-4">
                  <li>Photos &amp; videos uploaded to chats use Cloudinary (~80–100KB image compression).</li>
                  <li>Audio &amp; video calls stream live peer-to-peer via WebRTC — zero call streams are saved to Firestore or Cloudinary.</li>
                  <li>Active conversations: {threads.length} · Recent media threads: {mediaMessageCount}.</li>
                </ul>
              </div>
            </div>
          )}

          {panelKey === 'language' && (
            <div className="space-y-2">
              {(
                [
                  { id: 'en', label: 'English', sub: 'Default UI language' },
                  { id: 'bn', label: 'বাংলা (Bengali)', sub: 'কুইক লেবেল বাংলায় দেখাবে' },
                  { id: 'hi', label: 'हिन्दी (Hindi)', sub: 'मुख्य लेबल हिन्दी में दिखेंगे' },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => onUpdatePrefs({ language: lang.id })}
                  className={`w-full p-3.5 rounded-2xl border flex items-center justify-between text-left cursor-pointer ${
                    prefs.language === lang.id
                      ? 'border-[#0F4C5C] bg-[#F0FDFA]'
                      : 'border-[#E5E7EB] bg-white'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-[#111b21]">{lang.label}</div>
                    <div className="text-[11px] text-[#667781]">{lang.sub}</div>
                  </div>
                  {prefs.language === lang.id && (
                    <Check className="w-4 h-4 text-[#0F4C5C]" />
                  )}
                </button>
              ))}
            </div>
          )}

          {panelKey === 'help' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-1.5">
                <div className="text-xs font-bold text-[#111b21]">
                  Using GG MESSAGE
                </div>
                <p className="text-xs text-[#54656f] leading-relaxed">
                  Tap the floating new-chat button to search registered customers by Name, Customer ID, or City. Once connected, you can exchange compressed photos/videos and make audio or video calls directly.
                </p>
              </div>
              <a
                href={storefrontUrl}
                className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-xs font-bold text-[#0F4C5C]"
              >
                <Eye className="w-4 h-4" />
                <span>Visit Glamour Galleria Store</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
