import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  ArrowLeft,
  Ban,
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
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Palette,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Client,
  CustomerChatPeer,
  GgCallMode,
  GgCallSession,
  GgChatThread,
  GgConnectionRecord,
  GgProfileInfoVisibility,
  GgProfileRoleType,
} from '../types/business';
import { api, formatApiError } from '../utils/api';
import {
  dataUrlToFile,
  deriveDefaultGgHandle,
  formatDateDDMMYYYY,
  formatGgHandle,
  normalizeAsianPhone,
  resizeImageFileToDataUrl,
  stripPlus91Prefix,
} from '../utils/calculations';
import {
  isInternalCustomerAuthEmail,
  isValidRecoveryEmail,
  normalizeRecoveryEmail,
} from '../utils/customerPhoneAuth';
import { uploadMediaToCloudinary } from '../utils/cloudinary';
import {
  playGgMessageTapSound,
  requestGgNotificationPermission,
  unlockGgAudio,
} from '../utils/ggRingtone';
import { requestUserMediaStream } from '../utils/mediaPermissions';
import {
  CustomerAvatar,
  GgVerifiedBlueTick,
  ProfilePhotoLightbox,
} from './CustomerAvatar';
import { PWAInstallButton } from './PWAInstallButton';

export type GgOverflowMenuAction =
  | 'theme'
  | 'new-group'
  | 'communities'
  | 'lists'
  | 'linked-devices'
  | 'starred'
  | 'events'
  | 'settings'
  | 'logout';

export type GgSettingsSectionId =
  | 'payments'
  | 'subscriptions'
  | 'linked-devices'
  | 'account'
  | 'kyc'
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

export type GgAppThemePreset =
  | 'classic'
  | 'teal'
  | 'rose'
  | 'lavender'
  | 'midnight'
  | 'custom';

export type GgChatThemePreset = 'classic' | 'pearl' | 'slate' | 'mint' | 'night';

export interface GgChatThreadThemeConfig {
  preset?: GgChatThemePreset;
  imageUrl?: string;
}

export interface GgMessageUserPrefs {
  wallpaper: 'classic' | 'pearl' | 'slate';
  textSize: 'compact' | 'default' | 'large';
  enterToSend: boolean;
  hidePhoneTail: boolean;
  highContrastCalls: boolean;
  language: 'en' | 'bn' | 'hi';
  appThemePreset: GgAppThemePreset;
  appThemeImageUrl?: string;
  chatThemesByThread: Record<string, GgChatThreadThemeConfig>;
  mutedPeerIds: string[];
  blockedPeerIds: string[];
  clearedAtByThread: Record<string, string>;
}

export const DEFAULT_GG_USER_PREFS: GgMessageUserPrefs = {
  wallpaper: 'classic',
  textSize: 'default',
  enterToSend: true,
  hidePhoneTail: false,
  highContrastCalls: false,
  language: 'en',
  appThemePreset: 'classic',
  appThemeImageUrl: '',
  chatThemesByThread: {},
  mutedPeerIds: [],
  blockedPeerIds: [],
  clearedAtByThread: {},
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

const LEGACY_PREFS_STORAGE_KEY = 'gg_message_user_prefs_v1';

function getPrefsStorageKey(userId?: string): string {
  const cleanId = String(userId || '').trim();
  return cleanId ? `gg_message_user_prefs_v2_${cleanId}` : LEGACY_PREFS_STORAGE_KEY;
}

export function readGgUserPrefs(userId?: string): GgMessageUserPrefs {
  try {
    const key = getPrefsStorageKey(userId);
    const raw =
      window.localStorage.getItem(key) ||
      (userId ? window.localStorage.getItem(LEGACY_PREFS_STORAGE_KEY) : null);
    if (!raw) return DEFAULT_GG_USER_PREFS;
    const parsed = JSON.parse(raw) as Partial<GgMessageUserPrefs>;
    return {
      ...DEFAULT_GG_USER_PREFS,
      ...parsed,
      chatThemesByThread:
        parsed.chatThemesByThread && typeof parsed.chatThemesByThread === 'object'
          ? parsed.chatThemesByThread
          : {},
      mutedPeerIds: Array.isArray(parsed.mutedPeerIds) ? parsed.mutedPeerIds : [],
      blockedPeerIds: Array.isArray(parsed.blockedPeerIds)
        ? parsed.blockedPeerIds
        : [],
      clearedAtByThread:
        parsed.clearedAtByThread && typeof parsed.clearedAtByThread === 'object'
          ? parsed.clearedAtByThread
          : {},
    };
  } catch {
    return DEFAULT_GG_USER_PREFS;
  }
}

export function writeGgUserPrefs(prefs: GgMessageUserPrefs, userId?: string): void {
  try {
    window.localStorage.setItem(getPrefsStorageKey(userId), JSON.stringify(prefs));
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
  danger?: boolean;
}> = [
  { id: 'theme', label: 'Theme', icon: Palette },
  { id: 'new-group', label: 'New group', icon: Users },
  { id: 'communities', label: 'Communities', icon: Globe },
  { id: 'lists', label: 'Lists', icon: ListFilter },
  { id: 'linked-devices', label: 'Linked devices', icon: Laptop },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'events', label: 'Events', icon: CalendarDays },
  { id: 'settings', label: 'Settings', icon: Shield },
  { id: 'logout', label: 'Logout / Sign Out', icon: LogOut, danger: true },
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
              className={`w-full min-h-[44px] px-4 py-2.5 flex items-center gap-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                item.danger
                  ? 'text-[#BE123C] border-t border-[#F1F5F9] mt-1 pt-2.5 hover:bg-[#FFF1F2]'
                  : 'text-[#111b21] hover:bg-[#F3F4F6] active:bg-[#E5E7EB]'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  item.danger ? 'text-[#BE123C]' : 'text-[#0F4C5C]'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
};

/* ---------------- SHORT LINK QR MODAL (MY CODE + SCAN CODE) ---------------- */

interface GgQrCardModalProps {
  open: boolean;
  initialTab?: 'my-code' | 'scan-code';
  customer: Client;
  messengerUrl: string;
  onClose: () => void;
  onOpenPeer?: (peer: CustomerChatPeer) => void;
  onShareFeedback?: (msg: string) => void;
}

export const GgQrCardModal: React.FC<GgQrCardModalProps> = ({
  open,
  initialTab = 'my-code',
  customer,
  messengerUrl,
  onClose,
  onOpenPeer,
  onShareFeedback,
}) => {
  const [activeTab, setActiveTab] = useState<'my-code' | 'scan-code'>(initialTab);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  // Live QR Scanner state
  const scanVideoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scanStreamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const qrImageInputRef = useRef<HTMLInputElement | null>(null);
  const [scanActive, setScanActive] = useState(false);
  const [scanError, setScanError] = useState('');
  const [resolvingCode, setResolvingCode] = useState(false);
  const [manualCodeInput, setManualCodeInput] = useState('');

  const handle = useMemo(() => deriveDefaultGgHandle(customer), [customer]);
  const shortLinkUrl = useMemo(() => {
    const base = String(messengerUrl || 'https://message.glamourgalleria.top').replace(
      /\/+$/,
      ''
    );
    return `${base}/?gg_chat=${encodeURIComponent(customer.id)}&handle=${encodeURIComponent(
      handle
    )}`;
  }, [messengerUrl, customer.id, handle]);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setScanError('');
      setManualCodeInput('');
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void QRCode.toDataURL(shortLinkUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#0F4C5C', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [open, shortLinkUrl]);

  const stopCameraScanner = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (scanStreamRef.current) {
      for (const track of scanStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      scanStreamRef.current = null;
    }
    if (scanVideoRef.current) {
      scanVideoRef.current.srcObject = null;
    }
    setScanActive(false);
  };

  useEffect(() => {
    return () => {
      stopCameraScanner();
    };
  }, []);

  useEffect(() => {
    if (!open || activeTab !== 'scan-code') {
      stopCameraScanner();
    }
  }, [open, activeTab]);

  const handleResolvedRawPayload = async (rawPayload: string) => {
    const clean = String(rawPayload || '').trim();
    if (!clean || resolvingCode) return;
    stopCameraScanner();
    setScanError('');
    setResolvingCode(true);
    try {
      const peer = await api.findGgMessagePeerByHandleOrId(customer.id, clean);
      if (!peer) {
        setScanError(
          `No registered GG MESSAGE profile matched "${clean.slice(0, 60)}". Check the QR code, @handle.top, or ID and retry.`
        );
        return;
      }
      onShareFeedback?.(`Connected to ${peer.name} (${formatGgHandle(peer.ggHandle, peer.name, peer.id)})`);
      onClose();
      onOpenPeer?.(peer);
    } catch (err) {
      setScanError(formatApiError(err, 'Could not resolve this QR code or handle.'));
    } finally {
      setResolvingCode(false);
    }
  };

  const startCameraScanner = async () => {
    stopCameraScanner();
    setScanError('');
    try {
      const stream = await requestUserMediaStream('camera', {
        facingMode: 'environment',
      });
      scanStreamRef.current = stream;
      setScanActive(true);
      window.requestAnimationFrame(() => {
        if (scanVideoRef.current) {
          scanVideoRef.current.srcObject = stream;
          void scanVideoRef.current.play().catch(() => undefined);
        }
      });

      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (src: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;
      const detector = DetectorCtor
        ? new DetectorCtor({ formats: ['qr_code'] })
        : null;

      scanTimerRef.current = window.setInterval(() => {
        const video = scanVideoRef.current;
        const canvas = scanCanvasRef.current;
        if (!video || !canvas || video.readyState < 2 || video.videoWidth <= 0) {
          return;
        }

        const runDetect = async () => {
          if (detector) {
            try {
              const found = await detector.detect(video);
              const val = found?.[0]?.rawValue?.trim();
              if (val) {
                void handleResolvedRawPayload(val);
                return;
              }
            } catch {
              // fall back to jsQR below
            }
          }

          const w = Math.min(640, video.videoWidth);
          const h = Math.round((video.videoHeight * w) / video.videoWidth);
          if (w <= 0 || h <= 0) return;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, w, h);
          const imgData = ctx.getImageData(0, 0, w, h);
          const decoded = jsQR(imgData.data, w, h, {
            inversionAttempts: 'dontInvert',
          });
          if (decoded?.data) {
            void handleResolvedRawPayload(decoded.data);
          }
        };

        void runDetect();
      }, 240);
    } catch (err) {
      stopCameraScanner();
      setScanError(
        formatApiError(err, 'Camera access failed. Check camera permissions or upload a QR photo.')
      );
    }
  };

  useEffect(() => {
    if (open && activeTab === 'scan-code' && !scanStreamRef.current && !resolvingCode) {
      void startCameraScanner();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeTab]);

  const handleQrImageSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = scanCanvasRef.current || document.createElement('canvas');
        const maxSide = 900;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h);
        const decoded = jsQR(data.data, w, h, { inversionAttempts: 'attemptBoth' });
        if (decoded?.data) {
          void handleResolvedRawPayload(decoded.data);
        } else {
          setScanError('No valid QR code detected in the selected image.');
        }
      };
      img.onerror = () => setScanError('Could not read the selected image.');
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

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

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shortLinkUrl);
      setCopiedLink(true);
      onShareFeedback?.('Short QR link copied.');
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      onShareFeedback?.(shortLinkUrl);
    }
  };

  const handleShareCard = async () => {
    const shareText = `Chat & call with me on GG MESSAGE as ${handle} (ID: ${customer.id}): ${shortLinkUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'GG MESSAGE Short Link QR',
          text: shareText,
          url: shortLinkUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareText);
      onShareFeedback?.('Short link invite copied to clipboard.');
    } catch {
      // cancelled share
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Short link QR"
      onClick={() => {
        stopCameraScanner();
        onClose();
      }}
      className="fixed inset-0 z-[10010] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl border border-[#E5E7EB] bg-white shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
      >
        {/* Top Bar */}
        <div className="px-5 pt-4 pb-3 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
          <div className="text-left">
            <h3 className="text-base font-bold text-[#111b21]">Short link QR</h3>
            <p className="text-[11px] text-[#667781]">
              Share your {handle} link or scan another profile
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCameraScanner();
              onClose();
            }}
            aria-label="Close Short link QR"
            className="w-10 h-10 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#54656f] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MY CODE / SCAN CODE Tabs */}
        <div className="grid grid-cols-2 border-b border-[#E5E7EB] bg-[#F8FAFC]">
          <button
            type="button"
            onClick={() => setActiveTab('my-code')}
            className={`py-3 text-xs font-bold tracking-wide uppercase border-b-2 transition-colors cursor-pointer ${
              activeTab === 'my-code'
                ? 'border-[#0F4C5C] text-[#0F4C5C] bg-white'
                : 'border-transparent text-[#667781] hover:text-[#111b21]'
            }`}
          >
            MY CODE
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('scan-code')}
            className={`py-3 text-xs font-bold tracking-wide uppercase border-b-2 transition-colors cursor-pointer ${
              activeTab === 'scan-code'
                ? 'border-[#0F4C5C] text-[#0F4C5C] bg-white'
                : 'border-transparent text-[#667781] hover:text-[#111b21]'
            }`}
          >
            SCAN CODE
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-center">
          {activeTab === 'my-code' ? (
            <>
              <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-5">
                <CustomerAvatar
                  photoDataUrl={customer.profilePhotoDataUrl}
                  name={customer.name}
                  size={56}
                />
                <div className="min-w-0 max-w-full">
                  <div className="text-sm font-bold text-[#111b21] truncate">
                    {customer.name}
                  </div>
                  <div className="text-xs font-bold text-[#0F4C5C] truncate mt-0.5">
                    {handle}
                  </div>
                  <div className="text-[11px] font-mono-num text-[#667781] truncate mt-0.5">
                    ID: {customer.id}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-white border border-[#E5E7EB] shadow-xs mt-1">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR code for ${handle}`}
                      className="w-44 h-44 object-contain block"
                    />
                  ) : (
                    <div className="w-44 h-44 flex items-center justify-center">
                      <Loader2 className="w-6 h-6 animate-spin text-[#0F4C5C]" />
                    </div>
                  )}
                </div>

                <div className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-[10px] font-mono-num text-[#54656f] break-all">
                  {shortLinkUrl}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#D1D5DB] bg-white px-2.5 py-2 text-[11px] font-bold text-[#111b21] hover:bg-[#F9FAFB] cursor-pointer"
                >
                  {copiedId ? (
                    <Check className="w-3.5 h-3.5 text-[#0F4C5C]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId ? 'ID Copied' : 'Copy ID'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#D1D5DB] bg-white px-2.5 py-2 text-[11px] font-bold text-[#111b21] hover:bg-[#F9FAFB] cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-[#0F4C5C]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareCard()}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl bg-[#0F4C5C] px-2.5 py-2 text-[11px] font-bold text-white hover:bg-[#0c3e4b] cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-3.5">
              <div className="relative mx-auto w-full aspect-square max-w-[260px] rounded-2xl overflow-hidden bg-[#0B1120] border border-[#E5E7EB] flex items-center justify-center">
                <video
                  ref={scanVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <canvas ref={scanCanvasRef} className="hidden" />
                {!scanActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#0B1120]/90 p-4 text-white">
                    <ScanLine className="w-9 h-9 text-teal-300" />
                    <p className="text-xs text-slate-300">
                      {resolvingCode
                        ? 'Looking up profile...'
                        : 'Camera paused. Tap Start Camera or upload a QR photo.'}
                    </p>
                    {!resolvingCode && (
                      <button
                        type="button"
                        onClick={() => void startCameraScanner()}
                        className="rounded-xl bg-[#0F4C5C] px-4 py-2 text-xs font-bold text-white hover:bg-[#0c3e4b] cursor-pointer"
                      >
                        Start Camera
                      </button>
                    )}
                  </div>
                )}
                {scanActive && (
                  <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-teal-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
                )}
              </div>

              {scanError && (
                <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 text-[11px] font-semibold text-[#BE123C] text-left">
                  {scanError}
                </div>
              )}

              <input
                ref={qrImageInputRef}
                type="file"
                accept="image/*"
                onChange={handleQrImageSelected}
                className="sr-only"
              />

              <button
                type="button"
                disabled={resolvingCode}
                onClick={() => qrImageInputRef.current?.click()}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-[#F8FAFC] px-4 py-2 text-xs font-bold text-[#111b21] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#0F4C5C]" />
                <span>Scan QR from Gallery Photo</span>
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleResolvedRawPayload(manualCodeInput);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={manualCodeInput}
                  onChange={(e) => setManualCodeInput(e.target.value)}
                  placeholder="Or paste @handle.top, ID, or QR link"
                  className="flex-1 min-w-0 rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111b21] placeholder:text-[#667781] focus:border-[#0F4C5C] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={resolvingCode || !manualCodeInput.trim()}
                  className="rounded-xl bg-[#0F4C5C] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0c3e4b] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  Open
                </button>
              </form>
            </div>
          )}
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
  onOpenQrScanner: () => void;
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
  onOpenQrScanner,
  onSelectSection,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [photoLightboxOpen, setPhotoLightboxOpen] = useState(false);
  const handle = useMemo(() => deriveDefaultGgHandle(customer), [customer]);
  const fullPhoneDisplay = useMemo(() => {
    const candidates = [
      customer.normalizedPhone,
      customer.mobile,
      customer.whatsapp,
      customer.phone,
    ];
    for (const c of candidates) {
      const raw = String(c || '').trim();
      if (!raw) continue;
      const check = normalizeAsianPhone(raw);
      if (check.valid && check.formatted) return check.formatted;
      if (raw.startsWith('+')) return raw;
    }
    return '';
  }, [customer.normalizedPhone, customer.mobile, customer.whatsapp, customer.phone]);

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
        id: 'kyc',
        label: 'KYC Verification',
        subtitle:
          customer.kycVerified && customer.kycEmail
            ? `KYC Verified · ${customer.kycEmail}`
            : 'Verify your Email/Gmail with OTP for 2-step login security',
        icon: ShieldCheck,
      },
      {
        id: 'privacy',
        label: 'Privacy',
        subtitle: `Info: ${
          customer.infoVisibility === 'only_me'
            ? 'Only Me'
            : customer.infoVisibility === 'friends'
              ? 'Friends Only'
              : 'Everyone'
        } · Blocked (${
          new Set([
            ...(prefs.blockedPeerIds || []),
            ...(customer.blockedUserIds || []),
            ...(customer.ggBlockedPeerIds || []),
          ]).size
        })`,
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
      customer.kycVerified,
      customer.kycEmail,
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
      <header className="shrink-0 h-14 px-2 sm:px-4 border-b border-[#F5DCE6] bg-[#FFF8FB] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to GG MESSAGE inbox"
            className="w-11 h-11 rounded-full hover:bg-[#FCE7EF] flex items-center justify-center text-[#111b21] cursor-pointer shrink-0"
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
          className="w-11 h-11 rounded-full hover:bg-[#FCE7EF] flex items-center justify-center text-[#54656f] cursor-pointer shrink-0"
        >
          {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
        </button>
      </header>

      {searchOpen && (
        <div className="shrink-0 px-4 py-2.5 border-b border-[#F5DCE6] bg-[#FFF4F8]">
          <input
            type="search"
            autoFocus
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Search settings..."
            className="w-full rounded-full border border-[#F5DCE6] bg-white px-4 py-2 text-xs text-[#111b21] placeholder:text-[#667781] focus:border-[#EC5A87] focus:outline-none"
          />
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {/* Top User Profile Card (Avatar opens lightbox; name card opens Customer Profile) */}
        <div className="px-4 py-3.5 border-b border-[#F5DCE6] bg-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <CustomerAvatar
              photoDataUrl={customer.profilePhotoDataUrl}
              name={customer.name}
              size={56}
              onClick={() => setPhotoLightboxOpen(true)}
              ariaLabel={`View ${customer.name} profile photo`}
            />
            <button
              type="button"
              onClick={() => {
                void unlockGgAudio();
                playGgMessageTapSound();
                onOpenCustomerProfile();
              }}
              className="min-w-0 flex-1 text-left group cursor-pointer"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-base font-bold text-[#111b21] truncate group-hover:text-[#E14D7C] transition-colors">
                  {customer.name}
                </span>
                {customer.kycVerified && customer.kycEmail && (
                  <GgVerifiedBlueTick size={15} />
                )}
              </div>
              <div className="text-xs font-semibold text-[#E14D7C] truncate mt-0.5">
                {handle} · <span className="font-mono-num">ID: {customer.id}</span>
              </div>
              <div className="text-xs text-[#667781] truncate mt-0.5">
                {[fullPhoneDisplay, customer.city].filter(Boolean).join(' · ') ||
                  (customer.isGuest || customer.authProvider === 'guest'
                    ? 'Guest profile · Tap to edit name, handle & photo'
                    : 'Tap to view & edit profile details')}
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenQrCard}
              aria-label="Short link QR (MY CODE)"
              title="Short link QR (MY CODE)"
              className="w-11 h-11 rounded-full hover:bg-[#FCE7EF] flex items-center justify-center text-[#E14D7C] cursor-pointer"
            >
              <QrCode className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenQrScanner}
              aria-label="Scan QR Code"
              title="Scan QR Code"
              className="w-11 h-11 rounded-full hover:bg-[#FCE7EF] flex items-center justify-center text-[#E14D7C] cursor-pointer"
            >
              <ScanLine className="w-5 h-5" />
            </button>
          </div>
        </div>

        <ProfilePhotoLightbox
          open={photoLightboxOpen}
          photoDataUrl={customer.profilePhotoDataUrl}
          name={customer.name}
          subtitle={fullPhoneDisplay || handle}
          onClose={() => setPhotoLightboxOpen(false)}
        />

        {/* Structured Settings List */}
        <div className="divide-y divide-[#FCE7EF]">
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
                className="w-full min-h-[60px] px-4 py-3 flex items-center gap-4 text-left hover:bg-[#FFF8FB] active:bg-[#FCE7EF]/60 transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-[#FCE7EF] text-[#E14D7C] flex items-center justify-center shrink-0">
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

/* ---------------- KYC EMAIL + OTP VERIFICATION CARD ---------------- */

export const GgEmailKycCard: React.FC<{
  customer: Client;
  onClientUpdated?: (updated: Client) => void;
}> = ({ customer, onClientUpdated }) => {
  const defaultEmailCandidate = useMemo(() => {
    const raw = String(
      customer.kycEmail || customer.email || customer.recoveryEmail || ''
    ).trim();
    return raw && !isInternalCustomerAuthEmail(raw) ? raw : '';
  }, [customer.kycEmail, customer.email, customer.recoveryEmail]);

  const [emailInput, setEmailInput] = useState(defaultEmailCandidate);
  const [otpInput, setOtpInput] = useState('');
  const [otpSession, setOtpSession] = useState<{
    otpId: string;
    email: string;
    challengeToken: string;
    resendAvailableAt: string;
  } | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [kycError, setKycError] = useState('');
  const [kycSuccess, setKycSuccess] = useState('');

  useEffect(() => {
    if (!otpSession?.resendAvailableAt) {
      setCooldownSec(0);
      return;
    }
    const updateRemaining = () => {
      const targetMs = Date.parse(otpSession.resendAvailableAt);
      if (Number.isNaN(targetMs)) {
        setCooldownSec(0);
        return;
      }
      const rem = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      setCooldownSec(rem);
    };
    updateRemaining();
    const id = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(id);
  }, [otpSession?.resendAvailableAt]);

  const handleSendKycOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setKycError('');
    setKycSuccess('');
    const cleanEmail = normalizeRecoveryEmail(emailInput);
    if (!isValidRecoveryEmail(cleanEmail) || isInternalCustomerAuthEmail(cleanEmail)) {
      setKycError('Please enter a valid Email / Gmail address.');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await api.sendEmailOtp(cleanEmail, 'gg_kyc_verify');
      setOtpSession({
        otpId: res.otpId,
        email: res.email,
        challengeToken: res.challengeToken,
        resendAvailableAt: res.resendAvailableAt,
      });
      setOtpInput('');
      setKycSuccess(`6-digit OTP sent to ${res.email}. Enter it below to verify KYC.`);
    } catch (err) {
      setKycError(formatApiError(err, 'Could not send KYC OTP. Please try again.'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyKycOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setKycError('');
    setKycSuccess('');
    if (!otpSession) {
      setKycError('Please send an OTP to your Email first.');
      return;
    }
    const cleanCode = otpInput.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setKycError('Please enter the 6-digit numeric OTP from your email.');
      return;
    }
    setVerifyingOtp(true);
    try {
      await api.verifyEmailOtp({
        otpId: otpSession.otpId,
        email: otpSession.email,
        purpose: 'gg_kyc_verify',
        code: cleanCode,
        challengeToken: otpSession.challengeToken,
      });
      const updated = await api.completeClientEmailKyc({
        clientId: customer.id,
        email: otpSession.email,
        otpId: otpSession.otpId,
      });
      setOtpSession(null);
      setOtpInput('');
      setKycSuccess('Email KYC Verification completed! Future phone logins will verify via OTP.');
      onClientUpdated?.(updated);
    } catch (err) {
      setKycError(formatApiError(err, 'Could not verify OTP. Please check the code and retry.'));
    } finally {
      setVerifyingOtp(false);
    }
  };

  const isVerified = Boolean(customer.kycVerified && customer.kycEmail);

  return (
    <section className="rounded-2xl border border-[#F5DCE6] bg-white p-4 sm:p-5 space-y-3 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
              isVerified
                ? 'bg-[#EFF6FF] text-[#1877F2]'
                : 'bg-[#FCE7EF] text-[#E14D7C]'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-[#111b21]">
              KYC Verification
            </h4>
            <p className="text-xs text-[#667781]">
              {isVerified
                ? 'Your account has a verified Blue Tick badge & 2-step email protection.'
                : 'Complete KYC verification to get a Blue Tick verified badge on your profile.'}
            </p>
          </div>
        </div>
        {isVerified ? (
          <span className="inline-flex items-center gap-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-bold text-[#1D4ED8] shrink-0">
            <GgVerifiedBlueTick size={14} />
            <span>KYC Verified</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-bold text-[#B45309] shrink-0">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>KYC Waiting</span>
          </span>
        )}
      </div>

      {kycError && (
        <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-semibold text-[#BE123C]">
          {kycError}
        </div>
      )}

      {kycSuccess && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-xs font-semibold text-[#15803D]">
          {kycSuccess}
        </div>
      )}

      {isVerified ? (
        <div className="rounded-xl border border-[#A7F3D0] bg-[#F0FDF4]/70 p-3.5 space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#065F46]">
            <Mail className="w-4 h-4 shrink-0" />
            <span className="truncate">{customer.kycEmail}</span>
          </div>
          <div className="text-[11px] text-[#047857]">
            {customer.kycVerifiedAt && !Number.isNaN(Date.parse(customer.kycVerifiedAt))
              ? `Verified on ${formatDateDDMMYYYY(new Date(customer.kycVerifiedAt))} · `
              : ''}
            Future phone-number sign-ins on new devices will send an OTP to this verified email.
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <form onSubmit={(e) => void handleSendKycOtp(e)} noValidate className="space-y-2.5">
            <div>
              <label
                htmlFor={`gg-kyc-email-${customer.id}`}
                className="block text-xs font-semibold text-[#374151] mb-1"
              >
                Email / Gmail Address
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id={`gg-kyc-email-${customer.id}`}
                  type="email"
                  required
                  disabled={sendingOtp || verifyingOtp}
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    if (otpSession && normalizeRecoveryEmail(e.target.value) !== otpSession.email) {
                      setOtpSession(null);
                      setOtpInput('');
                    }
                  }}
                  placeholder="yourname@gmail.com"
                  className="flex-1 min-w-0 rounded-xl border border-[#F5DCE6] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingOtp || verifyingOtp || (Boolean(otpSession) && cooldownSec > 0)}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EC5A87] px-4 py-2 text-xs font-bold text-white hover:bg-[#d84875] cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {sendingOtp ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : otpSession ? (
                    <RefreshCw className="w-3.5 h-3.5" />
                  ) : (
                    <Mail className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {sendingOtp
                      ? 'Sending...'
                      : otpSession
                        ? cooldownSec > 0
                          ? `Resend (${cooldownSec}s)`
                          : 'Resend OTP'
                        : 'Send OTP'}
                  </span>
                </button>
              </div>
            </div>
          </form>

          {otpSession && (
            <form
              onSubmit={(e) => void handleVerifyKycOtp(e)}
              noValidate
              className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF]/70 p-3.5 space-y-2.5"
            >
              <div className="text-xs font-semibold text-[#0C4A6E]">
                Enter the 6-digit code sent to <span className="font-bold">{otpSession.email}</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                  className="flex-1 min-w-0 rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm font-mono-num tracking-widest text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={verifyingOtp || sendingOtp || otpInput.trim().length < 6}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#047857] px-4 py-2 text-xs font-bold text-white hover:bg-[#065F46] cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {verifyingOtp ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>{verifyingOtp ? 'Verifying...' : 'Verify OTP'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
};

/* ---------------- REUSABLE PROFILE EDITOR CARD + FORM (Profile Screen & Tools Tab) ---------------- */

function computeAgeFromBirthday(raw?: string): number | null {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) {
    age -= 1;
  }
  return age > 0 && age <= 130 ? age : null;
}

interface GgProfileEditorFormProps {
  customer: Client;
  onClientUpdated?: (updated: Client) => void;
  onOpenQrCard: () => void;
  onOpenQrScanner?: () => void;
  onOpenStoreOrders?: () => void;
  hideKycCard?: boolean;
}

export const GgProfileEditorForm: React.FC<GgProfileEditorFormProps> = ({
  customer,
  onClientUpdated,
  onOpenQrCard,
  onOpenQrScanner,
  onOpenStoreOrders,
  hideKycCard = false,
}) => {
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [photoLightboxOpen, setPhotoLightboxOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(customer.name || '');
  const [handleDraft, setHandleDraft] = useState(() => deriveDefaultGgHandle(customer));
  const [whatsappDraft, setWhatsappDraft] = useState(() =>
    stripPlus91Prefix(customer.whatsapp || customer.mobile || '')
  );
  const [addressDraft, setAddressDraft] = useState(customer.address || '');
  const [cityDraft, setCityDraft] = useState(customer.city || '');
  const [stateDraft, setStateDraft] = useState(customer.state || '');
  const [pinDraft, setPinDraft] = useState(customer.pinCode || '');
  const [bioDraft, setBioDraft] = useState(customer.bio || '');
  const [birthdayDraft, setBirthdayDraft] = useState(customer.birthday || '');
  const [ageDraft, setAgeDraft] = useState(
    typeof customer.age === 'number' && customer.age > 0 ? String(customer.age) : ''
  );
  const [countryDraft, setCountryDraft] = useState(customer.country || '');
  const [districtDraft, setDistrictDraft] = useState(customer.district || '');
  const [roleTypeDraft, setRoleTypeDraft] = useState<GgProfileRoleType | ''>(
    customer.roleType || ''
  );
  const [schoolNameDraft, setSchoolNameDraft] = useState(customer.schoolName || '');
  const [workTitleDraft, setWorkTitleDraft] = useState(customer.workTitle || '');
  const [infoVisibilityDraft, setInfoVisibilityDraft] =
    useState<GgProfileInfoVisibility>(customer.infoVisibility || 'everyone');

  const [photoUploading, setPhotoUploading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [profileError, setProfileError] = useState('');
  const [copiedId, setCopiedId] = useState(false);

  const fullPhoneDisplay = useMemo(() => {
    const candidates = [
      customer.normalizedPhone,
      customer.mobile,
      customer.whatsapp,
      customer.phone,
    ];
    for (const c of candidates) {
      const raw = String(c || '').trim();
      if (!raw) continue;
      const check = normalizeAsianPhone(raw);
      if (check.valid && check.formatted) return check.formatted;
      if (raw.startsWith('+')) return raw;
    }
    return '';
  }, [customer.normalizedPhone, customer.mobile, customer.whatsapp, customer.phone]);

  useEffect(() => {
    setNameDraft(customer.name || '');
    setHandleDraft(deriveDefaultGgHandle(customer));
    setWhatsappDraft(stripPlus91Prefix(customer.whatsapp || customer.mobile || ''));
    setAddressDraft(customer.address || '');
    setCityDraft(customer.city || '');
    setStateDraft(customer.state || '');
    setPinDraft(customer.pinCode || '');
    setBioDraft(customer.bio || '');
    setBirthdayDraft(customer.birthday || '');
    setAgeDraft(
      typeof customer.age === 'number' && customer.age > 0 ? String(customer.age) : ''
    );
    setCountryDraft(customer.country || '');
    setDistrictDraft(customer.district || '');
    setRoleTypeDraft(customer.roleType || '');
    setSchoolNameDraft(customer.schoolName || '');
    setWorkTitleDraft(customer.workTitle || '');
    setInfoVisibilityDraft(customer.infoVisibility || 'everyone');
  }, [
    customer,
    customer.id,
    customer.name,
    customer.ggHandle,
    customer.whatsapp,
    customer.mobile,
    customer.address,
    customer.city,
    customer.state,
    customer.pinCode,
    customer.bio,
    customer.birthday,
    customer.age,
    customer.country,
    customer.district,
    customer.roleType,
    customer.schoolName,
    customer.workTitle,
    customer.infoVisibility,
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
    let parsedAge: number | null = null;
    if (ageDraft.trim()) {
      const num = Number(ageDraft.trim());
      if (!Number.isInteger(num) || num < 1 || num > 130) {
        setProfileError('Age must be a valid whole number between 1 and 130.');
        return;
      }
      parsedAge = num;
    }
    setSavingProfile(true);
    try {
      const formattedHandle = formatGgHandle(handleDraft, nameDraft, customer.id);
      const computedAge = parsedAge ?? computeAgeFromBirthday(birthdayDraft);
      const updated = await api.updateCustomerDisplayProfile(customer.id, {
        name: nameDraft,
        ggHandle: formattedHandle,
        whatsapp: whatsappDraft,
        address: addressDraft,
        city: cityDraft,
        state: stateDraft,
        pinCode: pinDraft,
        bio: bioDraft,
        birthday: birthdayDraft.trim(),
        age: computedAge,
        country: countryDraft,
        district: districtDraft,
        roleType: roleTypeDraft,
        schoolName: roleTypeDraft === 'student' ? schoolNameDraft : '',
        workTitle: roleTypeDraft === 'working' ? workTitleDraft : '',
        infoVisibility: infoVisibilityDraft,
      });
      setHandleDraft(formattedHandle);
      onClientUpdated?.(updated);
      setProfileNotice('Profile details saved.');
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

  const currentHandle = deriveDefaultGgHandle(customer);

  return (
    <div className="space-y-4">
      {/* Identity & Avatar Card */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative shrink-0">
            <CustomerAvatar
              photoDataUrl={customer.profilePhotoDataUrl}
              name={customer.name}
              size={68}
              onClick={() => setPhotoLightboxOpen(true)}
              ariaLabel={`View ${customer.name} profile photo`}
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

          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-[#111b21] truncate">
                {customer.name}
              </h3>
              {customer.kycVerified && customer.kycEmail && (
                <GgVerifiedBlueTick size={16} />
              )}
            </div>
            <div className="text-xs font-bold text-[#0F4C5C] truncate">
              {currentHandle}
            </div>
            <div className="text-[11px] font-mono-num text-[#667781] truncate">
              ID: {customer.id}
            </div>
            {fullPhoneDisplay && (
              <div className="inline-flex items-center gap-1 text-xs font-mono-num font-bold text-[#111b21] truncate">
                <Phone className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                <span>{fullPhoneDisplay}</span>
              </div>
            )}
            <div className="text-[11px] text-[#667781] truncate">
              {(customer.kycEmail || (customer.email && !isInternalCustomerAuthEmail(customer.email) ? customer.email : '')) ||
                (customer.isGuest || customer.authProvider === 'guest'
                  ? 'Guest account · Edit your name, handle or photo'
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
            onClick={onOpenQrCard}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F4C5C] hover:bg-[#F0FDFA] cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            <span>MY CODE</span>
          </button>
          {onOpenQrScanner && (
            <button
              type="button"
              onClick={onOpenQrScanner}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F4C5C] hover:bg-[#F0FDFA] cursor-pointer"
            >
              <ScanLine className="w-4 h-4" />
              <span>SCAN CODE</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyCustomerId()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs font-bold text-[#111b21] hover:bg-[#F1F5F9] cursor-pointer"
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
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0c3e4b] cursor-pointer"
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

      {/* Editable Customer Details */}
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="rounded-2xl border border-[#F5DCE6] bg-white p-4 sm:p-5 space-y-3.5"
      >
        <div>
          <h4 className="text-sm font-bold text-[#111b21]">Profile Details</h4>
          <p className="text-xs text-[#667781]">
            Edit your display name, unique .top handle, and contact address
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {fullPhoneDisplay && (
            <div className="sm:col-span-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#667781]">
                  Registered Mobile Number
                </div>
                <div className="text-xs font-mono-num font-bold text-[#111b21] mt-0.5">
                  {fullPhoneDisplay}
                </div>
              </div>
              <Phone className="w-4 h-4 text-[#0F4C5C] shrink-0" />
            </div>
          )}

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
              Handle (.top)
            </label>
            <input
              type="text"
              value={handleDraft}
              onChange={(e) => setHandleDraft(e.target.value)}
              onBlur={() =>
                setHandleDraft(formatGgHandle(handleDraft, nameDraft, customer.id))
              }
              placeholder="@username.top"
              className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0F4C5C] focus:border-[#0F4C5C] focus:outline-none"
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

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#374151] mb-1">
              Bio
            </label>
            <textarea
              rows={2}
              value={bioDraft}
              onChange={(e) => setBioDraft(e.target.value)}
              placeholder="Write a short bio about yourself..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">
              Birthday (Optional)
            </label>
            <input
              type="date"
              value={birthdayDraft}
              onChange={(e) => {
                setBirthdayDraft(e.target.value);
                const derived = computeAgeFromBirthday(e.target.value);
                if (derived) setAgeDraft(String(derived));
              }}
              className="w-full rounded-xl border border-[#F5DCE6] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">
              Age (Optional)
            </label>
            <input
              type="number"
              min={1}
              max={130}
              value={ageDraft}
              onChange={(e) => setAgeDraft(e.target.value)}
              placeholder="e.g. 19"
              className="w-full rounded-xl border border-[#F5DCE6] bg-white px-3.5 py-2.5 text-xs font-mono-num text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">
              Country
            </label>
            <input
              type="text"
              value={countryDraft}
              onChange={(e) => setCountryDraft(e.target.value)}
              placeholder="e.g. India"
              className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">
              District
            </label>
            <input
              type="text"
              value={districtDraft}
              onChange={(e) => setDistrictDraft(e.target.value)}
              placeholder="e.g. Kolkata"
              className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1">
              Info Visibility
            </label>
            <select
              value={infoVisibilityDraft}
              onChange={(e) =>
                setInfoVisibilityDraft(e.target.value as GgProfileInfoVisibility)
              }
              className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#111b21] focus:border-[#0F4C5C] focus:outline-none"
            >
              <option value="everyone">Everyone</option>
              <option value="friends">Friends Only</option>
              <option value="only_me">Only Me</option>
            </select>
          </div>

          <div className="sm:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-[#374151]">
              Student or Working
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: '', label: 'Not Specified' },
                  { id: 'student', label: 'Student' },
                  { id: 'working', label: 'Working / Job' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id || 'none'}
                  type="button"
                  onClick={() => setRoleTypeDraft(opt.id)}
                  className={`min-h-[40px] rounded-xl border px-2.5 py-2 text-xs font-bold cursor-pointer ${
                    roleTypeDraft === opt.id
                      ? 'border-[#EC5A87] bg-[#FCE7EF] text-[#E14D7C]'
                      : 'border-[#F5DCE6] bg-white text-[#54656f]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {roleTypeDraft === 'student' && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#374151] mb-1">
                School / College Name
              </label>
              <input
                type="text"
                value={schoolNameDraft}
                onChange={(e) => setSchoolNameDraft(e.target.value)}
                placeholder="Enter school, college, or university"
                className="w-full rounded-xl border border-[#F5DCE6] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
              />
            </div>
          )}

          {roleTypeDraft === 'working' && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#374151] mb-1">
                Job Title / Workplace
              </label>
              <input
                type="text"
                value={workTitleDraft}
                onChange={(e) => setWorkTitleDraft(e.target.value)}
                placeholder="e.g. Designer at Studio"
                className="w-full rounded-xl border border-[#F5DCE6] bg-white px-3.5 py-2.5 text-xs text-[#111b21] focus:border-[#EC5A87] focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#EC5A87] px-5 py-2 text-xs font-bold text-white hover:bg-[#d84875] cursor-pointer disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            <span>{savingProfile ? 'Saving...' : 'Save Profile Changes'}</span>
          </button>
        </div>
      </form>

      {/* KYC Email + OTP Verification */}
      {!hideKycCard && (
        <GgEmailKycCard customer={customer} onClientUpdated={onClientUpdated} />
      )}

      <ProfilePhotoLightbox
        open={photoLightboxOpen}
        photoDataUrl={customer.profilePhotoDataUrl}
        name={customer.name}
        subtitle={fullPhoneDisplay || currentHandle}
        onClose={() => setPhotoLightboxOpen(false)}
      />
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
  onOpenQrScanner?: () => void;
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
  onOpenQrScanner,
  onOpenStoreOrders,
  onSignOut,
}) => {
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
          aria-label="Short link QR"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs font-semibold text-[#0F4C5C] hover:bg-[#F0FDFA] cursor-pointer shrink-0"
        >
          <QrCode className="w-4 h-4" />
          <span>Short link QR</span>
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
        <GgProfileEditorForm
          customer={customer}
          onClientUpdated={onClientUpdated}
          onOpenQrCard={onOpenQrCard}
          onOpenQrScanner={onOpenQrScanner}
          onOpenStoreOrders={onOpenStoreOrders}
          hideKycCard
        />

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

        {/* KYC Email + OTP Verification (Bottom of Profile) */}
        <GgEmailKycCard customer={customer} onClientUpdated={onClientUpdated} />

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
  onClientUpdated?: (updated: Client) => void;
  onSignOut?: () => void;
  batteryOptIgnored?: boolean;
  onRequestBatteryOptimization?: () => void;
  blockedPeers?: CustomerChatPeer[];
  blockedIds?: string[];
  onUnblockPeer?: (peerId: string, displayName?: string) => Promise<void> | void;
  busyBlockPeerId?: string | null;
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
  onClientUpdated,
  onSignOut,
  batteryOptIgnored = true,
  onRequestBatteryOptimization,
  blockedPeers = [],
  blockedIds = [],
  onUnblockPeer,
  busyBlockPeerId = null,
}) => {
  const [notice, setNotice] = useState('');
  const [themeUploading, setThemeUploading] = useState(false);
  const [themeError, setThemeError] = useState('');
  const [savingVisibility, setSavingVisibility] = useState(false);
  const themeBgInputRef = useRef<HTMLInputElement | null>(null);

  if (!panelKey || panelKey === 'settings' || panelKey === 'logout') return null;

  const titleMap: Record<
    Exclude<GgFeaturePanelKey, null | 'settings' | 'logout'>,
    string
  > = {
    theme: 'Personal Theme & Background',
    'new-group': 'New Chat & Broadcast',
    communities: 'Shopper Communities',
    lists: 'Contact Lists',
    'linked-devices': 'Linked Devices',
    starred: 'Starred Messages',
    events: 'Events & Call Schedule',
    payments: 'Payments & Billing',
    subscriptions: 'Subscriptions (GG Pass)',
    account: 'Account',
    kyc: 'KYC Verification',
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

  const handleThemeImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setThemeError('');
    setThemeUploading(true);
    try {
      const compressedDataUrl = await resizeImageFileToDataUrl(file, 1200, {
        quality: 0.86,
      });
      const compressedFile = dataUrlToFile(
        compressedDataUrl,
        `gg-theme-${Date.now()}.jpg`
      );
      const record = await uploadMediaToCloudinary(compressedFile, {
        role: 'customer',
        appSource: 'glamour-galleria',
        folder: 'glamour-galleria/gg-message/themes',
        relatedEntityType: 'gg_chat',
        relatedEntityId: customer.id,
        uploadedByUid: customer.id,
        allowedTypes: ['image'],
      });
      onUpdatePrefs({
        appThemePreset: 'custom',
        appThemeImageUrl: record.secureUrl,
      });
      setNotice('Personal theme wallpaper updated on your account.');
    } catch (err) {
      setThemeError(
        formatApiError(err, 'Could not upload custom theme wallpaper.')
      );
    } finally {
      setThemeUploading(false);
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

          {themeError && (
            <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2 text-xs font-semibold text-[#BE123C]">
              {themeError}
            </div>
          )}

          {panelKey === 'theme' && (
            <div className="space-y-4">
              <p className="text-xs text-[#54656f] leading-relaxed">
                Customize your GG MESSAGE inbox and screen background. Changes are strictly saved for your own account view only.
              </p>

              <div className="space-y-2">
                <div className="text-xs font-bold text-[#111b21]">
                  Color Theme Presets
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'classic', label: 'Classic White', swatch: 'bg-white border-[#D1D5DB]' },
                      { id: 'teal', label: 'Teal Mist', swatch: 'bg-[#CCFBF1] border-[#0F4C5C]/40' },
                      { id: 'rose', label: 'Rose Quartz', swatch: 'bg-[#FCE7F3] border-[#BE185D]/30' },
                      { id: 'lavender', label: 'Lavender', swatch: 'bg-[#F3E8FF] border-[#7E22CE]/30' },
                      { id: 'midnight', label: 'Midnight Slate', swatch: 'bg-[#0F172A] border-[#334155]' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onUpdatePrefs({ appThemePreset: preset.id });
                        setNotice(`Applied ${preset.label} theme.`);
                      }}
                      className={`p-3 rounded-2xl border flex items-center gap-2.5 text-left cursor-pointer transition-colors ${
                        prefs.appThemePreset === preset.id
                          ? 'border-[#0F4C5C] bg-[#F0FDFA] text-[#0F4C5C]'
                          : 'border-[#E5E7EB] bg-white text-[#111b21] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span className={`w-5 h-5 rounded-full border shrink-0 ${preset.swatch}`} />
                      <span className="text-xs font-bold truncate">{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#111b21]">
                      Custom Background Photo
                    </div>
                    <div className="text-[11px] text-[#667781]">
                      Compressed (~80–100KB) via Cloudinary for crisp loading
                    </div>
                  </div>
                </div>

                {prefs.appThemeImageUrl && (
                  <div className="relative h-28 rounded-xl overflow-hidden border border-[#E5E7EB]">
                    <img
                      src={prefs.appThemeImageUrl}
                      alt="Custom theme wallpaper"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <input
                  ref={themeBgInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleThemeImageUpload(e)}
                  className="sr-only"
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={themeUploading}
                    onClick={() => themeBgInputRef.current?.click()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-4 py-2 text-xs font-bold text-white hover:bg-[#0c3e4b] cursor-pointer disabled:opacity-60"
                  >
                    {themeUploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>
                      {themeUploading ? 'Uploading...' : 'Upload Background Photo'}
                    </span>
                  </button>

                  {prefs.appThemeImageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdatePrefs({
                          appThemePreset: 'classic',
                          appThemeImageUrl: '',
                        });
                        setNotice('Custom background removed.');
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2 text-xs font-bold text-[#BE123C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Background</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {(panelKey === 'social' || panelKey === 'invite') && (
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
                        `Chat & call with me on GG MESSAGE (${messengerUrl}). Handle: ${deriveDefaultGgHandle(
                          customer
                        )} (ID: ${customer.id})`,
                        'Invite message'
                      )
                    }
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Invite Link &amp; Handle</span>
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

          {panelKey === 'kyc' && (
            <GgEmailKycCard customer={customer} onClientUpdated={onClientUpdated} />
          )}

          {panelKey === 'account' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-1">
                <div className="text-xs font-bold text-[#111b21]">{customer.name}</div>
                <div className="text-xs font-mono-num text-[#0F4C5C]">
                  ID: {customer.id}
                </div>
                {(customer.normalizedPhone || customer.mobile) && (
                  <div className="text-xs font-mono-num text-[#374151]">
                    {customer.normalizedPhone || customer.mobile}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProfile();
                }}
                className="min-h-[44px] w-full rounded-xl bg-[#0F4C5C] px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                Manage Customer Profile &amp; KYC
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
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#E5E7EB] p-4 space-y-2.5">
                <div>
                  <div className="text-xs font-bold text-[#111b21]">
                    Profile Info Visibility
                  </div>
                  <div className="text-[11px] text-[#667781] mt-0.5">
                    Control who can view your Age, Country, District, and School / Work details. Your mobile number is always hidden from non-contacts.
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'everyone', label: 'Everyone', icon: Globe },
                      { id: 'friends', label: 'Friends', icon: Users },
                      { id: 'only_me', label: 'Only Me', icon: Lock },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = (customer.infoVisibility || 'everyone') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={savingVisibility}
                        onClick={() => {
                          setSavingVisibility(true);
                          setThemeError('');
                          void api
                            .updateCustomerDisplayProfile(customer.id, {
                              name: customer.name,
                              infoVisibility: opt.id,
                            })
                            .then((updated) => {
                              onClientUpdated?.(updated);
                              setNotice(`Profile info visibility set to "${opt.label}".`);
                            })
                            .catch((err) => {
                              setThemeError(
                                formatApiError(err, 'Could not update info visibility.')
                              );
                            })
                            .finally(() => setSavingVisibility(false));
                        }}
                        className={`min-h-[44px] rounded-xl border px-2.5 py-2 flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer disabled:opacity-60 ${
                          active
                            ? 'border-[#0F4C5C] bg-[#F0FDFA] text-[#0F4C5C]'
                            : 'border-[#E5E7EB] bg-white text-[#54656f] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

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
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer shrink-0 ${
                    prefs.hidePhoneTail
                      ? 'bg-[#0F4C5C] text-white'
                      : 'bg-[#F1F5F9] text-[#111b21]'
                  }`}
                >
                  {prefs.hidePhoneTail ? 'Hidden' : 'Visible'}
                </button>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#111b21]">
                    <Ban className="w-4 h-4 text-[#BE123C]" />
                    <span>
                      Blocked Users (
                      {
                        Array.from(
                          new Set([
                            ...(blockedIds || []),
                            ...(prefs.blockedPeerIds || []),
                            ...(customer.blockedUserIds || []),
                            ...(customer.ggBlockedPeerIds || []),
                          ])
                        ).filter((id) => Boolean(id) && id !== customer.id).length
                      }
                      )
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-[#667781]">
                  Blocked users cannot message, call, view your Feed posts, or send Friend Requests.
                </p>

                {(() => {
                  const uniqueBlockedIds = Array.from(
                    new Set([
                      ...(blockedIds || []),
                      ...(prefs.blockedPeerIds || []),
                      ...(customer.blockedUserIds || []),
                      ...(customer.ggBlockedPeerIds || []),
                    ])
                  ).filter((id) => Boolean(id) && id !== customer.id);

                  if (uniqueBlockedIds.length === 0) {
                    return (
                      <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-3 text-center text-[11px] text-[#667781]">
                        You have not blocked any users.
                      </div>
                    );
                  }

                  const peerMap = new Map(blockedPeers.map((p) => [p.id, p]));
                  return (
                    <div className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E5E7EB] overflow-hidden">
                      {uniqueBlockedIds.map((id) => {
                        const peer = peerMap.get(id);
                        const label = peer?.name || `Customer ${id.slice(0, 6)}`;
                        const busy = busyBlockPeerId === id;
                        return (
                          <div
                            key={id}
                            className="px-3 py-2.5 bg-white flex items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <CustomerAvatar
                                photoDataUrl={peer?.profilePhotoDataUrl}
                                name={label}
                                size={36}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#111b21] truncate flex items-center gap-1">
                                  <span className="truncate">{label}</span>
                                  {peer?.kycVerified && <GgVerifiedBlueTick size={12} />}
                                </div>
                                <div className="text-[10px] font-mono-num text-[#667781] truncate">
                                  ID: {id}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                if (onUnblockPeer) {
                                  void Promise.resolve(onUnblockPeer(id, label)).then(
                                    () => setNotice(`Unblocked ${label}.`)
                                  );
                                } else {
                                  onUpdatePrefs({
                                    blockedPeerIds: (prefs.blockedPeerIds || []).filter(
                                      (x) => x !== id
                                    ),
                                  });
                                  setNotice(`Unblocked ${label}.`);
                                }
                              }}
                              className="min-h-[38px] rounded-xl border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#0F4C5C] hover:bg-[#F0FDFA] cursor-pointer disabled:opacity-50 shrink-0"
                            >
                              {busy ? 'Unblocking...' : 'Unblock'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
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

              {onRequestBatteryOptimization && (
                <div className="rounded-2xl border border-[#E5E7EB] p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold">Background Call &amp; Message Continuity</div>
                    <div className="text-[11px] text-[#667781]">
                      {batteryOptIgnored
                        ? 'Unrestricted background delivery active'
                        : 'Disable battery optimization so calls ring when closed'}
                    </div>
                  </div>
                  {batteryOptIgnored ? (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 text-[11px] font-bold text-[#047857] shrink-0">
                      <Check className="w-3.5 h-3.5" />
                      <span>Active</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={onRequestBatteryOptimization}
                      className="px-3.5 py-2 rounded-xl bg-[#0F4C5C] text-xs font-bold text-white cursor-pointer shrink-0"
                    >
                      Allow
                    </button>
                  )}
                </div>
              )}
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
